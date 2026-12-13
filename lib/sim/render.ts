import type { Vec3 } from '../math/Tools3d';
import { circleXY } from '../math/Tools3d';
import { COLOR_DEFAULT, COLOR_NODE, type RGB, SHADOW_COLOR } from './constants';
import type { Game } from './Game';
import type { Frame } from './Glider';

/**
 * Turns the game state into the primitives the original Obj3d engine drew:
 * flat polygons, ground shadows and wires. Kept free of three.js so the
 * renderer (components/game) only has to light and upload them.
 */
export interface PolySink {
  /** A flat polygon (world coords). */
  polygon(points: Vec3[], color: RGB, doubleSided: boolean): void;
  /** A shadow on the ground (single sided, facing up). */
  shadow(points: Vec3[], color: RGB): void;
}

export interface WireSink {
  /** A polyline (closed: back to its first point). */
  wire(points: Vec3[], color: RGB, closed: boolean): void;
}

const frame: Frame = { i: [0, 0, 0], j: [0, 0, 0], k: [0, 0, 0] };

/** Gliders, clouds and their shadows. */
export function emitObjects(game: Game, sink: PolySink): void {
  for (const g of game.gliderManager.all()) {
    if (g.destroyed) continue;
    g.frame(frame);
    const { i, j, k } = frame;
    const p = g.p;
    for (const poly of g.type.polygons) {
      const pts = poly.points.map(
        (q) =>
          [
            q[0] * i[0] + q[1] * j[0] + q[2] * k[0] + p[0],
            q[0] * i[1] + q[1] * j[1] + q[2] * k[1] + p[1],
            q[0] * i[2] + q[1] * j[2] + q[2] * k[2] + p[2],
          ] as Vec3
      );
      sink.polygon(pts, poly.color, poly.doubleSided);
      if (poly.shadow) {
        // reverse order so the shadow faces up
        sink.shadow(pts.map((q) => [q[0], q[1], 0] as Vec3).reverse(), SHADOW_COLOR);
      }
    }
  }

  for (const c of game.clouds) {
    if (c.destroyed) continue;
    const v: Vec3[] = [];
    for (let n = 0; n < 8; n++) v.push(c.vertex(n, [0, 0, 0]));
    // front, back, left, right
    sink.polygon([v[0], v[4], v[7], v[3]], c.color, false);
    sink.polygon([v[2], v[6], v[5], v[1]], c.color, false);
    sink.polygon([v[7], v[6], v[2], v[3]], c.color, false);
    sink.polygon([v[5], v[4], v[0], v[1]], c.color, false);
    // top: bent polygon made of two triangles (convex)
    if (c.topSplitA) {
      sink.polygon([v[4], v[5], v[6]], c.color, false);
      sink.polygon([v[6], v[7], v[4]], c.color, false);
    } else {
      sink.polygon([v[4], v[5], v[7]], c.color, false);
      sink.polygon([v[6], v[7], v[5]], c.color, false);
    }
    // bottom: lighter (the cloud lets light through from above), with a shadow
    const bottom = [v[0], v[3], v[2], v[1]];
    sink.polygon(bottom, c.colorBase, false);
    sink.shadow(bottom.map((q) => [q[0], q[1], 0] as Vec3).reverse(), SHADOW_COLOR);
  }
}

/** Static ground markings: node circles, triggers, roads, turn points. Only over loaded nodes. */
export function emitGroundWires(game: Game, sink: WireSink): void {
  const nm = game.task.nodeManager;
  const wire = (pts: Vec3[], color: RGB, closed: boolean) => sink.wire(pts, color, closed);

  for (const node of nm.loadedNodes()) {
    sink.wire(circleXY(16, node.radius, [node.x, node.y, 0]), COLOR_NODE, true);
  }
  for (const tr of game.task.triggers) {
    if (tr.awake) sink.wire(circleXY(7, tr.thermalStrength * 0.5, [tr.x, tr.y, 0]), COLOR_DEFAULT, true);
  }
  game.task.roadManager.render(nm, wire);
  game.task.turnPointManager.render(nm, wire);
}

/** Calls fn for every tail wire segment (a, b are world coords). */
export function emitTails(game: Game, fn: (pts: Float64Array, a: number, b: number, color: RGB) => void): void {
  for (const g of game.gliderManager.all()) {
    const tail = g.tail;
    if (!tail || g.destroyed) continue;
    tail.forEachWire((a, b) => fn(tail.pts, a, b, tail.color));
  }
}
