import type { Vec3 } from '../math/Tools3d';
import { makeUnit, subtract } from '../math/Tools3d';
import { COLOR_ROAD } from './constants';
import { Circuit, MovementManager } from './MovementManager';
import type { NodeManager } from './NodeManager';
import { Particle } from './Particle';
import type { WireFn } from './TurnPoint';

const ROAD_TURN_RADIUS = 10;
const ROAD_SPEED = 1;
/** The applet clock started at 25 Hz when the roads were built. */
const ROAD_FRAME_DT = 1 / 25;
const MAX_STEPS = 20000;

/**
 * Port of Road (RoadManager.java). We send a particle along the circuit and
 * record the 'snail' of points it travels through; joining them gives a
 * curvy road.
 */
export class Road {
  readonly ps: Vec3[] = [];

  constructor(circuit: Vec3[]) {
    const builder = new Particle([circuit[0][0], circuit[0][1], circuit[0][2]]);
    builder.speed = ROAD_SPEED;
    builder.turnRadius = ROAD_TURN_RADIUS;
    // roads are built before the task exists: no wind
    const mm = new MovementManager(builder, 0, 0, ROAD_FRAME_DT);
    mm.setCircuit(new Circuit(circuit));
    builder.v = makeUnit(subtract(circuit[1], circuit[0]));

    let steps = 0;
    while (!mm.finishedCircuit && steps++ < MAX_STEPS) {
      builder.nextTurn = mm.nextMove();
      builder.tick(0, 1);
      this.ps.push([builder.p[0], builder.p[1], builder.p[2]]);
    }
  }

  /** Emits the segments that start within a loaded node. */
  render(nm: NodeManager, wire: WireFn): void {
    for (let i = 0; i < this.ps.length - 1; i++) {
      if (nm.contains(this.ps[i][0], this.ps[i][1])) wire([this.ps[i], this.ps[i + 1]], COLOR_ROAD, false);
    }
  }
}

export class RoadManager {
  readonly roads: Road[];
  constructor(pss: Vec3[][]) {
    this.roads = pss.map((ps) => new Road(ps));
  }
  render(nm: NodeManager, wire: WireFn): void {
    for (const r of this.roads) r.render(nm, wire);
  }
}
