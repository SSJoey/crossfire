import { TUNING, type Tuning } from '../tuning';
import type { HeroStatus } from '../types';

/**
 * Ultimates (stage 2e, NOTES.md 2026-11-17): the pure rules the server and the bots share. Numbers
 * live in `TUNING.ultimates`.
 */

/** A standing hero at the unlock level or above, with the ultimate's cooldown run out. */
export function canCastUlt(status: HeroStatus, level: number, uCd: number, t: Tuning = TUNING): boolean {
  return status === 'standing' && level >= t.ultimates.unlockLevel && uCd <= 1e-9;
}

/** (dx, dz) lies within `r` of the centre (inclusive). */
export function inDisc(dx: number, dz: number, r: number): boolean {
  return dx * dx + dz * dz <= r * r + 1e-9;
}

/**
 * Maelstrom: the start speed (m/s) toward the centre that slides an enemy `dist` m away to
 * `stopAt` m from it, with the per-tick knockback decay `decay` (each tick moves v·dt, then
 * v *= decay, so the slide is v0·dt / (1 − decay)). 0 when it is already that close.
 */
export function pullSpeed(dist: number, stopAt: number, decay: number, dt: number): number {
  const slide = dist - stopAt;
  return slide > 0 ? (slide * (1 - decay)) / dt : 0;
}

/** Rampage: HP a swing heals Brand for `dealt` damage. */
export function rampageHeal(dealt: number, t: Tuning = TUNING): number {
  return dealt > 0 ? dealt * t.ultimates.rampage.healFrac : 0;
}
