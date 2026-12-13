import type { Vec3 } from '../types';

export type Mat3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number]
];

// ─── Vector ops ──────────────────────────────────────────────────────────────

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

export function length(v: Vec3): number {
  return Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2);
}

export function makeUnit(v: Vec3): Vec3 {
  const len = length(v);
  return len === 0 ? [0, 0, 0] : scale(v, 1 / len);
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    -a[0] * b[2] + a[2] * b[0],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function linearSum(x: number, a: Vec3, y: number, b: Vec3): Vec3 {
  return [x * a[0] + y * b[0], x * a[1] + y * b[1], x * a[2] + y * b[2]];
}

// ─── Matrix ops ──────────────────────────────────────────────────────────────

export function identity(): Mat3 {
  return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
}

export function applyMat(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

/** Rotation matrix about Z axis. Matches Java's rotateAboutZ. */
export function rotateAboutZ(angle: number): Mat3 {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [[c, s, 0], [-s, c, 0], [0, 0, 1]];
}

// ─── Geometry helpers ─────────────────────────────────────────────────────────

export function circleXY(npoints: number, radius: number, center: Vec3): Vec3[] {
  const dtheta = (Math.PI * 2) / npoints;
  return Array.from({ length: npoints }, (_, i) => {
    const theta = dtheta * i;
    return [
      center[0] + Math.sin(theta) * radius,
      center[1] + Math.cos(theta) * radius,
      center[2],
    ] as Vec3;
  });
}

// ─── Random ──────────────────────────────────────────────────────────────────

export function rnd(lower: number, upper: number): number {
  return Math.random() * (upper - lower) + lower;
}

/** Seeded pseudo-random (same seed → same sequence, matching Java's Random(0)). */
export class SeededRandom {
  private seed: number;
  constructor(seed = 0) { this.seed = seed; }
  next(): number {
    this.seed = (this.seed * 1664525 + 1013904223) & 0xffffffff;
    return (this.seed >>> 0) / 0x100000000;
  }
  nextGaussian(): number {
    // Box-Muller
    const u = this.next(), v = this.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
}
