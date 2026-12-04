/** Gale's Flurry (stage H4b, NOTES.md 2026-12-04): how many strikes, and who is struck next. */
import { TUNING, type Tuning } from '../tuning';
import { segmentBlocked, type Solid } from './obstacles';

/** The fields the pick reads from an enemy. */
export interface FlurryTarget {
  uid: number;
  x: number;
  z: number;
  hp: number;
  targetable: boolean;
}

/** The strikes in one Flurry: one every `strikeEverySec`, none at the moment it ends. */
export function flurryStrikes(t: Tuning = TUNING): number {
  const f = t.ultimates.flurry;
  return Math.floor((f.durationSec - 1e-6) / f.strikeEverySec);
}

/**
 * The index of the enemy to strike, or -1: within `radius` of the cast point (ox, oz), struck
 * fewer than `perEnemy` times (`hits` lists the uid of every strike so far), with no outer wall
 * between Gale at (x, z) and it. Fewest strikes first, then the nearest to Gale.
 */
export function pickFlurryTarget(
  ox: number,
  oz: number,
  x: number,
  z: number,
  enemies: readonly FlurryTarget[],
  count: number,
  hits: readonly number[],
  walls: readonly Solid[],
  t: Tuning = TUNING,
): number {
  const f = t.ultimates.flurry;
  const r2 = f.radius * f.radius + 1e-9;
  let best = -1;
  let bestN = f.perEnemy;
  let bestD = Infinity;
  for (let i = 0; i < count; i++) {
    const e = enemies[i]!;
    if (!e.targetable || e.hp <= 0 || (e.x - ox) ** 2 + (e.z - oz) ** 2 > r2) continue;
    let n = 0;
    for (let k = 0; k < hits.length; k++) if (hits[k] === e.uid) n++;
    if (n >= f.perEnemy || n > bestN) continue;
    const d = (e.x - x) ** 2 + (e.z - z) ** 2;
    if (n === bestN && d >= bestD) continue;
    if (segmentBlocked(x, z, e.x, e.z, 0, walls) >= 0) continue;
    best = i;
    bestN = n;
    bestD = d;
  }
  return best;
}
