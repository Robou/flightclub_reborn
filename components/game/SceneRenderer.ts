import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { Vec3 } from '@/lib/math/Tools3d';
import type { RGB } from '@/lib/sim/constants';
import type { PlayableGame, RenderStyle } from '@/lib/sim/playable';

/** CameraMan.lightRay of both original engines. */
const LIGHT_RAY = (() => {
  const l = Math.hypot(1, 1, 3);
  return [1 / l, 1 / l, -3 / l];
})();
/** A 1 unit object fills the screen height from 1.1 units away (LENS_ANGLE_INVERSE). */
const LENS_TAN = 0.5 / 1.1;

/**
 * A growable triangle soup with flat per-polygon colours, rebuilt every frame
 * — the same job Obj3d did: transform, light, draw.
 */
class PolyLayer {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(0);
  private col = new Float32Array(0);
  private n = 0;

  constructor(scene: THREE.Scene, private material: THREE.Material, renderOrder: number, capacity = 6000) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.allocate(capacity);
    scene.add(this.mesh);
  }

  private allocate(capacity: number): void {
    const pos = new Float32Array(capacity * 3);
    const col = new Float32Array(capacity * 3);
    pos.set(this.pos.subarray(0, Math.min(this.pos.length, pos.length)));
    col.set(this.col.subarray(0, Math.min(this.col.length, col.length)));
    this.pos = pos;
    this.col = col;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh.geometry.dispose();
    this.mesh.geometry = geo;
  }

  begin(): void {
    this.n = 0;
  }

  vertex(p: Vec3, r: number, g: number, b: number): void {
    if (this.n * 3 + 3 > this.pos.length) this.allocate((this.pos.length / 3) * 2);
    const i = this.n * 3;
    this.pos[i] = p[0];
    this.pos[i + 1] = p[1];
    this.pos[i + 2] = p[2];
    this.col[i] = r;
    this.col[i + 1] = g;
    this.col[i + 2] = b;
    this.n++;
  }

  end(): void {
    const geo = this.mesh.geometry;
    geo.setDrawRange(0, this.n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/** Screen-space lines (Polywire) of constant pixel width, with fog. */
class WireLayer {
  readonly lines: LineSegments2;
  readonly material: LineMaterial;
  private geometry = new LineSegmentsGeometry();
  private pos = new Float32Array(0);
  private col = new Float32Array(0);
  private capacity = 0;
  private n = 0;

  constructor(scene: THREE.Scene, renderOrder: number, depthTest: boolean, capacity = 2048) {
    this.material = new LineMaterial({
      color: 0xffffff,
      vertexColors: true,
      linewidth: 1,
      worldUnits: false,
      fog: true,
      depthTest,
      depthWrite: depthTest,
    });
    this.lines = new LineSegments2(this.geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = renderOrder;
    this.allocate(capacity);
    scene.add(this.lines);
  }

  private allocate(capacity: number): void {
    const pos = new Float32Array(capacity * 6);
    const col = new Float32Array(capacity * 6);
    pos.set(this.pos.subarray(0, Math.min(this.pos.length, pos.length)));
    col.set(this.col.subarray(0, Math.min(this.col.length, col.length)));
    this.pos = pos;
    this.col = col;
    this.capacity = capacity;
    const geo = new LineSegmentsGeometry();
    geo.setPositions(pos);
    geo.setColors(col);
    this.geometry.dispose();
    this.geometry = geo;
    this.lines.geometry = geo;
  }

  begin(): void {
    this.n = 0;
  }

  segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: RGB): void {
    if (this.n >= this.capacity) this.allocate(this.capacity * 2);
    const i = this.n * 6;
    const p = this.pos;
    p[i] = ax; p[i + 1] = ay; p[i + 2] = az;
    p[i + 3] = bx; p[i + 4] = by; p[i + 5] = bz;
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    const k = this.col;
    k[i] = r; k[i + 1] = g; k[i + 2] = b;
    k[i + 3] = r; k[i + 4] = g; k[i + 5] = b;
    this.n++;
  }

  end(): void {
    const geo = this.geometry;
    geo.instanceCount = this.n;
    (geo.attributes.instanceStart as THREE.InterleavedBufferAttribute).data.needsUpdate = true;
    (geo.attributes.instanceColorStart as THREE.InterleavedBufferAttribute).data.needsUpdate = true;
    this.lines.visible = this.n > 0;
  }

  setStyle(width: number, w: number, h: number): void {
    this.material.linewidth = width;
    this.material.resolution.set(w, h);
  }

  dispose(): void {
    this.lines.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

const tmpA: Vec3 = [0, 0, 0];
const tmpB: Vec3 = [0, 0, 0];
const tmpN: Vec3 = [0, 0, 0];

/**
 * Draws the game the way the applets did: a white world, flat shaded
 * polygons lit by one fixed light, grey shadows, thin wires and fog that
 * fades everything to white beyond the focus.
 *
 * Layers: ground wires (road, markings) are drawn first without depth, as
 * the applets' layer 0. Shadows lie on a flat ground (v3.02, drawn first)
 * or drape over the hills (v3.01, drawn after the terrain, pulled forward).
 */
export class SceneRenderer {
  private shadows: PolyLayer;
  private objects: PolyLayer;
  private ground: WireLayer;
  private tails: WireLayer;
  private groundVersion = -1;
  private fog: THREE.Fog;

  constructor(private scene: THREE.Scene, private style: RenderStyle) {
    scene.background = new THREE.Color().setRGB(1, 1, 1);
    this.fog = new THREE.Fog(new THREE.Color().setRGB(1, 1, 1), 1, 100);
    scene.fog = this.fog;

    const terrain = style.shadowMode === 'terrain';
    this.shadows = new PolyLayer(
      scene,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        depthTest: terrain,
        depthWrite: false,
        polygonOffset: terrain,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -8,
      }),
      terrain ? 3 : 0,
      600
    );
    this.ground = new WireLayer(scene, 1, false);
    this.objects = new PolyLayer(scene, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 2);
    this.tails = new WireLayer(scene, 4, true);
  }

  sync(game: PlayableGame, camera: THREE.PerspectiveCamera, width: number, height: number): void {
    const view = game.cameraView();
    const eye = view.eye;
    const focus = view.focus;

    // camera: eye looking at focus, z up
    camera.up.set(0, 0, 1);
    let fy = focus[1];
    if (Math.abs(eye[0] - focus[0]) < 1e-6 && Math.abs(eye[1] - fy) < 1e-6) fy += 1e-4; // straight down
    camera.position.set(eye[0], eye[1], eye[2]);
    camera.lookAt(focus[0], fy, focus[2]);
    const tanHalf = LENS_TAN * Math.max(1, height / Math.max(1, width)); // portrait: keep the width
    const fov = (2 * Math.atan(tanHalf) * 180) / Math.PI;
    if (camera.fov !== fov || camera.near !== 0.02) {
      camera.fov = fov;
      camera.near = 0.02;
      camera.far = 2000;
      camera.updateProjectionMatrix();
    }

    // fog starts at the focus and is total depthOfVision beyond it
    const d = Math.hypot(eye[0] - focus[0], eye[1] - focus[1], eye[2] - focus[2]);
    this.fog.near = d;
    this.fog.far = d + view.depthOfVision;

    // polygons
    this.objects.begin();
    this.shadows.begin();
    game.emitObjects({
      polygon: (pts, color, doubleSided) => this.polygon(this.objects, pts, color, doubleSided, eye),
      shadow: (pts, color) => this.polygon(this.shadows, pts, color, false, eye),
    });
    this.objects.end();
    this.shadows.end();

    // wires
    const lw = Math.min(2.5, Math.max(1, (Math.min(width, height) / 370) * 0.8));
    this.ground.setStyle(lw, width, height);
    this.tails.setStyle(lw, width, height);

    const version = game.groundVersion();
    if (version !== this.groundVersion) {
      this.groundVersion = version;
      this.ground.begin();
      game.emitGroundWires({
        wire: (pts, color, closed) => {
          const n = closed ? pts.length : pts.length - 1;
          for (let i = 0; i < n; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            this.ground.segment(a[0], a[1], a[2], b[0], b[1], b[2], color);
          }
        },
      });
      this.ground.end();
    }

    this.tails.begin();
    game.emitTails((pts, a, b, color) => {
      this.tails.segment(pts[a * 3], pts[a * 3 + 1], pts[a * 3 + 2], pts[b * 3], pts[b * 3 + 1], pts[b * 3 + 2], color);
    });
    this.tails.end();
  }

  /**
   * Back-face test and lighting as the applets did: one normal per polygon
   * from its first points; single sided polygons facing away are skipped,
   * double sided ones turn their normal towards the eye.
   */
  private polygon(layer: PolyLayer, pts: Vec3[], color: RGB, doubleSided: boolean, eye: Vec3): void {
    if (pts.length < 3) return;
    const p0 = pts[0];
    const p1 = pts[1];
    const p2 = pts[2];
    tmpA[0] = p1[0] - p0[0]; tmpA[1] = p1[1] - p0[1]; tmpA[2] = p1[2] - p0[2];
    tmpB[0] = p2[0] - p1[0]; tmpB[1] = p2[1] - p1[1]; tmpB[2] = p2[2] - p1[2];
    tmpN[0] = tmpA[1] * tmpB[2] - tmpA[2] * tmpB[1];
    tmpN[1] = tmpA[2] * tmpB[0] - tmpA[0] * tmpB[2];
    tmpN[2] = tmpA[0] * tmpB[1] - tmpA[1] * tmpB[0];
    const len = Math.hypot(tmpN[0], tmpN[1], tmpN[2]);
    if (len === 0 || !Number.isFinite(len)) return;
    const k = this.style.normalSign / len;
    let nx = tmpN[0] * k;
    let ny = tmpN[1] * k;
    let nz = tmpN[2] * k;

    const facing = nx * (p0[0] - eye[0]) + ny * (p0[1] - eye[1]) + nz * (p0[2] - eye[2]);
    if (facing >= 0) {
      if (!doubleSided) return; // back face
      nx = -nx; ny = -ny; nz = -nz;
    }

    const dot = LIGHT_RAY[0] * nx + LIGHT_RAY[1] * ny + LIGHT_RAY[2] * nz;
    let f = (-dot + 1) / 2;
    if (nz < -0.99) f += this.style.underLight; // some under lighting for clouds (1 Mar 2002)
    const amb = this.style.ambient;
    const light = Math.min(1, f * (1 - amb) + amb);
    const r = (color[0] * light) / 255;
    const g = (color[1] * light) / 255;
    const b = (color[2] * light) / 255;

    for (let n = 1; n < pts.length - 1; n++) {
      layer.vertex(p0, r, g, b);
      layer.vertex(pts[n], r, g, b);
      layer.vertex(pts[n + 1], r, g, b);
    }
  }

  dispose(): void {
    this.shadows.dispose();
    this.objects.dispose();
    this.ground.dispose();
    this.tails.dispose();
    this.scene.fog = null;
  }
}
