import { type Vec3, cross, dot, length } from '../math/Tools3d';
import { SIM_DT } from './constants';
import type { Cloud } from './Cloud';
import type { Particle } from './Particle';

export const LEFT = -1;
export const STRAIGHT = 0;
export const RIGHT = 1;

/**
 * Port of Circuit.java: a list of points to fly round (used for roads; the
 * original also used it for ridge soaring).
 */
export class Circuit {
  next = 0;
  fallLine: Vec3;
  closed: boolean;
  avoidHill: boolean;

  constructor(readonly points: Vec3[]) {
    this.fallLine = [0, 0, 0];
    this.closed = false;
    this.avoidHill = false;
  }

  turnDir(): number {
    if (this.next === 0) return RIGHT * 2;
    if (this.next === 1) return LEFT * 2;
    return 0;
  }

  /** Returns a copy of the next point, or null at the end of an open circuit. */
  nextPoint(): Vec3 | null {
    if (this.next > this.points.length - 1) return null;
    const p = this.points[this.next];
    this.next++;
    if (this.closed && this.next > this.points.length - 1) this.next = 0;
    return [p[0], p[1], 0];
  }
}

/**
 * Port of MovementManager.java: steers a particle — head for a point,
 * thermal under a cloud, follow a circuit. nextMove() returns the turn
 * (-1 left, 0 straight, +1 right; 2 = twice as tight).
 */
export class MovementManager {
  private targetPoint: Vec3 | null = null;
  grounded = false;
  readonly air: Vec3;
  private circlePoint: Vec3 | null = null;
  cloud: Cloud | null = null;
  private circuit: Circuit | null = null;
  private circuitPoint: Vec3 | null = null;
  private avoidHillCount = 0;
  nextMoveUser = 0;
  joinedCircuit = false;
  finishedCircuit = false;
  user = false;
  wiggleCount = 0;
  wiggleSize = 5;

  /**
   * @param frameDt the clock's tick length, used to judge whether we are
   *                already heading almost the right way.
   */
  constructor(private particle: Particle, windX: number, windY: number, private frameDt = SIM_DT) {
    this.air = [windX, windY, 0];
  }

  private wiggle(): number {
    this.wiggleCount--;
    const w = this.wiggleSize;
    if (this.wiggleCount > w * 3) return -2;
    if (this.wiggleCount > w * 2) return 2;
    if (this.wiggleCount > w * 1) return 2;
    if (this.wiggleCount > 0) return -2;
    return 0;
  }

  /** Called by the particle each tick. */
  nextMove(): number {
    if (this.wiggleCount > 0) return this.wiggle();
    if (this.user) return this.nextMoveUser;
    if (this.avoidHillCount > 0) {
      this.avoidHillCount--;
      return this.nextMoveUser;
    }
    if (this.targetPoint !== null) return this.headTowards(this.targetPoint[0], this.targetPoint[1]);
    if (this.circuit !== null) return this.followCircuit();
    if (this.cloud !== null) return this.thermal();
    if (this.circlePoint !== null) return this.circleAround(this.circlePoint[0], this.circlePoint[1]);
    return 0;
  }

  setCircuit(circuit: Circuit): void {
    this.clearControllers();
    this.circuit = circuit;
    this.joinedCircuit = false;
    this.finishedCircuit = false;
    this.circuitPoint = circuit.nextPoint();
    this.grounded = true;
  }

  setTargetPoint(t: ArrayLike<number>, grounded: boolean): void {
    this.clearControllers();
    this.targetPoint = [t[0], t[1], t[2]];
    this.grounded = grounded;
  }

  setCirclePoint(c: ArrayLike<number>): void {
    this.clearControllers();
    this.circlePoint = [c[0], c[1], c[2]];
    this.grounded = true;
  }

  setCloud(c: Cloud): void {
    this.clearControllers();
    this.cloud = c;
    this.grounded = false;
  }

  clearControllers(): void {
    this.circlePoint = null;
    this.targetPoint = null;
    this.cloud = null;
    this.circuit = null;
    this.joinedCircuit = false;
    this.user = false;
  }

  private followCircuit(): number {
    const cp = this.circuitPoint!;
    const c = this.circuit!;
    const x = cp[0] + this.particle.p[2] * c.fallLine[0];
    const y = cp[1] + this.particle.p[2] * c.fallLine[1];
    return this.headTowards(x, y);
  }

  /** Uses the cross product to decide whether to turn left or right. */
  private headTowards(x: number, y: number): number {
    const particle = this.particle;
    const ds = particle.getHorizontalSpeed();
    const r = particle.turnRadius;
    const p = particle.p;
    let u: Vec3;
    if (!this.grounded) {
      u = [x - p[0], y - p[1], 0]; // ignore wind
    } else {
      // offset the target by the wind drift during the glide
      const t = length([x - p[0], y - p[1], 0]) / ds;
      u = [x - this.air[0] * t - p[0], y - this.air[1] * t - p[1], 0];
    }
    const v: Vec3 = [particle.v[0], particle.v[1], 0];
    const d = length(u);

    if (d < r / 4) {
      // we are there
      this.targetPoint = null;
      if (this.circuit !== null) this.reachedCircuitPoint();
      return 0;
    }

    if (dot(u, v) / (ds * d) > 0.99) return 0;

    const c = cross(v, u);
    let sin = length(c) / (ds * d);
    const sin1 = (ds * this.frameDt) / r; // amount turned in dt at the characteristic turn radius

    if (sin <= sin1 * 2 && sin >= -sin1 * 2) {
      // nearly on heading: fine tune to eliminate wobble
      if (c[2] > 0) sin *= -1;
      const rr = ds / sin;
      return r / rr;
    }

    // twice as tight when following a circuit
    if (c[2] > 0) return this.circuit === null ? -1 : -2;
    return this.circuit === null ? 1 : 2;
  }

  private reachedCircuitPoint(): void {
    const circuit = this.circuit!;
    if (circuit.avoidHill) {
      this.nextMoveUser = circuit.turnDir();
      this.avoidHillCount = 10;
    }
    this.joinedCircuit = true;
    this.circuitPoint = circuit.nextPoint();
    if (this.circuitPoint === null) {
      this.circuit = null;
      this.finishedCircuit = true;
    }
  }

  /** Circles (left) around (x, y) using the cross product of r and v. */
  private circleAround(x: number, y: number): number {
    const particle = this.particle;
    const r: Vec3 = [particle.p[0] - x, particle.p[1] - y, 0];
    const d = length(r);
    const tR = particle.turnRadius;
    const ds = particle.getHorizontalSpeed();

    if (d > tR * 3) return this.headTowards(x, y);

    const c = cross(r, particle.v);
    const dperp = length(c) / ds;
    const dt = dot(r, particle.v);

    if (c[2] >= 0) {
      // circling the right way
      if (dt > 0) return -1;
      return dperp <= tR ? 0 : -1;
    }
    // circling the wrong way
    if (d < tR) return -1;
    return dt > 0 ? -1 : 1;
  }

  private thermal(): number {
    const cloud = this.cloud!;
    const z = this.particle.p[2];
    return this.circleAround(cloud.getX(z), cloud.getY(z));
  }

  workingLift(): boolean {
    return this.cloud !== null || this.circuit !== null;
  }
}
