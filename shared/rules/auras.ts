import { heroKit, type HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import { clampLevel } from './levels';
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
 *
 * Stage 2d (NOTES.md 2026-11-16): an aura is as strong as its source's level, and a kind counts
 * at the highest level among the sources in range. `auraMask` packs that per kind: the low byte
 * is the Phase 1 mask (in the aura at level 1 or more), bits 8–15 mark level 2 or more, bits 16–23
 * level 3. A plain old mask therefore still reads as level 1.
 */
export interface AuraSource {
  heroId: HeroId;
  x: number;
  z: number;
  status: HeroStatus;
  /** The source hero's level (missing = 1). */
  level?: number;
}

/** Where the "level 2 or more" and "level 3" bytes of a packed aura word start. */
const L2_SHIFT = 8;
const L3_SHIFT = 16;

/** The level (0 = not in it) of the aura kind `bit` in a packed word from `auraMask`. */
export function auraLevel(packed: number, bit: number): number {
  if ((packed & bit) === 0) return 0;
  if ((packed & (bit << L3_SHIFT)) !== 0) return 3;
  return (packed & (bit << L2_SHIFT)) !== 0 ? 2 : 1;
}

/** `packed` with the kind `bit` at `level` or more (levels only go up). */
function withLevel(packed: number, bit: number, level: number): number {
  let p = packed | bit;
  if (level >= 2) p |= bit << L2_SHIFT;
  if (level >= 3) p |= bit << L3_SHIFT;
  return p;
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

/** The ally auras `target` stands in, packed with their levels (see the top of this file). */
export function auraMask(target: AuraTarget, sources: readonly AuraSource[], t: Tuning = TUNING): number {
  if (target.status !== 'standing') return 0;
  let packed = 0;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    if (s.status !== 'standing') continue;
    const bit = auraBit(s.heroId);
    if (bit === 0) continue;
    const level = clampLevel(s.level ?? 1, t);
    if (auraLevel(packed, bit) >= level) continue;
    if (inAura(s.x - target.x, s.z - target.z, auraRadiusOf(s.heroId, t)))
      packed = withLevel(packed, bit, level);
  }
  return packed;
}

/** Bulwark's factor on enemy hits (1 without it). */
export function auraDamageMul(packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.bulwark);
  return l > 0 ? heroKit('bastion', l, t).aura.damageTakenMul : 1;
}

/** Wellspring's HP per second (0 without it). */
export function auraRegen(packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.wellspring);
  return l > 0 ? heroKit('tide', l, t).aura.regenPerSec : 0;
}

/** A basic attack's interval under Gust (the gun and mortar never use this). */
export function auraAttackInterval(intervalSec: number, packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.gust);
  return l > 0 ? intervalSec / heroKit('gale', l, t).aura.attackRateMul : intervalSec;
}

/** Fury's factor on a basic attack's damage (1 without it). Never the gun or mortar. */
export function auraBasicDamageMul(packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.fury);
  return l > 0 ? heroKit('brand', l, t).aura.basicDamageMul : 1;
}

/** Mist's rate for the Q and E cooldowns (1 without it). Not basic attacks, the flare or the pause. */
export function auraCooldownRate(packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.mist);
  return l > 0 ? heroKit('surge', l, t).aura.cooldownRateMul : 1;
}

/** Farsight's factor on bolt range and swing reach, aim assist included (1 without it). Not the gun. */
export function auraRangeMul(packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.farsight);
  return l > 0 ? heroKit('zephyr', l, t).aura.rangeMul : 1;
}

/**
 * The highest level of a standing `heroId` whose enemy-side aura (Heat, Quicksand) covers (x, z),
 * or 0. With `out`, the index of that source in `sources` (the first one at that level).
 */
function enemyAuraLevel(
  heroId: 'ember' | 'quarry',
  x: number,
  z: number,
  sources: readonly AuraSource[],
  t: Tuning,
  out?: { index: number },
): number {
  const r = t.heroes[heroId].aura.radius;
  let best = 0;
  if (out) out.index = -1;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    if (s.heroId !== heroId || s.status !== 'standing' || !inAura(s.x - x, s.z - z, r)) continue;
    const l = clampLevel(s.level ?? 1, t);
    if (l > best) {
      best = l;
      if (out) out.index = i;
    }
  }
  return best;
}

/** Heat (stage 2d): the highest level of a standing Ember around (x, z), or 0. */
export function heatLevel(
  x: number,
  z: number,
  sources: readonly AuraSource[],
  t: Tuning = TUNING,
  out?: { index: number },
): number {
  return enemyAuraLevel('ember', x, z, sources, t, out);
}

/** Quicksand (stage 2d): the highest level of a standing Quarry around (x, z), or 0. */
export function quicksandLevel(
  x: number,
  z: number,
  sources: readonly AuraSource[],
  t: Tuning = TUNING,
): number {
  return enemyAuraLevel('quarry', x, z, sources, t);
}

/** True if an enemy at (x, z) is within the Heat of a standing Ember. */
export function inHeat(x: number, z: number, sources: readonly AuraSource[], t: Tuning = TUNING): boolean {
  return heatLevel(x, z, sources, t) > 0;
}

/** True if an enemy at (x, z) is within the Quicksand of a standing Quarry (stage 2c). */
export function inQuicksand(
  x: number,
  z: number,
  sources: readonly AuraSource[],
  t: Tuning = TUNING,
): boolean {
  return quicksandLevel(x, z, sources, t) > 0;
}
