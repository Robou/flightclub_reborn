import { Cloud } from './Cloud';
import { SeededRandom } from '../math/Tools3d';

// All triggers share one seeded RNG so the model is deterministic (same as Java's Random(0))
const triggerRng = new SeededRandom(0);

/**
 * Port of Trigger.java.
 *
 * A thermal trigger sits on the ground at (x, y) and releases a new
 * cloud every `cycleLength` seconds. Clouds created in the past (before
 * the trigger was loaded) are retroactively created on wakeUp.
 */
export class Trigger {
  readonly x: number;
  readonly y: number;
  thermalStrength: number;
  cycleLength: number;
  duration: number;  // fraction of cycle that cloud lives

  private phase: number;
  private nextCloudT = 0;
  private awake = false;
  private windX = 0;
  private windY = 0;

  readonly id: number;
  private static nextID = 0;

  constructor(
    x: number,
    y: number,
    thermalStrength: number,
    cycleLength: number,
    duration: number
  ) {
    this.id = Trigger.nextID++;
    this.x = x;
    this.y = y;
    this.thermalStrength = thermalStrength;
    this.cycleLength = cycleLength;
    this.duration = duration;
    this.phase = triggerRng.next() * cycleLength;
  }

  setWind(windX: number, windY: number): void {
    this.windX = windX;
    this.windY = windY;
  }

  // ─── Wake / Sleep ─────────────────────────────────────────────────────────

  wakeUp(t: number, onCloud: (c: Cloud) => void): void {
    if (this.awake) return;
    this.awake = true;
    this.initNextCycle(t);
    this.createExistingClouds(t, onCloud);
  }

  sleep(): void {
    this.awake = false;
  }

  tick(t: number, onCloud: (c: Cloud) => void): void {
    if (!this.awake) return;
    if (t >= this.nextCloudT) {
      this.spawnCloud(t, 0, onCloud);
      this.nextCloudT += this.cycleLength;
    }
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private initNextCycle(t: number): void {
    this.nextCloudT = this.phase;
    if (t > this.phase) {
      const n = Math.floor((t - this.phase) / this.cycleLength);
      this.nextCloudT = this.phase + (n + 1) * this.cycleLength;
    }
  }

  /** Retroactively create clouds that would already exist at time t. */
  private createExistingClouds(t: number, onCloud: (c: Cloud) => void): void {
    let t__ = this.nextCloudT - this.cycleLength;
    const cloudLifeSpan = Cloud.getLifeSpan(this.thermalStrength);
    while (t - t__ < cloudLifeSpan) {
      this.spawnCloud(t, t - t__, onCloud);
      t__ -= this.cycleLength;
    }
  }

  /** Creates a cloud; dt > 0 means it was born dt seconds ago (wind-offset). */
  private spawnCloud(t: number, dt: number, onCloud: (c: Cloud) => void): void {
    const MIN_STRENGTH = 0.1;
    if (this.thermalStrength < MIN_STRENGTH) return;

    const x = this.x + dt * this.windX;
    const y = this.y + dt * this.windY;
    const lifeSpan = this.duration * this.cycleLength;
    const cloud = new Cloud(x, y, this.thermalStrength, lifeSpan, t, this.windX, this.windY);
    if (dt > 0) cloud.setAge(dt);
    onCloud(cloud);
  }
}

// ─── Factory: default trigger grid (hexagon pattern from Task.java) ───────────

export function createDefaultTriggers(
  windX: number,
  windY: number,
  cloudbase: number
): Trigger[] {
  const HEXAGON = cloudbase * 7;
  const triggers: Trigger[] = [];

  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      addHexTriggers(i * HEXAGON, j * HEXAGON, HEXAGON, triggers);
    }
  }

  triggers.forEach((t) => t.setWind(windX, windY));
  return triggers;
}

function addHexTriggers(x0: number, y0: number, hex: number, out: Trigger[]): void {
  const dh = hex / 6;
  const x1 = x0 + hex;
  const y1 = y0 + hex;
  const pts: [number, number][] = [
    [x0 + hex / 2, y0 + dh],
    [x0 + hex / 2, y1 - dh],
    [x0 + dh,      y0 + 2 * dh],
    [x0 + dh,      y1 - 2 * dh],
    [x1 - dh,      y0 + 2 * dh],
    [x1 - dh,      y1 - 2 * dh],
  ];

  pts.forEach(([x, y]) => {
    const a = Math.max(0.5, 4 + triggerRng.nextGaussian() * 2);
    const strength = Math.sqrt(a);
    const lifeSpan = Cloud.getLifeSpan(strength);
    out.push(new Trigger(x, y, strength, lifeSpan, 1.0));
  });
}
