/**
 * Placed ultimates (stage 2e, NOTES.md 2026-11-17): Ember's Meteor mark (lands when it runs out)
 * Bastion's Fortress dome (fixed in place until it runs out) and, stage H4b, each pillar of
 * Quarry's Rampart. Stage M1: a Mortar Mage's lob mark (its own pool, `World.lobs`; it lands when it
 * runs out, `ownerId` is the caster's uid as a string).
 */
export type UltKind = 'meteor' | 'fortress' | 'pillar' | 'lob';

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
  /** A pillar: seconds until it is solid, its cast and its place along the arc. */
  riseT: number;
  group: number;
  seq: number;
}

function blank(): SimUlt {
  return { uid: 0, kind: 'meteor', x: 0, z: 0, remaining: 0, ownerId: '', riseT: 0, group: 0, seq: 0 };
}

/** Fixed-size pool. Active ones are items[0..count); release swaps with the last. */
export class UltPool {
  readonly items: SimUlt[];
  count = 0;
  private nextUid = 1;

  /** `uidBase`: where this pool's ids start (two pools synced into one map need different ranges). */
  constructor(
    readonly capacity: number,
    uidBase = 1,
  ) {
    this.nextUid = uidBase;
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
    u.riseT = 0;
    u.group = 0;
    u.seq = 0;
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
