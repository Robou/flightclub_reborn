/** RGB colour with 0..255 channels, like java.awt.Color. */
export type RGB = [number, number, number];

/** Cloud base height in model units (3 units = 1500 m). */
export const CLOUDBASE = 3;
export const MAX_SIZE = 3;
export const LIFT_UNIT = 0.08;
export const TIME_UNIT = 15;

/**
 * The applet's clock ticked at ~30 Hz with one model second per real second.
 * We step the simulation at a fixed 60 Hz and scale every "per tick" constant
 * of the original so that timings feel the same.
 */
export const ORIGINAL_RATE = 30;
export const SIM_RATE = 60;
export const SIM_DT = 1 / SIM_RATE;
export const TICK_SCALE = SIM_RATE / ORIGINAL_RATE;

export const COLOR_DEFAULT: RGB = [170, 170, 170];
export const COLOR_LIGHT_GRAY: RGB = [192, 192, 192];
export const COLOR_ORANGE: RGB = [255, 200, 0];
export const COLOR_ROAD: RGB = [255, 175, 175];
export const COLOR_NODE: RGB = [235, 235, 235];
export const SHADOW_COLOR: RGB = [180, 180, 180];

/** Camera modes (XCCameraMan). Keys 1..7 select them. */
export const CAM = {
  USER: 0,
  GAGGLE: 1,
  PLAN: 2,
  NODE: 3,
  TASK: 4,
  PILOT: 5,
  STAY_THERE: 6,
} as const;

export const CAMERA_DESCRIPTIONS = ['Me', 'Other', 'Plan', 'Far out', 'Task map', 'Eagle eyes', 'Stay there'];

export interface CameraSubject {
  getEye(): [number, number, number];
  getFocus(): [number, number, number];
}
