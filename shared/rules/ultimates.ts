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

/** The ultimates in `TUNING.ultimates` (the blocks, not the cooldown fields). */
export const ULTIMATE_IDS = [
  'meteor',
  'inferno',
  'fortress',
  'earthquake',
  'highTide',
  'freeze',
  'hurricane',
  'jetStream',
] as const;
export type UltimateId = (typeof ULTIMATE_IDS)[number];

/**
 * Rule 4 (NOTES.md 2026-12-02, "Hero rework"), raised by the ladder (2026-12-03): no ultimate is
 * worth more than this to one enemy.
 */
export const ULTIMATE_VALUE_CAP = 280;

/**
 * An ultimate's value to one enemy: its damage (burns too), 10 per second of stun, root or freeze
 * and a damage-taken bonus × 40 dps × its duration (`TUNING.zones.power`). Ultimates that hit no
 * enemy are worth 0. Ultimates don't scale with level.
 */
export function ultimateValue(id: UltimateId, t: Tuning = TUNING): number {
  const u = t.ultimates;
  const disable = t.zones.power.disablePerSec;
  switch (id) {
    case 'meteor':
      return u.meteor.damage + u.meteor.burnDps * u.meteor.burnSec;
    case 'inferno':
      return (u.inferno.dps + u.inferno.burnDps) * u.inferno.durationSec;
    case 'hurricane':
      return u.hurricane.dps * u.hurricane.durationSec;
    case 'freeze':
      return (
        u.freeze.damage +
        u.freeze.freezeSec * disable +
        u.freeze.bonus * t.zones.power.vulnerableDps * u.freeze.bonusSec
      );
    case 'earthquake':
      return u.earthquake.stunSec * disable;
    default:
      return 0;
  }
}
