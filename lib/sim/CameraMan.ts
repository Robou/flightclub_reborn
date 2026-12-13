import { type Vec3, add, length, makeUnit, scaleBy, subtract } from '../math/Tools3d';
import { CAM, CAMERA_DESCRIPTIONS, CLOUDBASE, type CameraSubject, TICK_SCALE } from './constants';
import type { Game } from './Game';

const CUT_RAMP = 12 * TICK_SCALE; // ticks we accelerate over during a cut
const CUT_LEN = 75 * TICK_SCALE; // ticks to glide between camera subjects
const ZOOM_STEP = 0.25;

class CameraSubjectSimple implements CameraSubject {
  private eye: Vec3;
  private focus: Vec3;
  constructor(eye: ArrayLike<number>, focus: ArrayLike<number>) {
    this.eye = [eye[0], eye[1], eye[2]];
    this.focus = [focus[0], focus[1], focus[2]];
  }
  getEye(): Vec3 { return [this.eye[0], this.eye[1], this.eye[2]]; }
  getFocus(): Vec3 { return [this.focus[0], this.focus[1], this.focus[2]]; }
}

/**
 * Port of CameraMan.java + XCCameraMan.java. The camera is an eye and a
 * focus. Cuts glide smoothly (accelerate, cruise, decelerate) to the new
 * subject, then track it as it moves. The renderer reads eye/focus.
 */
export class CameraMan {
  eye: Vec3 = [1.5, 0, 0];
  focus: Vec3 = [0, 0, 0];
  depthOfVision = 100;
  mode: number = CAM.NODE;
  gliderID = -1;
  stayThere = false;

  private subject: CameraSubject | null = null;
  private cutCount = 0;
  private deye: Vec3 = [0, 0, 0];
  private dfocus: Vec3 = [0, 0, 0];
  private eyeGoto: Vec3 = [0, 0, 0];
  private focusGoto: Vec3 = [0, 0, 0];
  private track = false;

  constructor(private game: Game) {}

  get distance(): number {
    return length(subtract(this.eye, this.focus));
  }

  /** Called at a fixed rate, even when the game is paused ('bullet time'). */
  tick(): void {
    if (this.subject === null || this.stayThere) return;
    if (this.cutCount > 0) this.cutStep();
    if (this.track) this.followSubject();
  }

  /** Adds the subject's movement since the last tick to eye and focus. */
  private followSubject(): void {
    const s = this.subject!;
    const eNew = s.getEye();
    const fNew = s.getFocus();
    add(this.eye, subtract(eNew, this.eyeGoto), this.eye);
    add(this.focus, subtract(fNew, this.focusGoto), this.focus);
    this.eyeGoto = eNew;
    this.focusGoto = fNew;
  }

  /** Cuts smoothly to a new subject over CUT_LEN ticks. */
  setSubject(subject: CameraSubject | null, track: boolean): void {
    if (subject === null) return;
    this.subject = subject;
    this.track = track;
    this.cutCount = CUT_LEN;
    this.eyeGoto = subject.getEye();
    this.focusGoto = subject.getFocus();
    this.deye = scaleBy(subtract(this.eyeGoto, this.eye), 1 / (CUT_LEN - CUT_RAMP));
    this.dfocus = scaleBy(subtract(this.focusGoto, this.focus), 1 / (CUT_LEN - CUT_RAMP));
  }

  /** Moves the camera to the subject immediately. */
  setSubjectNow(subject: CameraSubject, track: boolean): void {
    this.subject = subject;
    this.track = track;
    this.cutCount = 0;
    this.eye = subject.getEye();
    this.focus = subject.getFocus();
    this.eyeGoto = subject.getEye();
    this.focusGoto = subject.getFocus();
  }

  private cutStep(): void {
    let s = 1;
    if (this.cutCount > CUT_LEN - CUT_RAMP) s = (CUT_LEN - this.cutCount) / CUT_RAMP; // accelerating
    else if (this.cutCount < CUT_RAMP) s = this.cutCount / CUT_RAMP; // decelerating
    for (let i = 0; i < 3; i++) {
      this.eye[i] += this.deye[i] * s;
      this.focus[i] += this.dfocus[i] * s;
    }
    this.cutCount--;
  }

  /** Rotates the eye about the focus by dtheta (left/right) and moves it up/down by dz. */
  rotate(dtheta: number, dz: number): void {
    if (dtheta !== 0) {
      const ray = subtract(this.eye, this.focus);
      const a = -Math.atan(dtheta);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = c * ray[0] - s * ray[1];
      const y = s * ray[0] + c * ray[1];
      this.eye[0] = this.focus[0] + x;
      this.eye[1] = this.focus[1] + y;
      this.eye[2] = this.focus[2] + ray[2] + dz;
    } else {
      this.eye[2] += dz;
    }
    if (this.eye[2] < 0) this.eye[2] = 0;
  }

  pullIn(): void { this.pull(-1); }
  pullOut(): void { this.pull(1); }

  private pull(dir: number): void {
    const distance = this.distance * (1 + dir * ZOOM_STEP);
    const ray = makeUnit(subtract(this.eye, this.focus));
    add(scaleBy(ray, distance), this.focus, this.eye);
  }

  // ------------------------------------------------------------ XCCameraMan

  /** Puts the camera over the first node, now. */
  gotoTaskStart(): void {
    const nm = this.game.task.nodeManager;
    this.depthOfVision = nm.nodeSpacing * 1.5;
    const focus = nm.nodes[0].getFocus();
    const eye: Vec3 = [focus[0], focus[1] - 1, nm.nodeSpacing];
    this.setSubjectNow(new CameraSubjectSimple(eye, focus), false);
    this.mode = CAM.PLAN;
  }

  /** Switches between the seven camera modes (keys 1..7). */
  setMode(inMode: number): void {
    const game = this.game;
    const nm = game.task.nodeManager;
    const gm = game.gliderManager;

    // leaving the task view: stop loading every node
    if (this.mode === CAM.TASK && inMode !== CAM.TASK) nm.loadAllNodes(false);

    if (inMode === CAM.USER || inMode === CAM.PILOT) {
      const x = gm.gliderUser;
      x.setCameraMode(inMode);
      this.setSubject(x, true);
      game.filmID = this.gliderID = x.myID;
    }

    if (inMode === CAM.GAGGLE) {
      const x = gm.gaggleGlider();
      if (x) {
        this.setSubject(x, true);
        game.filmID = this.gliderID = x.myID;
      }
    }

    if (inMode === CAM.PLAN) {
      const focus = nm.current().getFocus();
      const eye: Vec3 = [focus[0], focus[1] - 1, nm.nodeSpacing / 2];
      this.setSubject(new CameraSubjectSimple(eye, focus), false);
      game.filmID = -1;
    }

    if (inMode === CAM.NODE) {
      const g = gm.theGlider();
      if (!g) return;
      const focus = g.p;
      const tp = g.nextTP.prevTP!;
      const d1 = nm.nodeSpacing * 0.5;
      const d2 = -d1 / 5;
      const eye: Vec3 = [
        focus[0] + tp.dy * d1 + tp.dx * d2,
        focus[1] - tp.dx * d1 + tp.dy * d2,
        CLOUDBASE - 0.5,
      ];
      this.setSubject(new CameraSubjectSimple(eye, focus), false);
      game.filmID = -1;
    }

    if (inMode === CAM.TASK) {
      nm.loadAllNodes(true);
      this.setSubject(game.task, false);
      game.filmID = -1;
    }

    this.stayThere = inMode === CAM.STAY_THERE;
    this.mode = inMode;
  }

  getStatusMsg(): string {
    let s = `Camera: ${this.mode + 1}> ${CAMERA_DESCRIPTIONS[this.mode]}`;
    if (this.mode === CAM.USER || this.mode === CAM.GAGGLE) s += ` (pilot #${this.gliderID + 1})`;
    return s;
  }
}
