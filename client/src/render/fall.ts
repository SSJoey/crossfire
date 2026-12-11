import { TUNING } from '@crossfire/shared/tuning';

const F = TUNING.client.plateau.fall;
const TIP = (F.tipDeg * Math.PI) / 180;

/**
 * Stage 6b2 (NOTES.md "Stage 6b2 planning"): one unit's falling cue. Fed the drawn ground under the
 * unit each frame; when it drops more than `minDrop` m at once (off the Plateau's cliff or a ramp's
 * side), the unit is drawn falling: `y` m above the ground, (drop) × (1 − t²) over `sec` s. A
 * skeleton (`tips`) also leans `tip` rad outward and squashes on landing; a hero only drops. The
 * sideways motion stays the server's. Allocation-free.
 */
export class Fall {
  /** Drawn height above the ground (m). */
  y = 0;
  /** Lean outward (rad). */
  tip = 0;
  /** Height scale (1 = none). */
  squash = 1;
  /** True for the one frame the unit lands. */
  landed = false;
  private prev = NaN;
  private t = -1;
  private drop = 0;
  private squashT = -1;

  constructor(private readonly tips: boolean) {}

  get falling(): boolean {
    return this.t >= 0;
  }

  reset(): void {
    this.prev = NaN;
    this.t = -1;
    this.squashT = -1;
    this.y = this.tip = 0;
    this.squash = 1;
    this.landed = false;
  }

  /** One frame (`dt` s) with the drawn ground `gy` under the unit. */
  step(dt: number, gy: number): void {
    this.landed = false;
    const fell = this.prev - gy;
    this.prev = gy;
    if (fell > F.minDrop) {
      // From where it was drawn (a second fall mid-air starts from its drawn height).
      this.drop = fell + this.y;
      this.t = 0;
    } else if (this.t >= 0) {
      this.t += dt;
    }
    if (this.squashT >= 0) {
      this.squashT += dt;
      if (this.squashT >= F.squashSec) this.squashT = -1;
    }
    if (this.t >= F.sec) {
      this.t = -1;
      this.landed = true;
      if (this.tips) this.squashT = 0;
    }
    if (this.t >= 0) {
      const k = this.t / F.sec;
      this.y = this.drop * (1 - k * k);
      this.tip = this.tips ? TIP * k : 0;
    } else {
      this.y = 0;
      this.tip = 0;
    }
    this.squash = this.squashT >= 0 ? F.squash + (1 - F.squash) * (this.squashT / F.squashSec) : 1;
  }
}
