import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { TARGETS_ACTIVE } from '../../../tools/sim/summary';

/**
 * JCCJ, 2026-11-29: the waves × 1.3 of 2026-11-19 is undone (back to its exact rows), and
 * rushers, brutes and rangeds get base HP × 1.3 instead (rounded to the nearest). The boss
 * keeps 3500. The enemy cap stays 120; the sim targets stay paused.
 */
describe('enemy HP × 1.3 instead of waves × 1.3 (JCCJ 2026-11-29)', () => {
  it('the rows’ 1-player totals are back to the 2026-11-19 rows (stage 3h swaps kinds within them)', () => {
    const before = [10, 14, 17, 27, 32, 37, 42, 49, 64, 33];
    TUNING.waves.table.forEach((row, i) => {
      const { boss = 0, ...rest } = row;
      expect(
        Object.values(rest).reduce((a, b) => a + (b ?? 0), 0),
        `wave ${i + 1}`,
      ).toBe(before[i]);
      expect(boss).toBe(i === 9 ? 1 : 0);
    });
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
