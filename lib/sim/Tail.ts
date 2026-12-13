import type { Vec3 } from '../math/Tools3d';
import { ORIGINAL_RATE, type RGB } from './constants';

export const NUM_WIRES = 10;
export const WIRE_EVERY = 6;

interface TailOwner {
  p: Vec3;
  air?: Vec3;
}

/**
 * Port of Tail.java: the dashed trail behind each glider. We keep the path of
 * the particle over the last n samples and draw one short wire every
 * `wireEvery` points. The trail drifts with the wind.
 *
 * The applet sampled the path once per tick (~30 Hz); we sample at the same
 * rate in model time so trails have the original length whatever our tick rate.
 */
export class Tail {
  readonly nPoints: number;
  readonly pts: Float64Array;
  private acc = 0;

  constructor(
    private owner: TailOwner,
    readonly color: RGB,
    readonly nWires = NUM_WIRES,
    readonly wireEvery = WIRE_EVERY
  ) {
    this.nPoints = (nWires - 1) * wireEvery + 2;
    this.pts = new Float64Array(this.nPoints * 3);
    this.init();
  }

  /** All points start at p, fudged apart slightly (as the original). */
  init(): void {
    const p = this.owner.p;
    for (let i = 0; i < this.nPoints; i++) {
      this.pts[i * 3] = p[0];
      this.pts[i * 3 + 1] = p[1] - i / 1000;
      this.pts[i * 3 + 2] = p[2];
    }
    this.acc = 0;
  }

  tick(dt: number): void {
    const pts = this.pts;
    this.acc += dt;
    if (this.acc >= 1 / ORIGINAL_RATE - 1e-9) {
      const air = this.owner.air;
      const dx = air ? air[0] * this.acc : 0;
      const dy = air ? air[1] * this.acc : 0;
      for (let j = this.nPoints - 1; j > 0; j--) {
        pts[j * 3] = pts[(j - 1) * 3] + dx;
        pts[j * 3 + 1] = pts[(j - 1) * 3 + 1] + dy;
        pts[j * 3 + 2] = pts[(j - 1) * 3 + 2];
      }
      this.acc = 0;
    }
    const p = this.owner.p;
    pts[0] = p[0];
    pts[1] = p[1];
    pts[2] = p[2];
  }

  /** Moves the whole tail to p (eg. after a relaunch). */
  reset(): void {
    const p = this.owner.p;
    for (let i = 0; i < this.nPoints; i++) {
      this.pts[i * 3] = p[0];
      this.pts[i * 3 + 1] = p[1];
      this.pts[i * 3 + 2] = p[2];
    }
    this.acc = 0;
  }

  /** Calls fn for each visible wire (start index into pts / 3). */
  forEachWire(fn: (a: number, b: number) => void): void {
    for (let i = 0; i < this.nWires; i++) {
      const j = i * this.wireEvery;
      fn(j, j + 1);
    }
  }
}
