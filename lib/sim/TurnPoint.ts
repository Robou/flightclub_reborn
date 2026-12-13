import { type Vec3, cross, dot, linearSum, makeUnit, subtract } from '../math/Tools3d';
import { CLOUDBASE, COLOR_ORANGE, type RGB } from './constants';
import type { NodeManager } from './NodeManager';

const SECTOR_ANGLE = Math.PI / 3;
const SECTOR_DOT = Math.cos(SECTOR_ANGLE);

/** Sector has radius and perpendicular width. */
const RADIUS = CLOUDBASE;
const D_PERP = Math.sin(SECTOR_ANGLE) * RADIUS;
const ARROW_SPACING = CLOUDBASE * 2;
const ARROW_LEN = ARROW_SPACING * 0.3;
const ARROW_HEAD = ARROW_LEN * 0.2;
const ARROWS_MAX = 100;

export type WireFn = (points: Vec3[], color: RGB, closed: boolean) => void;

/**
 * Port of TurnPoint.java. Each turn point defines a line to the next one and
 * a sector (bisecting the angle at the turn point) that gliders must enter.
 */
export class TurnPoint {
  static nextID = 0;
  readonly myID: number;
  x_ = 0; // a point inside the sector
  y_ = 0;
  nextTP: TurnPoint | null = null;
  prevTP: TurnPoint | null = null;
  distanceToNext = 0;
  distanceFromStart = 0;
  /** Unit direction to the next turn point. */
  dx = 0;
  dy = 0;
  private bisect: Vec3 = [0, 0, 0];
  private bisectPerp: Vec3 = [0, 0, 0];

  constructor(readonly x: number, readonly y: number) {
    this.myID = TurnPoint.nextID++;
  }

  setNextTP(tp: TurnPoint): void {
    this.nextTP = tp;
    this.dx = tp.x - this.x;
    this.dy = tp.y - this.y;
    this.distanceToNext = Math.sqrt(this.dx * this.dx + this.dy * this.dy);
    this.dx /= this.distanceToNext;
    this.dy /= this.distanceToNext;
  }

  setPrevTP(tp: TurnPoint): void {
    this.prevTP = tp;
    this.bisect[0] = tp.dx - this.dx;
    this.bisect[1] = tp.dy - this.dy;
    this.bisect[2] = 0;
    makeUnit(this.bisect);
    cross([0, 0, 1], this.bisect, this.bisectPerp);
    this.x_ = this.x + this.bisect[0];
    this.y_ = this.y + this.bisect[1];
  }

  getPointOnLine(d: number, p: Vec3): void {
    p[0] = this.x + d * this.dx;
    p[1] = this.y + d * this.dy;
  }

  /** True if p is in the sector (for the finish, past the finish line). */
  inSector(p: ArrayLike<number>): boolean {
    const r = subtract(p, [this.x, this.y, p[2]]);
    makeUnit(r);
    if (this.nextTP !== null) return dot(r, this.bisect) >= SECTOR_DOT;
    return dot(r, this.bisect) >= 0;
  }

  /** Emits the ground markings that fall within loaded nodes. */
  render(nm: NodeManager, wire: WireFn): void {
    if (this.prevTP === null) {
      this.renderStart(nm, wire);
      this.renderArrows(nm, wire);
    } else if (this.nextTP !== null) {
      this.renderSector(nm, wire);
      this.renderArrows(nm, wire);
    } else {
      this.renderFinish(nm, wire);
    }
  }

  private renderSector(nm: NodeManager, wire: WireFn): void {
    if (!nm.contains(this.x, this.y)) return;
    const ps: Vec3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    linearSum(RADIUS, this.bisect, -D_PERP, this.bisectPerp, ps[1]);
    linearSum(RADIUS, this.bisect, D_PERP, this.bisectPerp, ps[2]);
    for (const p of ps) {
      p[0] += this.x;
      p[1] += this.y;
      p[2] = 0;
    }
    wire(ps, COLOR_ORANGE, true);
  }

  /** A line of arrows pointing to the next turn point. */
  private renderArrows(nm: NodeManager, wire: WireFn): void {
    const { dx, dy } = this;
    const a: Vec3 = [this.x, this.y, 0];
    const b: Vec3 = [a[0] + ARROW_LEN * dx, a[1] + ARROW_LEN * dy, 0];
    const c: Vec3 = [a[0] + (ARROW_LEN - ARROW_HEAD) * dx, a[1] + (ARROW_LEN - ARROW_HEAD) * dy, 0];
    const d: Vec3 = [c[0], c[1], 0];
    c[0] += dy * ARROW_HEAD;
    c[1] += -dx * ARROW_HEAD;
    d[0] += -dy * ARROW_HEAD;
    d[1] += dx * ARROW_HEAD;

    const sx = dx * ARROW_SPACING;
    const sy = dy * ARROW_SPACING;
    let n = 0;
    for (let dist = 0; dist < this.distanceToNext; dist += ARROW_SPACING) {
      if (nm.contains(a[0], a[1])) {
        wire([[a[0], a[1], 0], [b[0], b[1], 0]], COLOR_ORANGE, false);
        wire([[c[0], c[1], 0], [b[0], b[1], 0], [d[0], d[1], 0]], COLOR_ORANGE, false);
        if (++n > ARROWS_MAX) break;
      }
      for (const q of [a, b, c, d]) {
        q[0] += sx;
        q[1] += sy;
      }
    }
  }

  private renderStart(nm: NodeManager, wire: WireFn): void {
    if (!nm.contains(this.x, this.y)) return;
    wire(
      [
        [this.x - D_PERP * this.dy, this.y + D_PERP * this.dx, 0],
        [this.x + D_PERP * this.dy, this.y - D_PERP * this.dx, 0],
      ],
      COLOR_ORANGE,
      true
    );
  }

  private renderFinish(nm: NodeManager, wire: WireFn): void {
    if (!nm.contains(this.x, this.y) || !this.prevTP) return;
    const { dx, dy } = this.prevTP;
    wire(
      [
        [this.x - D_PERP * dy, this.y + D_PERP * dx, 0],
        [this.x + D_PERP * dy, this.y - D_PERP * dx, 0],
      ],
      COLOR_ORANGE,
      true
    );
  }
}

/** Port of TurnPointManager.java: a doubly linked list of turn points. */
export class TurnPointManager {
  readonly turnPoints: TurnPoint[];

  constructor(xs: number[], ys: number[]) {
    this.turnPoints = xs.map((x, i) => new TurnPoint(x, ys[i]));
    const tps = this.turnPoints;
    for (let i = 0; i < tps.length - 1; i++) tps[i].setNextTP(tps[i + 1]);
    for (let i = 1; i < tps.length; i++) tps[i].setPrevTP(tps[i - 1]);
    let d = 0;
    for (const tp of tps) {
      tp.distanceFromStart = d;
      d += tp.distanceToNext;
    }
  }

  getTotalDistance(): number {
    let total = 0;
    for (let i = 0; i < this.turnPoints.length - 1; i++) total += this.turnPoints[i].distanceToNext;
    return total;
  }

  boundingBox(a: Vec3, b: Vec3): void {
    const tps = this.turnPoints;
    a[0] = b[0] = tps[0].x;
    a[1] = b[1] = tps[0].y;
    a[2] = b[2] = 0;
    for (const tp of tps) {
      if (tp.x < a[0]) a[0] = tp.x;
      if (tp.y < a[1]) a[1] = tp.y;
      if (tp.x > b[0]) b[0] = tp.x;
      if (tp.y > b[1]) b[1] = tp.y;
    }
  }

  render(nm: NodeManager, wire: WireFn): void {
    for (const tp of this.turnPoints) tp.render(nm, wire);
  }
}
