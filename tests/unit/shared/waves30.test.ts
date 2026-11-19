import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { TARGETS_ACTIVE } from '../../../tools/sim/summary';

/**
 * JCCJ, 2026-11-19: every wave × 1.3 (rushers, brutes and rangeds in all 10 rows, rounded to the
 * nearest; the boss stays one). Endless follows from rows 9 and 10. The enemy cap stays 120.
 * The bot sim's run-length targets are paused until the next retune.
 */
describe('waves × 1.3 (JCCJ 2026-11-19)', () => {
  it('the 10-wave table', () => {
    expect(TUNING.waves.table).toEqual([
      { rusher: 13 },
      { rusher: 16, brute: 3 },
      { rusher: 16, ranged: 7 },
      { rusher: 22, brute: 7, ranged: 7 },
      { rusher: 26, brute: 8, ranged: 8 },
      { rusher: 30, brute: 9, ranged: 9 },
      { rusher: 34, brute: 10, ranged: 10 },
      { rusher: 38, brute: 13, ranged: 13 },
      { rusher: 47, brute: 18, ranged: 18 },
      { rusher: 25, brute: 9, ranged: 9, boss: 1 },
    ]);
  });

  it('the enemy cap stays 120; the sim targets are paused', () => {
    expect(TUNING.waves.enemyCap).toBe(120);
    expect(TARGETS_ACTIVE).toBe(false);
  });
});
