import { type Vec3, dot, makeUnit, subtract } from '../math/Tools3d';
import { CLOUDBASE, type CameraSubject } from './constants';
import type { Cloud } from './Cloud';
import type { Game } from './Game';
import type { GliderAI } from './GliderAI';
import type { TurnPoint } from './TurnPoint';
import type { Trigger } from './Trigger';

export const SLEEPING = 0;
export const AWAKE = 1;

/**
 * Port of Node.java. The task is covered by N nodes (cf. mobile phone
 * cells). Only the nodes near 'the' glider are awake: their triggers make
 * clouds and their ground features are drawn.
 */
export class Node implements CameraSubject {
  readonly triggers: Trigger[] = [];
  readonly liftSources: Cloud[] = [];
  mode = SLEEPING;
  readonly radiusSqd: number;
  turnPoint!: TurnPoint; // used by getEye: look along the task

  constructor(
    private game: Game,
    readonly x: number,
    readonly y: number,
    readonly radius: number,
    readonly myID: number
  ) {
    this.radiusSqd = radius * radius;
  }

  addTrigger(t: Trigger): void {
    this.triggers.push(t);
  }

  sleep(): void {
    if (this.mode === SLEEPING) return;
    const t = this.game.time;
    for (const tr of this.triggers) tr.sleep(t);
    this.mode = SLEEPING;
  }

  /** Wakes the node. Triggers are woken even if we were awake: an overlapping node may have sent one to sleep. */
  wakeUp(t: number): void {
    for (const tr of this.triggers) tr.wakeUp(t);
    this.mode = AWAKE;
  }

  contains(x: number, y: number): boolean {
    const dx = this.x - x;
    const dy = this.y - y;
    return dx * dx + dy * dy <= this.radiusSqd;
  }

  distanceSqd(x: number, y: number): number {
    const dx = this.x - x;
    const dy = this.y - y;
    return dx * dx + dy * dy;
  }

  getFocus(): Vec3 {
    return [this.x, this.y, CLOUDBASE * 0.5];
  }

  getEye(): Vec3 {
    const FUDGE = 0.3;
    return [
      this.x + this.turnPoint.dy * this.radius * FUDGE,
      this.y - this.turnPoint.dx * this.radius * FUDGE,
      CLOUDBASE,
    ];
  }

  /**
   * Returns the strongest lift source that is within glide, roughly on
   * track (inside the glider's search sector) and still active by the
   * time we get there.
   */
  search(glider: GliderAI): Cloud | null {
    const p = glider.p;
    const r: Vec3 = [0, 0, 0];
    const cosSector = Math.cos(glider.searchSector);
    const onTrack = glider.onTrack();
    const glideAngle = glider.glideAngle();
    const speed = glider.getSpeed();
    let found: Cloud | null = null;
    let liftMax = 0;

    for (const ls of this.liftSources) {
      if (!ls.isActive()) continue; // ignore dying clouds
      subtract(ls.getP(), p, r);
      r[2] = 0; // horizontal plane
      const d = Math.sqrt(r[0] * r[0] + r[1] * r[1]);
      if (d > p[2] * glideAngle) continue; // out of glide
      makeUnit(r);
      if (dot(r, onTrack) < cosSector) continue;
      if (!ls.isActiveAt(d / speed)) continue; // dead by the time we get there
      const lift = ls.getLiftMax();
      if (lift > liftMax) {
        found = ls;
        liftMax = lift;
      }
    }
    return found;
  }

  myLiftSource(p: ArrayLike<number>): Cloud | null {
    for (const ls of this.liftSources) {
      if (ls.contains(p)) return ls;
    }
    return null;
  }

  add(ls: Cloud): void {
    this.liftSources.push(ls);
  }

  remove(ls: Cloud): void {
    const i = this.liftSources.indexOf(ls);
    if (i >= 0) this.liftSources.splice(i, 1);
  }
}
