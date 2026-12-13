/**
 * Bit-exact port of java.util.Random.
 *
 * The original game seeds its thermal triggers with `new Random(0)` so that
 * every game starts with the same sky. Reproducing Java's generator means the
 * web version gets the very same thermal map as the 2003 applet.
 */
const MULTIPLIER = BigInt('0x5DEECE66D');
const ADDEND = BigInt(0xb);
const MASK = (BigInt(1) << BigInt(48)) - BigInt(1);

export class JavaRandom {
  private seed: bigint;
  private nextNextGaussian = 0;
  private haveNextNextGaussian = false;

  constructor(seed: number) {
    this.seed = (BigInt(seed) ^ MULTIPLIER) & MASK;
  }

  private next(bits: number): number {
    this.seed = (this.seed * MULTIPLIER + ADDEND) & MASK;
    // (int) (seed >>> (48 - bits)) — bits <= 32 so this fits a signed int
    return Number(this.seed >> BigInt(48 - bits)) | 0;
  }

  nextFloat(): number {
    return this.next(24) / (1 << 24);
  }

  nextDouble(): number {
    return (this.next(26) * 134217728 + this.next(27)) / 9007199254740992;
  }

  nextGaussian(): number {
    if (this.haveNextNextGaussian) {
      this.haveNextNextGaussian = false;
      return this.nextNextGaussian;
    }
    let v1: number;
    let v2: number;
    let s: number;
    do {
      v1 = 2 * this.nextDouble() - 1;
      v2 = 2 * this.nextDouble() - 1;
      s = v1 * v1 + v2 * v2;
    } while (s >= 1 || s === 0);
    const multiplier = Math.sqrt((-2 * Math.log(s)) / s);
    this.nextNextGaussian = v2 * multiplier;
    this.haveNextNextGaussian = true;
    return v1 * multiplier;
  }
}
