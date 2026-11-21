import { HERO_RADIUS, heroKit, type HeroId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';
import type { HeroStatus } from '../types';
import { constrainToArena, type Pos } from './movement';
import { segmentBlocked, type Solid } from './obstacles';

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
 * Flame step: the aim point, at most `range` away, stopping short of the first obstacle on the
 * line (stage 2b), kept inside the arena.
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
): void {
  clampCast(hx, hz, ax, az, range, out);
  const t = segmentBlocked(hx, hz, out.x, out.z, radius, obstacles);
  if (t >= 0) {
    out.x = hx + (out.x - hx) * t;
    out.z = hz + (out.z - hz) * t;
  }
  constrainToArena(out, ring, radius, obstacles);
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
): boolean {
  const nx = p.x + dirX * speed * dt;
  const nz = p.z + dirZ * speed * dt;
  const t = segmentBlocked(p.x, p.z, nx, nz, radius, obstacles);
  if (t >= 0) {
    p.x += (nx - p.x) * t;
    p.z += (nz - p.z) * t;
  } else {
    p.x = nx;
    p.z = nz;
  }
  constrainToArena(p, ring, radius, obstacles);
  return t >= 0;
}

/**
 * How far a hero's basic attack looks for an aim-assist target: bolt range for ranged
 * heroes, reach + `melee.assistExtra` for melee heroes. Used by the server and the reticle.
 * `rangeMul` is Farsight's factor (stage 2c) on the range or the reach.
 */
export function assistRange(hero: HeroId, t: Tuning = TUNING, rangeMul = 1): number {
  const kit = heroKit(hero, 1, t);
  return 'bolt' in kit ? kit.bolt.range * rangeMul : kit.melee.reach * rangeMul + t.melee.assistExtra;
}

/**
 * Damage a hero actually takes: Bastion's Steadfast always (at his level, stage 2d), Stone skin
 * while it lasts (an E: level 1 always).
 */
export function damageTaken(
  amount: number,
  hero: HeroId,
  stoneSkin: boolean,
  t: Tuning = TUNING,
  level = 1,
): number {
  if (hero !== 'bastion') return amount;
  const b = heroKit('bastion', level, t);
  return amount * b.passive.damageTakenMul * (stoneSkin ? b.utility.damageTakenMul : 1);
}

/** HP after a Mending wave: +`frac` of max HP, never above max. */
export function healed(hp: number, maxHp: number, frac: number): number {
  return Math.min(maxHp, hp + maxHp * frac);
}

/**
 * The slow an enemy moves with: the strongest of its active slows (a timer ≤ 0 is inactive).
 * `auraFrac` is Quicksand's slow this tick (stage 2c; 0 outside it).
 */
export function strongestSlow(
  zoneFrac: number,
  zoneT: number,
  boltFrac: number,
  boltT: number,
  auraFrac = 0,
  /** Stage 3b: Stone ward's slow, passed in only while it holds. */
  wardFrac = 0,
): number {
  return Math.max(zoneT > 0 ? zoneFrac : 0, boltT > 0 ? boltFrac : 0, auraFrac, wardFrac);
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

/**
 * Tailwind bookkeeping for one swing that hit something. `count` is the hits before it.
 * Writes the new count and this swing's damage multiplier into `out`.
 */
export function tailwindHit(
  count: number,
  every: number,
  mult: number,
  out: { count: number; mult: number },
): void {
  const n = count + 1;
  if (n >= every) {
    out.count = 0;
    out.mult = mult;
  } else {
    out.count = n;
    out.mult = 1;
  }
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
