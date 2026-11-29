import type { Corpse } from '@crossfire/shared/rules/enemies3i';

/**
 * Stage 3i (NOTES.md 2026-11-30, "Stage 3i planning"): skeletons that died for good, for the bone
 * priest to raise. A fixed pool: items[0..count) are live; release swaps with the last; when it
 * is full, the oldest is overwritten.
 */
export class CorpsePool {
  readonly items: Corpse[];
  count = 0;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, () => ({
      x: 0,
      z: 0,
      kind: 'rusher' as const,
      level: 1,
      diedAt: 0,
    }));
  }

  add(x: number, z: number, kind: Corpse['kind'], level: number, diedAt: number): void {
    if (this.capacity <= 0) return;
    let c: Corpse;
    if (this.count < this.capacity) c = this.items[this.count++]!;
    else {
      let oldest = 0;
      for (let i = 1; i < this.count; i++) if (this.items[i]!.diedAt < this.items[oldest]!.diedAt) oldest = i;
      c = this.items[oldest]!;
    }
    c.x = x;
    c.z = z;
    c.kind = kind;
    c.level = level;
    c.diedAt = diedAt;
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
