/**
 * Stage 2e.1: the ultimates' shared rules (NOTES.md 2026-11-17, "Stage 2e planning"). One per hero,
 * unlocked at level 3, cast with the `'u'` cast id, 105 s cooldown (stage H4a). No element, never fused.
 */
import { describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES } from '@crossfire/shared/heroes';
import { canCastUlt, inDisc } from '@crossfire/shared/rules/ultimates';
import { TUNING } from '@crossfire/shared/tuning';
import { CAST_IDS } from '@crossfire/shared/types';

const U = TUNING.ultimates;

describe('the ultimates tuning', () => {
  it('105 s cooldown, unlocked at the top level', () => {
    expect(U.cooldownSec).toBe(105);
    expect(U.unlockLevel).toBe(TUNING.levels.max);
  });

  it('every hero has a named ultimate with its own number block', () => {
    const names = new Set<string>();
    for (const id of HERO_IDS) {
      expect(HEROES[id].ultimate.length, id).toBeGreaterThan(0);
      names.add(HEROES[id].ultimate);
    }
    expect(names.size).toBe(8);
    for (const k of [
      'meteor',
      'inferno',
      'fortress',
      'earthquake',
      'highTide',
      'freeze',
      'hurricane',
      'jetStream',
    ])
      expect(U, k).toHaveProperty(k);
  });

  it('the spec table: names per hero', () => {
    expect(HEROES.ember.ultimate).toBe('Meteor');
    expect(HEROES.brand.ultimate).toBe('Inferno');
    expect(HEROES.bastion.ultimate).toBe('Fortress');
    expect(HEROES.quarry.ultimate).toBe('Earthquake');
    expect(HEROES.tide.ultimate).toBe('High tide');
    expect(HEROES.surge.ultimate).toBe('Freeze');
    expect(HEROES.gale.ultimate).toBe('Hurricane');
    expect(HEROES.zephyr.ultimate).toBe('Jet stream');
  });

  it("the cast id 'u' exists", () => {
    expect(CAST_IDS).toContain('u');
  });
});

describe('canCastUlt', () => {
  it('only a standing level-3 hero with the cooldown at 0', () => {
    expect(canCastUlt('standing', 3, 0)).toBe(true);
    expect(canCastUlt('standing', 1, 0)).toBe(false);
    expect(canCastUlt('standing', 2, 0)).toBe(false);
    expect(canCastUlt('standing', 3, 0.05)).toBe(false);
    expect(canCastUlt('standing', 3, 1e-12)).toBe(true);
    expect(canCastUlt('downed', 3, 0)).toBe(false);
    expect(canCastUlt('dead', 3, 0)).toBe(false);
  });

  it('follows the tuning (a test tuning can unlock it earlier)', () => {
    const t = structuredClone(TUNING);
    t.ultimates.unlockLevel = 2;
    expect(canCastUlt('standing', 2, 0, t)).toBe(true);
    expect(canCastUlt('standing', 1, 0, t)).toBe(false);
  });
});

describe('geometry', () => {
  it('inDisc: inclusive radius, centre to centre', () => {
    expect(inDisc(3, 4, 5)).toBe(true);
    expect(inDisc(3, 4.01, 5)).toBe(false);
    expect(inDisc(0, 0, 0)).toBe(true);
  });
});
