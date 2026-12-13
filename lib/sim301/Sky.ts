import { type Vec3, rnd } from '../math/Tools3d';
import type { CameraSubject, RGB } from '../sim/constants';
import { SINK_RATE, TILE_WIDTH } from './constants';
import type { Game301, Ticker } from './Game301';

const BASE_HIGH = 3;
const BASE_LOW = 2;
/** For next/prev cloud: distance per unit height, i.e. glide angle. */
const RANGE = 8;

/** Port of Sky.java (v3.01): the clouds on track, cloud base and wind. */
export class Sky {
  /** Foreground clouds (the ones gliders can use). */
  readonly clouds: Cloud[] = [];
  private static cloudBase = BASE_LOW;

  addCloud(c: Cloud): void {
    this.clouds.push(c);
  }

  removeCloud(c: Cloud): void {
    const i = this.clouds.indexOf(c);
    if (i >= 0) this.clouds.splice(i, 1);
  }

  setHigh(): void { Sky.cloudBase = BASE_HIGH; }
  setLow(): void { Sky.cloudBase = BASE_LOW; }

  /** First cloud downwind of p within glide. */
  nextCloud(p: Vec3): Cloud | null {
    let best: Cloud | null = null;
    let dyMin = RANGE * p[2];
    for (const c of this.clouds) {
      const y = c.getY(p[2]);
      if (y >= p[1] && !c.decaying) {
        const dy = y - p[1];
        if (dy < dyMin) {
          best = c;
          dyMin = dy;
        }
      }
    }
    return best;
  }

  /** First cloud upwind of p (when the gaggle gets ahead of the loaded tiles). */
  prevCloud(p: Vec3): Cloud | null {
    let best: Cloud | null = null;
    let dyMin = RANGE * p[2];
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i];
      const y = c.getY(p[2]);
      if (y <= p[1] && c.age < 10) {
        const dy = p[1] - y;
        if (dy < dyMin) {
          best = c;
          dyMin = dy;
        }
      }
    }
    return best;
  }

  myCloud(p: Vec3): Cloud | null {
    for (const c of this.clouds) if (c.isUnder(p)) return c;
    return null;
  }

  static getCloudBase(): number {
    return Sky.cloudBase;
  }

  /** Units of distance (km) per unit of time (minute), blowing north. */
  static getWind(): number {
    return 0.3;
  }

  static reset(): void {
    Sky.cloudBase = BASE_LOW;
  }
}

const LIFT_FN_OUTER = 1;
const LIFT_FN_INNER = 0.5;
const CLOUD_COLOR = 230;
const CLOUD_COLOR_STEP = 20; // how much darker are strong clouds
const DEG = Math.PI / 180;

/**
 * Port of Cloud.java (v3.01): grows (nose), matures, decays (tail); the
 * thermal under it leans downwind. Stronger clouds are bigger and darker.
 */
export class Cloud implements CameraSubject, Ticker {
  p: Vec3;
  readonly maxRadius: number;
  readonly color: RGB;
  readonly corners: Vec3[] = [];
  readonly inForeGround: boolean;
  trigger: ThermalTrigger | null = null;
  decaying = false;
  age = 0.1; // small but non zero
  readonly tNose = 10;
  tMature: number;
  readonly tTail = 8;
  private theta: number[] = [];
  private landa: number[] = [];
  readonly liftMax: number;
  private myRnd: number;
  readonly windSlope = 0.5; // lean towards +y due to wind (1 equals 45 degrees)
  dead = false;

  constructor(private game: Game301, x: number, y: number, duration: number, strength = 1) {
    for (let i = 0; i < 8; i++) this.corners.push([0, 0, 0]);
    this.tMature = duration;
    this.myRnd = rnd(0, 1);
    this.p = [x, y, Sky.getCloudBase()];

    // strength in multiples of the glider's (min) sink rate
    this.liftMax = -(1 + strength) * SINK_RATE;
    const c = CLOUD_COLOR - (strength - 1) * CLOUD_COLOR_STEP;
    this.color = [c, c, c];
    this.maxRadius = strength;

    this.setSphericals();
    this.setCorners();
    game.addObserver(this);
    game.clouds.push(this);

    this.inForeGround = this.p[0] < TILE_WIDTH / 2 && this.p[0] > -TILE_WIDTH / 2;
    if (this.inForeGround) game.sky.addCloud(this);
  }

  destroyMe(): void {
    if (this.dead) return;
    this.dead = true;
    const g = this.game;
    if (this.inForeGround) g.sky.removeCloud(this);
    g.removeObserver(this);
    const i = g.clouds.indexOf(this);
    if (i >= 0) g.clouds.splice(i, 1);
    if (this.trigger) {
      const j = this.trigger.clouds.indexOf(this);
      if (j >= 0) this.trigger.clouds.splice(j, 1);
    }
  }

  /** Lift only within the bounding box, and only where there is some. */
  isUnder(q: Vec3): boolean {
    if (q[0] > this.p[0] + LIFT_FN_OUTER) return false;
    if (q[0] < this.p[0] - LIFT_FN_OUTER) return false;
    const y = this.getY(q[2]);
    if (q[1] > y + LIFT_FN_OUTER) return false;
    if (q[1] < y - LIFT_FN_OUTER) return false;
    return this.getLift(q) > 0;
  }

  tick(): void {
    const tpt = this.game.tpt;
    this.age += tpt;
    if (this.age > this.tMature + this.tNose + this.tTail * 0.5) this.decaying = true;
    if (this.age > this.tMature + this.tNose + this.tTail) {
      this.destroyMe();
      return;
    }
    this.p[1] += Sky.getWind() * tpt;
    this.p[2] = Sky.getCloudBase();
    this.setCorners();
  }

  /**
   * Radius as a function of age: rising air in ~ constant, decay ~ surface
   * area; equilibrium at maturity, no more air in old age.
   */
  getRadius(): number {
    const { age, tNose, tMature, tTail } = this;
    let fn: number;
    if (age <= tNose) fn = Math.sqrt(age / tNose);
    else if (age <= tNose + tMature) fn = 1;
    else if (age <= tMature + tNose + tTail) fn = Math.sqrt(1 - (age - tMature - tNose) / tTail);
    else fn = 0;
    return fn * this.maxRadius;
  }

  /** The base decays quicker than the top. */
  private getRadiusBase(radius: number): number {
    if (this.age > this.tMature + this.tNose) {
      let fn = Math.sqrt(Math.max(0, 1 - (this.age - this.tMature - this.tNose) / this.tTail));
      fn = 2 * (fn - 0.5);
      if (fn < 0.2) fn = 0.2;
      return radius * fn;
    }
    return radius;
  }

  private setCorners(): void {
    const r = this.getRadius();
    const rb = this.getRadiusBase(r);
    const t = this.theta;
    const l = this.landa;
    this.sph(rb, t[0], 0, this.corners[0]);
    this.sph(rb, t[3], 0, this.corners[3]);
    this.sph(r, t[3], l[3], this.corners[2]);
    this.sph(r, t[0], l[0], this.corners[1]);
    this.sph(rb, t[1], 0, this.corners[4]);
    this.sph(r, t[1], l[1], this.corners[5]);
    this.sph(r, t[2], l[2], this.corners[6]);
    this.sph(rb, t[2], 0, this.corners[7]);
  }

  private setSphericals(): void {
    for (let q = 0; q < 4; q++) {
      const lower = q * 90.0;
      this.theta[q] = rnd(lower, lower + 80.0);
    }
    for (let q = 0; q < 4; q++) this.landa[q] = rnd(20.0, 50.0);
  }

  /** Spherical (degrees) to world coords; the wind blows cloud tops downwind. */
  private sph(r: number, a: number, b: number, out: Vec3): void {
    const A = a * DEG;
    const B = b * DEG;
    out[0] = r * Math.cos(B) * Math.cos(A);
    out[1] = r * Math.cos(B) * Math.sin(A);
    out[2] = r * Math.sin(B);
    out[1] += this.windSlope * out[2];
    out[0] += this.p[0];
    out[1] += this.p[1];
    out[2] += this.p[2];
  }

  getFocus(): Vec3 {
    return [this.p[0], this.p[1] + 2, 1];
  }

  getEye(): Vec3 {
    const dx = this.p[0] > 0 ? 1 : -1;
    if (this.myRnd > 0.7) return [this.p[0] + 3 * dx, this.p[1] - 3, 0.1];
    if (this.myRnd > 0.3) return [this.p[0] + dx, this.p[1] - 5, 1.5];
    return [this.p[0], this.p[1] - 2.5, 1.2];
  }

  getX(_z: number): number {
    return this.p[0]; // no cross wind
  }

  getY(z: number): number {
    return this.p[1] - (Sky.getCloudBase() - z) * this.windSlope;
  }

  /** Max in the core (r < 0.5), falling linearly to zero at r = 1. */
  getLift(q: Vec3): number {
    const dx = this.p[0] - q[0];
    const dy = this.getY(q[2]) - q[1];
    const r = Math.sqrt(dx * dx + dy * dy);
    if (q[2] > Sky.getCloudBase()) return 0;
    if (r >= LIFT_FN_OUTER) return 0;
    if (r > LIFT_FN_INNER) return this.liftMax * (1 - (r - LIFT_FN_INNER) / (LIFT_FN_OUTER - LIFT_FN_INNER));
    return this.liftMax; // the core
  }
}

const SPREAD = 1.2;
const CYCLE_LENGTH = 20;
const CLOUD_DURATION = 10;
const MAX_WAIT = 7;

/**
 * Port of ThermalTrigger.java (v3.01): releases a cloud every cycle, a
 * little to one side each time so they do not overlap.
 */
export class ThermalTrigger implements Ticker {
  t: number;
  private nextCloud: number;
  readonly cycleLength: number;
  readonly cloudDuration: number;
  readonly clouds: Cloud[] = [];
  dead = false;

  constructor(
    private game: Game301,
    readonly x: number,
    readonly y: number,
    readonly cloudStrength = 1,
    inCycleLength = 1,
    inCloudDuration = 1
  ) {
    game.addObserver(this);
    this.cycleLength = Math.trunc(inCycleLength * CYCLE_LENGTH);
    this.cloudDuration = Math.trunc(inCloudDuration * CLOUD_DURATION);
    this.t = Math.trunc(rnd(0, this.cycleLength - 1));
    this.nextCloud = Math.trunc(rnd(0, 2));
    if (this.t < this.cycleLength - MAX_WAIT) this.makeCloud();
    game.landscape.crossHair(x, y);
  }

  tick(): void {
    if (this.t === 0) this.makeCloud();
    this.t += this.game.tpt;
    if (this.t > this.cycleLength) this.t = 0;
  }

  private makeCloud(): void {
    const dx = rnd(-SPREAD, SPREAD);
    const dy = this.nextCloud === 0 ? SPREAD : this.nextCloud === 2 ? -SPREAD : 0;
    this.nextCloud = (this.nextCloud + 1) % 3;
    const cloud = new Cloud(this.game, this.x + dx, this.y + dy, this.cloudDuration, this.cloudStrength);
    this.clouds.push(cloud);
    cloud.trigger = this;
  }

  /** Stops; hurries its clouds into decay (or kills them when really). */
  destroyMe(really = false): void {
    this.dead = true;
    this.game.removeObserver(this);
    for (const c of this.clouds) {
      if (c.age < c.tNose + c.tMature) c.tMature = c.age > c.tNose ? Math.trunc(c.age) - c.tNose : 0;
    }
    if (really) for (const c of this.clouds) c.age = c.tNose + c.tMature + c.tTail;
  }
}
