import type { AttackStyle, Element, ZoneId } from '@crossfire/shared/heroes';
import type { FuseZone } from '@crossfire/shared/rules/combos';

/**
 * A Q zone on the ground. It carries what a combo needs from its cast (owner name, style, cast
 * time), so a zone whose owner has left can still fuse (stage 1c, NOTES.md 2026-11-10).
 */
export interface SimZone extends FuseZone {
  /** Stable id for the client. */
  uid: number;
  ownerId: string;
  ownerName: string;
  element: Element;
  /** The effect (stage 2c): the caster's `HeroDef.zoneId`. Combos read only `element` and `style`. */
  zone: ZoneId;
  style: AttackStyle;
  x: number;
  z: number;
  /** Seconds left. */
  remaining: number;
  /** Sim time of the cast (s). */
  castAtSec: number;
  /** Fused into a combo: fading out, cannot fuse again. */
  fused: boolean;
  /** Stage 2d: the caster's level at the cast (the zone keeps it). */
  level: number;
  /** Stage H3, Storm cell: seconds since the last strike, and whom it hit (0 = nobody). */
  strikeT: number;
  lastStruck: number;
  /** Stage H3, Flashpoint: the sim times of the cast's latest bursts (its per-second limit). */
  burstAt: number[];
}

function blank(): SimZone {
  return {
    uid: 0,
    ownerId: '',
    ownerName: '',
    element: 'fire',
    zone: 'fire',
    style: 'ranged',
    x: 0,
    z: 0,
    remaining: 0,
    castAtSec: 0,
    fused: false,
    level: 1,
    strikeT: 0,
    lastStruck: 0,
    burstAt: [],
  };
}

export interface ZoneCast {
  ownerId: string;
  ownerName: string;
  element: Element;
  zone: ZoneId;
  style: AttackStyle;
  x: number;
  z: number;
  durationSec: number;
  castAtSec: number;
  /** Stage 2d: the caster's level (missing = 1). */
  level?: number;
}

/** Fixed-size pool of zones. Active ones are items[0..count); release swaps with the last. */
export class ZonePool {
  readonly items: SimZone[];
  count = 0;
  private nextUid = 1;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, blank);
  }

  spawn(c: ZoneCast): SimZone | null {
    if (this.count >= this.capacity) return null;
    const zn = this.items[this.count++]!;
    zn.uid = this.nextUid++;
    zn.ownerId = c.ownerId;
    zn.ownerName = c.ownerName;
    zn.element = c.element;
    zn.zone = c.zone;
    zn.style = c.style;
    zn.x = c.x;
    zn.z = c.z;
    zn.remaining = c.durationSec;
    zn.castAtSec = c.castAtSec;
    zn.fused = false;
    zn.level = c.level ?? 1;
    zn.strikeT = 0;
    zn.lastStruck = 0;
    zn.burstAt.length = 0;
    return zn;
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
