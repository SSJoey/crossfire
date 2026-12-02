import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';
import { auraCooldownRate, auraMask, auraPierceFrac } from '@crossfire/shared/rules/auras';
import { heroKit } from '@crossfire/shared/heroes';
import { levelToast, levelUpTo, pipText, xpFrac } from '../../../client/src/hud/levels';
import { Predictor } from '../../../client/src/net/prediction';
import { debugLevelKey } from '../../../client/src/input/cast';

const XP = TUNING.levels.xpToLevel;

describe('level pips (2d.2, JCCJ 2026-11-17: gold dots filled up to the level)', () => {
  it('one filled dot per level, hollow for the rest', () => {
    expect(pipText(1)).toBe('●○○');
    expect(pipText(2)).toBe('●●○');
    expect(pipText(3)).toBe('●●●');
  });

  it('junk is clamped to 1..max', () => {
    expect(pipText(0)).toBe('●○○');
    expect(pipText(9)).toBe('●●●');
    expect(pipText(Number.NaN)).toBe('●○○');
  });

  it('the same string object every call (no allocation per frame)', () => {
    expect(pipText(2)).toBe(pipText(2));
  });
});

describe('the XP bar (2d.2)', () => {
  it('fills from the current level threshold to the next', () => {
    expect(xpFrac(1, 0)).toBe(0);
    expect(xpFrac(1, XP[1]! / 2)).toBeCloseTo(0.5, 6);
    expect(xpFrac(2, XP[1]!)).toBe(0);
    expect(xpFrac(2, (XP[1]! + XP[2]!) / 2)).toBeCloseTo(0.5, 6);
  });

  it('full at the top level', () => {
    expect(xpFrac(3, XP[2]!)).toBe(1);
    expect(xpFrac(3, 0)).toBe(1);
  });

  it('clamped to 0..1 (catch-up sets XP to a threshold; junk XP)', () => {
    expect(xpFrac(1, -5)).toBe(0);
    expect(xpFrac(1, XP[2]!)).toBe(1);
    expect(xpFrac(2, Number.NaN)).toBe(0);
  });
});

describe('level-up detection (2d.2)', () => {
  it('the new level when it went up, 0 otherwise', () => {
    expect(levelUpTo(1, 2)).toBe(2);
    expect(levelUpTo(2, 3)).toBe(3);
    expect(levelUpTo(2, 2)).toBe(0);
  });

  it('a jump of two levels (catch-up) gives the final level once', () => {
    expect(levelUpTo(1, 3)).toBe(3);
  });

  it('first sight (prev 0) and a drop (run reset) are not level-ups', () => {
    expect(levelUpTo(0, 2)).toBe(0);
    expect(levelUpTo(3, 1)).toBe(0);
  });
});

describe('the level-up toast (2d.2)', () => {
  it('names the player and the level', () => {
    expect(levelToast('Ana', 2)).toBe('Ana reached level 2');
    expect(levelToast('Bo', 3)).toBe('Bo reached level 3');
  });
});

describe('debug key L (2d.2, NOTES.md 2026-11-16 answer 7)', () => {
  it('only with debug on, only L', () => {
    expect(debugLevelKey('KeyL', true)).toBe(true);
    expect(debugLevelKey('KeyL', false)).toBe(false);
    expect(debugLevelKey('KeyK', true)).toBe(false);
  });
});

describe('prediction and aim assist follow the aura level (2d.2)', () => {
  const at = (heroId: 'surge' | 'zephyr', level: number): number =>
    auraMask({ x: 0, z: 0, status: 'standing' }, [{ heroId, x: 0, z: 0, status: 'standing', level }]);

  it('Mist at level 3 gives the level-3 rate', () => {
    const packed = at('surge', 3);
    expect(packed & AURA_BITS.mist).toBeTruthy();
    expect(auraCooldownRate(packed)).toBeCloseTo(heroKit('surge', 3).aura.cooldownRateMul, 9);
    expect(auraCooldownRate(packed)).toBeGreaterThan(auraCooldownRate(at('surge', 1)));
  });

  it('Piercing winds at level 2 passes the level-2 share', () => {
    const packed = at('zephyr', 2);
    expect(auraPierceFrac(packed)).toBeCloseTo(heroKit('zephyr', 2).aura.pierceFrac, 9);
    expect(auraPierceFrac(packed)).toBeGreaterThan(auraPierceFrac(at('zephyr', 1)));
  });

  it('the predictor takes the packed word as it comes from the server', () => {
    const p = new Predictor();
    expect(() => p.setAuras(at('surge', 3))).not.toThrow();
  });
});
