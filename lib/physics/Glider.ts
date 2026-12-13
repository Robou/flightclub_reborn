import type { Vec3, GliderTypeData } from '../types';
import { Particle } from './Particle';

const SPEED = 0;
const SINK = 1;

/**
 * Port of Glider.java + MovingBody.java.
 *
 * Core flight model:
 *  - polar[iP] = [speed, sink] at current setting
 *  - v is always a unit vector; v[2] = sink/speed
 *  - roll is computed from turn rate and visually applied to the mesh
 *  - wind (air) adds to position each tick
 */
export class Glider extends Particle {
  readonly typeData: GliderTypeData;
  readonly typeID: number;
  protected iP = 0;          // current polar index
  landed = true;
  air: Vec3 = [0, 0, 0];    // wind + lift/sink vector
  timeFlying = 0;

  private drone = false;     // maintain constant height (debug)
  private ground = 0;
  private roll = 0;
  private rollMax = Math.PI / 4;

  readonly id: number;
  static nextID = 0;
  static filmID = -1;

  constructor(typeData: GliderTypeData, id: number) {
    super();
    this.typeData = typeData;
    this.typeID = typeData.typeID;
    this.turnRadius = typeData.turnRadius;
    this.id = id;
    this.setPolar();
  }

  // ─── Polar ────────────────────────────────────────────────────────────────

  get polar(): [number, number][] { return this.typeData.polar; }
  getSpeed(i = this.iP): number { return this.polar[i][SPEED]; }
  getSink(i = this.iP): number { return this.polar[i][SINK]; }
  glideAngle(): number { return this.polar[this.iP][SPEED] / -this.polar[this.iP][SINK]; }

  goFaster(): void { if (this.iP < this.polar.length - 1) { this.iP++; this.setPolar(); } }
  goSlower(): void { if (this.iP > 0) { this.iP--; this.setPolar(); } }
  setPolarIndex(i: number): void { this.iP = i; this.setPolar(); }

  /** Sets speed and v[2] from current polar point; keeps |v| = 1. */
  private setPolar(): void {
    this.speed = this.polar[this.iP][SPEED];
    this.v[2] = this.drone ? 0 : this.polar[this.iP][SINK] / this.speed;
    this.scaleVxy();
  }

  private scaleVxy(): void {
    const hLen = Math.sqrt(1 - this.v[2] ** 2);
    const curHLen = Math.sqrt(this.v[0] ** 2 + this.v[1] ** 2);
    if (curHLen === 0) return;
    const fudge = hLen / curHLen;
    this.v[0] *= fudge;
    this.v[1] *= fudge;
  }

  // ─── Takeoff / Landing ────────────────────────────────────────────────────

  takeOff(p: Vec3, dir: Vec3): void {
    this.landed = false;
    this.p = [p[0], p[1], p[2]];
    this.v[0] = dir[0]; this.v[1] = dir[1];
    this.iP = 0;
    this.setPolar();
    this.nextTurn = 0;
    this.roll = 0;
    this.timeFlying = 0;
  }

  hitTheGround(): void {
    this.speed = 0;
    this.nextTurn = 0;
    this.v[2] = 0;
    this.scaleVxy();
    this.landed = true;
  }

  // ─── Tick ─────────────────────────────────────────────────────────────────

  tick(dt: number): void {
    if (!this.landed) {
      // Apply wind and lift/sink
      this.p[0] += this.air[0] * dt;
      this.p[1] += this.air[1] * dt;
      if (!this.drone) this.p[2] += this.air[2] * dt;

      if (this.p[2] <= this.ground) this.hitTheGround();
      this.timeFlying += dt;
    }

    this.updateRoll(dt);
    super.tick(dt);
  }

  private updateRoll(dt: number): void {
    const rollRate = this.speed === 0
      ? this.rollMax
      : (this.speed / this.turnRadius) * this.rollMax;

    if (this.nextTurn !== 0) {
      this.roll += this.nextTurn * rollRate * dt;
      this.roll = Math.max(-this.rollMax, Math.min(this.rollMax, this.roll));
    } else if (this.roll !== 0) {
      const droll = rollRate * dt;
      if (Math.abs(this.roll) <= droll) this.roll = 0;
      else this.roll -= Math.sign(this.roll) * droll;
    }
  }

  /** Roll in radians — used by renderer to bank the glider mesh. */
  get currentRoll(): number { return this.roll; }

  // ─── Camera ───────────────────────────────────────────────────────────────

  getFocus(): Vec3 { return [this.p[0], this.p[1], this.p[2]]; }
  getEye(): Vec3 { return [this.p[0], this.p[1] - 3, this.p[2] + 0.3]; }

  // ─── Debug ────────────────────────────────────────────────────────────────

  makeDrone(): void { this.drone = true; }
  setGround(g: number): void { this.ground = g; }
}
