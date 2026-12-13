import type { GliderType } from '../data/gliderTypes';
import { type Vec3, length, makeUnit, subtract } from '../math/Tools3d';
import { CLOUDBASE, type CameraSubject } from './constants';
import type { Cloud } from './Cloud';
import type { Game } from './Game';
import { GliderTask } from './GliderTask';
import { MovementManager } from './MovementManager';

const T_LATER = 1.0; // if a search for lift fails, try again after this much time
const T_THINK = 1.0; // don't think too hard

/**
 * Port of GliderAI.java: sniffs out lift roughly on track, climbs to base,
 * then glides on along the course in search of the next thermal.
 */
export class GliderAI extends GliderTask {
  readonly moveManager: MovementManager;
  /** Search in a sector this far either side of being on track. */
  readonly searchSector = Math.PI / 4;
  private tryLater = false;
  private finalGlide = false;
  private t_ = 0; // time of the last search for lift

  // delayed camera cuts
  private cutPending = false;
  private cutWhen = 0;
  private cutSubject: CameraSubject | null = null;

  constructor(game: Game, type: GliderType, id: number) {
    super(game, type, id);
    this.moveManager = new MovementManager(this, game.task.wind_x, game.task.wind_y);
  }

  takeOff(): void {
    super.takeOff();
    this.finalGlide = false;
    this.tryLater = false;
    this.cutPending = false;
    this.makeDecision(this.game.time);
  }

  private searchNodes(): Cloud | null {
    for (const node of this.game.task.nodeManager.loadedNodes()) {
      const ls = node.search(this);
      if (ls) return ls;
    }
    return null;
  }

  /** Searches the loaded nodes for the next lift source. */
  makeDecision(t: number): void {
    const cloud = this.searchNodes();
    this.t_ = t;
    if (cloud === null) {
      // glide towards the next turn point
      this.moveManager.setTargetPoint([this.nextTP.x_, this.nextTP.y_, 0], true);
      this.tryLater = true;
      return;
    }
    this.moveManager.setCloud(cloud);
    this.scheduleCut(t, cloud);
  }

  /** Is there a stronger climb within reach? */
  private reviewDecision(t: number): void {
    const cloud = this.searchNodes();
    this.t_ = t;
    if (cloud === null) return; // stick to the last decision
    const current = this.moveManager.cloud;
    if (current === null || cloud.getLiftMax() > current.getLiftMax()) {
      this.moveManager.setCloud(cloud);
      this.scheduleCut(t, cloud);
    }
  }

  /** When filmed, cut to the cloud shortly before we arrive under it. */
  private scheduleCut(t: number, cloud: Cloud): void {
    if (this.game.filmID === this.myID) {
      this.cutPending = true;
      this.cutWhen = t + this.whenArrive(cloud.x, cloud.y) - 2;
      this.cutSubject = cloud;
    }
  }

  tick(t: number, dt: number): void {
    if (!this.landed) {
      this.nextTurn = this.moveManager.nextMove();
      this.tickAI(t);
    }
    super.tick(t, dt);
  }

  private tickAI(t: number): void {
    if (this.cutPending && t >= this.cutWhen) this.cutNow();

    if (this.finalGlide) return;

    // final glide
    if (this.nextTP.nextTP === null && this.withinGlide(this.nextTP.x, this.nextTP.y)) {
      this.moveManager.setTargetPoint([this.nextTP.x_, this.nextTP.y_, 0], true);
      this.finalGlide = true;
    }

    // thermalling under a decaying cloud?
    const cloud = this.moveManager.cloud;
    if (cloud !== null && cloud.lifeCycle.isDecaying()) {
      if (this.game.filmID === this.myID) this.game.cameraMan.setSubject(this, true);
      this.makeDecision(t);
      return;
    }

    // at base?
    if (this.getZmax() >= CLOUDBASE && t > this.t_ + T_LATER) {
      if (this.game.filmID === this.myID) this.game.cameraMan.setSubject(this, true);
      this.makeDecision(t);
      return;
    }

    // gliding and waiting?
    if (this.tryLater) {
      if (t > this.t_ + T_LATER) {
        this.tryLater = false;
        this.makeDecision(t);
      }
      return;
    }

    // review the last decision every so often
    if (t > this.t_ + T_THINK) this.reviewDecision(t);
  }

  protected reachedTurnPoint(): void {
    this.makeDecision(this.game.time);
  }

  /** True if (x, y) is within glide, allowing for the wind. */
  private withinGlide(x: number, y: number): boolean {
    const u = this.onTrack();
    const s = this.getSpeed();
    u[0] = u[0] * s + this.air[0];
    u[1] = u[1] * s + this.air[1];
    const s_ = Math.sqrt(u[0] * u[0] + u[1] * u[1]);
    const glideAngle = s_ / -this.getSink();
    const d = length(subtract([x, y, this.p[2]], this.p));
    return d <= this.p[2] * glideAngle;
  }

  /** Unit vector towards (x_, y_) in the next sector, approximately corrected for drift. */
  onTrack(): Vec3 {
    const tp = this.nextTP;
    const r = subtract([tp.x_, tp.y_, this.p[2]], this.p);
    const t = length(r) / this.getSpeed();
    const drift = [this.air[0] * t, this.air[1] * t];
    subtract([tp.x_ - drift[0], tp.y_ - drift[1], this.p[2]], this.p, r);
    return makeUnit(r);
  }

  /** Time to reach a cloud (the wind drifts both of us equally). */
  whenArrive(x: number, y: number): number {
    const dx = this.p[0] - x;
    const dy = this.p[1] - y;
    return Math.sqrt(dx * dx + dy * dy) / this.getSpeed();
  }

  private cutNow(): void {
    if (this.game.filmID === this.myID && this.cutSubject) this.game.cameraMan.setSubject(this.cutSubject, true);
    this.cutPending = false;
    this.cutSubject = null;
  }
}
