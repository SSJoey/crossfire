import type { HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import { PICKUP_IDS, type ArmedId, type HeroStatus, type PickupId } from '../types';
import { damageTaken } from './abilities';
import { auraDamageMul } from './auras';
import type { Pos } from './movement';

/**
 * Power-up rules (stage 1d; NOTES.md 2026-11-10). Pure: the random numbers come in as `u` in
 * [0, 1), so the server's seeded generator decides and the tests can pick any value.
 */

/** Distance from the centre where a crate lands: 1.8–4.2 m past the ring edge. */
export function crateDistance(u: number, t: Tuning = TUNING): number {
  const p = t.pickups;
  return t.ring.radius + p.spawnPastEdgeMin + u * (p.spawnPastEdgeMax - p.spawnPastEdgeMin);
}

/** Seconds until the next crate: 9–13 s. */
export function nextCrateDelay(u: number, t: Tuning = TUNING): number {
  const p = t.pickups;
  return p.crateIntervalMinSec + u * (p.crateIntervalMaxSec - p.crateIntervalMinSec);
}

/** A crate's power-up, each of the four at even odds. */
export function crateKind(u: number): PickupId {
  const i = Math.min(PICKUP_IDS.length - 1, Math.max(0, Math.floor(u * PICKUP_IDS.length)));
  return PICKUP_IDS[i]!;
}

export interface Grabber {
  x: number;
  z: number;
  status: HeroStatus;
  /** The unused crate in the slot, or ''. */
  crate: PickupId | '';
  /** An armed gun or mortar still holds the slot. */
  armed: ArmedId;
}

/** The slot is full while it holds a crate or a gun/mortar is armed (flak frees it at once). */
export function slotFull(g: Grabber): boolean {
  return g.crate !== '' || g.armed !== '';
}

/**
 * Who takes the crate at (cx, cz): the nearest standing hero with a free slot within the grab
 * radius. On a tie, the lower index wins (heroes are in join order). Returns -1 for nobody.
 */
export function resolveGrab(
  cx: number,
  cz: number,
  heroes: ArrayLike<Grabber>,
  radius: number = TUNING.pickups.grabRadius,
): number {
  let best = -1;
  let bestD2 = radius * radius + 1e-9;
  for (let i = 0; i < heroes.length; i++) {
    const h = heroes[i]!;
    if (h.status !== 'standing' || slotFull(h)) continue;
    const d2 = (h.x - cx) ** 2 + (h.z - cz) ** 2;
    if (d2 < bestD2 - 1e-12) {
      bestD2 = d2;
      best = i;
    }
  }
  return best;
}

/** R needs a standing hero holding a crate, with nothing armed. */
export function canUseSlot(status: HeroStatus, crate: PickupId | '', armed: ArmedId): boolean {
  return status === 'standing' && crate !== '' && armed === '';
}

/** Seconds from the mark until shell `k` (0-based) lands. */
export function shellImpactSec(k: number, t: Tuning = TUNING): number {
  const m = t.pickups.mortar;
  return m.firstImpactSec + k * m.shellGapSec;
}

/** A mortar mark, pulled in to the map edge if it lies outside. */
export function clampMark(x: number, z: number, out: Pos, ring = TUNING.ring): void {
  const d = Math.hypot(x, z);
  if (d > ring.mapRadius) {
    out.x = (x / d) * ring.mapRadius;
    out.z = (z / d) * ring.mapRadius;
  } else {
    out.x = x;
    out.z = z;
  }
}

/** HP after steroids: +40% of max HP, never above max. */
export function steroidsHp(hp: number, maxHp: number, t: Tuning = TUNING): number {
  return Math.min(maxHp, hp + maxHp * t.pickups.steroids.healFrac);
}

/** The flak vest's multiplier on enemy hits while it runs (`flakT` = time left). */
export function flakMul(flakT: number, t: Tuning = TUNING): number {
  return flakT > 0 ? t.pickups.flak.damageTakenMul : 1;
}

/**
 * Damage an enemy hit does to a hero: Bastion's Steadfast and Stone skin, the flak vest, and
 * Bulwark if the hero stands in one (`auras`, stage 1d.3; packed with its level, stage 2d).
 * `level` is the hero's own (Steadfast). Every factor multiplies.
 */
export function heroDamageTaken(
  amount: number,
  hero: HeroId,
  stoneSkin: boolean,
  flakT: number,
  auras = 0,
  t: Tuning = TUNING,
  level = 1,
): number {
  return damageTaken(amount, hero, stoneSkin, t, level) * flakMul(flakT, t) * auraDamageMul(auras, t);
}
