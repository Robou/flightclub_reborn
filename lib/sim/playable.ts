import type { Vec3 } from '../math/Tools3d';
import type { RGB } from './constants';

/**
 * What the web front end needs from a game version. Two engines implement
 * it: v3.02 (2003, XC triangle, lib/sim) and v3.01 (2002, ridge & flatlands,
 * lib/sim301). Both stay free of three.js and React.
 */
export type GameVersion = '3.02' | '3.01';

export type GameKey =
  | 'left' | 'right' | 'up' | 'down' | 'space' | 'a'
  | 'y' | 'p' | 'q' | 'plus' | 'minus'
  | '1' | '2' | '3' | '4' | '5' | '6' | '7';

export interface HudSnapshot {
  version: GameVersion;
  /** [bottom line, middle, top] */
  lines: [string, string, string];
  instruments: boolean;
  compassX: number;
  compassY: number;
  vario: number;
  varioMax: number;
  prompting: boolean;
  gliderType: number;
  paused: boolean;
  speedy: boolean;
  cameraMode: number;
}

/** How Obj3d (2003) or Object3d (2002) lit and layered the scene. */
export interface RenderStyle {
  ambient: number;
  /** Extra light on surfaces facing straight down (2002 'under lighting for clouds'). */
  underLight: number;
  /** +1: normal = (p1 - p0) x (p2 - p1) (2003); -1: (p0 - p1) x (p2 - p1) (2002). */
  normalSign: 1 | -1;
  /** 'ground': flat world, shadows drawn first; 'terrain': shadows drape over hills. */
  shadowMode: 'ground' | 'terrain';
}

export interface PolySink {
  polygon(points: Vec3[], color: RGB, doubleSided: boolean): void;
  shadow(points: Vec3[], color: RGB): void;
}

export interface WireSink {
  wire(points: Vec3[], color: RGB, closed: boolean): void;
}

export type TailFn = (pts: ArrayLike<number>, a: number, b: number, color: RGB) => void;

export interface PlayableGame {
  readonly version: GameVersion;
  readonly style: RenderStyle;
  readonly typeNames: readonly string[];
  onBeep: ((step: number) => void) | null;

  update(realDt: number): void;
  keyPressed(key: GameKey): void;
  keyReleased(key: GameKey): void;
  selectType(type: number): void;
  pointerDown(x: number, y: number): void;
  pointerMove(x: number, y: number): void;
  pointerUp(): void;
  hud(): HudSnapshot;

  cameraView(): { eye: Vec3; focus: Vec3; depthOfVision: number };
  emitObjects(sink: PolySink): void;
  /** Changes whenever the static ground wires must be rebuilt. */
  groundVersion(): number;
  emitGroundWires(sink: WireSink): void;
  emitTails(fn: TailFn): void;
}
