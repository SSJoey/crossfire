/**
 * Flame step's burning strips (stage H3): from where Ember left to where she landed, for a short
 * while. Any enemy touching one takes her Kindle burn.
 */
export interface SimTrail {
  x: number;
  z: number;
  /** Unit direction and length from (x, z). */
  dirX: number;
  dirZ: number;
  length: number;
  halfWidth: number;
  /** Seconds left. */
  remaining: number;
  burnDps: number;
  burnSec: number;
  ownerId: string;
}

function blank(): SimTrail {
  return {
    x: 0,
    z: 0,
    dirX: 0,
    dirZ: 1,
    length: 0,
    halfWidth: 0,
    remaining: 0,
    burnDps: 0,
    burnSec: 0,
    ownerId: '',
  };
}

/** Fixed-size pool. Active strips are items[0..count); release swaps with the last. */
export class TrailPool {
  readonly items: SimTrail[];
  count = 0;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, blank);
  }

  /** A free strip to fill in, or null when the pool is full. */
  spawn(): SimTrail | null {
    return this.count < this.capacity ? this.items[this.count++]! : null;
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
