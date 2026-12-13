import { CLOUDBASE, type CameraSubject } from './constants';
import { Cloud } from './Cloud';
import type { Game } from './Game';
import type { Vec3 } from '../math/Tools3d';

const SLEEPING = 0;
const AWAKE = 1;
const STRENGTH_MIN = 0.1;

/**
 * Port of Trigger.java: a thermal trigger on the ground. Every cycle it
 * releases a bubble of warm air that becomes a cloud. Deterministic: the
 * phase comes from the shared java.util.Random(0) so the sky is the same
 * every game.
 */
export class Trigger implements CameraSubject {
  static nextID = 0;
  readonly myID: number;
  readonly x: number;
  readonly y: number;
  readonly thermalStrength: number;
  readonly cycleLength: number;
  /** Life span of a cloud as a fraction of the cycle length (0..1). */
  readonly duration: number;
  readonly phase: number;
  private t_ = 0; // when the next cloud is due
  mode = SLEEPING;
  private sleepT = -1;

  /** Creates a 'default' trigger: gaussian area with mean 4 and sd 2. */
  constructor(private game: Game, x: number, y: number) {
    const random = game.triggerRandom;
    this.x = x;
    this.y = y;
    let a = 4.0 + random.nextGaussian() * 2.0;
    if (a < 0.5) a = 0.5;
    this.thermalStrength = Math.sqrt(a);
    this.cycleLength = Cloud.getLifeSpan(this.thermalStrength) * 1.0;
    this.duration = 1.0;
    this.phase = random.nextFloat() * this.cycleLength;
    this.myID = Trigger.nextID++;
  }

  get awake(): boolean {
    return this.mode === AWAKE;
  }

  /** Creates the clouds that bubbled up before we woke (and have yet to evaporate). */
  private existingClouds(t: number): void {
    let t__ = this.t_ - this.cycleLength;
    const cloudLifeSpan = Cloud.getLifeSpan(this.thermalStrength);
    while (t - t__ < cloudLifeSpan) {
      this.makeCloudAgo(t - t__);
      t__ -= this.cycleLength;
    }
  }

  tick(t: number): void {
    if (t >= this.t_) {
      this.makeCloud();
      this.t_ += this.cycleLength;
    }
  }

  private makeCloud(): void {
    if (this.thermalStrength >= STRENGTH_MIN) {
      new Cloud(this.game, this.x, this.y, this.thermalStrength, this.duration * this.cycleLength);
    }
  }

  /** Makes a cloud that bubbled up dt before now (it has drifted downwind). */
  private makeCloudAgo(dt: number): void {
    if (this.thermalStrength >= STRENGTH_MIN) {
      const task = this.game.task;
      const cloud = new Cloud(
        this.game,
        this.x + dt * task.wind_x,
        this.y + dt * task.wind_y,
        this.thermalStrength,
        this.duration * this.cycleLength
      );
      cloud.setAge(dt);
    }
  }

  sleep(t: number): void {
    if (this.mode === SLEEPING) return;
    this.game.removeTrigger(this);
    this.mode = SLEEPING;
    this.sleepT = t;
  }

  /**
   * Wakes up. If the wake up comes straight after a sleep (overlapping
   * nodes) we do not need to recreate the existing clouds.
   */
  wakeUp(t: number): void {
    if (this.mode === AWAKE) return;
    this.game.addTrigger(this);
    if (t !== this.sleepT) {
      this.initNextCycle(t);
      this.existingClouds(t);
    }
    this.mode = AWAKE;
  }

  private initNextCycle(t: number): void {
    this.t_ = this.phase;
    if (t > this.phase) {
      const n = Math.floor((t - this.phase) / this.cycleLength);
      this.t_ += (n + 1) * this.cycleLength;
    }
  }

  getFocus(): Vec3 {
    return [this.x, this.y, CLOUDBASE / 2];
  }

  getEye(): Vec3 {
    return [this.x + CLOUDBASE * 2, this.y, CLOUDBASE / 2];
  }
}
