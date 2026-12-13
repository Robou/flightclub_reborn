import { type Vec3, cross, length } from '../math/Tools3d';
import type { CameraSubject, RGB } from '../sim/constants';
import { FRAME, LIGHT_GRAY } from './constants';
import type { Game301, Ticker } from './Game301';
import { MovementManager } from './MovementManager';
import { Sky } from './Sky';

const UP: Vec3 = [0, 0, 1];
export const ROLL_STEPS = 15;
const ROLL_MAX_ANGLE = Math.PI / 4;

/**
 * Port of Tail.java (v3.01): a trail of n points; a wire is drawn every
 * `wireEvery` points. The applet shifted the trail every `updateEvery`
 * frames; we do the same in original frames.
 */
export class Tail {
  pts: Vec3[] = [];
  /** [i, j] index pairs, as built by Tail.init. */
  wires: [number, number][] = [];
  private moveAcc = 0;

  constructor(
    readonly length: number,
    readonly color: RGB,
    readonly wireEvery = 4,
    readonly updateEvery = 1
  ) {}

  init(p: Vec3): void {
    this.pts = [];
    for (let i = 0; i < this.length; i++) this.pts.push([p[0], p[1] - i / 1000, p[2]]);
    this.wires = [];
    let cur: number[] = [];
    let j = 0;
    for (let i = this.wireEvery; i < this.length; i++) {
      if (j < 2) cur.push(i);
      j++;
      if (j === this.wireEvery + 1) {
        if (cur.length >= 2) this.wires.push([cur[0], cur[1]]);
        cur = [i];
        j = 1;
      }
    }
  }

  moveTo(p: Vec3): void {
    this.moveAcc += FRAME;
    if (this.moveAcc < this.updateEvery - 1e-9) return;
    this.moveAcc -= this.updateEvery;
    for (let j = this.length - 1; j > 0; j--) {
      const a = this.pts[j];
      const b = this.pts[j - 1];
      a[0] = b[0];
      a[1] = b[1];
      a[2] = b[2];
    }
    this.pts[0] = [p[0], p[1], p[2]];
  }

  /** Moves the tail to p (all but the last point, as the original). */
  reset(p: Vec3): void {
    for (let i = 0; i < this.length - 1; i++) this.pts[i] = [p[0], p[1], p[2]];
  }
}

/**
 * Port of FlyingDot.java (v3.01): a dot with a position and a velocity per
 * frame (v, of horizontal length ds), a local frame (v along +y, z banked by
 * the roll) and a movement manager that decides the turns.
 */
export class FlyingDot implements CameraSubject, Ticker {
  v: Vec3;
  p: Vec3 = [0, 0, 0];
  speed: number;
  /** Horizontal distance moved per tick. */
  ds: number;
  readonly myTurnRadius: number;
  isUser = false;
  readonly axisX: Vec3 = [1, 0, 0];
  readonly axisY: Vec3 = [0, 1, 0];
  readonly axisZ: Vec3 = [0, 0, 1];
  tail: Tail | null = null;
  moveManager!: MovementManager;
  roll = 0;
  dead = false;

  constructor(readonly game: Game301, speed: number, turnRadius: number, isUser = false) {
    game.addObserver(this);
    this.speed = speed;
    this.ds = speed * game.tpt;
    this.v = [0, this.ds, 0];
    this.myTurnRadius = turnRadius;
    this.isUser = isUser;
  }

  init(p: Vec3): void {
    this.p = [p[0], p[1], p[2]];
    this.setLocalFrame();
    this.tail = this.createTail();
    this.tail.init(this.p);
    this.moveManager = new MovementManager(this.game, this);
  }

  protected createTail(): Tail {
    return new Tail(25, LIGHT_GRAY);
  }

  setSpeed(s: number): void {
    this.speed = s;
    this.ds = s * this.game.tpt;
  }

  tick(): void {
    const tpt = this.game.tpt;
    this.p[0] += this.v[0];
    this.p[1] += this.v[1];
    this.p[2] += this.v[2];
    this.p[1] += Sky.getWind() * tpt;
    this.ds = this.speed * tpt; // the game speed may have changed

    this.makeTurn(this.moveManager.nextMove());
    this.avoidHills();
    this.sink();
    this.setLocalFrame();
    if (this.tail) this.tail.moveTo(this.p);
  }

  protected sink(): void {
    this.v[2] = 0;
  }

  /** i, j, k so that v is along j (pitch and yaw), then the bank. */
  private setLocalFrame(): void {
    cross(this.v, UP, this.axisX);
    const lx = length(this.axisX);
    if (lx > 0) for (let i = 0; i < 3; i++) this.axisX[i] /= lx;
    const lv = length(this.v);
    if (lv > 0) for (let i = 0; i < 3; i++) this.axisY[i] = this.v[i] / lv;
    cross(this.axisX, this.axisY, this.axisZ);

    if (this.roll === 0) return;
    const theta = (this.roll / ROLL_STEPS) * ROLL_MAX_ANGLE;
    const ux = Math.sin(theta);
    const uz = Math.cos(theta);
    const x0: Vec3 = [this.axisX[0], this.axisX[1], this.axisX[2]];
    const z0: Vec3 = [this.axisZ[0], this.axisZ[1], this.axisZ[2]];
    for (let i = 0; i < 3; i++) {
      this.axisZ[i] = x0[i] * ux + z0[i] * uz;
      this.axisX[i] = x0[i] * uz - z0[i] * ux;
    }
  }

  /** Bank one step per original frame while turning, level off otherwise. */
  private rollBy(dir: number): void {
    if (dir !== 0) {
      // Java added a float to an int roll: fractional fine tuning did not bank
      if (Math.abs(dir) >= 1) this.roll += dir * FRAME;
      if (this.roll > ROLL_STEPS) this.roll = ROLL_STEPS;
      if (this.roll < -ROLL_STEPS) this.roll = -ROLL_STEPS;
    } else if (this.roll > 1) {
      this.roll -= FRAME;
    } else if (this.roll < -1) {
      this.roll += FRAME;
    } else {
      this.roll = 0;
    }
  }

  getFocus(): Vec3 {
    return [this.p[0], this.p[1] + 1, 1];
  }

  getEye(): Vec3 {
    return this.p[0] > 0 ? [this.p[0] + 2, this.p[1] - 2, 0.8] : [this.p[0] - 2, this.p[1] - 2, 0.8];
  }

  /**
   * Turn left (< 0) or right (> 0): dv is normal to v with |dv| = v * v / r.
   * 1 = my turn radius, 2 = half of it.
   */
  makeTurn(dir: number): void {
    const v = this.v;
    v[2] = 0;
    const k = (-dir * this.ds) / this.myTurnRadius;
    const wx = -v[1] * k; // (0,0,1) x v
    const wy = v[0] * k;
    v[0] += wx;
    v[1] += wy;
    const l = Math.hypot(v[0], v[1]);
    if (l > 0) {
      v[0] *= this.ds / l;
      v[1] *= this.ds / l;
    } else {
      v[1] = this.ds;
    }
    this.rollBy(dir);
  }

  /** Looks at the ground clearance now and at the next point; turns away from rising ground. */
  private avoidHills(): void {
    if (this.moveManager.joinedCircuit()) return;
    const land = this.game.landscape;
    const p = this.p;
    const v = this.v;
    const p_: Vec3 = [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
    const h = p[2] - land.getHeight(p[0], p[1]);
    const h_ = p[2] - land.getHeight(p_[0], p_[1]);
    const dh = h_ - h;
    if (h < 0) return; // too late !

    if (dh < 0 && h < this.myTurnRadius) {
      // turn left or right? see if moving right a bit gives a greater h than straight on
      const k = this.ds / this.myTurnRadius;
      const wx = v[1] * k; // v x (0,0,1)
      const wy = -v[0] * k;
      const h__ = p[2] - land.getHeight(p_[0] + wx, p_[1] + wy);
      this.makeTurn(h__ >= h_ ? 1 : -1);
    }
  }

  destroyMe(): void {
    this.dead = true;
    this.game.removeObserver(this);
  }
}
