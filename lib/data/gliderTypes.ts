import type { Vec3 } from '../math/Tools3d';
import type { RGB } from '../sim/constants';
import { GLIDER_FILES } from './gliderFiles';

/** One polygon of a glider's 3d shape, in the glider's local frame (x right, y forward, z up). */
export interface PolygonDef {
  points: Vec3[];
  color: RGB;
  doubleSided: boolean;
  /** Casts a shadow on the ground (Obj3d supports two shadow casters at most). */
  shadow: boolean;
}

/** Port of GliderType.java: flying characteristics + 3d representation. */
export interface GliderType {
  typeName: string;
  typeID: number;
  turnRadius: number;
  /** [speed, sink] pairs; index 0 is the slowest setting. */
  polar: [number, number][];
  polygons: PolygonDef[];
}

const POLAR_LEN = 2;
const MAX_SHADOWS = 2;

export const TYPE_FILES = ['paraglider', 'hangglider', 'sailplane', 'balloon'];
export const TYPE_NAMES = ['paraglider', 'hang-glider', 'sailplane', 'balloon'];

function fail(typeName: string, msg: string): never {
  throw new Error(`${typeName}.txt: ${msg}`);
}

export function parseGliderType(text: string, typeName: string, typeID: number): GliderType {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter((l) => l.length > 0);

  let i = 0;
  const turn = /^TURN:\s*(\S+)/.exec(lines[i++] ?? '');
  if (!turn) fail(typeName, 'unable to read turn radius');
  const turnRadius = parseFloat(turn[1]);

  const polarLine = /^POLAR:(.*)$/.exec(lines[i++] ?? '');
  if (!polarLine) fail(typeName, 'unable to read polar');
  const polar = polarLine[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, POLAR_LEN)
    .map((pair) => {
      const [speed, sink] = pair.split(/\s+/).map(parseFloat);
      return [speed, sink] as [number, number];
    });
  if (polar.length !== POLAR_LEN) fail(typeName, 'polar needs two <speed> <sink> pairs');

  if (!/^OBJ3D:/.test(lines[i++] ?? '')) fail(typeName, 'unable to read OBJ3D');
  const num = parseInt(lines[i++] ?? '', 10);

  const polygons: PolygonDef[] = [];
  let shadows = 0;
  for (let n = 0; n < num; n++) {
    const m = /^([tf])\s+([tf])\s+"([0-9a-fA-F]+)"\s+(.*)$/.exec(lines[i++] ?? '');
    if (!m) fail(typeName, `unable to parse polygon ${n}`);
    const hex = parseInt(m[3], 16);
    const color: RGB = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    const points = m[4]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const [x, y, z] = s.split(/\s+/).map(parseFloat);
        return [x, y, z] as Vec3;
      });
    let shadow = m[1] === 't';
    if (shadow) {
      if (shadows >= MAX_SHADOWS) shadow = false;
      else shadows++;
    }
    polygons.push({ points, color, doubleSided: m[2] === 't', shadow });
  }

  return { typeName, typeID, turnRadius, polar, polygons };
}

/** Loads the four glider types (pg, hg, sp, balloon), as GliderManager.initTypes(). */
export function loadGliderTypes(): GliderType[] {
  return TYPE_FILES.map((name, id) => parseGliderType(GLIDER_FILES[name], name, id));
}
