import type { RGB } from '../sim/constants';

/*
 * Flight Club v3.01 (Dan Burton, 2001-2002): the 'ridge & flatlands' game.
 * Race 100 km north over hills and flatlands, hang gliders only.
 *
 * The applet ticked at 25 frames per second and every quantity was 'per
 * frame'. We tick at 60 Hz: FRAME is the fraction of an original frame
 * elapsed per tick, and frame counts are converted to ticks.
 */
export const ORIGINAL_FPS = 25;
export const SIM_RATE = 60;
export const SIM_DT = 1 / SIM_RATE;
export const FRAME = ORIGINAL_FPS / SIM_RATE;
export const frames = (n: number) => Math.round(n / FRAME);

/** Model minutes per original frame: 0.5 min per second, or 2.5 when speedy. */
export const TIME_PER_FRAME_NORMAL = 0.02;
export const TIME_PER_FRAME_FAST = 0.1;

// Glider.java: units of distance (km) per unit of time (minute)
export const SPEED = 1;
/** i.e. a glide angle of 8 */
export const SINK_RATE = -1.0 / 8;
export const TURN_RADIUS = 0.3;
/** Polar curve: [speed factor, sink factor] — normal and fast glide. */
export const POLAR: [number, number][] = [
  [1, 1],
  [1.5, 2.1],
];

export const TILE_WIDTH = 20;
export const MAX_TILES = 10;

// java.awt.Color constants used by the applet
export const LIGHT_GRAY: RGB = [192, 192, 192];
export const GRAY: RGB = [128, 128, 128];
export const YELLOW: RGB = [255, 255, 0];
export const PINK: RGB = [255, 175, 175];
export const WHITE: RGB = [255, 255, 255];
export const SHADOW: RGB = [180, 180, 180];
