// ─── Core vector type (matches Java's float[3]) ──────────────────────────────
export type Vec3 = [number, number, number];

// ─── Glider polar: [speed, sink][] ───────────────────────────────────────────
export interface GliderTypeData {
  name: string;
  typeID: number;
  turnRadius: number;
  polar: [number, number][];
}

// ─── Task file format ─────────────────────────────────────────────────────────
export interface TriggerData {
  x: number;
  y: number;
  thermalStrength: number;
  cycleLength: number;
  duration: number;
}

export interface TaskData {
  id: string;
  windX: number;
  windY: number;
  turnPoints: { x: number; y: number }[];
  triggers: TriggerData[];
  roads: Vec3[][];
}

// ─── Camera ───────────────────────────────────────────────────────────────────
export type CameraMode =
  | 'USER'       // follow user glider (mode 1)
  | 'GAGGLE'     // follow another glider (mode 2)
  | 'PLAN'       // plan view above current node (mode 3)
  | 'NODE'       // current node from far away (mode 4)
  | 'TASK'       // entire task overview (mode 5)
  | 'PILOT'      // pilot POV (mode 6)
  | 'STAY_THERE' // freeze camera (mode 7)

// ─── Game state (only UI-facing data lives in Zustand) ───────────────────────
export type GameMode = 'DEMO' | 'USER';

export interface UIState {
  gameMode: GameMode;
  cameraMode: CameraMode;
  paused: boolean;
  speedy: boolean;
  gliderTypeName: string;
  prompting: boolean;       // show "press Y to take off"
  statusMsg: string;        // HUD bottom line
  serverMsg: string;        // HUD mid line
  altitude: number;         // metres (for vario slider)
  vario: number;            // climb rate
  compassVx: number;
  compassVy: number;
  distanceFlown: number;    // km
  timeFlying: number;
}

// ─── Lift source interface (Cloud and Hill both implement this) ───────────────
export interface LiftSource {
  x: number;
  y: number;
  getLift(p: Vec3): number;
  getLiftMax(): number;
  contains(p: Vec3): boolean;
  isActive(): boolean;
  isActiveAt(t: number): boolean;
  getP(): Vec3;
}
