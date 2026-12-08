import type { HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import {
  PICKUP_IDS,
  PULL_KINDS,
  type ArmedId,
  type HeroStatus,
  type PickupId,
  type PullKind,
} from '../types';
import { damageTaken } from './abilities';
import { auraDamageMul } from './auras';
import type { Pos } from './movement';
import { segmentBlocked, type Solid } from './obstacles';

/**
 * Power-up rules (stage 1d; NOTES.md 2026-11-10). Pure: the random numbers come in as `u` in
 * [0, 1), so the server's seeded generator decides and the tests can pick any value.
 */

/** Distance from the centre where a crate lands: 1.8–4.2 m past the ring edge (stage 3j: the layout's). */
export function crateDistance(u: number, t: Tuning = TUNING, ring: { radius: number } = t.ring): number {
  const p = t.pickups;
  return ring.radius + p.spawnPastEdgeMin + u * (p.spawnPastEdgeMax - p.spawnPastEdgeMin);
}

/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k map design, The Coil" decision 9): a crate spot on
 * The Coil, written into `out`. `u1` picks a zone at equal odds (stage 3l: four, split at the
 * rock rows), `u2` the radius uniform by area within it, `u3` the angle. The innermost zone starts
 * `crate.citadelGap` m off the citadel's surface; the outermost ends `crate.wallGap` m inside the
 * wall. Roads allowed.
 */
export function coilCrateSpot(
  u1: number,
  u2: number,
  u3: number,
  out: { x: number; z: number },
  t: Tuning = TUNING,
): void {
  const K = t.maps.coil;
  // Stage 3l: four zones split at the rows (inner ground, lane 24, lane 34, lane 44).
  const rows = K.rows.radii;
  const n = rows.length + 1;
  const zone = Math.min(n - 1, Math.floor(u1 * n));
  // Zone 0 is innermost: its inner edge the citadel's gap, its outer edge the innermost row.
  const edge = (k: number) =>
    k === 0
      ? t.ring.holdRadius + K.crate.citadelGap
      : k === n
        ? K.apothem - K.crate.wallGap
        : rows[n - 1 - k]!;
  const a = edge(zone);
  const b = edge(zone + 1);
  const r = Math.sqrt(a * a + u2 * (b * b - a * a));
  const ang = u3 * Math.PI * 2;
  out.x = Math.cos(ang) * r;
  out.z = Math.sin(ang) * r;
}

/**
 * Seconds until the next crate: 9–13 s, divided by `crateGapDiv` for the run's team size
 * (stage 3d; one hero: unchanged).
 */
export function nextCrateDelay(u: number, t: Tuning = TUNING, heroes = 1): number {
  const p = t.pickups;
  return (
    (p.crateIntervalMinSec + u * (p.crateIntervalMaxSec - p.crateIntervalMinSec)) / crateGapDiv(heroes, t)
  );
}

/** Stage 3d: most crates on the ground for a team of `heroes`: 2 + 1 per 2 extra heroes. */
export function crateCap(heroes: number, t: Tuning = TUNING): number {
  const n = Math.max(1, Math.floor(heroes));
  return t.pickups.maxCrates + Math.floor((n - 1) / t.pickups.capPerHeroes);
}

/** Stage 3d: what the gap between crates is divided by: 1 + 0.25 per extra hero. */
export function crateGapDiv(heroes: number, t: Tuning = TUNING): number {
  const n = Math.max(1, Math.floor(heroes));
  return 1 + t.pickups.gapPerHero * (n - 1);
}

/** A crate's power-up, each kind at even odds. */
export function crateKind(u: number): PickupId {
  const i = Math.min(PICKUP_IDS.length - 1, Math.max(0, Math.floor(u * PICKUP_IDS.length)));
  return PICKUP_IDS[i]!;
}

export interface Grabber {
  /** Stage H4b: in a Flurry (takes nothing). */
  away?: boolean;
  x: number;
  z: number;
  status: HeroStatus;
  /** The unused crate in the slot, or ''. */
  crate: PickupId | '';
  /** An armed gun, mortar, magnet or rocket launcher still holds the slot. */
  armed: ArmedId;
  /** Stage 3d: what my magnet is pulling; a crate on its way in keeps the slot for itself. */
  pullKind?: number;
}

/**
 * The slot is full while it holds a crate, something is armed, or (stage 3d) a magnet is pulling
 * a crate into it. Flak, steroids, amphetamines and the turret free it at once.
 */
export function slotFull(g: Grabber): boolean {
  return g.crate !== '' || g.armed !== '' || g.pullKind === PULL_KINDS.crate;
}

/**
 * Who takes the crate at (cx, cz): the nearest standing hero with a free slot within the grab
 * radius. On a tie, the lower index wins (heroes are in join order). Returns -1 for nobody.
 */
export function resolveGrab(
  cx: number,
  cz: number,
  heroes: ArrayLike<Grabber>,
  radius: number = TUNING.pickups.grabRadius,
  /** Stage 6a: heroes a cliff keeps from the crate at (cx, cz). */
  blocked?: (cx: number, cz: number, h: Grabber) => boolean,
): number {
  let best = -1;
  let bestD2 = radius * radius + 1e-9;
  for (let i = 0; i < heroes.length; i++) {
    const h = heroes[i]!;
    if (h.status !== 'standing' || h.away || slotFull(h)) continue;
    const d2 = (h.x - cx) ** 2 + (h.z - cz) ** 2;
    if (d2 < bestD2 - 1e-12 && !blocked?.(cx, cz, h)) {
      bestD2 = d2;
      best = i;
    }
  }
  return best;
}

/** R needs a standing hero holding a crate, with nothing armed. */
export function canUseSlot(status: HeroStatus, crate: PickupId | '', armed: ArmedId): boolean {
  return status === 'standing' && crate !== '' && armed === '';
}

/** Seconds from the mark until shell `k` (0-based) lands. */
export function shellImpactSec(k: number, t: Tuning = TUNING): number {
  const m = t.pickups.mortar;
  return m.firstImpactSec + k * m.shellGapSec;
}

/** A mortar mark, pulled in to the map edge if it lies outside. */
export function clampMark(x: number, z: number, out: Pos, ring = TUNING.ring): void {
  const d = Math.hypot(x, z);
  if (d > ring.mapRadius) {
    out.x = (x / d) * ring.mapRadius;
    out.z = (z / d) * ring.mapRadius;
  } else {
    out.x = x;
    out.z = z;
  }
}

/** HP after steroids: +40% of max HP, never above max. */
export function steroidsHp(hp: number, maxHp: number, t: Tuning = TUNING): number {
  return Math.min(maxHp, hp + maxHp * t.pickups.steroids.healFrac);
}

/** The flak vest's multiplier on enemy hits while it runs (`flakT` = time left). */
export function flakMul(flakT: number, t: Tuning = TUNING): number {
  return flakT > 0 ? t.pickups.flak.damageTakenMul : 1;
}

/**
 * Damage an enemy hit does to a hero: Stone skin, the flak vest, and Bulwark if the hero stands in
 * one (`auras`, stage 1d.3; packed with its level, stage 2d). Every factor multiplies.
 */
export function heroDamageTaken(
  amount: number,
  hero: HeroId,
  stoneSkin: boolean,
  flakT: number,
  auras = 0,
  t: Tuning = TUNING,
): number {
  return damageTaken(amount, hero, stoneSkin, t) * flakMul(flakT, t) * auraDamageMul(auras, t);
}

// ---- stage 3d: magnet, sentry turret, rockets, amphetamines (NOTES.md 2026-11-21) ----

/** My walking speed with amphetamines running (`ampT` = time left); dashes don't use this. */
export function ampSpeed(speed: number, ampT: number, t: Tuning = TUNING): number {
  return ampT > 0 ? speed * t.pickups.amphetamines.speedMul : speed;
}

export interface MagnetHero {
  x: number;
  z: number;
  status: HeroStatus;
}
export interface MagnetCrate {
  x: number;
  z: number;
  /** Already flying to someone's magnet: can't be caught again. */
  flying: string;
}
export interface MagnetEnemy {
  x: number;
  z: number;
  targetable: boolean;
  hp: number;
  kind: string;
}

/** What a magnet click caught: the kind and its index in that list (−1 with `none`). */
export interface MagnetPick {
  kind: PullKind;
  index: number;
}

/**
 * A magnet click at (aimX, aimZ) by the hero at (hx, hz), index `self` in `heroes`: a downed
 * teammate, else a crate on the ground, else a risen enemy (never the boss), whose centre is within
 * `clickRadius` of the aim and `range` of me; within a kind, the nearest to the click. `busy`
 * says whether a hero or enemy is already being pulled. Writes into `out`; allocates nothing.
 */
export function magnetTarget(
  hx: number,
  hz: number,
  aimX: number,
  aimZ: number,
  self: number,
  heroes: ArrayLike<MagnetHero>,
  crates: ArrayLike<MagnetCrate>,
  crateCount: number,
  enemies: ArrayLike<MagnetEnemy>,
  enemyCount: number,
  busy: (kind: PullKind, index: number) => boolean,
  out: MagnetPick,
  t: Tuning = TUNING,
): MagnetPick {
  out.kind = PULL_KINDS.none;
  out.index = -1;
  if (!Number.isFinite(aimX) || !Number.isFinite(aimZ)) return out;
  const m = t.pickups.magnet;
  const c2 = m.clickRadius * m.clickRadius + 1e-9;
  const r2 = m.range * m.range + 1e-9;
  const pick = (x: number, z: number): number => {
    if ((x - hx) ** 2 + (z - hz) ** 2 > r2) return -1;
    const d2 = (x - aimX) ** 2 + (z - aimZ) ** 2;
    return d2 <= c2 ? d2 : -1;
  };
  let best = Infinity;
  for (let i = 0; i < heroes.length; i++) {
    const h = heroes[i]!;
    if (i === self || h.status !== 'downed' || busy(PULL_KINDS.hero, i)) continue;
    const d2 = pick(h.x, h.z);
    if (d2 >= 0 && d2 < best) {
      best = d2;
      out.kind = PULL_KINDS.hero;
      out.index = i;
    }
  }
  if (out.index >= 0) return out;
  for (let i = 0; i < Math.min(crateCount, crates.length); i++) {
    const c = crates[i]!;
    if (c.flying !== '') continue;
    const d2 = pick(c.x, c.z);
    if (d2 >= 0 && d2 < best) {
      best = d2;
      out.kind = PULL_KINDS.crate;
      out.index = i;
    }
  }
  if (out.index >= 0) return out;
  for (let i = 0; i < Math.min(enemyCount, enemies.length); i++) {
    const e = enemies[i]!;
    if (!e.targetable || e.hp <= 0 || e.kind === 'boss' || busy(PULL_KINDS.enemy, i)) continue;
    const d2 = pick(e.x, e.z);
    if (d2 >= 0 && d2 < best) {
      best = d2;
      out.kind = PULL_KINDS.enemy;
      out.index = i;
    }
  }
  return out;
}

/** How a pull step ended: still coming, arrived (touching), or stopped by a solid. */
export const PULL_STEP = { moving: 0, arrived: 1, blocked: 2 } as const;
export type PullStep = (typeof PULL_STEP)[keyof typeof PULL_STEP];

/**
 * One tick of a magnet pull: moves `p` (a circle of `pad`) toward (tx, tz) at `speed`, stopping
 * `stopAt` m short of it (touching) or at the first solid on the way (the dash rule, audit 4's B1
 * included: a start resting on an edge and heading in is blocked at once).
 */
export function pullStep(
  p: Pos,
  tx: number,
  tz: number,
  stopAt: number,
  pad: number,
  speed: number,
  dt: number,
  solids: readonly Solid[],
): PullStep {
  const dx = tx - p.x;
  const dz = tz - p.z;
  const d = Math.hypot(dx, dz);
  const left = d - stopAt;
  if (left <= 1e-6) return PULL_STEP.arrived;
  const step = Math.min(left, speed * dt);
  const nx = p.x + (dx / d) * step;
  const nz = p.z + (dz / d) * step;
  const tb = segmentBlocked(p.x, p.z, nx, nz, pad, solids);
  if (tb >= 0) {
    p.x += (nx - p.x) * tb;
    p.z += (nz - p.z) * tb;
    return PULL_STEP.blocked;
  }
  p.x = nx;
  p.z = nz;
  return step >= left - 1e-6 ? PULL_STEP.arrived : PULL_STEP.moving;
}

export interface TurretFoe {
  x: number;
  z: number;
  targetable: boolean;
  hp: number;
}

/**
 * A sentry turret's target: the index of the nearest risen enemy within `range` of (x, z) whose
 * line from the turret is clear of solids, or −1.
 */
export function turretTarget(
  x: number,
  z: number,
  enemies: ArrayLike<TurretFoe>,
  count: number,
  solids: readonly Solid[],
  t: Tuning = TUNING,
): number {
  const r2 = t.pickups.turret.range ** 2 + 1e-9;
  let best = -1;
  let bd = Infinity;
  for (let i = 0; i < Math.min(count, enemies.length); i++) {
    const e = enemies[i]!;
    if (!e.targetable || e.hp <= 0) continue;
    const d2 = (e.x - x) ** 2 + (e.z - z) ** 2;
    if (d2 > r2 || d2 >= bd) continue;
    if (segmentBlocked(x, z, e.x, e.z, 0, solids) >= 0) continue;
    bd = d2;
    best = i;
  }
  return best;
}

/** Is an enemy centre at (ex, ez) inside a rocket's blast at (bx, bz)? */
export function inBlast(ex: number, ez: number, bx: number, bz: number, t: Tuning = TUNING): boolean {
  const r = t.pickups.rockets.radius;
  return (ex - bx) ** 2 + (ez - bz) ** 2 <= r * r + 1e-9;
}
