import { TUNING, type Tuning } from '../tuning';
import type { EnemyKind } from '../types';
import { isShooter } from './enemies3h';

/**
 * Stage 3i (NOTES.md 2026-11-30, "Stage 3i planning"): the rules of the revenant and the bone
 * priest. Pure and allocation-free.
 */

/**
 * What an enemy's HP after a hit (`hp`) means: `none` above 0; a revenant's first 0 (not risen
 * yet, not already down) is a `collapse`; anything else at 0 is `final` (the kill).
 */
export function lethalOutcome(
  kind: EnemyKind,
  hp: number,
  rose: boolean,
  collapsed: boolean,
): 'none' | 'collapse' | 'final' {
  if (hp > 0) return 'none';
  return kind === 'revenant' && !rose && !collapsed ? 'collapse' : 'final';
}

/** Kinds that keep their distance and hold behind anchors: the shooters, the bone priest and (stage M1) the Mortar Mage. */
export function keepsDistance(kind: EnemyKind): boolean {
  return isShooter(kind) || kind === 'priest' || kind === 'mortarMage';
}

/** Kinds a bone priest's pulse heals: every kind but the boss. */
export function priestHeals(kind: EnemyKind): boolean {
  return kind !== 'boss';
}

/** HP after one pulse: + `heal.frac` of max HP, capped at max. */
export function priestHeal(hp: number, maxHp: number, t: Tuning = TUNING): number {
  return Math.min(maxHp, hp + maxHp * t.enemies.priest.heal.frac);
}

/** A skeleton that died for good: where, what, and when (sim seconds). */
export interface Corpse {
  x: number;
  z: number;
  kind: EnemyKind;
  level: number;
  diedAt: number;
}

/**
 * The corpse a priest at (x, z) raises at sim time `now`, as an index into `corpses[0..count)`,
 * or -1: the youngest one within `raise.radius` that died at most `raise.windowSec` ago, never a
 * boss. Ties go to the earlier index.
 */
export function pickCorpse(
  corpses: readonly Corpse[],
  count: number,
  x: number,
  z: number,
  now: number,
  t: Tuning = TUNING,
): number {
  const R = t.enemies.priest.raise;
  const r2 = R.radius * R.radius + 1e-9;
  let best = -1;
  let bestAt = -Infinity;
  for (let i = 0; i < count; i++) {
    const c = corpses[i]!;
    if (c.kind === 'boss' || now - c.diedAt > R.windowSec + 1e-9) continue;
    if ((c.x - x) ** 2 + (c.z - z) ** 2 > r2) continue;
    if (c.diedAt > bestAt) {
      bestAt = c.diedAt;
      best = i;
    }
  }
  return best;
}
