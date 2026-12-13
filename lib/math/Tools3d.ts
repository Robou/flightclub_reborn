/**
 * Port of framework3d/Tools3d.java — the small vector toolkit used by the
 * whole simulation. Vectors are mutable [x, y, z] tuples, like Java's float[3].
 * World frame (same as the original): x = east, y = north, z = up.
 */

export type Vec3 = [number, number, number];
export type Mat3 = [Vec3, Vec3, Vec3];

export function vec(x = 0, y = 0, z = 0): Vec3 {
  return [x, y, z];
}

export function copy(a: ArrayLike<number>): Vec3 {
  return [a[0], a[1], a[2]];
}

export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function length(v: ArrayLike<number>): number {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
}

/** Scales v (in place) to unit length. Zero vectors are left untouched. */
export function makeUnit(v: Vec3): Vec3 {
  const l = length(v);
  if (l > 0) {
    v[0] /= l;
    v[1] /= l;
    v[2] /= l;
  }
  return v;
}

export function add(a: ArrayLike<number>, b: ArrayLike<number>, out: Vec3 = [0, 0, 0]): Vec3 {
  out[0] = a[0] + b[0];
  out[1] = a[1] + b[1];
  out[2] = a[2] + b[2];
  return out;
}

export function subtract(a: ArrayLike<number>, b: ArrayLike<number>, out: Vec3 = [0, 0, 0]): Vec3 {
  out[0] = a[0] - b[0];
  out[1] = a[1] - b[1];
  out[2] = a[2] - b[2];
  return out;
}

export function scaleBy(v: Vec3, s: number): Vec3 {
  v[0] *= s;
  v[1] *= s;
  v[2] *= s;
  return v;
}

export function cross(a: ArrayLike<number>, b: ArrayLike<number>, out: Vec3 = [0, 0, 0]): Vec3 {
  const x = a[1] * b[2] - a[2] * b[1];
  const y = -a[0] * b[2] + a[2] * b[0];
  const z = a[0] * b[1] - a[1] * b[0];
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

/** out = x * a + y * b */
export function linearSum(
  x: number,
  a: ArrayLike<number>,
  y: number,
  b: ArrayLike<number>,
  out: Vec3 = [0, 0, 0]
): Vec3 {
  out[0] = x * a[0] + y * b[0];
  out[1] = x * a[1] + y * b[1];
  out[2] = x * a[2] + y * b[2];
  return out;
}

/** Rotation matrix about the z axis. A positive angle turns a heading clockwise (to the right). */
export function rotateAboutZ(angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    [c, s, 0],
    [-s, c, 0],
    [0, 0, 1],
  ];
}

/** out = m * a (safe when out === a). */
export function applyTo(m: Mat3, a: ArrayLike<number>, out: Vec3): Vec3 {
  const x = m[0][0] * a[0] + m[0][1] * a[1] + m[0][2] * a[2];
  const y = m[1][0] * a[0] + m[1][1] * a[1] + m[1][2] * a[2];
  const z = m[2][0] * a[0] + m[2][1] * a[1] + m[2][2] * a[2];
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

/** A circle of n points in the horizontal plane through center. */
export function circleXY(npoints: number, radius: number, center: ArrayLike<number>): Vec3[] {
  const dtheta = (Math.PI * 2) / npoints;
  const out: Vec3[] = [];
  for (let i = 0; i < npoints; i++) {
    const theta = dtheta * i;
    out.push([center[0] + Math.sin(theta) * radius, center[1] + Math.cos(theta) * radius, center[2]]);
  }
  return out;
}

/** Non deterministic random number in [lower, upper) — Tools3d.rnd(). */
export function rnd(lower: number, upper: number): number {
  return Math.random() * (upper - lower) + lower;
}
