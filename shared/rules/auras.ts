import { heroKit, type HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import { clampLevel } from './levels';
import { AURA_BITS, type HeroStatus } from '../types';

/**
 * Hero auras (stage 1d.3, NOTES.md 2026-11-11; stage H2, NOTES.md 2026-12-02). Every hero gives
 * off a fixed aura to the standing allies within its radius:
 * - Kindling (Ember, 5 m): allies' basic hits set the enemy burning, with Kindle's burn; and
 *   risen enemies within it take 3 dmg/s (2026-12-04; `heatLevel`, not part of the packed mask);
 * - Bulwark (Bastion, 5 m): enemy hits do 20% less;
 * - Wellspring (Tide, 5 m): +5 HP/s;
 * - Gust (Gale, 5 m): basic attacks 15% faster;
 * - Kindled fury (Brand, 5 m): basic attacks deal +20% to a burning enemy, +5% to others;
 * - Prospector (Quarry, 7 m): the killer's kill XP +25%;
 * - Mist (Surge, 5 m): Q and E cooldowns 20% faster (a Q never below its zone's duration);
 * - Piercing winds (Zephyr, 5 m): basic bolts go through the first enemy for 50%.
 * Kindling, Bulwark and Kindled fury are for allies only (the owner gets none); the others count
 * the owner too. Only standing heroes give off an aura, and only standing heroes receive one.
 * Each kind counts once per target, so two Bastions still give ×0.8.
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
  /** Stage H4b: in a Flurry (gives and gets no aura). */
  away?: boolean;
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
  away?: boolean;
}

/** True if (dx, dz) is within `radius` (the edge counts as inside). */
export function inAura(dx: number, dz: number, radius: number): boolean {
  return dx * dx + dz * dz <= radius * radius + 1e-9;
}

/** The aura a hero gives off, as its bit. */
function auraBit(heroId: HeroId): number {
  switch (heroId) {
    case 'ember':
      return AURA_BITS.kindling;
    case 'bastion':
      return AURA_BITS.bulwark;
    case 'tide':
      return AURA_BITS.wellspring;
    case 'gale':
      return AURA_BITS.gust;
    case 'brand':
      return AURA_BITS.kindledFury;
    case 'quarry':
      return AURA_BITS.prospector;
    case 'surge':
      return AURA_BITS.mist;
    case 'zephyr':
      return AURA_BITS.piercing;
  }
}

/** Kinds that never reach their own source (stage H2): the owner gets none of it. */
const ALLIES_ONLY = AURA_BITS.kindling | AURA_BITS.bulwark | AURA_BITS.kindledFury;

/** The radius of a hero's aura. */
export function auraRadiusOf(heroId: HeroId, t: Tuning = TUNING): number {
  return t.heroes[heroId].aura.radius;
}

/**
 * The ally auras `target` stands in, packed with their levels (see the top of this file). A source
 * that is the target itself (the same object) counts, except for the allies-only kinds.
 */
export function auraMask(target: AuraTarget, sources: readonly AuraSource[], t: Tuning = TUNING): number {
  if (target.status !== 'standing' || target.away) return 0;
  let packed = 0;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    if (s.status !== 'standing' || s.away) continue;
    const bit = auraBit(s.heroId);
    if ((bit & ALLIES_ONLY) !== 0 && (s as object) === (target as object)) continue;
    const level = clampLevel(s.level ?? 1, t);
    if (auraLevel(packed, bit) >= level) continue;
    if (inAura(s.x - target.x, s.z - target.z, auraRadiusOf(s.heroId, t)))
      packed = withLevel(packed, bit, level);
  }
  return packed;
}

/**
 * The damage in Ember's aura (2026-12-04): the highest level of a standing Ember within its radius
 * of (x, z), or 0. With `out`, the index of that source in `sources` (the first at that level).
 */
export function heatLevel(
  x: number,
  z: number,
  sources: readonly AuraSource[],
  t: Tuning = TUNING,
  out?: { index: number },
): number {
  let best = 0;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i]!;
    if (s.heroId !== 'ember' || s.status !== 'standing' || s.away) continue;
    const level = clampLevel(s.level ?? 1, t);
    if (level <= best || !inAura(s.x - x, s.z - z, t.heroes.ember.aura.radius)) continue;
    best = level;
    if (out) out.index = i;
  }
  return best;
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

/**
 * Kindled fury's bonus on a basic attack (0 without it): `burningBonus` to a burning enemy,
 * `otherBonus` to any other. A bonus, not a multiplier: it adds with Rockfall's (rule 3).
 */
export function auraFuryBonus(packed: number, burning: boolean, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.kindledFury);
  if (l === 0) return 0;
  const a = heroKit('brand', l, t).aura;
  return burning ? a.burningBonus : a.otherBonus;
}

/** Kindling's burn (Ember's Kindle at the aura's level) or null without it. Allocation-free. */
export function auraBurn(packed: number, t: Tuning = TUNING): { burnDps: number; burnSec: number } | null {
  const l = auraLevel(packed, AURA_BITS.kindling);
  return l > 0 ? heroKit('ember', l, t).passive : null;
}

/** Prospector's factor on a kill's XP (1 without it). */
export function auraXpMul(packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.prospector);
  return l > 0 ? 1 + heroKit('quarry', l, t).aura.xpBonus : 1;
}

/** Piercing winds: the share of a bolt's damage that goes on through the first enemy (0 without it). */
export function auraPierceFrac(packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.piercing);
  return l > 0 ? heroKit('zephyr', l, t).aura.pierceFrac : 0;
}

/** Mist's rate for the Q and E cooldowns (1 without it). Not basic attacks, the flare or the pause. */
export function auraCooldownRate(packed: number, t: Tuning = TUNING): number {
  const l = auraLevel(packed, AURA_BITS.mist);
  return l > 0 ? heroKit('surge', l, t).aura.cooldownRateMul : 1;
}

/**
 * The rate a Q cooldown runs at (rule 5, the Mist floor): `rate` (Mist), held so that a cooldown of
 * `baseSec` is never cut below the zone's `zoneSec`. A Q already at or below its zone's duration
 * gets no cut. Pure; the server uses it for every Q.
 */
export function qCooldownRate(rate: number, baseSec: number, zoneSec: number): number {
  const cap = Math.max(1, baseSec / Math.max(zoneSec, 1e-9));
  return Math.min(rate, cap);
}
