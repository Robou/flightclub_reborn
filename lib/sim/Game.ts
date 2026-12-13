import { type GliderType, TYPE_NAMES, loadGliderTypes } from '../data/gliderTypes';
import { JavaRandom } from '../math/JavaRandom';
import { CameraMan } from './CameraMan';
import type { Cloud } from './Cloud';
import { CAM, SIM_DT, TICK_SCALE } from './constants';
import { GliderManager } from './GliderManager';
import type { GameKey, HudSnapshot, PlayableGame, PolySink, RenderStyle, TailFn, WireSink } from './playable';
import { emitGroundWires, emitObjects, emitTails } from './render';
import { Task } from './Task';
import type { Trigger } from './Trigger';
import type { Vec3 } from '../math/Tools3d';

export type { GameKey, HudSnapshot } from './playable';

const T_INTERVAL = 0.2; // HUD refresh, model time
const PROMPT_LINE = 0;
const SERVER_LINE = 1;
const GLIDER_LINE = 2;
const MAX_STEPS_PER_FRAME = 40;
const CAMERA_DT = SIM_DT;
const DRAG_MIN = 20;

/**
 * The game hub: port of XCModelViewer + XCModel + the applet clock.
 * Owns the task, the gliders, the clouds and the camera, and turns key
 * presses into game actions. Pure TypeScript — rendering lives elsewhere.
 */
export class Game implements PlayableGame {
  readonly version = '3.02' as const;
  readonly style: RenderStyle = { ambient: 0.5, underLight: 0, normalSign: 1, shadowMode: 'ground' };

  /** Model time (1 unit = 1 s of play, 10 when fast-forwarding). */
  time = 0;
  /** Real time since start, seconds. */
  realTime = 0;
  paused = false;
  speedy = false;
  mode: 'DEMO' | 'USER' = 'DEMO';
  /** ID of the glider being filmed (-1 if none). */
  filmID = -1;

  readonly gliderTypes: GliderType[];
  readonly typeNames = TYPE_NAMES;
  readonly triggerRandom = new JavaRandom(0);
  readonly task: Task;
  readonly cameraMan: CameraMan;
  readonly gliderManager: GliderManager;

  readonly clouds: Cloud[] = [];
  private triggers: Trigger[] = [];

  // XCModel state
  readonly text: [string, string, string] = ['', '', ''];
  private prompting = false;
  private gliderType = 1; // hang glider, as the applet default
  private userPlay_ = false;
  private instruments = false;
  private compass = { x: 0, y: 1 };
  private varioValue = 0;
  private t_ = 0;

  // clock
  private simAcc = 0;
  private camAcc = 0;

  // mouse drag (ModelCanvas)
  private dragging = false;
  private dragX0 = 0;
  private dragY0 = 0;
  private dragDx = 0;
  private dragDy = 0;

  /** Sound hook (step 0..3), set by the UI. */
  onBeep: ((step: number) => void) | null = null;

  constructor(pilotType = 1, aiNums: [number, number, number] = [3, 3, 3]) {
    this.gliderTypes = loadGliderTypes();
    this.cameraMan = new CameraMan(this);
    this.gliderType = pilotType;

    // loadTask
    this.text[PROMPT_LINE] = 'Loading default task...';
    this.task = new Task(this);
    this.task.initNodes();
    this.gliderManager = new GliderManager(this, this.gliderTypes, pilotType);
    this.gliderManager.createAIs(...aiNums);

    this.startPlay();
  }

  // ------------------------------------------------------------------ clock

  /** Advances the game by realDt seconds (called once per animation frame). */
  update(realDt: number): void {
    const dt = Math.min(Math.max(realDt, 0), 0.25);
    this.realTime += dt;

    if (!this.paused) {
      this.simAcc += dt * (this.speedy ? 10 : 1);
      let n = 0;
      while (this.simAcc >= SIM_DT && n < MAX_STEPS_PER_FRAME) {
        this.step(SIM_DT);
        this.simAcc -= SIM_DT;
        n++;
      }
      if (n === MAX_STEPS_PER_FRAME) this.simAcc = 0;
    }

    // the camera keeps moving when paused: 'bullet time'
    this.camAcc += dt;
    while (this.camAcc >= CAMERA_DT) {
      this.dragTick();
      this.cameraMan.tick();
      this.camAcc -= CAMERA_DT;
    }
  }

  /** One tick of model time, observers in the applet's order. */
  private step(dt: number): void {
    const t = this.time;
    this.modelTick(t);
    this.gliderManager.tick(t);
    this.gliderManager.gliderUser.tick(t, dt);
    for (const g of this.gliderManager.gliderAIs) g.tick(t, dt);
    for (const tr of this.triggers.slice()) tr.tick(t);
    // clouds born during this loop are ticked too; destroyed ones are swept after
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      if (!c.destroyed) c.tick(t, dt);
    }
    this.sweepClouds();
    this.time += dt;
  }

  addCloud(c: Cloud): void {
    this.clouds.push(c);
  }

  removeCloud(c: Cloud): void {
    c.destroyed = true;
    this.cloudsDirty = true;
  }

  private cloudsDirty = false;
  private sweepClouds(): void {
    if (!this.cloudsDirty) return;
    let j = 0;
    for (let i = 0; i < this.clouds.length; i++) {
      if (!this.clouds[i].destroyed) this.clouds[j++] = this.clouds[i];
    }
    this.clouds.length = j;
    this.cloudsDirty = false;
  }

  addTrigger(t: Trigger): void {
    if (!this.triggers.includes(t)) this.triggers.push(t);
  }

  removeTrigger(t: Trigger): void {
    const i = this.triggers.indexOf(t);
    if (i >= 0) this.triggers.splice(i, 1);
  }

  beep(step: number): void {
    this.onBeep?.(step);
  }

  // ---------------------------------------------------------------- XCModel

  /**
   * First call: demo mode (the gaggle flies, the camera watches). Later calls
   * (the user pressed y): launch the user — and restart the AI race.
   */
  startPlay(): void {
    this.cameraMan.gotoTaskStart();
    if (this.userPlay_) {
      this.gliderManager.launchUser();
      this.cameraMan.setMode(CAM.USER);
      this.promptTakeOff(false);
      if (!this.instruments) {
        this.instruments = true;
        this.mode = 'USER';
      }
    }

    this.gliderManager.launchAIs();
    this.task.nodeManager.loadNodes(0, this.time);

    if (!this.userPlay_) {
      this.cameraMan.setMode(CAM.GAGGLE);
      this.promptTakeOff(true);
      this.mode = 'DEMO';
    }

    this.paused = false;
    this.speedy = false;
    this.userPlay_ = true;
    this.refreshStatus();
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.refreshStatus();
  }

  toggleFastForward(): void {
    this.speedy = !this.speedy;
    this.refreshStatus();
  }

  /** Every T_INTERVAL: instruments, status lines, prompt once landed. */
  private modelTick(t: number): void {
    if (t < this.t_ + T_INTERVAL) return;
    this.t_ = t;
    if (this.mode === 'USER') {
      const g = this.gliderManager.gliderUser;
      if (g.v[0] !== 0 || g.v[1] !== 0) this.compass = { x: g.v[0], y: g.v[1] };
      this.varioValue = g.getSink() + g.air[2];
      this.text[GLIDER_LINE] = g.getStatusMsg();
      if (g.getLanded() && !this.prompting) this.promptTakeOff(true);
    }
    this.serverStatus();
  }

  private serverStatus(): void {
    this.text[SERVER_LINE] = `Offline, ${this.cameraMan.getStatusMsg()}`;
  }

  private refreshStatus(): void {
    this.serverStatus();
    if (this.mode === 'USER') this.text[GLIDER_LINE] = this.gliderManager.gliderUser.getStatusMsg();
  }

  keyPressed(key: GameKey): void {
    switch (key) {
      case 'p':
        this.togglePause();
        break;
      case 'y':
        if (this.prompting) this.startPlay();
        break;
      case 'q':
        this.toggleFastForward();
        break;
      case '1': case '2': case '3': case '4': case '5': case '6': case '7':
        this.cameraMan.setMode(parseInt(key, 10) - 1);
        this.serverStatus();
        return;
      case 'minus':
        this.cameraMan.pullOut();
        return;
      case 'plus':
        this.cameraMan.pullIn();
        return;
      case 'left':
        if (this.prompting) this.cycleType(-1);
        break;
      case 'right':
        if (this.prompting) this.cycleType(1);
        break;
    }
    this.gliderManager.gliderUser.keyPressed(key);
  }

  keyReleased(key: GameKey): void {
    this.gliderManager.gliderUser.keyReleased(key);
  }

  /** Chooses a wing directly (touch / click on the prompt). */
  selectType(type: number): void {
    if (!this.prompting) return;
    this.gliderType = type;
    this.promptTakeOff(true);
    this.gliderManager.createUser(type);
    this.cameraMan.setMode(CAM.USER);
    this.serverStatus();
  }

  private cycleType(dir: number): void {
    const n = this.gliderTypes.length;
    this.selectType((this.gliderType + dir + n) % n);
  }

  /** Prompts the user to press y; clears the prompt once airborne. */
  private promptTakeOff(flag: boolean): void {
    if (flag) {
      const ss = this.typeNames
        .map((name, i) => (i === this.gliderType ? ` <${name}> ` : `  ${name}  `))
        .join('');
      this.text[PROMPT_LINE] = `Press <y> to take off. Use left/right arrow keys to choose your wing (${ss}).`;
    } else {
      this.text[PROMPT_LINE] = '';
    }
    this.prompting = flag;
  }

  // ------------------------------------------------------- mouse (ModelCanvas)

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
    this.dragDx = 0;
    this.dragDy = 0;
  }

  /** Dragging is a joystick: beyond DRAG_MIN pixels the camera keeps rotating. */
  private dragTick(): void {
    if (!this.dragging) return;
    const rotationStep = Math.PI / (25 * 8 * TICK_SCALE);
    const zStep = this.cameraMan.distance / (25 * 3 * TICK_SCALE);
    let dtheta = 0;
    let dz = 0;
    if (this.dragDx > DRAG_MIN) dtheta = rotationStep;
    if (this.dragDx < -DRAG_MIN) dtheta = -rotationStep;
    if (this.dragDy > DRAG_MIN) dz = -zStep;
    if (this.dragDy < -DRAG_MIN) dz = zStep;
    if (dtheta !== 0 || dz !== 0) this.cameraMan.rotate(dtheta, dz);
  }

  // -------------------------------------------------------------------- HUD

  // ------------------------------------------------------------- rendering

  cameraView(): { eye: Vec3; focus: Vec3; depthOfVision: number } {
    const c = this.cameraMan;
    return { eye: c.eye, focus: c.focus, depthOfVision: c.depthOfVision };
  }

  emitObjects(sink: PolySink): void {
    emitObjects(this, sink);
  }

  groundVersion(): number {
    return this.task.nodeManager.version;
  }

  emitGroundWires(sink: WireSink): void {
    emitGroundWires(this, sink);
  }

  emitTails(fn: TailFn): void {
    emitTails(this, fn);
  }

  hud(): HudSnapshot {
    const user = this.gliderManager.gliderUser;
    return {
      version: this.version,
      lines: [this.text[0], this.text[1], this.text[2]],
      instruments: this.instruments,
      compassX: this.compass.x,
      compassY: this.compass.y,
      vario: this.varioValue,
      varioMax: -2 * user.getSink(1),
      prompting: this.prompting,
      gliderType: this.gliderType,
      paused: this.paused,
      speedy: this.speedy,
      cameraMode: this.cameraMan.mode,
    };
  }
}
