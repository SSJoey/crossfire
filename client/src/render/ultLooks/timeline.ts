import { TUNING } from '@crossfire/shared/tuning';

/** Stage H4v: the ultimate looks' timing, as pure functions. */
const K = TUNING.client.ultLooks;
const U = TUNING.ultimates;

const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
export const easeOut = (k: number) => 1 - (1 - clamp01(k)) ** 3;

/** The screen flash's opacity `age` s after it started. */
export function flashAlpha(age: number, peak: number, sec: number): number {
  if (!(age >= 0) || age >= sec) return 0;
  return peak * (1 - age / sec);
}

/** Freeze's frost, spreading to the real radius. */
export function frostRadius(age: number): number {
  return U.freeze.radius * easeOut(age / K.freeze.spreadSec);
}

/** The Fortress dome's size (of its radius) as it rises, overshooting a little. */
export function domeScale(age: number): number {
  const k = clamp01(age / K.dome.riseSec) - 1;
  const s = 1.70158;
  return Math.max(0.01, 1 + (s + 1) * k ** 3 + s * k ** 2);
}

export function infernoRise(age: number): number {
  return clamp01(age / K.inferno.riseSec);
}

/** Pillar `i`'s height (0 to 1) at `age` s after the cast: whole as the server makes it solid. */
export function pillarRise(age: number, i: number): number {
  const r = U.rampart;
  return clamp01((age - i * r.riseEverySec) / r.riseSec);
}

/** How much of a gone pillar still shows. */
export function sinkFrac(age: number): number {
  return clamp01(1 - age / K.rampart.sinkSec);
}

/** When a wave of `radius` m, `sec` long, reaches something `d` m from its centre. */
export function arrivalSec(d: number, radius: number, sec: number): number {
  return sec * clamp01(d / radius);
}
