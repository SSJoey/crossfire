import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { MODEL_FILES, SKELETON_CLIP } from '../../../client/src/render/clips';
import { kindAt, walkTimeScale } from '../../../client/src/render/enemyView';

/** Stage 3i (NOTES.md 2026-11-30, "Stage 3i planning"): the revenant and the priest on the client. */
describe('stage 3i kinds on the client', () => {
  it('indices 7 and 8 are the revenant and the priest', () => {
    expect([kindAt(7), kindAt(8)]).toEqual(['revenant', 'priest']);
  });

  it('each has its own model file, a height, an eye glow and a tint', () => {
    expect(MODEL_FILES.enemies.revenant).toBe('Skeleton_Revenant.glb');
    expect(MODEL_FILES.enemies.priest).toBe('Skeleton_Priest.glb');
    const k = TUNING.client.enemies;
    for (const kind of ['revenant', 'priest'] as const) {
      expect(k.height[kind], kind).toBeGreaterThan(0);
      expect(k.eyes[kind], kind).toBeTypeOf('number');
      expect(k.tints[kind], kind).toBeTypeOf('number');
    }
    expect(k.priestRing.color).toBeTypeOf('number');
  });

  it('the collapse, the rise and the priest’s cast clips', () => {
    expect(SKELETON_CLIP.collapse).toBe('Death_C_Skeletons');
    expect(SKELETON_CLIP.resurrect).toBe('Death_C_Skeletons_Resurrect');
    expect(SKELETON_CLIP.raise).toBe('Spellcast_Raise');
  });

  it('the walk clip rate stays within 0.6–2 for the new kinds', () => {
    for (const kind of ['revenant', 'priest'] as const) {
      const r = walkTimeScale(kind, TUNING.enemies[kind].speed);
      expect(r).toBeGreaterThanOrEqual(0.6);
      expect(r).toBeLessThanOrEqual(2);
    }
  });
});
