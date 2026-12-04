import type { HeroId, ZoneId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';

/**
 * Hero levels 1 to 3 within a run (stage 2d, NOTES.md 2026-11-16). Pure rules, shared by the
 * server and the client:
 * - an amount (HP, damage, dps, heal, regen, a slow's fraction, a knockback) is × the level factor;
 * - a multiplier scales its bonus part: 1 + (m − 1) × factor (Bulwark 0.85 → 0.8275 → 0.805);
 * - radii, durations, ranges, cooldowns, speeds, counts and every E stay at level 1;
 * - combos never scale.
 */

/** How a field grows with the level. */
export type LevelScale = 'amount' | 'bonus';

export interface LevelField {
  /** The kit block (`root` = the kit itself, e.g. maxHp). */
  block: 'root' | 'bolt' | 'melee' | 'passive' | 'aura';
  key: string;
  kind: LevelScale;
}

const f = (block: LevelField['block'], key: string, kind: LevelScale = 'amount'): LevelField => ({
  block,
  key,
  kind,
});

/** The fields each hero's level scales: health, the basic attack, the passive and the aura. */
export const HERO_LEVEL_FIELDS: Readonly<Record<HeroId, readonly LevelField[]>> = {
  ember: [f('root', 'maxHp'), f('bolt', 'damage'), f('passive', 'burnDps'), f('aura', 'dps')],
  bastion: [
    f('root', 'maxHp'),
    f('melee', 'damage'),
    f('passive', 'reflectFrac'),
    f('aura', 'damageTakenMul', 'bonus'),
  ],
  tide: [
    f('root', 'maxHp'),
    f('bolt', 'damage'),
    f('passive', 'damageDealtMul', 'bonus'),
    f('aura', 'regenPerSec'),
  ],
  gale: [
    f('root', 'maxHp'),
    f('melee', 'damage'),
    f('passive', 'perStack'),
    f('aura', 'attackRateMul', 'bonus'),
  ],
  brand: [
    f('root', 'maxHp'),
    f('melee', 'damage'),
    f('passive', 'healPerHit'),
    f('aura', 'burningBonus'),
    f('aura', 'otherBonus'),
  ],
  quarry: [f('root', 'maxHp'), f('bolt', 'damage'), f('passive', 'splashFrac'), f('aura', 'xpBonus')],
  surge: [
    f('root', 'maxHp'),
    f('melee', 'damage'),
    f('passive', 'healPerHit'),
    f('aura', 'cooldownRateMul', 'bonus'),
  ],
  zephyr: [f('root', 'maxHp'), f('bolt', 'damage'), f('passive', 'damageFrac'), f('aura', 'pierceFrac')],
};

/** The fields a Q zone's caster level scales (its level when it was cast). */
export const ZONE_LEVEL_FIELDS: Readonly<Record<ZoneId, readonly LevelField[]>> = {
  fire: [f('root', 'dps')],
  earth: [f('root', 'dps'), f('root', 'impactDamage')],
  water: [f('root', 'dps'), f('root', 'impactDamage')],
  air: [f('root', 'dps')],
  flashpoint: [f('root', 'dps'), f('root', 'impactDamage'), f('root', 'burnDps'), f('root', 'burstDamage')],
  rockfall: [f('root', 'dps'), f('root', 'damageTakenMul', 'bonus')],
  rain: [f('root', 'dps'), f('root', 'healPerSec')],
  storm: [f('root', 'strikeDamage')],
};

/** A level as an integer in 1..max (junk is 1). */
export function clampLevel(level: number, t: Tuning = TUNING): number {
  const l = Math.floor(level);
  if (!(l >= 1)) return 1;
  return Math.min(l, t.levels.max);
}

/** The stat factor at a level (×1, ×1.15, ×1.3). */
export function levelMul(level: number, t: Tuning = TUNING): number {
  return t.levels.statMul[clampLevel(level, t) - 1]!;
}

/** A multiplier with its bonus part scaled: 1 + (m − 1) × factor. */
export function scaleBonus(m: number, factor: number): number {
  return 1 + (m - 1) * factor;
}

/**
 * A copy of `base` with `fields` scaled by `factor` (a deep copy of its blocks, so the base is
 * never touched). Not for hot loops: callers cache the result.
 */
export function scaleFields<T extends object>(base: T, fields: readonly LevelField[], factor: number): T {
  const out = structuredClone(base) as Record<string, unknown>;
  for (const x of fields) {
    const block = (x.block === 'root' ? out : out[x.block]) as Record<string, number>;
    const v = block[x.key]!;
    block[x.key] = x.kind === 'amount' ? v * factor : scaleBonus(v, factor);
  }
  return out as T;
}

/** The level a total XP reaches. */
export function levelForXp(xp: number, t: Tuning = TUNING): number {
  const steps = t.levels.xpToLevel;
  let level = 1;
  for (let l = 2; l <= t.levels.max; l++) if (xp >= steps[l - 1]!) level = l;
  return level;
}

/** XP stops here: the threshold of the top level. */
export function xpCap(t: Tuning = TUNING): number {
  return t.levels.xpToLevel[t.levels.max - 1]!;
}

/**
 * The catch-up rule (NOTES.md 2026-11-13): when the second-to-last player reaches a level, the
 * last player is lifted to it. So: if the lowest level is held by one hero alone and is below the
 * second-lowest, that hero is lifted to the second-lowest. One player: never. No allocation.
 */
export function catchUp(levels: readonly number[]): { index: number; level: number } | null {
  if (levels.length < 2) return null;
  let low = -1;
  for (let i = 0; i < levels.length; i++) if (low < 0 || levels[i]! < levels[low]!) low = i;
  let second = Infinity;
  for (let i = 0; i < levels.length; i++) if (i !== low) second = Math.min(second, levels[i]!);
  return levels[low]! < second ? { index: low, level: second } : null;
}
