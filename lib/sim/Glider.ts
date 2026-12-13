import type { GliderType } from '../data/gliderTypes';
import { type Vec3, cross, linearSum } from '../math/Tools3d';
import { CLOUDBASE, COLOR_LIGHT_GRAY, type RGB } from './constants';
import type { Game } from './Game';
import { Particle } from './Particle';
import { NUM_WIRES, Tail, WIRE_EVERY } from './Tail';

const SPEED = 0;
const SINK = 1;
const TO_DIST = 0.5; // separate gliders at launch
const UP: Vec3 = [0, 0, 1];

export interface Frame {
  i: Vec3; // local x (right wing)
  j: Vec3; // local y (= v, forward)
  k: Vec3; // local z (up, banked by the roll)
}

/**
 * Port of Glider.java + MovingBody.java. Every glider type shares this flight
 * model; only the polar curve and turn radius change. The glider moves along
 * v at the polar speed (v[2] = sink/speed so |v| = 1), drifts with the air
 * (wind + lift) and banks while turning.
 */
export class Glider extends Particle {
  readonly game: Game;
  readonly type: GliderType;
  readonly typeID: number;
  readonly myID: number;
  readonly polar: [number, number][];
  iP = 0;
  landed = true;
  /** Air movement: wind (x, y) and lift/sink (z). */
  readonly air: Vec3 = [0, 0, 0];
  private ground = 0;
  timeFlying = 0;
  roll = 0;
  private readonly rollMax = Math.PI / 4;
  drone = false;
  destroyed = false;

  constructor(game: Game, type: GliderType, id: number, tailColor: RGB = COLOR_LIGHT_GRAY, nWires = NUM_WIRES, wireEvery = WIRE_EVERY) {
    super();
    this.game = game;
    this.type = type;
    this.typeID = type.typeID;
    this.turnRadius = type.turnRadius;
    this.polar = type.polar;
    this.myID = id;
    this.tail = new Tail(this, tailColor, nWires, wireEvery);
    this.iP = 0;
    this.applyPolar();
    // the wind does not change during the game
    this.air[0] = game.task.wind_x;
    this.air[1] = game.task.wind_y;
    this.takeOffReally(false);
  }

  goFaster(): void {
    if (this.iP < this.polar.length - 1) this.iP++;
    this.applyPolar();
  }

  goSlower(): void {
    if (this.iP > 0) this.iP--;
    this.applyPolar();
  }

  setPolar(iP: number): void {
    this.iP = iP;
    this.applyPolar();
  }

  /** Takes off at p heading along (v[0], v[1]); speed and glide come from the first polar point. */
  private takeOffAt(p: Vec3, v: Vec3): void {
    this.landed = false;
    this.p[0] = p[0];
    this.p[1] = p[1];
    this.p[2] = p[2];
    this.v[0] = v[0];
    this.v[1] = v[1];
    this.iP = 0;
    this.applyPolar();
    this.tail?.reset();
    this.nextTurn = 0;
    this.timeFlying = 0;
  }

  /** Start flying the task (overridden by GliderTask, GliderAI, GliderUser). */
  takeOff(): void {
    this.takeOffReally(true);
  }

  /**
   * Gliders start spread out across the course line (by ID) at 3/4 of cloud
   * base. With really = false the glider is put on the ground, ready.
   */
  takeOffReally(really: boolean): void {
    const tp = this.game.task.turnPointManager.turnPoints[0];
    const v: Vec3 = [tp.dx, tp.dy, 0];
    const dx = (this.myID - 5) * TO_DIST * tp.dy;
    const dy = -(this.myID - 5) * TO_DIST * tp.dx;
    const p: Vec3 = [tp.x + dx, tp.y + dy, CLOUDBASE * 0.75];
    if (really) {
      this.takeOffAt(p, v);
    } else {
      this.p[0] = p[0];
      this.p[1] = p[1];
      this.p[2] = 0;
      this.v[0] = v[0];
      this.v[1] = v[1];
      this.tail?.reset();
      this.hitTheSpuds();
    }
  }

  /** Sets speed and v[2] for the current polar point, keeping |v| = 1. */
  private applyPolar(): void {
    const [speed, sink] = this.polar[this.iP];
    if (sink >= speed || sink <= -speed) return; // invalid polar point
    this.speed = speed;
    this.v[2] = (this.drone ? 0 : sink) / speed;
    this.scaleVxy();
  }

  hitTheSpuds(): void {
    this.speed = 0;
    this.nextTurn = 0;
    this.v[2] = 0;
    this.scaleVxy();
    this.landed = true;
  }

  private scaleVxy(): void {
    const v = this.v;
    const _length = Math.sqrt(v[0] * v[0] + v[1] * v[1]);
    if (_length === 0) return;
    const fudge = Math.sqrt(1 - v[2] * v[2]) / _length;
    v[0] *= fudge;
    v[1] *= fudge;
  }

  tick(t: number, dt: number): void {
    if (!this.landed) {
      this.p[0] += this.air[0] * dt;
      this.p[1] += this.air[1] * dt;
      if (!this.drone) this.p[2] += this.air[2] * dt;
      if (this.p[2] <= this.ground) this.hitTheSpuds();
      this.timeFlying += dt;
    }
    this.updateRoll(dt);
    super.tick(t, dt);
  }

  /** Rolls while turning (max after one radian of turn), back to level otherwise. */
  private updateRoll(dt: number): void {
    let rollRate = (this.speed / this.turnRadius) * this.rollMax;
    if (this.speed === 0) rollRate = this.rollMax;

    if (this.nextTurn !== 0) {
      this.roll += this.nextTurn * rollRate * dt;
      if (this.roll > this.rollMax) this.roll = this.rollMax;
      if (this.roll < -this.rollMax) this.roll = -this.rollMax;
    } else if (this.roll !== 0) {
      const droll = rollRate * dt;
      if (this.roll > droll) this.roll -= droll;
      else if (this.roll < -droll) this.roll += droll;
      else this.roll = 0;
    }
  }

  /** The local frame (Obj3dDir.setFrame): j along v, banked by the roll. */
  frame(out?: Frame): Frame {
    const f = out ?? { i: [0, 0, 0], j: [0, 0, 0], k: [0, 0, 0] };
    f.j[0] = this.v[0];
    f.j[1] = this.v[1];
    f.j[2] = this.v[2];
    const i_ = cross(this.v, UP);
    const k_ = cross(i_, f.j);
    if (this.roll !== 0) {
      linearSum(Math.sin(this.roll), i_, Math.cos(this.roll), k_, f.k);
      linearSum(Math.cos(this.roll), i_, -Math.sin(this.roll), k_, f.i);
    } else {
      f.k[0] = k_[0]; f.k[1] = k_[1]; f.k[2] = k_[2];
      f.i[0] = i_[0]; f.i[1] = i_[1]; f.i[2] = i_[2];
    }
    return f;
  }

  /** Highest point of the 3d shape (Obj3d.getZmax). */
  getZmax(): number {
    const f = this.frame();
    let zmax = -Infinity;
    for (const poly of this.type.polygons) {
      for (const q of poly.points) {
        const z = q[0] * f.i[2] + q[1] * f.j[2] + q[2] * f.k[2];
        if (z > zmax) zmax = z;
      }
    }
    return this.p[2] + zmax;
  }

  setGround(g: number): void {
    this.ground = g;
  }

  getSink(i = this.iP): number {
    return this.polar[i][SINK];
  }

  getSpeed(i = this.iP): number {
    return this.polar[i][SPEED];
  }

  getStatusMsg(): string {
    if (!this.landed) return `P: ${this.p.map((c) => c.toFixed(2)).join(', ')}`;
    return 'Landed !';
  }

  getLanded(): boolean {
    return this.landed;
  }

  getFocus(): Vec3 {
    return [this.p[0], this.p[1], this.p[2]];
  }

  getEye(): Vec3 {
    return [this.p[0], this.p[1] - 3, this.p[2] + 0.3];
  }

  glideAngle(): number {
    return this.polar[this.iP][SPEED] / -this.polar[this.iP][SINK];
  }

  makeDrone(): void {
    this.drone = true;
  }

  destroyMe(): void {
    this.destroyed = true;
  }
}
