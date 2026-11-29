import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { TARGETS_ACTIVE } from '../../../tools/sim/summary';

/**
 * JCCJ, 2026-11-29: the waves × 1.3 of 2026-11-19 is undone (back to its exact rows), and
 * rushers, brutes and rangeds get base HP × 1.3 instead (rounded to the nearest). The boss
 * keeps 3500. The enemy cap stays 120; the sim targets stay paused.
 */
describe('enemy HP × 1.3 instead of waves × 1.3 (JCCJ 2026-11-29)', () => {
  it('the 10-wave table is back to the 2026-11-19 rows', () => {
    expect(TUNING.waves.table).toEqual([
      { rusher: 10 },
      { rusher: 12, brute: 2 },
      { rusher: 12, ranged: 5 },
      { rusher: 17, brute: 5, ranged: 5 },
      { rusher: 20, brute: 6, ranged: 6 },
      { rusher: 23, brute: 7, ranged: 7 },
      { rusher: 26, brute: 8, ranged: 8 },
      { rusher: 29, brute: 10, ranged: 10 },
      { rusher: 36, brute: 14, ranged: 14 },
      { rusher: 19, brute: 7, ranged: 7, boss: 1 },
    ]);
  });

  it('base HP: rusher 42 → 55, brute 150 → 195, ranged 30 → 39; the boss stays 3500', () => {
    const E = TUNING.enemies;
    expect(E.rusher.baseHp).toBe(55);
    expect(E.brute.baseHp).toBe(195);
    expect(E.ranged.baseHp).toBe(39);
    expect(E.boss.baseHp).toBe(3500);
  });

  it('the enemy cap stays 120; the sim targets stay paused', () => {
    expect(TUNING.waves.enemyCap).toBe(120);
    expect(TARGETS_ACTIVE).toBe(false);
  });
});
