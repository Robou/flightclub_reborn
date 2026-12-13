import { type Vec3, add, subtract } from '../math/Tools3d';
import { CLOUDBASE, type CameraSubject } from './constants';
import type { Game } from './Game';
import { NodeManager } from './NodeManager';
import { RoadManager } from './RoadManager';
import { Trigger } from './Trigger';
import { TurnPointManager } from './TurnPoint';

/** For the default course: size of a hexagon of thermal triggers. */
const HEXAGON = CLOUDBASE * 7;

/**
 * Port of Task.java — the default task of the original game: a triangle of
 * ~48 km (start, two turn points, finish back at the start), a light
 * north-easterly drift, a hexagonal grid of thermal triggers and two roads.
 */
export class Task implements CameraSubject {
  readonly taskID = 'default';
  readonly turnPointManager: TurnPointManager;
  readonly roadManager: RoadManager;
  readonly triggers: Trigger[] = [];
  readonly wind_x: number;
  readonly wind_y: number;
  nodeManager!: NodeManager;

  constructor(private game: Game) {
    const x = CLOUDBASE * 10;
    this.turnPointManager = new TurnPointManager([x, x, 2 * x, x], [x, 2 * x, 1.5 * x, x]);

    this.wind_x = 0.1;
    this.wind_y = 0.1;

    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) this.flatLand(i * HEXAGON, j * HEXAGON);
    }

    const r1: Vec3[] = [[0, 0, 0], [0.8 * x, x, 0], [x, 2 * x, 0], [2 * x, 4 * x, 0]];
    const r2: Vec3[] = [[0, x, 0], [x, 1.4 * x, 0], [2 * x, 1.2 * x, 0], [3 * x, 2 * x, 0], [4 * x, 2 * x, 0]];
    this.roadManager = new RoadManager([r1, r2]);
  }

  /** Must be called once the task is reachable through game.task. */
  initNodes(): void {
    this.nodeManager = new NodeManager(this.game, this);
  }

  getTotalDistance(): number {
    return this.turnPointManager.getTotalDistance();
  }

  /** Mid point of the bounding box. */
  getFocus(): Vec3 {
    const a: Vec3 = [0, 0, 0];
    const b: Vec3 = [0, 0, 0];
    this.turnPointManager.boundingBox(a, b);
    const p = add(a, b);
    p[0] /= 2;
    p[1] /= 2;
    return p;
  }

  getEye(): Vec3 {
    const a: Vec3 = [0, 0, 0];
    const b: Vec3 = [0, 0, 0];
    this.turnPointManager.boundingBox(a, b);
    const p = subtract(b, a);
    if (p[0] > p[1]) a[2] = p[0] * 0.7;
    else a[2] = p[1] * 1.4;
    a[0] += p[0] * 0.5;
    a[1] += p[1] * 0.4;
    return a;
  }

  /** A hexagon of six thermal triggers. */
  private flatLand(x0: number, y0: number): void {
    const y1 = y0 + HEXAGON;
    const x1 = x0 + HEXAGON;
    const dh = HEXAGON / 6;
    const g = this.game;
    this.triggers.push(new Trigger(g, x0 + HEXAGON / 2, y0 + dh));
    this.triggers.push(new Trigger(g, x0 + HEXAGON / 2, y1 - dh));
    this.triggers.push(new Trigger(g, x0 + dh, y0 + 2 * dh));
    this.triggers.push(new Trigger(g, x0 + dh, y1 - 2 * dh));
    this.triggers.push(new Trigger(g, x1 - dh, y0 + 2 * dh));
    this.triggers.push(new Trigger(g, x1 - dh, y1 - 2 * dh));
  }
}
