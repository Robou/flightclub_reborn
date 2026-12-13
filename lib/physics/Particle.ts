import type { Vec3 } from '../types';
import { rotateAboutZ, applyMat } from '../math/Tools3d';

/**
 * Port of Particle.java.
 * A point mass travelling at `speed` in direction `v` (unit vector).
 * Turn is applied by rotating v about the Z axis each tick.
 *
 * nextTurn: -1 = left, 0 = straight, 1 = right, ±2 = tight turn
 */
export class Particle {
  p: Vec3 = [0, 0, 0];
  v: Vec3 = [0, 1, 0];
  nextTurn = 0;
  speed = 1;
  turnRadius = 1;

  // Cache for turn rotation
  private _sH = 0;
  private _vx = 0;
  private _vy = 0;
  private _angle = 0;
  private _m: ReturnType<typeof rotateAboutZ> | null = null;

  tick(dt: number): void {
    if (this.nextTurn !== 0) this.applyTurn(dt);

    const ds = this.speed * dt;
    this.p[0] += ds * this.v[0];
    this.p[1] += ds * this.v[1];
    this.p[2] += ds * this.v[2];
  }

  /** Rotates v about Z axis — direct port of Particle.makeTurn() */
  private applyTurn(dt: number): void {
    if (this.v[0] !== this._vx || this.v[1] !== this._vy) {
      this._sH = Math.sqrt(this.v[0] ** 2 + this.v[1] ** 2);
      this._vx = this.v[0];
      this._vy = this.v[1];
    }
    if (this._sH === 0) return;

    const angle = (this._sH * dt / this.turnRadius) * this.nextTurn;
    if (angle !== this._angle || !this._m) {
      this._m = rotateAboutZ(angle);
      this._angle = angle;
    }
    const rotated = applyMat(this._m, this.v);
    this.v[0] = rotated[0];
    this.v[1] = rotated[1];
    this.v[2] = rotated[2];
  }

  getHorizontalSpeed(): number {
    if (this._sH !== 0) return this._sH;
    return Math.sqrt(this.v[0] ** 2 + this.v[1] ** 2);
  }

  /** Camera helpers */
  getFocus(): Vec3 { return [this.p[0], this.p[1], this.p[2]]; }
  getEye(): Vec3 {
    return [
      this.p[0] + this.turnRadius,
      this.p[1] - this.turnRadius * 2,
      this.p[2] + this.turnRadius * 0.2,
    ];
  }
}
