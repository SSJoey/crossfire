import { HERO_RADIUS, heroKit, type HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import type { HeroStatus } from '../types';
import { HOLD_HOME, type HoldPos } from './hold';
import { constrainToArena, type Pos } from './movement';
import { segmentBlocked, type Solid } from './obstacles';
import { cliffStep, hasCliffs, isUp, levelList } from './plateau';

/** A cast (Q or E) needs a standing hero whose cooldown has run out. */
export function canCast(status: HeroStatus, cooldown: number): boolean {
  return status === 'standing' && cooldown <= 1e-9;
}

/** Where a Q zone lands: the aim point, pulled back along the aim line to at most `range`. */
export function clampCast(hx: number, hz: number, ax: number, az: number, range: number, out: Pos): void {
  const dx = ax - hx;
  const dz = az - hz;
  const d = Math.hypot(dx, dz);
  if (d > range) {
    out.x = hx + (dx / d) * range;
    out.z = hz + (dz / d) * range;
  } else {
    out.x = ax;
    out.z = az;
  }
}

/**
 * Flame step: the aim point, at most `range` away. Stage H3: it passes enemies, columns, rocks,
 * rock rows and the citadel, but not an outer wall; it lands on the nearest clear spot back along
 * the line, never inside a solid, on the hold platform or off the map. Server and prediction.
 */
export function blinkTarget(
  hx: number,
  hz: number,
  ax: number,
  az: number,
  range: number,
  out: Pos,
  ring = TUNING.ring,
  radius = HERO_RADIUS,
  obstacles: readonly Solid[] = TUNING.arena.obstacles,
  hold: HoldPos = HOLD_HOME,
): void {
  clampCast(hx, hz, ax, az, range, out);
  const t = segmentBlocked(hx, hz, out.x, out.z, radius, outerWalls(obstacles));
  // Stage 6a: from below, a blink never lands on the Plateau.
  const noClimb = hasCliffs(obstacles) && !isUp(hx, hz);
  const reach = t >= 0 ? t : 1;
  const dx = (out.x - hx) * reach;
  const dz = (out.z - hz) * reach;
  const len = Math.hypot(dx, dz);
  // Back from the far end in small steps to the first spot a hero can stand on.
  for (let back = 0; back < len; back += BLINK_STEP) {
    const k = 1 - back / len;
    out.x = hx + dx * k;
    out.z = hz + dz * k;
    if (noClimb && isUp(out.x, out.z)) continue;
    if (standable(out, ring, radius, levelList(obstacles, out.x, out.z), hold)) return;
  }
  out.x = hx;
  out.z = hz;
  constrainToArena(out, ring, radius, obstacles, hold);
}

/** How finely Flame step searches back for a clear spot (m). */
const BLINK_STEP = 0.05;

const walls = new WeakMap<readonly Solid[], readonly Solid[]>();
/** The solids Flame step cannot cross: an outer wall's circles and towers. Built once per list. */
function outerWalls(list: readonly Solid[]): readonly Solid[] {
  let w = walls.get(list);
  if (!w) {
    w = list.filter((o) => o.kind === 'wall' || o.kind === 'tower');
    walls.set(list, w);
  }
  return w;
}

function standable(
  p: Pos,
  ring: typeof TUNING.ring,
  radius: number,
  obstacles: readonly Solid[],
  hold: HoldPos,
): boolean {
  const d = Math.hypot(p.x, p.z);
  if (d > ring.mapRadius + 1e-9 || Math.hypot(p.x - hold.x, p.z - hold.z) < ring.holdRadius - 1e-9)
    return false;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i]!;
    const r = o.r + radius - 1e-4;
    if ((p.x - o.x) ** 2 + (p.z - o.z) ** 2 < r * r) return false;
  }
  return true;
}

/**
 * One tick of Gust dash along a unit direction. Shared by the server and own-hero prediction.
 * Returns true when an obstacle stopped it (stage 2b): the hero stands against it and the dash ends.
 */
export function dashStep(
  p: Pos,
  dirX: number,
  dirZ: number,
  speed: number,
  dt: number,
  ring = TUNING.ring,
  radius = HERO_RADIUS,
  obstacles: readonly Solid[] = TUNING.arena.obstacles,
  hold: HoldPos = HOLD_HOME,
): boolean {
  const x0 = p.x;
  const z0 = p.z;
  const nx = p.x + dirX * speed * dt;
  const nz = p.z + dirZ * speed * dt;
  // Stage 6a: from the Plateau's top a dash carries over the edge; from below the cliff stops it.
  const t = segmentBlocked(p.x, p.z, nx, nz, radius, levelList(obstacles, p.x, p.z));
  if (t >= 0) {
    p.x += (nx - p.x) * t;
    p.z += (nz - p.z) * t;
  } else {
    p.x = nx;
    p.z = nz;
  }
  if (hasCliffs(obstacles)) cliffStep(p, x0, z0, true);
  constrainToArena(p, ring, radius, obstacles, hold);
  return t >= 0;
}

/**
 * How far a hero's basic attack looks for an aim-assist target: bolt range for ranged
 * heroes, reach + `melee.assistExtra` for melee heroes. Used by the server and the reticle.
 */
export function assistRange(hero: HeroId, t: Tuning = TUNING): number {
  const kit = heroKit(hero, 1, t);
  return 'bolt' in kit ? kit.bolt.range : kit.melee.reach + t.melee.assistExtra;
}

/**
 * Damage a hero actually takes from an enemy hit: Stone skin while it lasts (an E: level 1 always).
 * Stage H2: Steadfast's flat 15% is gone (Retribution reflects instead of reducing).
 */
export function damageTaken(amount: number, hero: HeroId, stoneSkin: boolean, t: Tuning = TUNING): number {
  if (hero !== 'bastion' || !stoneSkin) return amount;
  return amount * heroKit('bastion', 1, t).utility.damageTakenMul;
}

/** HP after a Mending wave: +`frac` of max HP, never above max. */
export function healed(hp: number, maxHp: number, frac: number): number {
  return Math.min(maxHp, hp + maxHp * frac);
}

/**
 * Stage H4a (JCCJ 2026-12-04): the strongest burn wins. A new burn takes the enemy's one burn slot
 * unless a stronger one is still running.
 */
export function burnReplaces(burnT: number, burnDps: number, newDps: number): boolean {
  return burnT <= 0 || newDps >= burnDps;
}

/**
 * The slow an enemy moves with: the strongest of its active slows (a timer ≤ 0 is inactive).
 * Stage H3: Wind wall's slow and Stone ward (stage 3b, passed in only while it holds); Tidal
 * pool no longer slows.
 */
export function strongestSlow(wallFrac: number, wallT: number, wardFrac = 0): number {
  return Math.max(wallT > 0 ? wallFrac : 0, wardFrac);
}

/**
 * True if a circle of radius `r` at (rx, rz), relative to a strip's start, touches the strip:
 * `length` along the unit direction (dirX, dirZ), `halfWidth` to each side. Gust dash, Charge
 * and Spike line (stage 2c).
 */
export function inStrip(
  rx: number,
  rz: number,
  dirX: number,
  dirZ: number,
  length: number,
  halfWidth: number,
  r: number,
): boolean {
  const along = rx * dirX + rz * dirZ;
  if (along < -r || along > length + r) return false;
  return Math.abs(rx * dirZ - rz * dirX) <= halfWidth + r;
}

/** Tidal guard (stage 2c): how much of a hit (after the damage multipliers) the shield takes. */
export function shieldAbsorb(damage: number, shield: number): number {
  return shield > 0 ? Math.min(damage, shield) : 0;
}

/** Shred's running count on one target: the enemy's uid, its stacks and the time left to keep them. */
export interface ShredState {
  uid: number;
  stacks: number;
  t: number;
}

/**
 * Shred (stage H2) for one swing that hit `uid`: returns the damage bonus this swing gets (the
 * stacks so far × `perStack`), then adds a stack (up to `maxStacks`) and renews the window. A
 * different enemy, or a window that ran out, starts over from 0. `state.t` is ticked down by the
 * caller; ≤ 0 means no stacks.
 */
export function shredHit(
  state: ShredState,
  uid: number,
  perStack: number,
  maxStacks: number,
  windowSec: number,
): number {
  const keep = state.t > 0 && state.uid === uid;
  const stacks = keep ? state.stacks : 0;
  state.uid = uid;
  state.stacks = Math.min(maxStacks, stacks + 1);
  state.t = windowSec;
  return stacks * perStack;
}

export interface MeleeTarget {
  x: number;
  z: number;
  targetable: boolean;
  hp: number;
}

/**
 * Indices of the enemies a melee swing hits: risen and alive, centre within
 * reach + extraReach, inside the front arc around (fx, fz) (a unit vector).
 * Writes them into `out` (preallocated) and returns how many.
 */
export function meleeHits(
  hx: number,
  hz: number,
  fx: number,
  fz: number,
  reach: number,
  enemies: ArrayLike<MeleeTarget>,
  count: number,
  out: Int32Array,
  m = TUNING.melee,
): number {
  const r = reach + m.extraReach;
  const r2 = r * r;
  let n = 0;
  const len = Math.min(count, enemies.length);
  for (let i = 0; i < len && n < out.length; i++) {
    const e = enemies[i]!;
    if (!e.targetable || e.hp <= 0) continue;
    const dx = e.x - hx;
    const dz = e.z - hz;
    const d2 = dx * dx + dz * dz;
    if (d2 > r2) continue;
    const d = Math.sqrt(d2);
    if (d > 1e-6 && (dx * fx + dz * fz) / d < m.arcCos) continue;
    out[n++] = i;
  }
  return n;
}
