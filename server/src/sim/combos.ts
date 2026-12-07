import { COMBOS, type ComboEffect, type ComboId } from '@crossfire/shared/heroes';
import type { ComboShape } from '@crossfire/shared/rules/combos';

/** A fused combo on the ground (stage 1c). */
export interface SimCombo {
  /** Stable id for the client. */
  uid: number;
  kind: ComboId;
  effect: ComboEffect;
  shape: ComboShape;
  /** Centre (Firestorm's zone drifts). */
  x: number;
  z: number;
  /** Unit direction of a line. */
  dirX: number;
  dirZ: number;
  /** Seconds since the fuse, and the total life. */
  age: number;
  life: number;
  /** The older zone's owner, then the newer one's (names at cast time). */
  nameA: string;
  nameB: string;
  /** Stage 1f: the newer caster's hero id, credited with the combo's kills. */
  creditId: string;
  /** Stage 2h: the older zone's owner, who also sees the combo's damage numbers (no kill credit). */
  partnerId: string;
  /** Enemy uids a burst has already hit (each enemy is hit once): hits[0..hitCount). */
  readonly hits: Int32Array;
  hitCount: number;
  /** Conflagration: the sim times of its latest death bursts (the per-second limit, as Flashpoint's). */
  readonly burstAt: number[];
}

export interface ComboSpawn {
  kind: ComboId;
  shape: ComboShape;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  life: number;
  nameA: string;
  nameB: string;
  creditId: string;
  partnerId: string;
}

/** Fixed-size pool of combos. Active ones are items[0..count); release swaps with the last. */
export class ComboPool {
  readonly items: SimCombo[];
  count = 0;
  private nextUid = 1;

  constructor(
    readonly capacity: number,
    enemyCap: number,
  ) {
    this.items = Array.from({ length: capacity }, () => ({
      uid: 0,
      kind: 'steam' as ComboId,
      effect: 'blind' as ComboEffect,
      shape: 'line' as ComboShape,
      x: 0,
      z: 0,
      dirX: 0,
      dirZ: 1,
      age: 0,
      life: 0,
      nameA: '',
      nameB: '',
      creditId: '',
      partnerId: '',
      hits: new Int32Array(enemyCap),
      hitCount: 0,
      burstAt: [],
    }));
  }

  get full(): boolean {
    return this.count >= this.capacity;
  }

  spawn(s: ComboSpawn): SimCombo | null {
    if (this.full) return null;
    const c = this.items[this.count++]!;
    c.uid = this.nextUid++;
    c.kind = s.kind;
    c.effect = COMBOS[s.kind].effect;
    c.shape = s.shape;
    c.x = s.x;
    c.z = s.z;
    c.dirX = s.dirX;
    c.dirZ = s.dirZ;
    c.age = 0;
    c.life = s.life;
    c.nameA = s.nameA;
    c.nameB = s.nameB;
    c.creditId = s.creditId;
    c.partnerId = s.partnerId;
    c.hitCount = 0;
    c.burstAt.length = 0;
    return c;
  }

  /** True if the burst has hit this enemy; otherwise records the hit and returns false. */
  hitOnce(c: SimCombo, enemyUid: number): boolean {
    for (let i = 0; i < c.hitCount; i++) if (c.hits[i] === enemyUid) return true;
    if (c.hitCount < c.hits.length) c.hits[c.hitCount++] = enemyUid;
    return false;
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
