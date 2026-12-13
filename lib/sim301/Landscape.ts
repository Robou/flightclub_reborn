import { type Vec3, rnd } from '../math/Tools3d';
import type { CameraSubject, RGB } from '../sim/constants';
import { MAX_TILES, TILE_WIDTH } from './constants';
import type { Game301 } from './Game301';
import { FACE_CURVY, FACE_SPIKEY, Hill } from './Hill';
import { ThermalTrigger } from './Sky';

interface Tile {
  loaded: boolean;
  hills: Hill[];
  triggers: ThermalTrigger[];
}

export interface GroundWire {
  points: Vec3[];
  color: RGB;
}

const ROAD: RGB = [220, 220, 220];
const GOAL: RGB = [220, 220, 100];
const CROSS_HAIR: RGB = [230, 230, 230];

/**
 * Port of Landscape.java (v3.01): ten tiles of 20 km heading north (down
 * wind) — flatlands, hills, a storm, a blue hole, mountains — loaded as
 * the glider flies over them. Plus a road to follow and the finish line.
 */
export class Landscape implements CameraSubject {
  readonly tiles: Tile[] = [];
  currentTile = 0;
  /** Layer 0 wires: road, start/finish lines, trigger cross hairs. */
  readonly groundWires: GroundWire[] = [];
  private crossHairs = new Set<string>();
  version = 0;

  constructor(private game: Game301) {
    for (let t = 0; t < MAX_TILES; t++) this.tiles.push({ loaded: false, hills: [], triggers: [] });
    this.road();
    this.goalLine();
  }

  /** Called once game.landscape is set (triggers draw their cross hairs). */
  start(): void {
    this.loadTile(this.currentTile);
  }

  /** A chunk of landscape: mostly thermal triggers, some tiles have hills. */
  loadTile(t: number): void {
    const tile = this.tiles[t];
    if (tile.loaded) return;
    tile.hills = [];
    tile.triggers = [];
    if (t === 0) this.loadFlatLand(t);
    else if (t === MAX_TILES - 1) this.loadFinalTile(t);
    else if (t === 1) this.loadFlatLand(t);
    else if (t === 2) this.loadHill2(t);
    else if (t === 3) this.loadStorm(t);
    else if (t === 4) this.loadHill1(t);
    else if (t === 5) this.loadFlatLand(t);
    else if (t === 6) this.loadMountain1(t);
    else if (t === 7) this.loadBlueHole(t);
    else if (t === 8) this.loadMountain2(t);
    else this.loadFlatLand(t);
    tile.loaded = true;
    this.version++;
  }

  /** A cross hair at each trigger (show your working!) — they stay for good. */
  crossHair(x: number, y: number): void {
    const key = `${x},${y}`;
    if (this.crossHairs.has(key)) return;
    this.crossHairs.add(key);
    const HAIR = 1;
    this.groundWires.push({ points: [[x, y - HAIR, 0], [x, y + HAIR, 0]], color: CROSS_HAIR });
    this.groundWires.push({ points: [[x - HAIR, y, 0], [x + HAIR, y, 0]], color: CROSS_HAIR });
    this.version++;
  }

  /** 'Hack a long straight pink road - refine later - ha' */
  private road(): void {
    const ATOM = 2;
    for (let i = 0; i < MAX_TILES * TILE_WIDTH; i += ATOM) {
      const x1 = Math.sin((i * Math.PI) / TILE_WIDTH);
      const x2 = Math.sin(((i + ATOM) * Math.PI) / TILE_WIDTH);
      this.groundWires.push({ points: [[x1, i, 0], [x2, i + ATOM, 0]], color: ROAD });
    }
  }

  /** Finish line at the start of the last tile (and a start line at 0). */
  private goalLine(): void {
    const y0 = TILE_WIDTH * MAX_TILES;
    const x1 = -TILE_WIDTH / 8;
    const x2 = TILE_WIDTH / 8;
    this.groundWires.push({ points: [[x1, y0, 0], [x2, y0, 0]], color: GOAL });
    this.groundWires.push({ points: [[x1, 0, 0], [x2, 0, 0]], color: GOAL });
  }

  private trigger(t: number, x: number, y: number, strength = 1, cycle = 1, duration = 1): void {
    this.tiles[t].triggers.push(new ThermalTrigger(this.game, x, y, strength, cycle, duration));
  }

  private hill(t: number, x: number, y: number, or: 'X' | 'Y', len: number, phase: number, h0: number, face: number): void {
    this.tiles[t].hills.push(new Hill(x, y, or, len, phase, h0, face));
  }

  /** One cloud before the goal line and one after. */
  private loadFinalTile(t: number): void {
    const y0 = t * TILE_WIDTH;
    this.trigger(t, 0, y0 + 3, 2);
    this.trigger(t, 0, y0 + 15, 2);
    this.trigger(t, 0, y0 + TILE_WIDTH + 2, 1, 0.2, 0.5);
  }

  /** Bruce's hexagon of thermal triggers. */
  private loadFlatLand(t: number): void {
    const y0 = t * TILE_WIDTH;
    this.trigger(t, 0, y0 + 3, 2);
    this.trigger(t, 0, y0 + 15, 1, 1, 0.5);
    this.trigger(t, 5, y0 + 5);
    this.trigger(t, 5, y0 + 13, 2, 0.5, 0.5);
    this.trigger(t, -5, y0 + 5);
    this.trigger(t, -5, y0 + 13);
    this.loadBackTriggers(t);
  }

  /** Some cloud sources off track, just for looks. */
  private loadBackTriggers(t: number): void {
    const y0 = t * TILE_WIDTH;
    const x0 = Math.trunc(rnd(2, -2));
    const dx = TILE_WIDTH / 2 + 3;
    this.trigger(t, x0 - dx, y0 + 3, 2);
    this.trigger(t, x0 + dx, y0 + 15, 2);
  }

  private loadHill1(t: number): void {
    const y0 = t * TILE_WIDTH;
    this.hill(t, 2, y0 + TILE_WIDTH / 4, 'X', 2, 0.3, 0.5, FACE_CURVY);
    // distant hills
    this.hill(t, -TILE_WIDTH / 2 - 4, y0 + (TILE_WIDTH * 3) / 4 + 3, 'Y', 6, 1, 1, FACE_SPIKEY);
    this.hill(t, TILE_WIDTH / 2 + 6, y0 + (TILE_WIDTH * 3) / 4, 'Y', 3, 0, 0.5, FACE_SPIKEY);
    this.trigger(t, 0, y0 + 15, 1, 1, 0.5);
    this.trigger(t, 5, y0 + 5, 1, 0.1, 0.1);
    this.loadBackTriggers(t);
  }

  private loadHill2(t: number): void {
    const y0 = t * TILE_WIDTH;
    this.hill(t, -TILE_WIDTH / 4, y0 + TILE_WIDTH / 2, 'X', 4, 2, 1, FACE_CURVY);
    // background
    this.hill(t, TILE_WIDTH / 2 + 4, y0 + (TILE_WIDTH * 3) / 4 + 3, 'Y', 6, 1, 1, FACE_SPIKEY);
    this.hill(t, -TILE_WIDTH / 2 - 6, y0 + (TILE_WIDTH * 3) / 4 - 3, 'Y', 3, 0, 0.5, FACE_SPIKEY);
    this.trigger(t, 0, y0 + 10, 1, 0.2, 0.1);
    this.trigger(t, -4, y0 + 10, 1, 0.2, 0.1);
    this.loadBackTriggers(t);
  }

  /** One trigger with half the cycle length and three times the cloud duration. */
  private loadStorm(t: number): void {
    this.trigger(t, -4, t * TILE_WIDTH + TILE_WIDTH / 4, 2, 0.3, 3);
  }

  /** No triggers — just tumble weed! Well, just one slow one. */
  private loadBlueHole(t: number): void {
    this.trigger(t, 0, t * TILE_WIDTH + TILE_WIDTH / 2, 1, 2, 1);
  }

  private loadMountain1(t: number): void {
    const y0 = t * TILE_WIDTH;
    this.hill(t, 2, y0 + TILE_WIDTH / 2, 'X', 3, 3, 1.1, FACE_CURVY);
    // distant hills
    this.hill(t, -TILE_WIDTH / 2, y0, 'Y', 6, 1, 1, FACE_SPIKEY);
    this.hill(t, TILE_WIDTH / 2 + 6, y0 + (TILE_WIDTH * 3) / 4, 'Y', 3, 0, 0.5, FACE_SPIKEY);
    this.trigger(t, 0, y0 + 15, 1, 1, 0.5);
    this.trigger(t, 4, y0 + 10, 1, 0.1, 0.1);
    this.loadBackTriggers(t);
  }

  private loadMountain2(t: number): void {
    const y0 = t * TILE_WIDTH;
    this.hill(t, -7, y0 + TILE_WIDTH / 2, 'X', 4, 2, 1.5, FACE_CURVY);
    // distant hills
    this.hill(t, -TILE_WIDTH / 2, y0 + (TILE_WIDTH * 3) / 4, 'Y', 4, 1, 1, FACE_SPIKEY);
    this.hill(t, TILE_WIDTH / 2 + 2, y0, 'Y', 3, 0, 0.5, FACE_SPIKEY);
    this.trigger(t, -6, y0 + 10, 1, 0.2, 0.1);
    this.trigger(t, -2, y0 + 10, 1, 0.2, 0.1);
  }

  /** Load the tile under p and the next one downwind; unload the one upwind. */
  loadTilesAround(p: Vec3): void {
    this.currentTile = this.getTile(p);
    if (this.currentTile < MAX_TILES) this.loadTile(this.currentTile);
    if (this.currentTile + 1 < MAX_TILES) this.loadTile(this.currentTile + 1);
    if (this.currentTile > 0) this.removeTile(this.currentTile - 1);
  }

  reachedGoal(p: Vec3): boolean {
    return p[1] >= MAX_TILES * TILE_WIDTH;
  }

  removeTile(t: number, really = false): void {
    const tile = this.tiles[t];
    if (!tile.loaded) return;
    for (const h of tile.hills) h.destroyMe();
    for (const tr of tile.triggers) tr.destroyMe(really);
    tile.hills = [];
    tile.triggers = [];
    tile.loaded = false;
    this.version++;
  }

  /** Clouds disappear as well. */
  removeAll(): void {
    for (let i = 0; i < MAX_TILES; i++) this.removeTile(i, true);
  }

  /** First hill downwind (+y) of p within glide. */
  nextHill(p: Vec3): Hill | null {
    const RANGE = 8;
    let t = this.getTile(p);
    for (let k = 0; k < 2; k++, t++) {
      if (t > MAX_TILES - 1 || !this.tiles[t].loaded) return null;
      for (const h of this.tiles[t].hills) {
        if (h.y0 >= p[1] && h.y0 - p[1] < RANGE * p[2] && h.inForeGround) return h;
      }
    }
    return null;
  }

  getTile(p: ArrayLike<number>): number {
    for (let i = 0; i < MAX_TILES; i++) if ((i + 1) * TILE_WIDTH > p[1]) return i;
    return MAX_TILES - 1;
  }

  /** The hill under p, if any. */
  myHill(p: ArrayLike<number>): Hill | null {
    const tile = this.tiles[this.getTile(p)];
    if (!tile.loaded) return null;
    for (const h of tile.hills) if (h.contains(p[0], p[1])) return h;
    return null;
  }

  getHeight(x: number, y: number): number {
    const h = this.myHill([x, y, 0]);
    return h ? h.getHeight(x, y) : 0;
  }

  /** Hills of the loaded tiles (for drawing). */
  loadedHills(): Hill[] {
    const out: Hill[] = [];
    for (const t of this.tiles) if (t.loaded) out.push(...t.hills);
    return out;
  }

  getFocus(): Vec3 {
    const yCenter = this.currentTile * TILE_WIDTH + TILE_WIDTH / 2;
    return [0, yCenter, 0];
  }

  /** Look in from the near corner (at cloud base). */
  getEye(): Vec3 {
    const yCenter = this.currentTile * TILE_WIDTH + TILE_WIDTH / 2;
    return [TILE_WIDTH / 2, yCenter - TILE_WIDTH / 2, 2];
  }
}
