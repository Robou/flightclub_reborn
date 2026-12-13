/**
 * Port of Cloud.LifeCycle (inner class in Cloud.java).
 * A cloud grows, matures, then decays.
 *
 *   r
 *   |     .---------.
 *   |   /             \
 *   | /                 \
 *   .-----.---------.-----.----> t
 *  0  grow   mature   decay
 */
export class LifeCycle {
  t0: number;
  age = 0;
  grow: number;
  mature: number;
  decay: number;
  frozen = false;

  static readonly TIME_UNIT = 15;

  constructor(t: number, lifeSpan: number) {
    this.t0 = t;
    this.grow = lifeSpan / 3;
    this.mature = this.grow + lifeSpan / 3;
    this.decay = lifeSpan;
  }

  tick(t: number): void {
    if (!this.frozen) this.age = t - this.t0;
  }

  isGrowing(): boolean { return this.age < this.grow; }
  isMature(): boolean { return this.age >= this.grow && this.age <= this.mature; }
  isDecaying(): boolean { return this.age > this.mature; }
  isDead(): boolean { return this.age > this.decay; }
  notBorn(): boolean { return this.age < 0; }
  isActive(): boolean { return this.age < this.mature + (this.decay - this.mature) / 2; }

  freeze(): void {
    this.age = 0.99 * this.grow;
    this.frozen = true;
  }

  /** Returns 1 → -1 as cloud decays. */
  liftFudge(): number {
    if (this.age > this.decay) return 0;
    if (this.age < this.mature) return 1;
    return 1 - ((this.age - this.mature) * 2) / (this.decay - this.mature);
  }
}
