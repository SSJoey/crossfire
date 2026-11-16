import { TUNING } from '../tuning';
import type { EnemyKind } from '../types';

/** Wave-size multiplier for the number of players (clamped to 1..maxPlayers). */
export function playerFactor(players: number, waves = TUNING.waves): number {
  const p = Math.min(waves.maxPlayers, Math.max(1, Math.floor(players) || 1));
  return 1 + waves.perExtraPlayer * (p - 1);
}

/**
 * Seconds between two spawns (slice 1e.3, JCCJ, NOTES.md 2026-11-11): the tuned interval over
 * the player factor, so enemies arrive faster with more players and a wave takes about as long
 * to spawn at every team size.
 */
export function spawnInterval(players: number, waves = TUNING.waves): number {
  return waves.spawnIntervalSec / playerFactor(players, waves);
}

/** Waves in the run (stage 1e: the wave table). */
export const WAVE_COUNT = TUNING.waves.table.length;

export type WaveCounts = Record<EnemyKind, number>;

/**
 * How many of each enemy type wave `wave` (1-based) spawns for `players` players: the table row
 * × the player factor, rounded up. The boss never scales. Outside the table: no enemies.
 * Stage 2d: the product is rounded to 6 decimals first, so a fractional factor's float error
 * (20 × 4.3 = 86.00000000000003) doesn't add an enemy.
 */
export function waveCounts(wave: number, players: number, waves = TUNING.waves): WaveCounts {
  const row = Number.isInteger(wave) && wave >= 1 ? waves.table[wave - 1] : undefined;
  const f = playerFactor(players, waves);
  const n = (v: number | undefined) => Math.ceil(Math.round((v ?? 0) * f * 1e6) / 1e6);
  return {
    rusher: n(row?.rusher),
    brute: n(row?.brute),
    ranged: n(row?.ranged),
    boss: row?.boss ?? 0,
  };
}

export interface EnemyStats {
  maxHp: number;
  damage: number;
  speed: number;
  scale: number;
}

/** The per-type numbers `enemyStats` reads (every block in `TUNING.enemies` has them). */
export interface EnemyLevelTuning {
  baseHp: number;
  levelHpStep: number;
  damage: number;
  levelDamageStep: number;
  levelDamageCap: number;
  speed: number;
  levelSpeedStep: number;
  levelSpeedCap: number;
  levelScaleStep: number;
  levelScaleCap: number;
  scale: number;
}

/**
 * An enemy type's stats at a level (level = wave number). HP grows without cap; the rest is
 * capped. Size is the type's own scale × the level step.
 */
export function enemyStats(level: number, m: EnemyLevelTuning = TUNING.enemies.rusher): EnemyStats {
  const steps = Math.max(1, Math.floor(level) || 1) - 1;
  return {
    maxHp: m.baseHp * (1 + m.levelHpStep * steps),
    damage: m.damage * Math.min(1 + m.levelDamageStep * steps, m.levelDamageCap),
    speed: m.speed * Math.min(1 + m.levelSpeedStep * steps, m.levelSpeedCap),
    scale: m.scale * Math.min(1 + m.levelScaleStep * steps, m.levelScaleCap),
  };
}
