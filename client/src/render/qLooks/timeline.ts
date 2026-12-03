import { TUNING } from '@crossfire/shared/tuning';

/** Stage H3v: the Q looks' timing, as pure functions of a zone's age and time left. */
const L = TUNING.client.qLooks;

/** The shrinking tick ring's radius (m) at `age` s; 0 once it has landed. */
export function telegraphRadius(age: number): number {
  if (!(age >= 0) || age >= L.telegraphSec) return 0;
  const k = age / L.telegraphSec;
  const ease = 1 - (1 - k) ** 3;
  return TUNING.zones.radius * (L.telegraphFrom + (1 - L.telegraphFrom) * ease);
}

/** 1 while the zone works, fading over its last moments (a fused zone: over the combo fade). */
export function lookOpacity(remaining: number, fused: boolean): number {
  if (!(remaining > 0)) return 0;
  return Math.min(1, remaining / (fused ? TUNING.combos.fusedFadeSec : L.fadeOutSec));
}

/** Whether a zone first seen with this time left was just cast. */
export function isFreshCast(remaining: number): boolean {
  return remaining > TUNING.zones.durationSec - L.castWindowSec;
}

/** Quake's cracks: their size as a part of the full radius. */
export function crackSpread(age: number): number {
  const k = Math.min(1, Math.max(0, age / L.crackSec));
  return 0.2 + 0.8 * (1 - (1 - k) ** 3);
}

export function rockLandsAt(i: number): number {
  return L.rockFirstSec + i * L.rockGapSec;
}

/** Rock `i`'s height (m) at `age`; null before it starts to fall. */
export function rockHeight(i: number, age: number): number | null {
  const left = rockLandsAt(i) - age;
  if (left > L.rockFallSec) return null;
  if (left <= 0) return L.rockRestY;
  const k = 1 - left / L.rockFallSec;
  return L.rockFromY + (L.rockRestY - L.rockFromY) * k ** 3;
}

/** A burst's particle count on a tier: never under 1. */
export function particleCount(base: number, factor: number): number {
  return Math.max(1, Math.round(base * factor));
}
