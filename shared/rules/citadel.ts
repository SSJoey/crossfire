/**
 * Citadel mode (stage 3a, NOTES.md 2026-11-21, "Phase 3 planning session"): the hold platform is
 * a citadel the skeletons attack. Pure and allocation-free per call; the obstacle lists are built
 * once per tuning object and reused.
 */
import { HERO_RADIUS, HEROES, elementIndex, type Element, type HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import type { HeroStatus, RunResult } from '../types';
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

// ---- stage 3b: the citadel powers (NOTES.md 2026-11-21, "Stage 3b planning") ----

/** A power's tier: off, one standing hero of the element, two or more. */
export type PowerTier = 0 | 1 | 2;

/**
 * Each element's tier, packed in one byte (2 bits per element, in `ELEMENT_IDS` order): the
 * standing heroes of that element, capped at 2. Downed and dead heroes don't count.
 */
export function elementTiers(heroes: Iterable<{ heroId: HeroId; status: HeroStatus }>): number {
  let packed = 0;
  for (const h of heroes) {
    if (h.status !== 'standing') continue;
    const shift = elementIndex(HEROES[h.heroId].element) * 2;
    if (((packed >> shift) & 3) < 2) packed += 1 << shift;
  }
  return packed;
}

/** One element's tier from the packed byte (any bad byte reads as a valid tier). */
export function tierOf(tiers: number, el: Element): PowerTier {
  const v = ((Number.isFinite(tiers) ? tiers | 0 : 0) >> (elementIndex(el) * 2)) & 3;
  return (v > 2 ? 2 : v) as PowerTier;
}

/** The distance from (x, z) to the citadel's wall (negative inside it). */
export function surfaceDist(x: number, z: number, t: Tuning = TUNING): number {
  return Math.hypot(x, z) - t.ring.holdRadius;
}

/**
 * The overcharge (G): a standing hero within `overcharge.range` of the wall, its element's cooldown
 * run out, with the citadel on and standing (`citadelUp`). Paused runs never step, so a pause
 * refuses it before this is asked.
 */
export function canOvercharge(
  status: HeroStatus,
  x: number,
  z: number,
  cd: number,
  citadelUp: boolean,
  t: Tuning = TUNING,
): boolean {
  return (
    citadelUp &&
    status === 'standing' &&
    cd <= 1e-9 &&
    surfaceDist(x, z, t) <= t.citadel.overcharge.range + 1e-9
  );
}

/** Stone ward: the factor on every hit on the citadel at this earth tier. */
export function wardMul(tier: number, t: Tuning = TUNING): number {
  return tier >= 1 ? t.citadel.powers.earth.damageTakenMul[Math.min(tier, 2) - 1]! : 1;
}

/** A tier's entry of a `[tier 1, tier 2]` pair, or 0 when off. */
function atTier(pair: readonly number[], tier: number): number {
  return tier >= 1 ? pair[Math.min(tier, 2) - 1]! : 0;
}

/** Spring's repair (citadel) and heal (heroes) per second at this water tier. */
export function springRates(tier: number, t: Tuning = TUNING): { repair: number; heal: number } {
  const w = t.citadel.powers.water;
  return { repair: atTier(w.repairPerSec, tier), heal: atTier(w.healPerSec, tier) };
}

/** The interval (s) of an element's timed power at a tier (Firebolts, Gale pulse); 0 when off or untimed. */
export function powerInterval(el: Element, tier: number, t: Tuning = TUNING): number {
  if (tier < 1) return 0;
  if (el === 'fire') return t.citadel.powers.fire.intervalSec;
  if (el === 'air') return atTier(t.citadel.powers.air.intervalSec, tier);
  return 0;
}

/**
 * One tick of a power timer: `left` is the time to the next shot (Infinity while off). Going off
 * resets it; arming starts a fresh `interval`; a tier change keeps the time left, capped at the new
 * interval. Ready when the result is ≤ 1e-9 (the caller sets `interval` again when it fires); it
 * never goes below 0 while it waits.
 */
export function stepPowerTimer(left: number, dt: number, interval: number): number {
  if (interval <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.min(left, interval) - dt);
}

/** What Firebolts read of an enemy. */
export interface FireCandidate {
  x: number;
  z: number;
  targetId: string | null;
  targetable: boolean;
  hp: number;
}

/**
 * Firebolts' targets: enemies attacking the citadel within `range` of the wall, nearest first, at
 * most `targets[tier − 1]`. Their indexes (into `list`) go into `out`; returns how many.
 */
export function firePick(
  list: readonly FireCandidate[],
  count: number,
  tier: number,
  out: Int32Array,
  t: Tuning = TUNING,
): number {
  const f = t.citadel.powers.fire;
  const want = Math.min(atTier(f.targets, tier), out.length);
  if (want <= 0) return 0;
  let n = 0;
  // Insertion into a tiny sorted list (want ≤ 2): no allocation.
  let d0 = Infinity;
  let d1 = Infinity;
  for (let i = 0; i < count; i++) {
    const e = list[i]!;
    if (!e.targetable || e.hp <= 0 || e.targetId !== CITADEL_ID) continue;
    const d = surfaceDist(e.x, e.z, t);
    if (d > f.range + 1e-9) continue;
    if (d < d0) {
      if (want > 1) {
        out[1] = out[0]!;
        d1 = d0;
      }
      out[0] = i;
      d0 = d;
    } else if (want > 1 && d < d1) {
      out[1] = i;
      d1 = d;
    }
    if (n < want) n++;
  }
  return n;
}
