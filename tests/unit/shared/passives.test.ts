import { describe, expect, it } from 'vitest';
import {
  emptyPassives,
  isIntermissionAfter,
  passiveStats,
  rollOffers,
  timeoutPick,
} from '@crossfire/shared/rules/passives';
import { PASSIVES } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { PASSIVE_IDS } from '@crossfire/shared/types';
import { Rng } from '../../../server/src/sim/rng';

describe('the passive pool', () => {
  it('has the 8 agreed passives, each with a name and text', () => {
    expect(PASSIVE_IDS.length).toBe(8);
    for (const id of PASSIVE_IDS) {
      expect(PASSIVES[id].name.length).toBeGreaterThan(0);
      expect(PASSIVES[id].text.length).toBeGreaterThan(0);
    }
  });
});

describe('rollOffers', () => {
  it('gives 3 different passives', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 500; i++) {
      const o = rollOffers(() => rng.next());
      expect(o.length).toBe(3);
      expect(new Set(o).size).toBe(3);
      for (const id of o) expect(PASSIVE_IDS).toContain(id);
    }
  });

  it('every passive gets offered over many rolls', () => {
    const rng = new Rng(3);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) for (const id of rollOffers(() => rng.next())) seen.add(id);
    expect(seen.size).toBe(8);
  });

  it('the same seed gives the same offers', () => {
    const a = new Rng(11);
    const b = new Rng(11);
    expect(rollOffers(() => a.next())).toEqual(rollOffers(() => b.next()));
  });
});

describe('timeoutPick', () => {
  it('is one of the offered three', () => {
    const offers = ['swift', 'grit', 'reach'] as const;
    expect(timeoutPick(offers, 0)).toBe('swift');
    expect(timeoutPick(offers, 0.5)).toBe('grit');
    expect(timeoutPick(offers, 0.999999)).toBe('reach');
  });
});

describe('isIntermissionAfter', () => {
  it('after waves 3, 6 and 9, not after 1, 2, 4, 5', () => {
    expect(TUNING.intermission.everyWaves).toBe(3);
    expect(TUNING.intermission.pickSec).toBe(15);
    for (const w of [3, 6, 9, 12]) expect(isIntermissionAfter(w)).toBe(true);
    for (const w of [0, 1, 2, 4, 5, 7, 8, 10]) expect(isIntermissionAfter(w)).toBe(false);
  });
});

describe('passiveStats (stacking)', () => {
  it('none taken: everything neutral', () => {
    expect(passiveStats(emptyPassives())).toEqual({
      maxHpMul: 1,
      speedMul: 1,
      damageMul: 1,
      cooldownMul: 1,
      regenAdd: 0,
      reviveRate: 1,
      zoneRadiusMul: 1,
      drainMul: 1,
    });
  });

  it('one of each: the agreed steps', () => {
    const c = emptyPassives();
    for (const id of PASSIVE_IDS) c[id] = 1;
    const s = passiveStats(c);
    expect(s.maxHpMul).toBeCloseTo(1.1, 9);
    expect(s.speedMul).toBeCloseTo(1.08, 9);
    expect(s.damageMul).toBeCloseTo(1.1, 9);
    expect(s.cooldownMul).toBeCloseTo(0.9, 9);
    expect(s.regenAdd).toBeCloseTo(3, 9);
    expect(s.reviveRate).toBeCloseTo(1.25, 9);
    expect(s.zoneRadiusMul).toBeCloseTo(1.15, 9);
    expect(s.drainMul).toBeCloseTo(0.85, 9);
  });

  it('stacks: multiplies, regen adds', () => {
    const c = emptyPassives();
    c.swift = 3;
    c.vigor = 2;
    c.mend = 2;
    const s = passiveStats(c);
    expect(s.speedMul).toBeCloseTo(1.08 ** 3, 9);
    expect(s.maxHpMul).toBeCloseTo(1.1 ** 2, 9);
    expect(s.regenAdd).toBeCloseTo(6, 9);
  });

  it('floors: cooldowns ×0.5, drain ×0.3, revive time ×0.4 (rate 2.5)', () => {
    const c = emptyPassives();
    c.haste = 20;
    c.grit = 20;
    c.rescue = 20;
    const s = passiveStats(c);
    expect(s.cooldownMul).toBeCloseTo(0.5, 9);
    expect(s.drainMul).toBeCloseTo(0.3, 9);
    expect(s.reviveRate).toBeCloseTo(2.5, 9);
  });
});
