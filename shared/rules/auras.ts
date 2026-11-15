import type { HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import { AURA_BITS, type HeroStatus } from '../types';

/**
 * Hero auras (stage 1d.3, NOTES.md 2026-11-11). Every hero gives off a fixed aura:
 * - Heat (Ember): risen enemies within 4 m take 3 dmg/s, on top of a Kindle burn;
 * - Bulwark (Bastion): allies within 5 m take 15% less from enemy hits;
 * - Wellspring (Tide): allies within 5 m gain 3 HP/s, inside the ring or out;
 * - Gust (Gale): allies within 5 m make basic attacks 10% faster.
 * Stage 2c (NOTES.md 2026-11-15):
 * - Fury (Brand): allies within 5 m deal 10% more with basic attacks (multiplies with Gust);
 * - Quicksand (Quarry): risen enemies within 4 m move 15% slower (enemy-side, like Heat);
 * - Mist (Surge): allies within 5 m run Q and E cooldowns 10% faster;
 * - Farsight (Zephyr): allies within 5 m get 15% more bolt range and swing reach.
 * Only standing heroes give off an aura, and only standing heroes receive one; the owner counts
 * as an ally. Each kind counts once per target, so two Bastions still give ×0.85.
 */
export interface AuraSource {
  heroId: HeroId;
  x: number;
  z: number;
  status: HeroStatus;
}

export interface AuraTarget {
  x: number;
  z: number;
  status: HeroStatus;
}

/** True if (dx, dz) is within `radius` (the edge counts as inside). */
export function inAura(dx: number, dz: number, radius: number): boolean {
  return dx * dx + dz * dz <= radius * radius + 1e-9;
}

/** The ally aura a hero gives off, as its bit (Heat and Quicksand work on enemies: 0). */
function auraBit(heroId: HeroId): number {
  switch (heroId) {
    case 'bastion':
      return AURA_BITS.bulwark;
    case 'tide':
      return AURA_BITS.wellspring;
    case 'gale':
      return AURA_BITS.gust;
    case 'brand':
      return AURA_BITS.fury;
    case 'surge':
      return AURA_BITS.mist;
    case 'zephyr':
      return AURA_BITS.farsight;
    default:
      return 0;
  }
}

/** The radius of a hero's aura. */
export function auraRadiusOf(heroId: HeroId, t: Tuning = TUNING): number {
  return t.heroes[heroId].aura.radius;
}

/** The ally auras `target` stands in, as `AURA_BITS`. */
export function auraMask(target: AuraTarget, sources: readonly AuraSource[], t: Tuning = TUNING): number {
  if (target.status !== 'standing') return 0;
  let mask = 0;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    if (s.status !== 'standing') continue;
    const bit = auraBit(s.heroId);
    if (bit === 0 || (mask & bit) !== 0) continue;
    if (inAura(s.x - target.x, s.z - target.z, auraRadiusOf(s.heroId, t))) mask |= bit;
  }
  return mask;
}

/** Bulwark's factor on enemy hits (1 without it). */
export function auraDamageMul(mask: number, t: Tuning = TUNING): number {
  return (mask & AURA_BITS.bulwark) !== 0 ? t.heroes.bastion.aura.damageTakenMul : 1;
}

/** Wellspring's HP per second (0 without it). */
export function auraRegen(mask: number, t: Tuning = TUNING): number {
  return (mask & AURA_BITS.wellspring) !== 0 ? t.heroes.tide.aura.regenPerSec : 0;
}

/** A basic attack's interval under Gust (the gun and mortar never use this). */
export function auraAttackInterval(intervalSec: number, mask: number, t: Tuning = TUNING): number {
  return (mask & AURA_BITS.gust) !== 0 ? intervalSec / t.heroes.gale.aura.attackRateMul : intervalSec;
}

/** True if an enemy at (x, z) is within the Heat of a standing Ember. */
export function inHeat(x: number, z: number, sources: readonly AuraSource[], t: Tuning = TUNING): boolean {
  const r = t.heroes.ember.aura.radius;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    if (s.heroId === 'ember' && s.status === 'standing' && inAura(s.x - x, s.z - z, r)) return true;
  }
  return false;
}

/** Fury's factor on a basic attack's damage (1 without it). Never the gun or mortar. */
export function auraBasicDamageMul(mask: number, t: Tuning = TUNING): number {
  return (mask & AURA_BITS.fury) !== 0 ? t.heroes.brand.aura.basicDamageMul : 1;
}

/** Mist's rate for the Q and E cooldowns (1 without it). Not basic attacks, the flare or the pause. */
export function auraCooldownRate(mask: number, t: Tuning = TUNING): number {
  return (mask & AURA_BITS.mist) !== 0 ? t.heroes.surge.aura.cooldownRateMul : 1;
}

/** Farsight's factor on bolt range and swing reach, aim assist included (1 without it). Not the gun. */
export function auraRangeMul(mask: number, t: Tuning = TUNING): number {
  return (mask & AURA_BITS.farsight) !== 0 ? t.heroes.zephyr.aura.rangeMul : 1;
}

/** True if an enemy at (x, z) is within the Quicksand of a standing Quarry (stage 2c). */
export function inQuicksand(
  x: number,
  z: number,
  sources: readonly AuraSource[],
  t: Tuning = TUNING,
): boolean {
  const r = t.heroes.quarry.aura.radius;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    if (s.heroId === 'quarry' && s.status === 'standing' && inAura(s.x - x, s.z - z, r)) return true;
  }
  return false;
}
