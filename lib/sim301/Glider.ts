import type { Vec3 } from '../math/Tools3d';
import type { CameraSubject, RGB } from '../sim/constants';
import type { GameKey } from '../sim/playable';
import { CUT_LEN, WATCH_1 } from './CameraMan';
import {

  LIGHT_GRAY,
  PINK,
  POLAR,
  SINK_RATE,
  SPEED,
  TILE_WIDTH,
  TURN_RADIUS,
  YELLOW,
  frames,
} from './constants';
import { FlyingDot, Tail } from './FlyingDot';
import type { Game301 } from './Game301';
import { LEFT, RIGHT, STRAIGHT } from './MovementManager';
import { Sky } from './Sky';

export interface BodyPolygon {
  points: Vec3[];
  shadow: boolean;
}

/**
 * GliderShape2.java: a hang glider — two swept wing panels, each drawn as a
 * top and an underside surface (the undersides cast shadows).
 */
function gliderShape(): BodyPolygon[] {
  const y = 0.2; // chord
  const z = y * 0.3; // nose a bit up
  const a = 0.15; // anhedral
  const s = 0.4; // sweep
  const H = 0.2; // scale
  const poly = (pts: number[][], shadow: boolean): BodyPolygon => ({
    points: pts.map(([px, py, pz]) => [px * H, py * H, pz * H] as Vec3),
    shadow,
  });
  return [
    poly([[0, y, z], [1, y - s, z + a], [1, -s, a], [0, 0, 0]], false),
    poly([[0, y, z], [0, 0, 0], [-1, -s, a], [-1, y - s, z + a]], false),
    poly([[0, y, z], [-1, y - s, z + a], [-1, -s, a], [0, 0, 0]], true),
    poly([[0, y, z], [0, 0, 0], [1, -s, a], [1, y - s, z + a]], true),
  ];
}
export const GLIDER_SHAPE = gliderShape();
export const BODY_HEIGHT = 0.2;
const GLIDER_COLOR: RGB = [170, 170, 180];

export type GliderKind = 'gaggle' | 'rigid' | 'user';

/**
 * Port of Glider.java (v3.01): a hang glider that sniffs out lift — the
 * next hill downwind, else the next cloud, else glide on and look again.
 */
export class Glider extends FlyingDot {
  landed = true;
  tryLater = 0;
  /** Hack: the user's glider is in demo mode until it takes off. */
  demoMode = true;
  time = 0;
  reachedGoal = false;
  polarIndex = 0;
  readonly color: RGB;

  // delayed camera cuts
  private cutPending = false;
  private cutWhen = 0;
  private cutSubject: CameraSubject | null = null;
  private cutCount = 0;
  triggerLoading = false;

  constructor(game: Game301, kind: GliderKind) {
    // a couple of faster pink machines (rigid wings)
    const rigid = kind === 'rigid';
    super(game, SPEED * (rigid ? 1.5 : 1), TURN_RADIUS * (rigid ? 1.2 : 1), kind === 'user');
    this.color = kind === 'user' ? YELLOW : rigid ? PINK : GLIDER_COLOR;
    this.init([0, 0, 0]);
    this.gotoNextLiftSource();
  }

  protected createTail(): Tail {
    return new Tail(40, LIGHT_GRAY);
  }

  /** Fly downwind to the next lift source: a hill if there is one, otherwise a cloud. */
  gotoNextLiftSource(): void {
    const game = this.game;
    const p = this.p;
    const hill = game.landscape.nextHill([p[0], p[1] + 2, p[2]]);
    let cloud = game.sky.nextCloud([p[0], p[1] + 2, p[2]]);
    if (!this.demoMode) return;

    this.cutPending = false;
    if (hill) {
      this.moveManager.setCircuit(hill.getCircuit());
      this.cutPending = true;
      this.cutWhen = this.whenArrive(hill.x0, hill.y0) - CUT_LEN * 2;
      this.cutSubject = hill;
      this.cutCount = 0;
      return;
    }

    if (!cloud) {
      // backtrack upwind
      cloud = game.sky.prevCloud([p[0], p[1] - 2, p[2]]);
      if (!cloud) {
        // try again later, fly downwind for now
        this.moveManager.setTargetPoint([p[0], p[1] + 8, p[2]]);
        this.tryLater = frames(25);
        return;
      }
    }

    this.moveManager.setCloud(cloud);
    this.cutPending = true;
    this.cutWhen = this.whenArrive(cloud.p[0], cloud.p[1]) - CUT_LEN * 2;
    this.cutSubject = cloud;
    this.cutCount = 0;
  }

  /** The glider's sink rate plus any ridge or thermal lift. */
  protected sink(): void {
    const game = this.game;
    let lift = POLAR[this.polarIndex][1] * SINK_RATE;

    const hill = game.landscape.myHill(this.p);
    if (hill) {
      lift += hill.getLift(this.p);
      if (this.p[2] >= hill.maxH + 0.1 && this.demoMode && this.moveManager.joinedCircuit()) {
        // climbed to the top of the ridge: move on
        this.moveManager.clearControllers();
        this.gotoNextLiftSource();
      }
    }

    const cloud = game.sky.myCloud(this.p);
    if (cloud) {
      if (this.p[2] < Sky.getCloudBase() - BODY_HEIGHT) {
        lift += cloud.getLift(this.p);
      } else {
        // stick to the base of the cloud and f*** off downwind
        lift = 0;
        if (this.demoMode) {
          this.moveManager.clearControllers();
          this.gotoNextLiftSource();
        }
      }
    }

    this.v[2] = lift * game.tpt;

    // not going underground
    if (this.p[2] <= 0 && this.v[2] < 0) {
      this.v[2] = 0;
      if (!this.landed) this.land();
    }

    if (this.tryLater > 0) {
      this.tryLater--;
      if (this.tryLater === 0) this.gotoNextLiftSource();
    }

    const mc = this.moveManager.cloud;
    if (mc && mc.decaying) {
      this.moveManager.clearControllers();
      if (this.isUser) game.cameraMan.cutSetup(this, this.isUser);
      else this.gotoNextLiftSource();
    }
  }

  land(): void {
    this.roll = 0;
    this.tail?.reset(this.p);
    this.landed = true;
  }

  tick(): void {
    const game = this.game;
    if (this.isUser && this.demoMode) return;
    const km = Math.trunc(this.p[1] / 2);
    const mins = Math.trunc(Math.trunc(this.time) / 2);
    if (this.isUser && !this.landed) {
      game.textMessage = `D: ${km}km  T: ${mins}mins  H: ${Math.trunc((this.p[2] / 2) * 1500)}m `;
    }
    if (this.landed && this.isUser) {
      game.textMessage = `You have landed - you flew ${km}km. Press <y> to fly again.`;
    }
    if (this.landed) return;
    if (this.reachedGoal && this.isUser) {
      game.textMessage = `Well done ! You have reached goal. You flew ${km}km in ${mins} mins. Press <y> to fly again.`;
    }
    if (this.reachedGoal) return;

    super.tick();
    this.time += game.tpt;

    // delayed cut, so the camera does not get ahead of the glider
    if (this.cutPending) {
      this.cutCount++;
      if (this.cutCount >= this.cutWhen) this.cutNow();
    }

    if (this.triggerLoading) game.landscape.loadTilesAround(this.p);
    if (!this.reachedGoal) this.reachedGoal = game.landscape.reachedGoal(this.p);
  }

  /** Ticks till we get there (stationary target, no wind). */
  private whenArrive(x: number, y: number): number {
    const d = Math.hypot(this.p[0] - x, this.p[1] - y);
    return Math.trunc(d / this.ds);
  }

  private cutNow(): void {
    if (this.cutSubject) this.game.cameraMan.cutSetup(this.cutSubject, this.isUser);
    this.cutPending = false;
    this.cutCount = 0;
    this.cutSubject = null;
  }

  getFocus(): Vec3 {
    const z = this.p[2] < 0.5 ? 0.5 : 0.5 + (this.p[2] - 0.5) / 2;
    return [this.p[0], this.p[1] + 1, z];
  }

  getEye(): Vec3 {
    return [this.p[0] + 0.2, this.p[1] - 2, this.p[2] + 0.3];
  }

  takeOff(inP: Vec3): void {
    this.setPolarIndex(0);
    this.v = [0, this.ds, 0];
    this.p = [inP[0], inP[1], inP[2]];
    this.landed = false;
    this.reachedGoal = false;
    this.tail?.reset(this.p);
    this.demoMode = true;
    this.gotoNextLiftSource();
    if (this.isUser) {
      this.game.cameraMan.setMode(WATCH_1);
      this.time = 0;
      this.demoMode = false;
    }
  }

  /** A point on the polar: speed and sink rate. */
  setPolarIndex(i: number): void {
    this.polarIndex = i;
    this.setSpeed(POLAR[i][0] * SPEED);
  }
}

const FRAMES_PER_BEEP = 5;
const NUM_BEEPS = 4;

/** Port of Variometer.java (v3.01): a beep every 5 frames when going up. */
class Variometer {
  private steps: number[];
  private t_ = 0;

  constructor(private game: Game301, private glider: Glider) {
    const liftMax = -2 * SINK_RATE; // twice the sink rate, under big clouds
    this.steps = Array.from({ length: NUM_BEEPS }, (_, i) => (i * liftMax) / NUM_BEEPS);
  }

  tick(): void {
    const t = this.game.realTime;
    if (t >= this.t_ + FRAMES_PER_BEEP / 25) {
      this.t_ = t;
      const lift = this.glider.v[2] / this.game.tpt;
      if (lift > 0) {
        let step = -1;
        for (let i = 0; i < NUM_BEEPS; i++) if (lift >= this.steps[i]) step = i;
        this.game.beep(step);
      }
    }
  }
}

/**
 * Port of GliderUser.java (v3.01): <z>/<x> turn (hold), <space> work the
 * lift (beat the ridge or circle in a thermal), <a> normal/fast glide.
 */
export class GliderUser extends Glider {
  private readonly vario: Variometer;

  constructor(game: Game301) {
    super(game, 'user');
    this.vario = new Variometer(game, this);
  }

  protected createTail(): Tail {
    return new Tail(60, [120, 120, 120]);
  }

  /** Keep within the tiles: head back to the track. */
  private checkBounds(): void {
    const p = this.p;
    if (p[0] > TILE_WIDTH / 2 || p[0] < -TILE_WIDTH / 2) this.moveManager.setTargetPoint([0, p[1], 0]);
    if (p[1] < -TILE_WIDTH / 2) this.moveManager.setTargetPoint([p[0], 0, 0]);
  }

  tick(): void {
    super.tick();
    this.checkBounds();
    this.vario.tick();
  }

  keyPressed(key: GameKey): void {
    switch (key) {
      case 'left':
      case 'right':
        this.tryLater = 0;
        this.demoMode = false;
        this.moveManager.setNextMove(key === 'left' ? LEFT : RIGHT);
        break;
      case 'space':
        this.setPolarIndex(0); // slow down, if I was fast
        this.moveManager.workLift();
        break;
      case 'a':
        this.setPolarIndex(this.polarIndex === 0 ? 1 : 0);
        break;
      case 'up':
        this.setPolarIndex(1);
        break;
      case 'down':
        this.setPolarIndex(0);
        break;
    }
  }

  keyReleased(key: GameKey): void {
    if (key === 'left' || key === 'right') this.moveManager.setNextMove(STRAIGHT);
  }
}

const JET_SPEED = 5;
const JET_ALTITUDE = 6;
export const JET_TURN_RADIUS = 16;
const JET_RANGE = 40;

/** Port of JetTrail.java (v3.01): a jet high up that buzzes the gaggle, leaving a long trail. */
export class JetTrail extends FlyingDot {
  buzzThis: FlyingDot | null = null;

  constructor(game: Game301, x: number, y: number) {
    super(game, JET_SPEED, JET_TURN_RADIUS);
    this.init([x, y, JET_ALTITUDE]);
    this.v[1] = JET_SPEED;
  }

  /** Fly along -x instead of +y. */
  makeFlyX(): void {
    this.v[0] = -JET_SPEED;
    this.v[1] = 0;
  }

  protected createTail(): Tail {
    return new Tail(80, [200, 200, 200], 1, 3);
  }

  private checkBounds(): void {
    const b = this.buzzThis;
    if (!b) return;
    const t: Vec3 = [b.p[0], b.p[1] + JET_TURN_RADIUS, 0];
    if (this.p[0] > b.p[0] + JET_RANGE || this.p[0] < b.p[0] - JET_RANGE) this.moveManager.setTargetPoint(t);
    if (this.p[1] > b.p[1] + JET_RANGE || this.p[1] < b.p[1] - JET_RANGE) this.moveManager.setTargetPoint(t);
  }

  tick(): void {
    super.tick();
    this.checkBounds();
  }
}


