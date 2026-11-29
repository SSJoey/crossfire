import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';

/** JCCJ's 3e hand check (NOTES.md 2026-11-25, Sound changes after the 3e hand check). */
const S = TUNING.client.sound;

describe('sound changes after the 3e hand check', () => {
  it("Ember's bolt and the gun trade sounds (each keeps its own cap and gap)", () => {
    expect(S.recipes['attack.fire']).toEqual({
      src: 'square',
      f0: 900,
      f1: 200,
      dur: 0.07,
      attack: 0.002,
      gain: 0.12,
      cap: 4,
      gap: 60,
    });
    expect(S.recipes.gun).toEqual({
      src: 'noise',
      f0: 1800,
      f1: 600,
      dur: 0.18,
      attack: 0.005,
      gain: 0.25,
      cap: 4,
      gap: 40,
    });
    expect('attack.fire' in S.files).toBe(false);
    expect('gun' in S.files).toBe(false);
  });

  it('synthesis only (JCCJ 2026-11-26): exactly these sounds play from files', () => {
    // JCCJ adds each sound back by name; add it here when it comes back.
    expect(Object.keys(S.files).sort()).toEqual([]);
  });

  it('an enemy hit plays its synthesized tick again (no file)', () => {
    expect('enemyHit' in S.files).toBe(false);
    expect(S.recipes.enemyHit).toBeDefined();
  });
});
