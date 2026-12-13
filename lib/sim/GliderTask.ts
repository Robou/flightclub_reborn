import type { GliderType } from '../data/gliderTypes';
import { type Vec3, dot, subtract } from '../math/Tools3d';
import { CLOUDBASE, type RGB } from './constants';
import type { Game } from './Game';
import { Glider } from './Glider';
import type { TurnPoint } from './TurnPoint';

export const EYE_D = 2;
export const EYE_H = 0.3;
export const FOCUS_D = 1.0;

/**
 * Port of GliderTask.java: adds the next turn point to the glider state.
 * Common to the user's glider and the AI gliders.
 */
export class GliderTask extends Glider {
  nextTP: TurnPoint;
  finished = false;
  timeFinished = 0;

  constructor(game: Game, type: GliderType, id: number, tailColor?: RGB, nWires?: number, wireEvery?: number) {
    super(game, type, id, tailColor, nWires, wireEvery);
    this.nextTP = game.task.turnPointManager.turnPoints[1];
  }

  takeOff(): void {
    super.takeOff();
    this.nextTP = this.game.task.turnPointManager.turnPoints[1];
    this.finished = false;
    this.timeFinished = 0;
  }

  tick(t: number, dt: number): void {
    super.tick(t, dt);
    this.checkSector();
  }

  private checkSector(): void {
    if (this.finished) return;
    if (this.nextTP.inSector(this.p)) {
      if (this.nextTP.nextTP !== null) {
        this.nextTP = this.nextTP.nextTP;
        this.reachedTurnPoint();
      } else {
        this.finishedTask();
      }
      if (this.game.filmID === this.myID) this.game.cameraMan.setSubject(this, true);
    }
  }

  protected reachedTurnPoint(): void {}

  private finishedTask(): void {
    this.finished = true;
    this.timeFinished = this.timeFlying;
  }

  /**
   * Distance flown round the task: distance of the last turn point from the
   * start plus our progress along the leg towards the next one.
   */
  distanceFlown(): number {
    const tp = this.nextTP.prevTP!;
    const r = subtract(this.p, [tp.x, tp.y, this.p[2]]);
    return dot(r, [tp.dx, tp.dy, 0]) + tp.distanceFromStart;
  }

  /** Model units for humans: distance / 2 = km, height / 3 * 1500 = m. */
  getStatusMsg(): string {
    const times = `T1: ${Math.trunc(this.finished ? this.timeFinished : this.timeFlying)}  T2: ${Math.trunc(this.game.time)}`;
    if (this.finished) return `You have reached goal !  ${times}`;
    const d = Math.trunc(this.distanceFlown() / 2);
    if (this.landed) return `Landed ! D: ${d}km  ${times}`;
    return `D: ${d}km  H: ${Math.trunc((this.p[2] / 3) * 1500)}m  ${times}`;
  }

  /**
   * Camera from behind, along the course line; the glider sits off centre
   * so you can see whether you are high/low, left/right of track.
   */
  getFocus(): Vec3 {
    const z = this.p[2] < 0.5 ? 0.5 : 0.5 + (this.p[2] - 0.5) * 0.6;
    const tp = this.nextTP.prevTP!;
    return [this.p[0] + tp.dx * FOCUS_D, this.p[1] + tp.dy * FOCUS_D, z];
  }

  getEye(): Vec3 {
    const tp = this.nextTP.prevTP!;
    let z = this.p[2] + EYE_H;
    if (z > CLOUDBASE - 0.5) z = CLOUDBASE - 0.5;
    return [this.p[0] - tp.dx * EYE_D, this.p[1] - tp.dy * EYE_D, z];
  }
}
