import { type Vec3, length } from '../math/Tools3d';
import type { CameraSubject } from '../sim/constants';
import { FRAME, TILE_WIDTH, frames } from './constants';
import type { Game301 } from './Game301';

export const WATCH_1 = 0; // my glider
export const WATCH_2 = 1; // the gaggle
export const WATCH_PLAN = 2; // view from 5000 m above
export const WATCH_TILE = 3; // view from 8 km away to the south east

export const CUT_RAMP = frames(12); // steps we accelerate over
export const CUT_LEN = frames(75); // steps to glide between POVs
const PLAN_H = 20;
const PLAN_Y_OFFSET = 4;
export const DEPTH_OF_VISION = TILE_WIDTH * 2.5;

/**
 * Port of CameraMan.java (v3.01). Two subjects — the user's glider and
 * 'the' gaggle glider — plus a plan view and a tile view. Cuts glide
 * smoothly; gliders ask for cuts as they go from lift to lift.
 */
export class CameraMan {
  eye: Vec3 = [3, 0, 0];
  focus: Vec3 = [0, 0, 0];
  subject: CameraSubject | null = null;
  subject1: CameraSubject | null = null;
  subject2: CameraSubject | null = null;
  mode = WATCH_1;
  private cutCount = 0;
  private cut2Count = 0;
  private deye: Vec3 = [0, 0, 0];
  private dfocus: Vec3 = [0, 0, 0];
  private eyeGoto: Vec3 = [0, 0, 0];
  private focusGoto: Vec3 = [0, 0, 0];

  constructor(private game: Game301) {}

  setMode(inMode: number): void {
    if (inMode === WATCH_1 && this.subject1) {
      this.mode = inMode;
      this.cutCount = 0;
      this.cutSetup(this.subject1, true);
      return;
    }
    if (inMode === WATCH_2 && this.subject2) {
      this.mode = inMode;
      this.cutCount = 0;
      this.cut2Count = 0;
      this.cutSetup(this.subject2, false);
      return;
    }
    if (inMode === WATCH_PLAN) {
      const user = this.game.mode === 'USER';
      const s = this.subject1 && user ? this.subject1 : this.subject2;
      if (s) {
        this.focus = s.getFocus();
        this.focus[0] = 0;
        this.focus[1] += PLAN_Y_OFFSET;
        this.eye = [TILE_WIDTH / 2, this.focus[1], PLAN_H];
        this.subject = s;
      } else {
        this.focus = [0, TILE_WIDTH, 0];
        this.eye = [10, TILE_WIDTH, PLAN_H];
        this.subject = null;
      }
      this.mode = inMode;
      this.cutCount = 0;
    }
    if (inMode === WATCH_TILE) {
      this.mode = inMode;
      this.cutCount = 0;
      this.cut2Count = 0;
      this.cutSetup(this.game.landscape, true);
    }
  }

  tick(): void {
    if (!this.subject) return;
    if (this.cut2Count > 0) this.cut2Count--;
    if (this.cutCount > 0) this.cutStep();
    this.followSubject();
  }

  private followSubject(): void {
    const s = this.subject!;
    if (this.mode !== WATCH_PLAN) {
      const eNew = s.getEye();
      const fNew = s.getFocus();
      for (let i = 0; i < 3; i++) {
        this.eye[i] += eNew[i] - this.eyeGoto[i];
        this.focus[i] += fNew[i] - this.focusGoto[i];
      }
      this.eyeGoto = eNew;
      this.focusGoto = fNew;
    } else {
      // track whilst keeping a constant camera angle
      const f = s.getFocus();
      f[0] = 0;
      f[1] += PLAN_Y_OFFSET;
      this.moveFocus(f);
    }
  }

  /**
   * Glide eye and focus to the subject over CUT_LEN ticks. Calls from the
   * gaggle are only heeded when watching the gaggle (and not too often).
   */
  cutSetup(subject: CameraSubject, isUser: boolean): void {
    if (this.mode === WATCH_PLAN) return;
    if (this.cutCount > 0 && this.mode === WATCH_2) return;
    if (!isUser && this.mode !== WATCH_2) return;
    if (this.mode === WATCH_2 && this.cut2Count > 0) return;

    this.subject = subject;
    this.cutCount = CUT_LEN;
    this.cut2Count = this.cutCount * 2;
    this.eyeGoto = subject.getEye();
    this.focusGoto = subject.getFocus();
    for (let i = 0; i < 3; i++) {
      this.deye[i] = (this.eyeGoto[i] - this.eye[i]) / (CUT_LEN - CUT_RAMP);
      this.dfocus[i] = (this.focusGoto[i] - this.focus[i]) / (CUT_LEN - CUT_RAMP);
    }
  }

  private cutStep(): void {
    let s = 1;
    if (this.cutCount > CUT_LEN - CUT_RAMP) s = (CUT_LEN - this.cutCount) / CUT_RAMP;
    else if (this.cutCount < CUT_RAMP) s = this.cutCount / CUT_RAMP;
    for (let i = 0; i < 3; i++) {
      this.eye[i] += this.deye[i] * s;
      this.focus[i] += this.dfocus[i] * s;
    }
    this.cutCount--;
  }

  setEye(x: number, y: number, z: number): void {
    this.eye = [x, y, z];
  }

  setFocus(x: number, y: number, z: number): void {
    this.focus = [x, y, z];
  }

  get distance(): number {
    return length([this.eye[0] - this.focus[0], this.eye[1] - this.focus[1], this.eye[2] - this.focus[2]]);
  }

  /** Mouse drag: rotate about the focus (4 s for 90 degrees) and move up/down. */
  rotateEyeAboutFocus(dtheta: number, dz: number): void {
    const rx = this.eye[0] - this.focus[0];
    const ry = this.eye[1] - this.focus[1];
    let rz = this.eye[2] - this.focus[2];
    const a = -Math.atan(dtheta);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const step = (this.distance / 100) * FRAME;
    if (dz > 20) rz += step;
    if (dz < -20) rz -= step;
    this.eye = [this.focus[0] + c * rx - s * ry, this.focus[1] + s * rx + c * ry, this.focus[2] + rz];
    if (this.eye[2] < 0) this.eye[2] = 0;
  }

  /** Moves the focus, keeping the angle of view. */
  private moveFocus(f: Vec3): void {
    const ray = [this.eye[0] - this.focus[0], this.eye[1] - this.focus[1], this.eye[2] - this.focus[2]];
    this.focus = f;
    this.eye = [ray[0] + f[0], ray[1] + f[1], ray[2] + f[2]];
  }
}
