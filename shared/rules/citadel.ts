/**
 * Citadel mode (stage 3a, NOTES.md 2026-11-21, "Phase 3 planning session"): the hold platform is
 * a citadel the skeletons attack. Pure and allocation-free per call; the obstacle lists are built
 * once per tuning object and reused.
 */
import { HERO_RADIUS } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import type { RunResult } from '../types';
import type { Solid } from './obstacles';

/** The citadel as a solid circle (stage 3a): the hold platform, never drawn as an arena obstacle. */
export interface CitadelSolid extends Solid {
  kind: 'citadel';
}

/** `SimEnemy.targetId` when an enemy is attacking the citadel (no session id has a '#'). */
export const CITADEL_ID = '#citadel';

/** Max health at run start: `baseHp` at 1 player, `hpPerPlayer` more per extra one (bots count). */
export function citadelMaxHp(players: number, t: Tuning = TUNING): number {
  const n = Math.max(1, Math.min(t.lobby.maxPlayers, Math.floor(players) || 1));
  return t.citadel.baseHp + t.citadel.hpPerPlayer * (n - 1);
}

const lists = new WeakMap<Tuning, { src: readonly Solid[]; r: number; list: readonly Solid[] }>();

/** The arena's obstacles plus the citadel, built once per tuning object (again if its arena list changes). */
function withCitadel(t: Tuning): readonly Solid[] {
  let l = lists.get(t);
  if (!l || l.src !== t.arena.obstacles || l.r !== t.ring.holdRadius) {
    const c: CitadelSolid = { x: 0, z: 0, r: t.ring.holdRadius, kind: 'citadel' };
    l = { src: t.arena.obstacles, r: t.ring.holdRadius, list: Object.freeze([...t.arena.obstacles, c]) };
    lists.set(t, l);
  }
  return l.list;
}

/** The citadel as a solid circle: the hold platform at the centre. Always the same object per tuning. */
export function citadelObstacle(t: Tuning = TUNING): CitadelSolid {
  return withCitadel(t).at(-1) as CitadelSolid;
}

/**
 * The obstacles that block shots, aim assist, dashes and movement: the arena's own list (the
 * same array) with the citadel off; with it on, that list plus the citadel (its last entry).
 */
export function obstaclesFor(citadelOn: boolean, t: Tuning = TUNING): readonly Solid[] {
  return citadelOn ? withCitadel(t) : t.arena.obstacles;
}

/**
 * An enemy's centre distance `d` to the citadel's centre, as the distance a hero standing at the
 * citadel's surface would be, so the enemies' `attackReach` and `hitReach` checks apply unchanged.
 */
export function citadelReachDist(d: number, t: Tuning = TUNING): number {
  return d - t.ring.holdRadius + HERO_RADIUS;
}

/**
 * A standing hero is in an enemy's way when the gap between their edges is at most `blockAhead`
 * and the hero is within `blockConeDeg` of the enemy's heading to the citadel (the centre).
 */
export function inTheWay(
  ex: number,
  ez: number,
  eRadius: number,
  hx: number,
  hz: number,
  hRadius: number,
  t: Tuning = TUNING,
): boolean {
  const dx = hx - ex;
  const dz = hz - ez;
  const d = Math.hypot(dx, dz);
  if (d - eRadius - hRadius > t.citadel.blockAhead) return false;
  if (d < 1e-9) return true;
  const c = Math.hypot(ex, ez);
  if (c < 1e-9) return true;
  // cos of the angle between the hero's direction and the heading (−ex, −ez).
  const cos = (-ex * dx - ez * dz) / (c * d);
  return cos >= Math.cos((t.citadel.blockConeDeg * Math.PI) / 180) - 1e-12;
}

/**
 * How a run ends this tick, or null: a boss win first (it beats a fall and a wipe in the same
 * tick), then the citadel falling, then nobody standing.
 */
export function runOutcome(bossWin: boolean, fell: boolean, anyStanding: boolean): RunResult | null {
  if (bossWin) return 'won';
  if (fell) return 'fell';
  if (!anyStanding) return 'wiped';
  return null;
}
