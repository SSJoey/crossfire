import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_KINDS } from '@crossfire/shared/types';
import { MODEL_FILES } from '../../../client/src/render/clips';
import { kindAt, walkTimeScale } from '../../../client/src/render/enemyView';

/** Stage 3h (NOTES.md 2026-11-29, "Stage 3h planning"): the three new skeletons on the client. */
describe('stage 3h kinds on the client', () => {
  it('indices 4–6 are the shieldbearer, archer and assassin', () => {
    expect([kindAt(4), kindAt(5), kindAt(6)]).toEqual(['shield', 'archer', 'assassin']);
  });

  it('each has its own model file, a height and an eye glow entry', () => {
    expect(MODEL_FILES.enemies.shield).toBe('Skeleton_Shield.glb');
    expect(MODEL_FILES.enemies.archer).toBe('Skeleton_Archer.glb');
    expect(MODEL_FILES.enemies.assassin).toBe('Skeleton_Assassin.glb');
    expect(MODEL_FILES.enemyArrow).toBe('Skeleton_Arrow.glb');
    for (const k of ENEMY_KINDS) {
      expect(TUNING.client.enemies.height[k], k).toBeGreaterThan(0);
      expect(k in TUNING.client.enemies.eyes, k).toBe(true);
    }
  });

  it('the aim line and the dash tell have their colours', () => {
    expect(TUNING.client.enemies.aimLine.color).toBeTypeOf('number');
    expect(TUNING.client.enemies.dashTell.color).toBeTypeOf('number');
  });

  it('the walk clip rate stays within 0.6–2 for the new kinds', () => {
    for (const k of ['shield', 'archer', 'assassin'] as const) {
      const r = walkTimeScale(k, TUNING.enemies[k].speed);
      expect(r).toBeGreaterThanOrEqual(0.6);
      expect(r).toBeLessThanOrEqual(2);
    }
  });
});
