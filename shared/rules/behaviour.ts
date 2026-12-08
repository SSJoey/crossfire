/**
 * Stage 3g (NOTES.md 2026-11-29, "Stage 3g planning"): how today's enemies behave. Flanking (each
 * wave from 2 or 3 sides), formations (rangeds behind a brute) and hunting the downed (a reviver
 * first, else the body). Fleeing was undone (JCCJ 2026-11-29). Pure and allocation-free; the
 * server's enemy step calls them.
 */
import { TUNING, type Tuning } from '../tuning';
import type { EnemyKind, HeroStatus } from '../types';
import type { Pos } from './movement';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;

/** How many sides this wave comes from: `sidesMin`–`sidesMax`, even odds. */
function sideCount(rnd: () => number, t: Tuning): number {
  const F = t.enemies.behaviour.flank;
  const span = F.sidesMax - F.sidesMin + 1;
  return F.sidesMin + Math.min(span - 1, Math.floor(rnd() * span));
}

/**
 * Open field: writes this wave's side angles (radians) into `out` and returns how many. The first
 * is random; side i sits at i × 360/k ± `jitterDeg` from it.
 */
export function pickFlankSides(rnd: () => number, out: number[], t: Tuning = TUNING): number {
  const F = t.enemies.behaviour.flank;
  const k = sideCount(rnd, t);
  const a0 = rnd() * TAU;
  out[0] = a0;
  for (let i = 1; i < k; i++) out[i] = a0 + (i * TAU) / k + (rnd() * 2 - 1) * F.jitterDeg * RAD;
  return k;
}

/** Three gates: writes k distinct gate indices (of `gateCount`) into `out` and returns k. */
export function pickFlankGates(
  rnd: () => number,
  gateCount: number,
  out: number[],
  t: Tuning = TUNING,
): number {
  const k = Math.min(gateCount, sideCount(rnd, t));
  for (let i = 0; i < gateCount; i++) out[i] = i;
  // A partial Fisher–Yates: the first k are a random pick.
  for (let i = 0; i < k; i++) {
    const j = i + Math.min(gateCount - i - 1, Math.floor(rnd() * (gateCount - i)));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return k;
}

/** One spawn's angle: within `spreadDeg` of its side. */
export function flankAngle(side: number, rnd: () => number, t: Tuning = TUNING): number {
  return side + (rnd() * 2 - 1) * t.enemies.behaviour.flank.spreadDeg * RAD;
}

/**
 * A ranged's formation spot: on the line from its target (tx, tz) through the brute (bx, bz), at
 * the larger of `minDist` and the brute's distance + `behind`. False (no spot) when the brute
 * stands on the target.
 */
export function formationSpot(
  tx: number,
  tz: number,
  bx: number,
  bz: number,
  minDist: number,
  out: Pos,
  t: Tuning = TUNING,
): boolean {
  const dx = bx - tx;
  const dz = bz - tz;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return false;
  const at = Math.max(minDist, d + t.enemies.behaviour.formation.behind);
  out.x = tx + (dx / d) * at;
  out.z = tz + (dz / d) * at;
  return true;
}

/** The fields the hunt reads from a hero. */
export interface HuntHero {
  x: number;
  z: number;
  status: HeroStatus;
  canRevive: boolean;
}

/**
 * Which kinds go for a reviver, and which also go for an unattended body. Stage 3h: the
 * shieldbearer hunts like a brute, the archer like a mage; the assassin keeps its own pick.
 * Stage 3i: the revenant hunts like a brute; the bone priest (no attack) never hunts. Stage M1: nor does the Mortar Mage.
 */
function huntsRevivers(kind: EnemyKind): boolean {
  return kind !== 'boss' && kind !== 'assassin' && kind !== 'priest' && kind !== 'mortarMage';
}
function huntsBodies(kind: EnemyKind): boolean {
  return kind === 'rusher' || kind === 'brute' || kind === 'shield' || kind === 'revenant';
}

/**
 * The body hero `i` is reviving: the nearest non-standing hero within the revive radius (the
 * revive rule's own pick, ties to the later one), or -1. -1 unless `i` stands and can revive.
 */
function bodyOf(
  i: number,
  heroes: readonly HuntHero[],
  t: Tuning,
  blocked?: (a: { x: number; z: number }, b: { x: number; z: number }) => boolean,
): number {
  const h = heroes[i]!;
  if (h.status !== 'standing' || !h.canRevive) return -1;
  let best = -1;
  let bestD2 = t.revive.radius * t.revive.radius;
  for (let j = 0; j < heroes.length; j++) {
    const b = heroes[j]!;
    if (b.status === 'standing') continue;
    const d2 = (b.x - h.x) ** 2 + (b.z - h.z) ** 2;
    if (d2 <= bestD2 && !blocked?.(h, b)) {
      bestD2 = d2;
      best = j;
    }
  }
  return best;
}

/** Scratch: the hunting enemy's spot, for `blocked`. */
const hunter = { x: 0, z: 0 };

/**
 * The hero an enemy at (ex, ez) hunts, as an index into `heroes`, or -1. A standing hero reviving
 * a downed body within `hunt.radius` of the enemy comes first (the nearest such reviver); else,
 * for rushers, brutes and shieldbearers, the nearest downed body within the radius. The boss and
 * the assassin never hunt.
 */
export function huntTarget(
  ex: number,
  ez: number,
  kind: EnemyKind,
  heroes: readonly HuntHero[],
  t: Tuning = TUNING,
  /** Stage 6a: true when a cliff lies between two points (no hunting or reviving across it). */
  blocked?: (a: { x: number; z: number }, b: { x: number; z: number }) => boolean,
): number {
  if (!huntsRevivers(kind)) return -1;
  const r2 = t.enemies.behaviour.hunt.radius ** 2;
  let best = -1;
  let bd = Infinity;
  hunter.x = ex;
  hunter.z = ez;
  for (let i = 0; i < heroes.length; i++) {
    const j = bodyOf(i, heroes, t, blocked);
    if (j < 0) continue;
    const b = heroes[j]!;
    if (b.status !== 'downed' || (b.x - ex) ** 2 + (b.z - ez) ** 2 > r2) continue;
    const h = heroes[i]!;
    const d2 = (h.x - ex) ** 2 + (h.z - ez) ** 2;
    if (d2 < bd && !blocked?.(hunter, h)) {
      bd = d2;
      best = i;
    }
  }
  if (best >= 0 || !huntsBodies(kind)) return best;
  for (let j = 0; j < heroes.length; j++) {
    const b = heroes[j]!;
    if (b.status !== 'downed') continue;
    const d2 = (b.x - ex) ** 2 + (b.z - ez) ** 2;
    if (d2 <= r2 && d2 < bd && !blocked?.(hunter, b)) {
      bd = d2;
      best = j;
    }
  }
  return best;
}
