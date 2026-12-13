import type { Vec3 } from '../math/Tools3d';
import type {
  GameKey,
  HudSnapshot,
  PlayableGame,
  PolySink,
  RenderStyle,
  TailFn,
  WireSink,
} from '../sim/playable';
import { CameraMan, DEPTH_OF_VISION, WATCH_1, WATCH_2, WATCH_PLAN, WATCH_TILE } from './CameraMan';
import {
  FRAME,
  SHADOW,
  SINK_RATE,
  SIM_DT,
  TILE_WIDTH,
  TIME_PER_FRAME_FAST,
  TIME_PER_FRAME_NORMAL,
  WHITE,
} from './constants';
import type { FlyingDot } from './FlyingDot';
import { GLIDER_SHAPE, Glider, GliderUser, JET_TURN_RADIUS, JetTrail } from './Glider';
import { Landscape } from './Landscape';
import { type Cloud, Sky } from './Sky';

export interface Ticker {
  dead: boolean;
  tick(): void;
}

const MAX_STEPS_PER_FRAME = 15;
const DRAG_MIN = 20;

/**
 * Flight Club v3.01 — port of XCGame + ModelViewer + Clock. Ten hang
 * gliders (two pink rigids) race 100 km north; two jets buzz them. Press
 * <y> to join in.
 */
export class Game301 implements PlayableGame {
  readonly version = '3.01' as const;
  readonly style: RenderStyle = { ambient: 0.3, underLight: 0.3, normalSign: -1, shadowMode: 'terrain' };
  readonly typeNames = ['hang-glider'] as const;
  onBeep: ((step: number) => void) | null = null;

  /** Model minutes per original frame (0.02, or 0.1 when speedy). */
  timePerFrame = TIME_PER_FRAME_NORMAL;
  fastForward = true;
  paused = false;
  realTime = 0;
  mode: 'DEMO' | 'USER' = 'DEMO';
  textMessage = '';
  instruments = false;

  readonly cameraMan: CameraMan;
  readonly sky: Sky;
  readonly landscape: Landscape;
  readonly clouds: Cloud[] = [];
  readonly gliderUser: GliderUser;
  readonly gaggle: Glider[] = [];
  readonly jet1: JetTrail;
  readonly jet2: JetTrail;

  private observers: Ticker[] = [];
  private acc = 0;
  private dragging = false;
  private dragX0 = 0;
  private dragY0 = 0;
  private dragDx = 0;
  private dragDy = 0;

  /** Model time per tick (60 Hz). */
  get tpt(): number {
    return this.timePerFrame * FRAME;
  }

  constructor() {
    Sky.reset();
    this.cameraMan = new CameraMan(this);
    this.sky = new Sky();
    this.landscape = new Landscape(this);
    this.landscape.start();

    this.gliderUser = new GliderUser(this);
    this.gliderUser.land();
    this.cameraMan.subject1 = this.gliderUser;

    this.jet1 = new JetTrail(this, -JET_TURN_RADIUS, -JET_TURN_RADIUS);
    this.jet2 = new JetTrail(this, 0, JET_TURN_RADIUS);
    this.jet2.makeFlyX();

    for (let i = 0; i < 10; i++) {
      const glider = new Glider(this, i !== 3 && i !== 7 ? 'gaggle' : 'rigid');
      this.gaggle.push(glider);
      if (i === 5) {
        this.cameraMan.subject2 = glider;
        glider.triggerLoading = true;
        this.jet1.buzzThis = glider;
        this.jet2.buzzThis = glider;
      }
    }

    this.cameraMan.setEye(TILE_WIDTH / 2, -TILE_WIDTH / 4, 6);
    this.cameraMan.setFocus(0, 0, 0);

    this.launchGaggle();
    this.cameraMan.setMode(WATCH_2);
    this.textMessage = 'Demo mode';
    this.mode = 'DEMO';
    this.toggleFastForward();
  }

  // ------------------------------------------------------------------ clock

  addObserver(o: Ticker): void {
    this.observers.push(o);
  }

  removeObserver(o: Ticker): void {
    o.dead = true;
    const i = this.observers.indexOf(o);
    if (i >= 0) this.observers.splice(i, 1);
  }

  update(realDt: number): void {
    const dt = Math.min(Math.max(realDt, 0), 0.25);
    this.realTime += dt;
    this.acc += dt;
    let n = 0;
    while (this.acc >= SIM_DT && n < MAX_STEPS_PER_FRAME) {
      this.tick();
      this.acc -= SIM_DT;
      n++;
    }
    if (n === MAX_STEPS_PER_FRAME) this.acc = 0;
  }

  /** One tick: the viewer (camera, mouse) always; the model unless paused. */
  private tick(): void {
    this.dragTick();
    this.cameraMan.tick();
    if (this.paused) return;
    for (const o of this.observers.slice()) if (!o.dead) o.tick();
  }

  beep(step: number): void {
    this.onBeep?.(step);
  }

  // ----------------------------------------------------------------- XCGame

  private launchGaggle(): void {
    this.gaggle.forEach((g, i) => g.takeOff([4 - i, 4 - i, 1.5]));
  }

  private launchUser(): void {
    this.gliderUser.takeOff([4 - 4 - 1, 4 - 6, 1.8]);
  }

  togglePause(): void {
    this.paused = !this.paused;
  }

  /** How much model time passes each second: 0.5 or 2.5 minutes. */
  toggleFastForward(): void {
    this.fastForward = !this.fastForward;
    this.timePerFrame = this.fastForward ? TIME_PER_FRAME_FAST : TIME_PER_FRAME_NORMAL;
  }

  /** <y>: (re)start the race with the user. */
  startPlay(): void {
    this.mode = 'USER';
    this.landscape.removeAll();
    this.gliderUser.triggerLoading = true;
    this.gaggle[5].triggerLoading = false;

    this.launchUser();
    this.launchGaggle();

    this.cameraMan.setEye(TILE_WIDTH / 2, -TILE_WIDTH / 4, 6);
    this.cameraMan.setFocus(0, 0, 0);
    this.cameraMan.setMode(WATCH_1);
    this.instruments = true;

    this.jet1.buzzThis = this.gliderUser;
    this.jet2.buzzThis = this.gliderUser;

    if (this.paused) this.togglePause();
    if (this.fastForward) this.toggleFastForward();
  }

  keyPressed(key: GameKey): void {
    switch (key) {
      case 'p':
        this.togglePause();
        return;
      case 'y':
        this.startPlay();
        return;
      case 'q':
        this.toggleFastForward();
        return;
      case '1':
        this.cameraMan.setMode(WATCH_1);
        return;
      case '2':
        this.cameraMan.setMode(WATCH_2);
        return;
      case '3':
        this.cameraMan.setMode(WATCH_PLAN);
        return;
      case '4':
        this.cameraMan.setMode(WATCH_TILE);
        return;
    }
    this.gliderUser.keyPressed(key);
  }

  keyReleased(key: GameKey): void {
    this.gliderUser.keyReleased(key);
  }

  /** One wing only in 2002. */
  selectType(): void {}

  // ------------------------------------------------------------ ModelCanvas

  pointerDown(x: number, y: number): void {
    this.dragging = true;
    this.dragX0 = x;
    this.dragY0 = y;
    this.dragDx = 0;
    this.dragDy = 0;
  }

  pointerMove(x: number, y: number): void {
    if (!this.dragging) return;
    this.dragDx = x - this.dragX0;
    this.dragDy = y - this.dragY0;
  }

  pointerUp(): void {
    this.dragging = false;
  }

  /** Dragging works like a joystick: 4 seconds to turn 90 degrees. */
  private dragTick(): void {
    if (!this.dragging) return;
    const unitStep = (Math.PI / (25 * 8)) * FRAME;
    let dtheta = 0;
    if (this.dragDx > DRAG_MIN) dtheta = -unitStep;
    if (this.dragDx < -DRAG_MIN) dtheta = unitStep;
    if (dtheta !== 0 || Math.abs(this.dragDy) > DRAG_MIN) this.cameraMan.rotateEyeAboutFocus(-dtheta, -this.dragDy);
  }

  // -------------------------------------------------------------------- HUD

  hud(): HudSnapshot {
    const u = this.gliderUser;
    const tpt = this.tpt;
    return {
      version: this.version,
      lines: [this.textMessage + (this.paused ? ' [ paused ]' : ''), '', ''],
      instruments: this.instruments,
      compassX: u.v[0],
      compassY: u.v[1],
      vario: tpt > 0 ? u.v[2] / tpt : 0,
      varioMax: -2 * SINK_RATE,
      prompting: this.mode === 'DEMO',
      gliderType: 0,
      paused: this.paused,
      speedy: this.fastForward,
      cameraMode: this.cameraMan.mode,
    };
  }

  // -------------------------------------------------------------- rendering

  cameraView(): { eye: Vec3; focus: Vec3; depthOfVision: number } {
    return { eye: this.cameraMan.eye, focus: this.cameraMan.focus, depthOfVision: DEPTH_OF_VISION };
  }

  emitObjects(sink: PolySink): void {
    for (const hill of this.landscape.loadedHills()) {
      for (const tri of hill.triangles) sink.polygon(tri, WHITE, false);
    }

    const land = this.landscape;
    for (const g of [this.gliderUser, ...this.gaggle]) {
      const { axisX: i, axisY: j, axisZ: k, p } = g as FlyingDot;
      for (const poly of GLIDER_SHAPE) {
        const pts = poly.points.map(
          (q) =>
            [
              q[0] * i[0] + q[1] * j[0] + q[2] * k[0] + p[0],
              q[0] * i[1] + q[1] * j[1] + q[2] * k[1] + p[1],
              q[0] * i[2] + q[1] * j[2] + q[2] * k[2] + p[2],
            ] as Vec3
        );
        sink.polygon(pts, g.color, false);
        if (poly.shadow) sink.shadow(this.drape(pts, land), SHADOW);
      }
    }

    for (const c of this.clouds) {
      const k = c.corners;
      sink.polygon([k[1], k[0], k[3], k[2]], c.color, false); // front
      sink.polygon([k[4], k[5], k[6], k[7]], c.color, false); // back
      const bottom = [k[0], k[4], k[7], k[3]];
      sink.polygon(bottom, c.color, false);
      sink.shadow(this.drape(bottom, land), SHADOW);
      // top: convex tile
      const h1 = k[1][2] + k[6][2];
      const h2 = k[2][2] + k[5][2];
      if (h1 > h2) {
        sink.polygon([k[1], k[2], k[6]], c.color, false);
        sink.polygon([k[6], k[5], k[1]], c.color, false);
      } else {
        sink.polygon([k[1], k[2], k[5]], c.color, false);
        sink.polygon([k[6], k[5], k[2]], c.color, false);
      }
      sink.polygon([k[0], k[1], k[5], k[4]], c.color, false); // right
      sink.polygon([k[2], k[3], k[7], k[6]], c.color, false); // left
    }
  }

  /** Object3dWithShadow: the caster, reversed, dropped onto the landscape. */
  private drape(pts: Vec3[], land: Landscape): Vec3[] {
    return pts.map((q) => [q[0], q[1], land.getHeight(q[0], q[1])] as Vec3).reverse();
  }

  groundVersion(): number {
    return this.landscape.version;
  }

  emitGroundWires(sink: WireSink): void {
    for (const w of this.landscape.groundWires) sink.wire(w.points, w.color, false);
  }

  emitTails(fn: TailFn): void {
    for (const dot of [this.gliderUser, ...this.gaggle, this.jet1, this.jet2] as FlyingDot[]) {
      const tail = dot.tail;
      if (!tail) continue;
      const flat = new Float64Array(tail.length * 3);
      tail.pts.forEach((q, n) => flat.set(q, n * 3));
      for (const [a, b] of tail.wires) fn(flat, a, b, tail.color);
    }
  }
}
