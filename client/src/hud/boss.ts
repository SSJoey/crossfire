import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_KINDS, type EnemyStateName } from '@crossfire/shared/types';

/** The boss's name over its bar (JCCJ, 2026-11-11). */
export const BOSS_NAME = 'Bone King';

const BOSS = ENEMY_KINDS.indexOf('boss');

export interface BossBarEnemy {
  kind: number;
  hp: number;
  maxHp: number;
  state: EnemyStateName;
}

export interface BossBarView {
  /** HP left, 0..1. */
  frac: number;
  /** Summon thresholds, drawn as ticks on the bar. */
  ticks: readonly number[];
}

/** The boss bar for the enemies on the field: null with no boss, or while it is still a mark. */
export function bossBarView(enemies: Iterable<BossBarEnemy>): BossBarView | null {
  for (const e of enemies) {
    if (e.kind !== BOSS || e.state === 'telegraph') continue;
    const frac = e.maxHp > 0 ? Math.max(0, Math.min(1, e.hp / e.maxHp)) : 0;
    return { frac, ticks: TUNING.enemies.boss.summon.atHpFrac };
  }
  return null;
}
