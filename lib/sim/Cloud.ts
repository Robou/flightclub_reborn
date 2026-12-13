import { type Vec3, rnd } from '../math/Tools3d';
import { CLOUDBASE, LIFT_UNIT, type RGB, TIME_UNIT, type CameraSubject } from './constants';
import type { Game } from './Game';
import type { Node } from './Node';

/**
 * Life cycle of a cloud: grow, mature, decay.
 * <pre>
 *  r
 *  |     .---------.
 *  |   /             \
 *  | /                 \
 *  .-----.---------.-----.-------> t
 * 0  grow   mature   decay
 * </pre>
 */
export class LifeCycle {
  t0: number;
  age = 0;
  grow: number;
  mature: number;
  decay: number;
  frozen = false;

  constructor(t: number, lifeSpan: number) {
    this.t0 = t;
    this.grow = lifeSpan / 3;
    this.mature = this.grow + lifeSpan / 3;
    this.decay = lifeSpan;
  }

  isGrowing() { return this.age < this.grow; }
  isDecaying() { return this.age > this.mature; }
  isMature() { return this.age >= this.grow && this.age <= this.mature; }
  isDead() { return this.age > this.decay; }
  notBorn() { return this.age < 0; }
  /** Once half decayed there is no more lift. */
  isActive() { return this.age < this.mature + (this.decay - this.mature) / 2; }

  freeze(): void {
    this.age = 0.99 * this.grow;
    this.frozen = true;
  }

  tick(t: number): void {
    if (!this.frozen) this.age = t - this.t0;
  }

  /** Drops from 1 to -1 as the cloud decays. */
  liftFudge(): number {
    if (this.age > this.decay) return 0;
    if (this.age < this.mature) return 1;
    return 1 - ((this.age - this.mature) * 2) / (this.decay - this.mature);
  }
}

const MAX_NODES = 5;
const SIZE_UNIT = 1.0;

/**
 * Port of Cloud.java: a cumulus fed by a thermal. The thermal is a sloping
 * column (the wind blows it downwind as it climbs). The cloud is drawn as a
 * distorted 'cube' whose 8 vertices lie on a hemisphere:
 * <pre>
 *        p6 .-----------. p5
 *          /           /|
 *     p7  .-----------.p4|
 *         |  .(p2)    |  . p1
 *         |           | /
 *     p3  .-----------. p0
 * </pre>
 */
export class Cloud implements CameraSubject {
  static nextID = 0;

  readonly myID: number;
  readonly lifeCycle: LifeCycle;
  x: number;
  y: number;
  readonly h = CLOUDBASE;
  readonly size: number;
  readonly thermalRadius: number;
  readonly coreRadius: number;
  readonly color: RGB;
  readonly colorBase: RGB;
  destroyed = false;

  private windX = 0;
  private windY = 0;
  slopeX = 0;
  slopeY = 0;
  private myRnd: number;
  private liftMax: number;
  private myNodes: Node[] = [];

  // Shape3d
  private thetaCos: number[] = [];
  private thetaSin: number[] = [];
  private landaCos: number[] = [];
  private landaSin: number[] = [];
  /** Which diagonal splits the bent top polygon (decided once, as Obj3d.addPolygonBent). */
  readonly topSplitA: boolean;
  r0 = 0;
  r1 = 0;
  private dirty = false;

  constructor(private game: Game, x: number, y: number, size: number, lifeSpan: number) {
    this.size = size;
    const COLOR = 245;
    const COLOR_STEP = 10;
    const BASE_UP = 10;
    let c = COLOR;
    if (size > 1) c = Math.trunc(c - (size - 1) * COLOR_STEP);
    this.color = [c, c, c];
    this.colorBase = [c + BASE_UP, c + BASE_UP, c + BASE_UP];

    this.x = x;
    this.y = y;
    this.myID = Cloud.nextID++;
    this.lifeCycle = new LifeCycle(game.time, lifeSpan);

    this.setAngles();
    this.setRadius();
    // top polygon: h1 = z(p4) + z(p6), h2 = z(p5) + z(p7); CONVEX
    this.topSplitA = this.landaSin[0] + this.landaSin[2] >= this.landaSin[1] + this.landaSin[3];

    this.liftMax = size * LIFT_UNIT;
    this.thermalRadius = size / 2;
    this.coreRadius = this.thermalRadius / 3;
    this.myRnd = rnd(0, 1);
    this.setWind();

    game.addCloud(this);
    this.registerWithNodes(true);
  }

  static getLifeSpan(size: number): number {
    return TIME_UNIT * size * 3;
  }

  static getLift(size: number): number {
    return size * LIFT_UNIT;
  }

  destroyMe(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.game.removeCloud(this);
    this.registerWithNodes(false);
  }

  /** (Un)registers with the currently loaded nodes that contain the cloud. */
  private registerWithNodes(flag: boolean): boolean {
    if (flag) {
      let registered = false;
      for (const node of this.game.task.nodeManager.loadedNodes()) {
        if (node.contains(this.x, this.y)) {
          if (this.myNodes.length >= MAX_NODES) break;
          node.add(this);
          this.myNodes.push(node);
          registered = true;
        }
      }
      return registered;
    }
    for (const node of this.myNodes) node.remove(this);
    this.myNodes = [];
    return false;
  }

  /** True if p is inside the sloping column of rising air feeding this cloud. */
  contains(p: ArrayLike<number>): boolean {
    const cx = this.getX(p[2]);
    const cy = this.getY(p[2]);
    if (p[0] > cx + this.thermalRadius) return false;
    if (p[0] < cx - this.thermalRadius) return false;
    if (p[1] > cy + this.thermalRadius) return false;
    if (p[1] < cy - this.thermalRadius) return false;
    return true;
  }

  tick(t: number, dt: number): void {
    this.lifeCycle.tick(t);
    if (this.lifeCycle.isDead() || this.lifeCycle.notBorn()) {
      this.destroyMe();
      return;
    }

    this.x += this.windX * dt;
    this.y += this.windY * dt;

    // Shape3d.updateMe
    if (this.lifeCycle.isGrowing() || this.lifeCycle.isDecaying() || this.dirty) this.setRadius();
    this.dirty = false;

    // may have drifted into another node, or out of every loaded node
    this.registerWithNodes(false);
    if (!this.registerWithNodes(true)) this.destroyMe();
  }

  /** Sets the cloud to be a certain age (clouds that bubbled up before their trigger woke). */
  setAge(age: number): void {
    this.lifeCycle.t0 = this.game.time - age;
    this.dirty = true;
  }

  freeze(): void {
    this.lifeCycle.freeze();
  }

  getFocus(): Vec3 {
    return [this.x, this.y + 2, CLOUDBASE / 2];
  }

  getEye(): Vec3 {
    if (this.myRnd > 0.5) return [this.x + 1, this.y - 5, 1.5];
    return [this.x, this.y - (2 + this.size * 2), CLOUDBASE / 2];
  }

  getX(z: number): number {
    return this.x - (this.h - z) * this.slopeX;
  }

  getY(z: number): number {
    return this.y - (this.h - z) * this.slopeY;
  }

  getP(): Vec3 {
    return [this.x, this.y, this.h];
  }

  /** Lift at p: max in the core, falling linearly to zero at the thermal radius. */
  getLift(p: ArrayLike<number>): number {
    const dx = this.getX(p[2]) - p[0];
    const dy = this.getY(p[2]) - p[1];
    const r = Math.sqrt(dx * dx + dy * dy);
    if (p[2] >= this.h) return 0; // no cloud flying

    const liftMax = this.lifeCycle.isDecaying() ? this.lifeCycle.liftFudge() * this.liftMax : this.liftMax;
    if (r >= this.thermalRadius) return 0;
    if (r > this.coreRadius) {
      return liftMax * (1 - (r - this.coreRadius) / (this.thermalRadius - this.coreRadius));
    }
    return liftMax;
  }

  /** Strength used when AI gliders compare clouds (Cloud.getLift()). */
  getLiftMax(): number {
    return this.liftMax;
  }

  isActive(): boolean {
    return this.lifeCycle.isActive();
  }

  /** True if the cloud will still be active t from now. */
  isActiveAt(t: number): boolean {
    return this.lifeCycle.age + t <= this.lifeCycle.mature;
  }

  /** The thermal slopes downwind; 1:1 when the wind reaches WIND_MAX. */
  private setWind(): void {
    const task = this.game.task;
    this.windX = task.wind_x;
    this.windY = task.wind_y;
    const WIND_MAX = 1.0;
    this.slopeX = Math.min(this.windX / WIND_MAX, 1);
    this.slopeY = Math.min(this.windY / WIND_MAX, 1);
  }

  // ---------------------------------------------------------------- Shape3d

  private setAngles(): void {
    for (let quad = 0; quad < 4; quad++) {
      const lower = (quad * Math.PI) / 2;
      const theta = rnd(lower, lower + (0.9 * Math.PI) / 2);
      this.thetaCos[quad] = Math.cos(theta);
      this.thetaSin[quad] = Math.sin(theta);
    }
    for (let quad = 0; quad < 4; quad++) {
      const landa = rnd((0.4 * Math.PI) / 2, (0.7 * Math.PI) / 2);
      this.landaCos[quad] = Math.cos(landa);
      this.landaSin[quad] = Math.sin(landa);
    }
  }

  /**
   * Radius as a function of age: grows as sqrt, constant when mature, then
   * shrinks. The base evaporates faster than the top.
   */
  private setRadius(): void {
    const lc = this.lifeCycle;
    let age = lc.age;
    if (age === 0) age = lc.grow / 100;

    let fn: number;
    if (lc.isGrowing()) fn = Math.sqrt(age / lc.grow);
    else if (lc.isMature()) fn = 1;
    else if (lc.isDecaying()) fn = Math.sqrt(Math.max(0, 1 - (age - lc.mature) / (lc.decay - lc.mature)));
    else fn = 0;
    this.r1 = fn * this.size * SIZE_UNIT;

    if (!lc.isDecaying()) {
      this.r0 = this.r1;
    } else {
      let f = 2 * (fn - 0.5);
      if (f < 0.01) f = 0.01;
      this.r0 = this.r1 * f;
    }
  }

  /** The 8 vertices in world coords (see the class comment for labels). */
  vertex(index: number, out: Vec3): Vec3 {
    if (index < 4) {
      const q = index;
      out[0] = this.r0 * this.thetaCos[q];
      out[1] = this.r0 * this.thetaSin[q];
      out[2] = 0;
    } else {
      const q = index - 4;
      out[0] = this.r1 * this.landaCos[q] * this.thetaCos[q];
      out[1] = this.r1 * this.landaCos[q] * this.thetaSin[q];
      out[2] = this.r1 * this.landaSin[q];
      // wind blows cloud tops downwind
      out[0] += this.slopeX * out[2];
      out[1] += this.slopeY * out[2];
    }
    out[0] += this.x;
    out[1] += this.y;
    out[2] += this.h;
    return out;
  }
}
