import { TUNING, type Tuning } from '../tuning';
import { enemyStats } from './scaling';
import type { HeroStatus } from '../types';

/**
 * Stage M1 (NOTES.md 2026-12-03, "The Mortar Mage"): the rules of the artillery enemy. Pure and
 * allocation-free (the spot is written into a caller's object).
 */

/** What the lob's targeting reads from a hero. */
export interface LobHero {
  x: number;
  z: number;
  status: HeroStatus;
  away: boolean;
}

/** A ground spot. */
export interface LobSpot {
  x: number;
  z: number;
}

/** The lob's hit at a level: `damage` × the kind's level step (+5% a level, capped at ×2). */
export function lobDamage(level: number, t: Tuning = TUNING): number {
  return enemyStats(level, t.enemies.mortarMage).damage;
}

/** Its speed factor `slowT` seconds into its slow window (the time left on `lobSlowT`). */
export function lobSlowMul(slowT: number, t: Tuning = TUNING): number {
  return slowT > 1e-9 ? t.enemies.mortarMage.lob.slowMul : 1;
}

/** With few enemies left (the wave all spawned) it drops its standoff and walks in. */
export function walksIn(alive: number, allSpawned: boolean, t: Tuning = TUNING): boolean {
  return allSpawned && alive <= t.enemies.mortarMage.walkIn.aliveMax;
}

function standing(h: LobHero): boolean {
  return h.status === 'standing' && !h.away;
}

/**
 * Where a Mortar Mage at (fromX, fromZ) lobs: the standing hero's spot (within its reach) that
 * covers the most standing heroes within the lob radius, ties to the hero nearest the caster;
 * never within `markGap` of a live mark (`marks[0..markCount)`), taking the next best instead,
 * else the nearest hero in reach. Returns false (and leaves `out`) if no standing hero is in reach.
 * At most `heroCount`² + `heroCount` × `markCount` distance checks.
 */
export function lobSpot(
  out: LobSpot,
  fromX: number,
  fromZ: number,
  heroes: readonly LobHero[],
  heroCount: number,
  marks: readonly LobSpot[],
  markCount: number,
  t: Tuning = TUNING,
): boolean {
  const M = t.enemies.mortarMage;
  const r2 = M.lob.radius * M.lob.radius;
  const reach2 = M.attackReach * M.attackReach;
  const gap2 = M.lob.markGap * M.lob.markGap;
  let bestN = 0;
  let bestD = Infinity;
  let bx = 0;
  let bz = 0;
  // The nearest hero in reach, for when every spot is blocked.
  let nearD = Infinity;
  let nx = 0;
  let nz = 0;
  for (let i = 0; i < heroCount; i++) {
    const h = heroes[i]!;
    if (!standing(h)) continue;
    const d = (h.x - fromX) ** 2 + (h.z - fromZ) ** 2;
    if (d > reach2) continue;
    if (d < nearD) {
      nearD = d;
      nx = h.x;
      nz = h.z;
    }
    let blocked = false;
    for (let m = 0; m < markCount; m++) {
      const k = marks[m]!;
      if ((k.x - h.x) ** 2 + (k.z - h.z) ** 2 < gap2) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    let n = 0;
    for (let j = 0; j < heroCount; j++) {
      const o = heroes[j]!;
      if (standing(o) && (o.x - h.x) ** 2 + (o.z - h.z) ** 2 <= r2) n++;
    }
    if (n > bestN || (n === bestN && d < bestD)) {
      bestN = n;
      bestD = d;
      bx = h.x;
      bz = h.z;
    }
  }
  if (nearD === Infinity) return false;
  if (bestN > 0) {
    out.x = bx;
    out.z = bz;
  } else {
    out.x = nx;
    out.z = nz;
  }
  return true;
}
