import type { Vec3 } from '../math/Tools3d';
import type { CameraSubject } from '../sim/constants';
import { Circuit } from './MovementManager';
import { SINK_RATE, TILE_WIDTH } from './constants';

export const FACE_SPIKEY = 0; // width 1
export const FACE_CURVY = 1; // width 2
export type Orientation = 'X' | 'Y';

/**
 * Port of Hill.java (v3.01): a spine running parallel to the x axis (a
 * ridge facing the south wind, with lift in front of it) or the y axis
 * (side hills, scenery only). The surface is built from cubic
 * approximations of a sine wave and tiled with white triangles.
 */
export class Hill implements CameraSubject {
  maxH = 0;
  readonly tileWidth: number;
  readonly inForeGround: boolean;
  /** Triangles in world coords (normals as Object3d.addTile). */
  readonly triangles: Vec3[][] = [];
  destroyed = false;

  constructor(
    readonly x0: number,
    readonly y0: number,
    readonly orientation: Orientation,
    readonly spineLength: number,
    readonly phase: number,
    readonly h0: number,
    readonly face: number
  ) {
    // higher resolution on the central tile
    const central = x0 < TILE_WIDTH / 2 && x0 > -TILE_WIDTH / 2;
    this.tileWidth = central ? 0.5 : 1;
    this.tileHill();
    this.inForeGround = central;
  }

  private tileHill(): void {
    const frontFace = this.face === FACE_SPIKEY ? 1 : 2;
    const tw = this.tileWidth;
    for (let i = 0; i < this.spineLength + 2; i += tw) {
      for (let j = -1 + tw; j <= frontFace; j += tw) this.addTile(i, j);
    }
  }

  private addTile(i: number, j: number): void {
    const tw = this.tileWidth;
    let c: Vec3[];
    if (this.orientation === 'X') {
      const x1 = this.x0 + i;
      const x2 = x1 + tw;
      const y1 = this.y0 - j; // back face has j = -1 and y > y0
      const y2 = y1 + tw;
      c = [
        [x1, y1, this.getZ(i, j)],
        [x1, y2, this.getZ(i, j - tw)],
        [x2, y2, this.getZ(i + tw, j - tw)],
        [x2, y1, this.getZ(i + tw, j)],
      ];
    } else {
      const y1 = this.y0 + i;
      const y2 = y1 + tw;
      const x1 = this.x0 + j - tw; // back face has j = -1 and x < x0
      const x2 = x1 + tw;
      c = [
        [x1, y1, this.getZ(i, j - tw)],
        [x1, y2, this.getZ(i + tw, j - tw)],
        [x2, y2, this.getZ(i + tw, j)],
        [x2, y1, this.getZ(i, j)],
      ];
    }
    // Object3d.addTile, concave: the diagonal joins the lower pair of corners
    const h1 = c[0][2] + c[2][2];
    const h2 = c[1][2] + c[3][2];
    if (h1 < h2) {
      this.triangles.push([c[0], c[1], c[2]], [c[2], c[3], c[0]]);
    } else {
      this.triangles.push([c[0], c[1], c[3]], [c[2], c[3], c[1]]);
    }
  }

  /** Soaring circuit along the front face, in local coords. */
  getCircuit(): Circuit {
    const circuit = new Circuit(this);
    const frontFace = this.face === FACE_CURVY ? 2 : 1;
    if (this.orientation === 'X') {
      circuit.add([1, -frontFace, 0]);
      circuit.add([1 + this.spineLength, -frontFace, 0]);
    } else {
      circuit.add([frontFace, 1, 0]);
      circuit.add([frontFace, 1 + this.spineLength, 0]);
      circuit.fallLine = [-1, 0, 0];
    }
    return circuit;
  }

  getEye(): Vec3 {
    if (this.orientation === 'X') return [this.x0 + 2 + this.spineLength, this.y0 - 2 - this.spineLength, 0.8];
    return [this.x0 + 2 + this.spineLength, this.y0, 0.8];
  }

  getFocus(): Vec3 {
    if (this.orientation === 'X') return [this.x0 + (2 + this.spineLength) / 2, this.y0, this.h0 / 2];
    return [this.x0, this.y0 + (2 + this.spineLength) / 2, this.h0 / 2];
  }

  contains(x: number, y: number): boolean {
    const frontFace = this.face === FACE_CURVY ? 2 : 1;
    if (this.orientation === 'X') {
      return y >= this.y0 - frontFace && y <= this.y0 + 1 && x > this.x0 && x < this.x0 + 2 + this.spineLength;
    }
    return x <= this.x0 + frontFace && x >= this.x0 - 1 && y > this.y0 && y < this.y0 + 2 + this.spineLength;
  }

  /**
   * Height at i along the spine and j away from it: back face 1 + j,
   * front face sin (curvy) or (1 - j)^2 (spiky), scaled by the spine height.
   */
  private getZ(i: number, j: number): number {
    const f2 = this.spineHeight(i);
    let f1: number;
    if (j < 0) f1 = 1 + j;
    else if (this.face === FACE_CURVY) f1 = this.sin(2 - j);
    else f1 = (1 - j) * (1 - j);
    const h = f1 * f2;
    if (h > this.maxH) this.maxH = h;
    return h;
  }

  getHeight(x: number, y: number): number {
    if (this.orientation === 'X') return this.getZ(x - this.x0, this.y0 - y);
    return this.getZ(y - this.y0, x - this.x0);
  }

  private spineHeight(i: number): number {
    if (i < 0 || i > this.spineLength + 2) return 0;
    if (i <= 1) return i * i * this.h0;
    if (i > 1 + this.spineLength) {
      const ii = this.spineLength + 2 - i;
      return ii * ii * this.spineHeight(1 + this.spineLength);
    }
    return this.h0 + this.sin(i - 1 + this.phase) - this.sin(this.phase);
  }

  /** Cubic approximation of a sine wave of wave length 4, between 0 and 1. */
  private sin(x: number): number {
    while (x >= 4) x -= 4;
    while (x < 0) x += 4;
    const xx = x <= 2 ? x / 2 : 2 - x / 2;
    return 3 * xx * xx - 2 * xx * xx * xx;
  }

  /** Ridge lift: three times the sink rate close to the hill, falling away with height. */
  getLift(p: Vec3): number {
    const lmax = -3 * SINK_RATE;
    const dh = 0.1;
    if (p[1] >= this.y0) return 0;
    const h = p[2] - this.getHeight(p[0], p[1]);
    if (h < dh) return lmax;
    if (h < 1 + dh) {
      const f = (2 + dh - h) / 2;
      return f * f * f * lmax;
    }
    return 0;
  }

  destroyMe(): void {
    this.destroyed = true;
  }
}
