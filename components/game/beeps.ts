/**
 * Vario beeps: the four original beep0..3.wav (8-bit, 8 kHz). Decoded by
 * hand and resampled so every browser can play them; audio starts after the
 * first user gesture, as browsers require.
 */
export class BeepPlayer {
  private ctx: AudioContext | null = null;
  private buffers: (AudioBuffer | null)[] = [null, null, null, null];
  muted = false;

  constructor(private basePath: string) {}

  /** Call from a user gesture (key press, tap). */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      void this.load();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private async load(): Promise<void> {
    const ctx = this.ctx!;
    await Promise.all(
      [0, 1, 2, 3].map(async (i) => {
        try {
          const res = await fetch(`${this.basePath}/sounds/beep${i}.wav`);
          this.buffers[i] = decodeWav(ctx, await res.arrayBuffer());
        } catch {
          this.buffers[i] = null;
        }
      })
    );
  }

  play(step: number): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const buf = this.buffers[step];
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.35;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
  }
}

/** Minimal PCM WAV decoder (8 or 16 bit, mono or stereo) resampled to the context rate. */
function decodeWav(ctx: AudioContext, ab: ArrayBuffer): AudioBuffer | null {
  const dv = new DataView(ab);
  if (dv.getUint32(0, false) !== 0x52494646 || dv.getUint32(8, false) !== 0x57415645) return null; // RIFF / WAVE
  let off = 12;
  let channels = 1;
  let rate = 8000;
  let bits = 8;
  let data: DataView | null = null;
  while (off + 8 <= dv.byteLength) {
    const id = dv.getUint32(off, false);
    const size = dv.getUint32(off + 4, true);
    const body = off + 8;
    if (id === 0x666d7420) {
      // 'fmt '
      channels = dv.getUint16(body + 2, true);
      rate = dv.getUint32(body + 4, true);
      bits = dv.getUint16(body + 14, true);
    } else if (id === 0x64617461) {
      // 'data'
      data = new DataView(ab, body, Math.min(size, dv.byteLength - body));
    }
    off = body + size + (size & 1);
  }
  if (!data) return null;

  const bytes = bits / 8;
  const frames = Math.floor(data.byteLength / (bytes * channels));
  const src = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const o = i * bytes * channels;
    src[i] = bits === 8 ? (data.getUint8(o) - 128) / 128 : data.getInt16(o, true) / 32768;
  }

  const outRate = ctx.sampleRate;
  const outLen = Math.max(1, Math.round((frames * outRate) / rate));
  const buf = ctx.createBuffer(1, outLen, outRate);
  const out = buf.getChannelData(0);
  for (let i = 0; i < outLen; i++) {
    const x = (i * rate) / outRate;
    const i0 = Math.floor(x);
    const i1 = Math.min(frames - 1, i0 + 1);
    const f = x - i0;
    out[i] = src[Math.min(i0, frames - 1)] * (1 - f) + src[i1] * f;
  }
  return buf;
}
