/**
 * Zephyr's Wind walls (stage 2c, NOTES.md 2026-11-15): straight segments fixed in place that stop
 * enemy bolts (nothing else) until they run out.
 */
export interface SimWall {
  /** Stable id for the client. */
  uid: number;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  /** Seconds left. */
  remaining: number;
}

function blank(): SimWall {
  return { uid: 0, x1: 0, z1: 0, x2: 0, z2: 0, remaining: 0 };
}

/** Fixed-size pool. Active walls are items[0..count); release swaps with the last. */
export class WallPool {
  readonly items: SimWall[];
  count = 0;
  private nextUid = 1;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, blank);
  }

  spawn(x1: number, z1: number, x2: number, z2: number, durationSec: number): SimWall | null {
    if (this.count >= this.capacity) return null;
    const w = this.items[this.count++]!;
    w.uid = this.nextUid++;
    w.x1 = x1;
    w.z1 = z1;
    w.x2 = x2;
    w.z2 = z2;
    w.remaining = durationSec;
    return w;
  }

  release(i: number): void {
    if (i < 0 || i >= this.count) return;
    const last = this.count - 1;
    if (i !== last) {
      const tmp = this.items[i]!;
      this.items[i] = this.items[last]!;
      this.items[last] = tmp;
    }
    this.count--;
  }

  clear(): void {
    this.count = 0;
  }
}
