import { TUNING } from '../tuning';
import type { EnemyKind, GameMode } from '../types';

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
 * × the player factor, rounded up. The boss never scales. Outside the table: no enemies, except
 * in endless mode (stage 2g), where a wave past the table is the `endless.baseWave` row (the
 * `endless.bossWave` row on a boss wave, with exactly one boss) × (1 + growth per wave past that
 * row) × the player factor. Stage 2d: the product is rounded to 6 decimals first, so a fractional
 * factor's float error (20 × 4.3 = 86.00000000000003) doesn't add an enemy.
 */
export function waveCounts(
  wave: number,
  players: number,
  waves = TUNING.waves,
  mode: GameMode = 'waves',
): WaveCounts {
  const valid = Number.isInteger(wave) && wave >= 1;
  let row = valid ? waves.table[wave - 1] : undefined;
  let grow = 1;
  let boss = row?.boss ?? 0;
  if (valid && !row && mode === 'endless') {
    const e = waves.endless;
    const from = isBossWave(wave, mode, waves) ? e.bossWave : e.baseWave;
    row = waves.table[from - 1];
    grow = 1 + e.growthPerWave * (wave - from);
    boss = from === e.bossWave ? 1 : 0;
  }
  const f = playerFactor(players, waves) * grow;
  const n = (v: number | undefined) => Math.ceil(Math.round((v ?? 0) * f * 1e6) / 1e6);
  // Stage M1: past the table a quarter of the row's Mage column (both kinds, rounded up after the
  // factor) are Mortar Mages, out of the Mages, so the column's total holds.
  let ranged = row?.ranged;
  let mortar = row?.mortarMage;
  if (valid && !waves.table[wave - 1] && row) {
    const col = (row.ranged ?? 0) + (row.mortarMage ?? 0);
    mortar = col * waves.endless.mortarFrac;
    ranged = col - mortar;
  }
  return {
    rusher: n(row?.rusher),
    brute: n(row?.brute),
    ranged: n(ranged),
    boss: row ? boss : 0,
    shield: n(row?.shield),
    archer: n(row?.archer),
    assassin: n(row?.assassin),
    revenant: n(row?.revenant),
    priest: n(row?.priest),
    mortarMage: n(mortar),
  };
}

/**
 * A boss wave (stage 2g): in the 10-wave mode, a table row with a boss; in endless, every
 * `endless.bossEvery`th wave.
 */
export function isBossWave(wave: number, mode: GameMode, waves = TUNING.waves): boolean {
  if (!Number.isInteger(wave) || wave < 1) return false;
  if (mode === 'endless') return wave % waves.endless.bossEvery === 0;
  return (waves.table[wave - 1]?.boss ?? 0) > 0;
}

/**
 * The boss's extra HP factor on wave `wave` (stage 2g): × `bossHpMulPerBoss` per earlier boss
 * wave (1 on wave 10, so the 10-wave mode is unchanged), never below 1.
 */
export function bossHpMul(wave: number, waves = TUNING.waves): number {
  const e = waves.endless;
  const earlier = Math.floor(wave / e.bossEvery) - 1;
  return Number.isFinite(earlier) && earlier > 0 ? e.bossHpMulPerBoss ** earlier : 1;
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
  /** HP stops growing at this multiple of base HP (1.5 = 150%). */
  levelHpCap: number;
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
 * An enemy type's stats at a level (level = wave number). HP and the rest are capped. Size is the type's own scale × the level step.
 */
export function enemyStats(level: number, m: EnemyLevelTuning = TUNING.enemies.rusher): EnemyStats {
  const steps = Math.max(1, Math.floor(level) || 1) - 1;
  return {
    maxHp: m.baseHp * Math.min(1 + m.levelHpStep * steps, m.levelHpCap),
    damage: m.damage * Math.min(1 + m.levelDamageStep * steps, m.levelDamageCap),
    speed: m.speed * Math.min(1 + m.levelSpeedStep * steps, m.levelSpeedCap),
    scale: m.scale * Math.min(1 + m.levelScaleStep * steps, m.levelScaleCap),
  };
}
