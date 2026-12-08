import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';

/**
 * Stage P1a (JCCJ 2026-12-06 points 2 and 12): the numbers behind the revive and bleed-out
 * indicator above a downed hero: an outer red ring that drains over the bleed-out, with the
 * seconds left, and a green ring that fills inside it while someone stands near. P1a gave the
 * logic and the status panel's bar; stage V1b draws it over the head (`render/downed.ts`).
 */
export interface ReviveIndicator {
  /** 0..1 left of the bleed-out (the red ring); 0 when not downed. */
  drain: number;
  /** 0..1 of the revive collected (the green ring). */
  fill: number;
  /** Whole seconds of bleed-out left (rounded up); 0 when not downed. */
  seconds: number;
  /** Nothing to draw: the hero is standing. */
  hidden: boolean;
}

/** `progress` is the revive progress already as a 0..1 share of the time it needs. */
export function reviveIndicator(
  status: HeroStatus,
  bleedOut: number,
  progress: number,
  t = TUNING.revive,
): ReviveIndicator {
  if (status === 'standing') return { drain: 0, fill: 0, seconds: 0, hidden: true };
  const fill = progress > 0 ? Math.min(1, progress) : 0;
  if (status === 'dead') return { drain: 0, fill, seconds: 0, hidden: false };
  const left = bleedOut > 0 ? Math.min(bleedOut, t.bleedOutSec) : 0;
  return { drain: left / t.bleedOutSec, fill, seconds: Math.max(0, Math.ceil(left - 1e-9)), hidden: false };
}
