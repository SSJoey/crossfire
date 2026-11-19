/**
 * Stage 2h: damage numbers (NOTES.md 2026-11-18, "Stage 2h planning"). Whole numbers with signs:
 * dealt "-24" (a minus since JCCJ, 2026-11-19), taken "-24", healed "+15". An amount under 0.5
 * shows nothing.
 */

export type NumberKind = 'dealt' | 'taken' | 'healed';

/** The smallest amount that shows (it rounds to 1). */
export const MIN_SHOWN = 0.5;

/** True if the amount is a finite number that rounds to 1 or more. */
export function shownAmount(amount: number): boolean {
  return Number.isFinite(amount) && amount >= MIN_SHOWN;
}

/** The whole number shown, rounded half up. */
export function roundAmount(amount: number): number {
  return Math.floor(amount + 0.5);
}

/** The text of a number; '' if it doesn't show. */
export function numberText(kind: NumberKind, amount: number): string {
  if (!shownAmount(amount)) return '';
  const n = String(roundAmount(amount));
  return kind === 'healed' ? `+${n}` : `-${n}`;
}

/** A summing window opened at `startSec` is due at `nowSec` (with slack for float ticks). */
export function windowDue(startSec: number, nowSec: number, windowSec: number): boolean {
  return nowSec - startSec >= windowSec - 1e-6;
}
