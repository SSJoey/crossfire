/**
 * Placed ultimates (stage 2e, NOTES.md 2026-11-17): Ember's Meteor mark (lands when it runs out)
 * and Bastion's Fortress dome (fixed in place until it runs out).
 */
export type UltKind = 'meteor' | 'fortress';

export interface SimUlt {
  /** Stable id for the client. */
  uid: number;
  kind: UltKind;
  x: number;
  z: number;
  /** Seconds left. */
  remaining: number;
  /** The caster (kill credit for Meteor). */
  ownerId: string;
}

function blank(): SimUlt {
  return { uid: 0, kind: 'meteor', x: 0, z: 0, remaining: 0, ownerId: '' };
}

/** Fixed-size pool. Active ones are items[0..count); release swaps with the last. */
export class UltPool {
  readonly items: SimUlt[];
  count = 0;
  private nextUid = 1;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, blank);
  }

  spawn(kind: UltKind, x: number, z: number, durationSec: number, ownerId: string): SimUlt | null {
    if (this.count >= this.capacity) return null;
    const u = this.items[this.count++]!;
    u.uid = this.nextUid++;
    u.kind = kind;
    u.x = x;
    u.z = z;
    u.remaining = durationSec;
    u.ownerId = ownerId;
    return u;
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
