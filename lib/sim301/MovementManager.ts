import type { Vec3 } from '../math/Tools3d';
import type { Cloud } from './Sky';
import type { FlyingDot } from './FlyingDot';
import type { Game301 } from './Game301';
import type { Hill } from './Hill';
import { frames } from './constants';

export const LEFT = -1;
export const STRAIGHT = 0;
export const RIGHT = 1;

/**
 * Port of Circuit.java (v3.01): the points to fly round when ridge soaring,
 * in the hill's local coordinates.
 */
export class Circuit {
  readonly points: Vec3[] = [];
  next = 0;
  /** Climb one unit -> move one unit along the fall line (default north). */
  fallLine: Vec3 = [0, 1, 0];

  constructor(readonly hill: Hill) {}

  turnDir(): number {
    if (this.next === 0) return RIGHT;
    if (this.next === 1) return LEFT;
    return 0;
  }

  add(p: Vec3): void {
    this.points.push(p);
  }

  nextPoint(): Vec3 {
    const p = this.points[this.next];
    this.next++;
    if (this.next > this.points.length - 1) this.next = 0;
    return [p[0] + this.hill.x0, p[1] + this.hill.y0, 0];
  }
}

/** Ticks spent turning at each end of the ridge (Dan's fix in v3.02: 10 frames). */
const BEAT_TURN = frames(10);

/**
 * Port of MovementManager.java (v3.01): thermalling, ridge soaring, heading
 * for a point. nextMove() returns the turn: -1 left, 0 straight, +1 right,
 * 2 = twice as tight.
 */
export class MovementManager {
  private targetPoint: Vec3 | null = null;
  private circlePoint: Vec3 | null = null;
  cloud: Cloud | null = null;
  private circuit: Circuit | null = null;
  private circuitPoint: Vec3 | null = null;
  nextMoveUser = 0;
  joined = false;
  wiggleCount = 0;
  readonly wiggleSize = frames(5);
  private beatTurn = 0;
  private beatCount = 0;

  constructor(private game: Game301, private dot: FlyingDot) {}

  private wiggle(): number {
    this.wiggleCount--;
    const w = this.wiggleSize;
    if (this.wiggleCount > w * 3) return -2;
    if (this.wiggleCount > w * 2) return 2;
    if (this.wiggleCount > w) return 2;
    if (this.wiggleCount > 0) return -2;
    return 0;
  }

  /** Called by the flying dot each tick. */
  nextMove(): number {
    if (this.wiggleCount > 0) return this.wiggle();
    if (this.nextMoveUser !== 0) return this.nextMoveUser;
    if (this.beatCount > 0) {
      this.beatCount--;
      return this.beatTurn;
    }
    if (this.targetPoint !== null) return this.headTowards(this.targetPoint[0], this.targetPoint[1]);
    if (this.circuit !== null) return this.followCircuit();
    if (this.cloud !== null) return this.thermal();
    if (this.circlePoint !== null) return this.circleAround(this.circlePoint[0], this.circlePoint[1]);
    return 0;
  }

  setCircuit(c: Circuit): void {
    this.clearControllers();
    this.circuit = c;
    this.joined = false;
    this.circuitPoint = c.nextPoint();
  }

  setTargetPoint(t: ArrayLike<number>): void {
    this.clearControllers();
    this.targetPoint = [t[0], t[1], t[2]];
  }

  setCirclePoint(c: ArrayLike<number>): void {
    this.clearControllers();
    this.circlePoint = [c[0], c[1], c[2]];
  }

  setCloud(c: Cloud): void {
    this.clearControllers();
    this.cloud = c;
  }

  /** The user pressed (or released) a turn key. */
  setNextMove(dir: number): void {
    this.clearControllers();
    this.nextMoveUser = dir;
    this.game.cameraMan.cutSetup(this.dot, this.dot.isUser);
  }

  clearControllers(): void {
    this.circlePoint = null;
    this.targetPoint = null;
    this.cloud = null;
    this.circuit = null;
    this.joined = false;
    this.beatCount = 0;
  }

  joinedCircuit(): boolean {
    return this.circuit !== null && this.joined;
  }

  private followCircuit(): number {
    // the circuit leans downwind as we climb (fall line)
    const z = this.dot.p[2];
    const fl = this.circuit!.fallLine;
    return this.headTowards(this.circuitPoint![0] + z * fl[0], this.circuitPoint![1] + z * fl[1]);
  }

  /** Cross product of v and the target direction: turn left or right. */
  private headTowards(x: number, y: number): number {
    const dot = this.dot;
    const ux = x - dot.p[0];
    const uy = y - dot.p[1];
    const vx = dot.v[0];
    const vy = dot.v[1];
    const d = Math.hypot(ux, uy);

    if (d < dot.myTurnRadius / 4) {
      // we are there
      this.targetPoint = null;
      if (this.circuit !== null) this.reachedCircuitPoint();
      return 0;
    }

    if ((ux * vx + uy * vy) / (dot.ds * d) > 0.99) return 0;

    const cz = vx * uy - vy * ux;
    let sin = Math.abs(cz) / (dot.ds * d);
    const sin1 = dot.ds / dot.myTurnRadius;

    if (sin <= sin1 * 2) {
      // nearly on heading: fine tune to eliminate wobble
      if (cz > 0) sin *= -1;
      const r = dot.ds / sin;
      return dot.myTurnRadius / r;
    }

    if (cz > 0) return this.circuit === null ? -1 : -2;
    return this.circuit === null ? 1 : 2;
  }

  /**
   * End of a beat along the ridge: turn round. The applet set nextMoveUser
   * here, which made gliders circle for ever; Dan's v3.02 turns for 10
   * frames and then heads for the other end, as the docs describe.
   */
  private reachedCircuitPoint(): void {
    const c = this.circuit!;
    this.beatTurn = c.turnDir();
    this.beatCount = BEAT_TURN;
    this.circuitPoint = c.nextPoint();
    this.joined = true;
  }

  /** Circles (left) around (x, y). */
  private circleAround(x: number, y: number): number {
    const dot = this.dot;
    const rx = dot.p[0] - x;
    const ry = dot.p[1] - y;
    const d = Math.hypot(rx, ry);
    const tR = dot.myTurnRadius;
    if (d > tR * 3) return this.headTowards(x, y);

    const cz = rx * dot.v[1] - ry * dot.v[0];
    const dperp = Math.abs(cz) / dot.ds;
    const dt = rx * dot.v[0] + ry * dot.v[1];

    if (cz >= 0) {
      // circling the right way
      if (dt > 0) return -1;
      return dperp <= tR ? 0 : -1;
    }
    // circling the wrong way
    if (d < tR) return -1;
    return dt > 0 ? -1 : 1;
  }

  private thermal(): number {
    const z = this.dot.p[2];
    return this.circleAround(this.cloud!.getX(z), this.cloud!.getY(z));
  }

  /**
   * <space>: work the lift we are in — beat along the ridge if over a hill,
   * circle if under a cloud, otherwise wiggle the wings.
   */
  workLift(): void {
    if (this.cloud !== null || this.circuit !== null) return;
    const game = this.game;
    const hill = game.landscape.myHill(this.dot.p);
    if (hill) {
      this.setCircuit(hill.getCircuit());
      game.cameraMan.cutSetup(hill, this.dot.isUser);
      return;
    }
    const cloud = game.sky.myCloud(this.dot.p);
    if (cloud) {
      this.setCloud(cloud);
      game.cameraMan.cutSetup(cloud, this.dot.isUser);
      return;
    }
    this.wiggleCount = this.wiggleSize * 4 + 1;
  }
}
