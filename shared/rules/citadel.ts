/**
 * Citadel mode (stage 3a, NOTES.md 2026-11-21, "Phase 3 planning session"): the hold platform is
 * a citadel the skeletons attack. Pure and allocation-free per call; the obstacle lists are built
 * once per tuning object and reused.
 */
import { HERO_RADIUS, HEROES, elementIndex, type Element, type HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import type { HeroStatus, RunResult } from '../types';
import { HOLD_HOME, type HoldPos } from './hold';
import { mapLayout } from './maps';
import { segmentBlocked, type Solid } from './obstacles';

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

const citadels = new WeakMap<Tuning, Map<string, CitadelSolid>>();
const lists = new WeakMap<readonly Solid[], Map<CitadelSolid, readonly Solid[]>>();

/**
 * The citadel as a solid circle at `hold` (stage 9: the moving hold point; default the map
 * centre). The same object per tuning and centre, so the lists below are built once.
 */
export function citadelObstacle(t: Tuning = TUNING, hold: HoldPos = HOLD_HOME): CitadelSolid {
  let byPos = citadels.get(t);
  if (!byPos) {
    byPos = new Map();
    citadels.set(t, byPos);
  }
  const key = `${hold.x},${hold.z}`;
  let c = byPos.get(key);
  if (!c || c.r !== t.ring.holdRadius) {
    c = { x: hold.x, z: hold.z, r: t.ring.holdRadius, kind: 'citadel' };
    byPos.set(key, c);
  }
  return c;
}

/** A map's solids plus the citadel (its last entry), built once per list and citadel. */
function withCitadel(src: readonly Solid[], t: Tuning, hold: HoldPos): readonly Solid[] {
  const c = citadelObstacle(t, hold);
  let byC = lists.get(src);
  if (!byC) {
    byC = new Map();
    lists.set(src, byC);
  }
  let l = byC.get(c);
  if (!l) {
    l = Object.freeze([...src, c]);
    byC.set(c, l);
  }
  return l;
}

/**
 * The obstacles that block shots, aim assist, dashes and movement: the map's own list (the same
 * array; Open field's is `t.arena.obstacles`) with the citadel off; with it on, that list plus the
 * citadel (its last entry). Stage 3c: `map` is the run's layout (default Open field).
 */
export function obstaclesFor(
  citadelOn: boolean,
  t: Tuning = TUNING,
  map: { obstacles: readonly Solid[] } = mapLayout('field', t),
  hold: HoldPos = HOLD_HOME,
): readonly Solid[] {
  return citadelOn ? withCitadel(map.obstacles, t, hold) : map.obstacles;
}

/**
 * An enemy's centre distance `d` to the citadel's centre, as the distance a hero standing at the
 * citadel's surface would be, so the enemies' `attackReach` and `hitReach` checks apply unchanged.
 */
export function citadelReachDist(d: number, t: Tuning = TUNING): number {
  return d - t.ring.holdRadius + HERO_RADIUS;
}

/**
 * Stage 3j (NOTES.md 2026-11-30, answer 8): a standing hero threatens an enemy when the gap
 * between their edges is at most `threatGap`, in any direction. It replaces 3a's "in the way".
 * Stage 3l (NOTES.md 2026-12-01, "Stage 3l planning"): the zone stops at a rock row: with `rows`
 * (The Coil's barrier circles near the enemy), no threat when the line between the two centres
 * touches one of them (grown by `ROW_PAD`, so it can't slip between two touching rocks).
 */
export function inThreat(
  ex: number,
  ez: number,
  eRadius: number,
  hx: number,
  hz: number,
  hRadius: number,
  t: Tuning = TUNING,
  rows: readonly Solid[] = NO_SOLIDS,
): boolean {
  const reach = t.citadel.threatGap + eRadius + hRadius;
  if ((hx - ex) ** 2 + (hz - ez) ** 2 > reach * reach + 1e-9) return false;
  return rows.length === 0 || segmentBlocked(ex, ez, hx, hz, ROW_PAD, rows) < 0;
}

const NO_SOLIDS: readonly Solid[] = Object.freeze([]);
/** Stage 3l: the line between an enemy and a hero is this wide against the rows (m). */
const ROW_PAD = 0.1;

/**
 * Stage 3j (answer 7): the health a wave's end gives back: `repairFrac` of max, capped at what is
 * missing. A fallen citadel (0 HP) stays fallen.
 */
export function citadelRepair(hp: number, maxHp: number, t: Tuning = TUNING): number {
  if (hp <= 0 || maxHp <= 0) return 0;
  return Math.max(0, Math.min(maxHp - hp, maxHp * t.citadel.repairFrac));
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
export function surfaceDist(x: number, z: number, t: Tuning = TUNING, hold: HoldPos = HOLD_HOME): number {
  return Math.hypot(x - hold.x, z - hold.z) - t.ring.holdRadius;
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
  hold: HoldPos = HOLD_HOME,
): boolean {
  return (
    citadelUp &&
    status === 'standing' &&
    cd <= 1e-9 &&
    surfaceDist(x, z, t, hold) <= t.citadel.overcharge.range + 1e-9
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
