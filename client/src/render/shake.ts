import { TUNING } from '@crossfire/shared/tuning';

/**
 * Camera shake on a fuse (look test). The amount decays with the frame's dt, so a paused frame
 * (dt 0) holds it; the offset is random within the amount on both ground axes.
 */
export class Shake {
  amount = 0;

  constructor(private readonly rng: () => number = Math.random) {}

  /** A new shake keeps the larger of the two. */
  add(amount: number): void {
    if (amount > this.amount) this.amount = amount;
  }

  step(dt: number, out: { x: number; z: number }): void {
    if (dt > 0) {
      this.amount *= Math.exp(-TUNING.client.combo.shakeDecayPerSec * dt);
      if (this.amount < 0.002) this.amount = 0;
    }
    if (this.amount === 0) {
      out.x = 0;
      out.z = 0;
      return;
    }
    if (dt <= 0) return;
    out.x = (this.rng() * 2 - 1) * this.amount;
    out.z = (this.rng() * 2 - 1) * this.amount;
  }

  clear(): void {
    this.amount = 0;
  }
}
