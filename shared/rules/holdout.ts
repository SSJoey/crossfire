import { TUNING, type Tuning } from '../tuning';
import type { GameMode } from '../types';
import { waveCounts, type WaveCounts } from './scaling';

/**
 * Stage 7 (NOTES.md 2026-12-12, "Stage 7 planning"): Holdout mode's pure rules. No waves: a step
 * every minute. Minute m spawns the wave table's row m (minutes 1 to 9), then row 9 growing by the
 * Endless rule (minute 10 on), × the player factor and `holdout.minuteScale`, at level m, spread
 * evenly over the minute. The boss is its own event (row 10's mix is not used).
 */

export function isHoldout(mode: GameMode): boolean {
  return mode === 'holdout' || mode === 'holdoutEndless';
}

/** The 1-based minute `elapsedSec` s into the run. */
export function holdoutMinute(elapsedSec: number, t: Tuning = TUNING): number {
  return Math.floor(Math.max(0, elapsedSec) / t.holdout.minuteSec) + 1;
}

/** True on the minute the boss arrives: the timed run's `bossAtMin`; Endless adds every `bossEveryMin`. */
export function holdoutBossMinute(minute: number, mode: GameMode, t: Tuning = TUNING): boolean {
  const H = t.holdout;
  if (!Number.isInteger(minute) || minute < H.bossAtMin) return false;
  if (mode === 'holdoutEndless') return (minute - H.bossAtMin) % H.bossEveryMin === 0;
  return minute === H.bossAtMin;
}

/** The boss's extra HP factor on `minute`: × `bossHpMulPerBoss` per earlier boss (1 for the first). */
export function holdoutBossHpMul(minute: number, t: Tuning = TUNING): number {
  const earlier = Math.floor((minute - t.holdout.bossAtMin) / t.holdout.bossEveryMin);
  return Number.isFinite(earlier) && earlier > 0 ? t.waves.endless.bossHpMulPerBoss ** earlier : 1;
}

/** How many of each kind minute `minute` queues for `players` players. */
export function holdoutCounts(
  minute: number,
  players: number,
  mode: GameMode,
  t: Tuning = TUNING,
): WaveCounts {
  // The table's rows 1 to 9 only, and no boss wave in the formula: the boss is added below.
  const waves = {
    ...t.waves,
    table: t.waves.table.slice(0, 9),
    endless: { ...t.waves.endless, bossEvery: Number.MAX_SAFE_INTEGER },
  };
  const c = waveCounts(minute, players, waves, minute <= 9 ? 'waves' : 'endless');
  const scale = t.holdout.minuteScale;
  for (const k of Object.keys(c) as (keyof WaveCounts)[]) {
    c[k] = k === 'boss' ? 0 : Math.ceil(Math.round(c[k] * scale * 1e6) / 1e6);
  }
  if (holdoutBossMinute(minute, mode, t)) c.boss = 1;
  return c;
}

/** Seconds between two spawns when a minute queues `total` enemies. */
export function holdoutGap(total: number, t: Tuning = TUNING): number {
  return t.holdout.minuteSec / Math.max(1, total);
}

/** The timed run is won once the clock reaches the limit (Endless has no win). */
export function holdoutWon(elapsedSec: number, mode: GameMode, t: Tuning = TUNING): boolean {
  return mode === 'holdout' && elapsedSec >= t.holdout.limitSec;
}
