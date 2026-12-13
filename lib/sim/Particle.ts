import { type Mat3, type Vec3, applyTo, rotateAboutZ } from '../math/Tools3d';
import type { CameraSubject } from './constants';
import type { Tail } from './Tail';

/**
 * Port of Particle.java: a point travelling in the direction of the unit
 * vector v at a given speed. Turning rotates v about the z axis.
 *
 * nextTurn: < 0 turn left, > 0 turn right; 2 means half the turn radius.
 */
export class Particle implements CameraSubject {
  p: Vec3 = [0, 0, 0];
  v: Vec3 = [0, 1, 0];
  nextTurn = 0;
  speed = 1;
  turnRadius = 1;
  tail: Tail | null = null;

  // state for makeTurn()
  private sH = 0;
  private _vx = 0;
  private _vy = 0;
  private m: Mat3 | null = null;
  private _angle = 0;

  constructor(p?: ArrayLike<number>, v?: ArrayLike<number>) {
    if (p) this.p = [p[0], p[1], p[2]];
    if (v) this.v = [v[0], v[1], v[2]];
  }

  /** Updates position and tail. The only change to v is a rotation about z. */
  tick(t: number, dt: number): void {
    if (this.nextTurn !== 0) this.makeTurn(dt);

    const ds = this.speed * dt;
    this.p[0] += ds * this.v[0];
    this.p[1] += ds * this.v[1];
    this.p[2] += ds * this.v[2];

    if (this.tail) this.tail.tick(dt);
  }

  setTurn(dir: number): void {
    this.nextTurn = dir;
  }

  private makeTurn(dt: number): void {
    const v = this.v;
    if (v[0] !== this._vx || v[1] !== this._vy) {
      this.sH = Math.sqrt(v[0] * v[0] + v[1] * v[1]);
      this._vx = v[0];
      this._vy = v[1];
    }
    if (this.sH === 0) return;

    const angle = ((this.sH * dt) / this.turnRadius) * this.nextTurn;
    if (angle !== this._angle || !this.m) {
      this.m = rotateAboutZ(angle);
      this._angle = angle;
    }
    applyTo(this.m, v, v);
  }

  /** Horizontal component of the unit vector v (cached, as in the original). */
  getHorizontalSpeed(): number {
    if (this.sH === 0) this.sH = Math.sqrt(this.v[0] * this.v[0] + this.v[1] * this.v[1]);
    return this.sH;
  }

  getFocus(): Vec3 {
    return [this.p[0], this.p[1], this.p[2]];
  }

  getEye(): Vec3 {
    return [this.p[0] + this.turnRadius, this.p[1] - this.turnRadius * 2, this.p[2] + this.turnRadius * 0.2];
  }
}
