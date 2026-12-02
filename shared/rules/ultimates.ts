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

/** The ultimates in `TUNING.ultimates` (the blocks, not the cooldown fields). */
export const ULTIMATE_IDS = [
  'meteor',
  'rampage',
  'fortress',
  'earthquake',
  'highTide',
  'maelstrom',
  'hurricane',
  'jetStream',
] as const;
export type UltimateId = (typeof ULTIMATE_IDS)[number];

/** Rule 4 (NOTES.md 2026-12-02, "Hero rework"): no ultimate is worth more than this to one enemy at level 1. Meteor is the reference. */
export const ULTIMATE_VALUE_CAP = 140;

/**
 * An ultimate's value to one enemy at level 1: its damage plus 10 per second of stun, root or
 * freeze (`TUNING.zones.power.disablePerSec`). Ultimates that hit no enemy are worth 0. Levels scale
 * every ultimate alike, so compare at the same level.
 */
export function ultimateValue(id: UltimateId, t: Tuning = TUNING): number {
  const u = t.ultimates;
  const disable = t.zones.power.disablePerSec;
  switch (id) {
    case 'meteor':
      return u.meteor.damage;
    case 'hurricane':
      return u.hurricane.dps * u.hurricane.durationSec;
    case 'maelstrom':
      return u.maelstrom.damage + u.maelstrom.rootSec * disable;
    case 'earthquake':
      return u.earthquake.stunSec * disable;
    default:
      return 0;
  }
}
