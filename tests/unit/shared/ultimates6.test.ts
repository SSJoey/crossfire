/**
 * Stage H4a (NOTES.md 2026-12-03, "Combos by element, the ultimate ladder and the boss"): the
 * ladder's cap and cooldown, Meteor, Inferno and Freeze, and JCCJ's burn rule (strongest wins).
 */
import { describe, expect, it } from 'vitest';
import { HEROES } from '@crossfire/shared/heroes';
import { burnReplaces } from '@crossfire/shared/rules/abilities';
import { ULTIMATE_IDS, ULTIMATE_VALUE_CAP, ultimateValue } from '@crossfire/shared/rules/ultimates';
import { TUNING } from '@crossfire/shared/tuning';

const U = TUNING.ultimates;

describe('the ladder', () => {
  it('cap 280 per enemy, cooldown 105 s', () => {
    expect(ULTIMATE_VALUE_CAP).toBe(280);
    expect(U.cooldownSec).toBe(105);
  });

  it('the three rescaled ultimates', () => {
    expect(U.meteor).toMatchObject({ radius: 5, damage: 220, burnDps: 10, burnSec: 4 });
    expect(U.inferno).toEqual({ durationSec: 6, radius: 5, dps: 33, burnDps: 10 });
    expect(U.freeze).toEqual({
      radius: 7,
      damage: 80,
      freezeSec: 6,
      bonus: 0.5,
      bonusSec: 6,
      bossSlowFrac: 0.5,
    });
    expect(U.bossControlMul).toBe(0.5);
    expect(U.bossLockSec).toBe(10);
  });

  it('values: damage, burns, 10 per second of freeze, and the damage-taken bonus', () => {
    expect(ultimateValue('meteor')).toBeCloseTo(260, 9);
    expect(ultimateValue('inferno')).toBeCloseTo(258, 9);
    expect(ultimateValue('freeze')).toBeCloseTo(260, 9);
  });

  it('no ultimate is above the cap', () => {
    for (const id of ULTIMATE_IDS) expect(ultimateValue(id), id).toBeLessThanOrEqual(ULTIMATE_VALUE_CAP);
  });

  it('Brand casts Inferno and Surge casts Freeze', () => {
    expect(HEROES.brand.ultimate).toBe('Inferno');
    expect(HEROES.surge.ultimate).toBe('Freeze');
    expect(ULTIMATE_IDS).not.toContain('rampage');
    expect(ULTIMATE_IDS).not.toContain('maelstrom');
  });
});

describe('burnReplaces: the strongest burn wins', () => {
  it('any burn takes an enemy that is not burning', () => {
    expect(burnReplaces(0, 10, 4)).toBe(true);
  });
  it('a weaker burn cannot replace a running one; an equal or stronger one does', () => {
    expect(burnReplaces(1, 10, 4)).toBe(false);
    expect(burnReplaces(1, 4, 4)).toBe(true);
    expect(burnReplaces(1, 4, 6)).toBe(true);
  });
});
