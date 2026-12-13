import type { Vec3, LiftSource } from '../types';
import { LifeCycle } from './LifeCycle';

export const CLOUDBASE = 3;
export const MAX_SIZE = 3;
const LIFT_UNIT = 0.08;

/**
 * Port of Cloud.java.
 *
 * A thermal column rising from a trigger point. Drifts with the wind,
 * grows, matures, and decays over its lifespan.
 *
 * The thermal is a sloping column — the slope is set by the wind so
 * that the cloud top is downwind of the base.
 */
export class Cloud implements LiftSource {
  x: number;
  y: number;
  readonly h = CLOUDBASE;

  readonly size: number;
  readonly lifeSpan: number;
  readonly lifeCycle: LifeCycle;

  private liftMax: number;
  readonly thermalRadius: number;
  readonly coreRadius: number;

  // Wind drift and slope
  windX = 0;
  windY = 0;
  private slopeX = 0;
  private slopeY = 0;

  readonly id: number;
  private static nextID = 0;

  // For the renderer to know radius / size
  get radius(): number { return this.thermalRadius; }

  constructor(
    x: number,
    y: number,
    size: number,
    lifeSpan: number,
    t: number,
    windX = 0,
    windY = 0
  ) {
    this.id = Cloud.nextID++;
    this.x = x;
    this.y = y;
    this.size = size;
    this.lifeSpan = lifeSpan;
    this.lifeCycle = new LifeCycle(t, lifeSpan);
    this.liftMax = size * LIFT_UNIT;
    this.thermalRadius = size / 2;
    this.coreRadius = this.thermalRadius / 3;
    this.setWind(windX, windY);
  }

  static getLifeSpan(size: number): number {
    return LifeCycle.TIME_UNIT * size * 3;
  }

  static getLift(size: number): number {
    return size * LIFT_UNIT;
  }

  private setWind(windX: number, windY: number): void {
    this.windX = windX;
    this.windY = windY;
    const WIND_MAX = 1.0;
    this.slopeX = Math.min(windX / WIND_MAX, 1);
    this.slopeY = Math.min(windY / WIND_MAX, 1);
  }

  /** X centre of thermal column at height z (slope due to wind). */
  getX(z: number): number { return this.x - (this.h - z) * this.slopeX; }
  getY(z: number): number { return this.y - (this.h - z) * this.slopeY; }

  tick(t: number, dt: number): boolean {
    this.lifeCycle.tick(t);
    if (this.lifeCycle.isDead() || this.lifeCycle.notBorn()) return false;

    // Drift with wind
    this.x += this.windX * dt;
    this.y += this.windY * dt;
    return true;
  }

  setAge(dt: number): void {
    this.lifeCycle.t0 = this.lifeCycle.t0 - dt;
  }

  freeze(): void { this.lifeCycle.freeze(); }

  // ─── LiftSource ───────────────────────────────────────────────────────────

  getP(): Vec3 { return [this.x, this.y, this.h]; }
  getLiftMax(): number { return this.liftMax; }

  contains(p: Vec3): boolean {
    const cx = this.getX(p[2]);
    const cy = this.getY(p[2]);
    if (Math.abs(p[0] - cx) > this.thermalRadius) return false;
    if (Math.abs(p[1] - cy) > this.thermalRadius) return false;
    return true;
  }

  isActive(): boolean { return this.lifeCycle.isActive(); }
  isActiveAt(t: number): boolean { return this.lifeCycle.age + t <= this.lifeCycle.mature; }

  getLift(p: Vec3): number {
    if (p[2] >= this.h) return 0;
    const dx = this.getX(p[2]) - p[0];
    const dy = this.getY(p[2]) - p[1];
    const r = Math.sqrt(dx * dx + dy * dy);

    const liftMaxNow = this.lifeCycle.isDecaying()
      ? this.lifeCycle.liftFudge() * this.liftMax
      : this.liftMax;

    if (r >= this.thermalRadius) return 0;
    if (r > this.coreRadius) {
      return liftMaxNow * (1 - (r - this.coreRadius) / (this.thermalRadius - this.coreRadius));
    }
    return liftMaxNow;
  }

  /** For the renderer — returns 0..1 growth fraction */
  get growthFraction(): number {
    const { age, grow, mature, decay } = this.lifeCycle;
    if (this.lifeCycle.isGrowing()) return Math.sqrt(age / grow);
    if (this.lifeCycle.isMature()) return 1;
    if (this.lifeCycle.isDecaying())
      return Math.sqrt(Math.max(0, 1 - (age - mature) / (decay - mature)));
    return 0;
  }
}
