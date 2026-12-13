import type { GliderType } from '../data/gliderTypes';
import type { Vec3 } from '../math/Tools3d';
import { CAM, COLOR_ORANGE, MAX_SIZE } from './constants';
import { Cloud } from './Cloud';
import type { Game, GameKey } from './Game';
import type { Glider } from './Glider';
import { EYE_D, GliderTask } from './GliderTask';
import { NUM_WIRES, WIRE_EVERY } from './Tail';

const BEEP_T = 0.2;
const NUM_BEEPS = 4;

/** Port of Variometer.java: beeps when going up, higher pitch for stronger lift. */
export class Variometer {
  private steps: number[];
  private t_ = 0;

  constructor(private game: Game, private glider: Glider) {
    const liftMax = Cloud.getLift(MAX_SIZE);
    this.steps = Array.from({ length: NUM_BEEPS }, (_, i) => (i * liftMax) / NUM_BEEPS);
  }

  /** Paced on real time so fast-forward does not turn the beeps into a buzz. */
  tick(): void {
    const t = this.game.realTime;
    if (t > this.t_ + BEEP_T) {
      this.t_ = t;
      const lift = this.glider.getSink() + this.glider.air[2];
      if (lift > 0) this.game.beep(this.whichStep(lift));
    }
  }

  private whichStep(lift: number): number {
    let step = -1;
    for (let i = 0; i < NUM_BEEPS; i++) if (lift >= this.steps[i]) step = i;
    return step;
  }
}

const EYE_DD = 0.1;

/**
 * Port of GliderUser.java: the glider flown by the player, with an orange
 * tail twice as long as the others.
 *
 * Paraglider-style control: hold an arrow to turn, release to fly straight.
 */
export class GliderUser extends GliderTask {
  readonly vario: Variometer;
  cameraMode: number = CAM.USER;

  constructor(game: Game, type: GliderType, id: number) {
    super(game, type, id, COLOR_ORANGE, NUM_WIRES * 2, WIRE_EVERY);
    this.vario = new Variometer(game, this);
  }

  tick(t: number, dt: number): void {
    super.tick(t, dt);
    if (!this.landed) this.vario.tick();
  }

  keyPressed(key: GameKey): void {
    if (this.landed) return;
    switch (key) {
      case 'left':
      case 'right':
        this.nextTurn = key === 'left' ? -1 : 1;
        if (this.game.cameraMan.mode === CAM.USER) this.game.cameraMan.setSubject(this, true);
        break;
      case 'space':
        this.setPolar(0); // slowest
        this.nextTurn = -1; // circle left
        break;
      case 'up':
        this.nextTurn = 0;
        this.goFaster();
        break;
      case 'down':
        this.nextTurn = 0;
        this.goSlower();
        break;
    }
  }

  keyReleased(key: GameKey): void {
    if (key === 'left' || key === 'right') this.nextTurn = 0;
  }

  setCameraMode(mode: number): void {
    this.cameraMode = mode;
  }

  getFocus(): Vec3 {
    if (this.cameraMode === CAM.USER) return super.getFocus();
    const { p, v } = this;
    return [p[0] + v[0] * EYE_D, p[1] + v[1] * EYE_D, p[2] + v[2] * EYE_D];
  }

  getEye(): Vec3 {
    if (this.cameraMode === CAM.USER) return super.getEye();
    const { p, v } = this;
    return [p[0] + v[0] * EYE_DD, p[1] + v[1] * EYE_DD, p[2] + v[2] * EYE_DD];
  }
}
