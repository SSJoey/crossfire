import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_BOLT_LOOKS, ENEMY_KINDS, type EnemyKind } from '@crossfire/shared/types';

/** Pure helpers for drawing the enemy kinds (stage 1e.2); unit-tested without WebGL. */

/** The synced `EnemyState.kind` index as a kind; anything unknown draws as a rusher. */
export function kindAt(index: number): EnemyKind {
  return Number.isInteger(index) && index >= 0 && index < ENEMY_KINDS.length ? ENEMY_KINDS[index]! : 'rusher';
}

/** Stage 3h: the synced enemy-bolt look as a name; anything unknown draws as the mage's orb. */
export function boltLookAt(index: number): 'orb' | 'arrow' {
  return index === ENEMY_BOLT_LOOKS.arrow ? 'arrow' : 'orb';
}

function frac(elapsed: number, total: number): number {
  if (!(total > 0)) return 1;
  return Math.max(0, Math.min(1, elapsed / total));
}

/** How far a telegraph mark has filled, 0..1. */
export function telegraphFrac(
  elapsedSec: number,
  telegraphSec: number = TUNING.enemies.telegraphSec,
): number {
  return frac(elapsedSec, telegraphSec);
}

/** How far the boss slam disc has filled, 0..1. */
export function slamFrac(elapsedSec: number, windupSec: number = TUNING.enemies.boss.slam.windupSec): number {
  return frac(elapsedSec, windupSec);
}

/** Walk clip rate: the actual speed against the kind's own base speed, kept within 0.6–2. */
export function walkTimeScale(kind: EnemyKind, speed: number): number {
  return Math.min(2, Math.max(0.6, (speed / TUNING.enemies[kind].speed) * 1.15));
}

/** How many summon thresholds the boss's HP fraction went through since the last patch. */
export function summonCrossed(
  prevFrac: number,
  frac: number,
  thresholds: readonly number[] = TUNING.enemies.boss.summon.atHpFrac,
): number {
  let n = 0;
  for (const t of thresholds) if (prevFrac > t && frac <= t) n++;
  return n;
}
