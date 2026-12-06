import { clampLevel } from '@crossfire/shared/rules/levels';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';

/**
 * Hero levels on the client (stage 2d.2, NOTES.md 2026-11-16 and 2026-11-17): pips, the XP bar,
 * level-up detection and the toast text. Pure, so it is unit-tested without a browser.
 */

/** "●○○" … "●●●", one string per level (made once, so a frame allocates nothing). */
const PIPS = Array.from(
  { length: TUNING.levels.max },
  (_, i) => '●'.repeat(i + 1) + '○'.repeat(TUNING.levels.max - i - 1),
);

/** Gold dots filled up to the level, hollow for the rest (JCCJ 2026-11-17). */
export function pipText(level: number): string {
  return PIPS[clampLevel(level) - 1]!;
}

/** Progress (0..1) from this level's XP threshold to the next; 1 at the top level. */
export function xpFrac(level: number, xp: number, t: Tuning = TUNING): number {
  const l = clampLevel(level, t);
  if (l >= t.levels.max) return 1;
  const lo = t.levels.xpToLevel[l - 1]!;
  const hi = t.levels.xpToLevel[l]!;
  const f = (xp - lo) / (hi - lo);
  if (!(f > 0)) return 0;
  return f < 1 ? f : 1;
}

/** Stage P1a: "120 / 300 XP" (XP so far over the next threshold), "Max" at the top level. */
export function xpText(level: number, xp: number, t: Tuning = TUNING): string {
  const l = clampLevel(level, t);
  if (l >= t.levels.max) return 'Max';
  return `${Math.max(0, Math.floor(xp))} / ${t.levels.xpToLevel[l]!} XP`;
}

/**
 * The level reached when a hero went from `prev` to `next`, or 0 when it didn't level up.
 * `prev` 0 means first sight (joining mid-run sees levels, not level-ups); a drop is a run reset.
 * A catch-up jump of two levels gives the final level once.
 */
export function levelUpTo(prev: number, next: number): number {
  return prev > 0 && next > prev ? next : 0;
}

/** The toast everyone sees (NOTES.md 2026-11-16 answer 4). */
export function levelToast(name: string, level: number): string {
  return `${name} reached level ${level}`;
}
