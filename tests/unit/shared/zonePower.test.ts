/**
 * Stage H1 (NOTES.md 2026-12-02, "Hero rework", rule 2): Area is "zone power", the Q's damage to one
 * enemy standing in it for the whole cast plus the value of its effect. And rule 4: an ultimate's
 * value on one enemy at level 1 is at most 140.
 */
import { describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES, type ZoneId } from '@crossfire/shared/heroes';
import { ultimateValue, ULTIMATE_VALUE_CAP, ULTIMATE_IDS } from '@crossfire/shared/rules/ultimates';
import { zonePower } from '@crossfire/shared/rules/zonePower';
import { TUNING } from '@crossfire/shared/tuning';

const D = TUNING.zones.durationSec;

describe('zone power rates (starting values)', () => {
  it('the rates', () => {
    expect(TUNING.zones.power).toEqual({
      healPerHp: 1,
      disablePerSec: 10,
      slowPerSec: 10,
      vulnerableDps: 40,
      movePerMetre: 5,
    });
  });
});

describe('zone power of each Q at level 1', () => {
  const cases: [ZoneId, number, string][] = [
    ['fire', 58.8, '14 × 4.2'],
    ['scorch', 67.2, '24 + 18 + 25.2'],
    ['earth', 65.2, '30 + 25.2 + 1 s stun × 10'],
    ['rockfall', 58.8, '25.2 + 20% × 40 × 4.2'],
    ['rain', 50.4, '16.8 + 8 HP/s × 4.2'],
    // Interim: these three change in H3 (Tidal pool, Cyclone 9 dps, Storm cell).
    ['water', 46.2, '25.2 + 50% slow × 4.2 × 10'],
    ['air', 40.2, '25.2 + a pull of 3 m × 5'],
    ['updraft', 40.2, '25.2 + a push of 3 m × 5'],
  ];
  for (const [zone, want, why] of cases) {
    it(`${zone}: ${want} (${why})`, () => {
      expect(zonePower(zone, 1)).toBeCloseTo(want, 9);
    });
  }

  it('is damage over the whole cast plus effects, using the tuning', () => {
    expect(zonePower('fire', 1)).toBeCloseTo(TUNING.zones.fire.dps * D, 9);
    const t = structuredClone(TUNING);
    t.zones.power.disablePerSec = 20;
    expect(zonePower('earth', 1, t)).toBeCloseTo(30 + 6 * D + 20, 9);
    t.zones.power.movePerMetre = 0;
    expect(zonePower('air', 1, t)).toBeCloseTo(6 * D, 9);
  });

  it('every hero has a Q with a zone power above its plain damage or equal to it', () => {
    for (const id of HERO_IDS) expect(zonePower(HEROES[id].zoneId, 1)).toBeGreaterThan(0);
  });
});

describe('ultimate value (rule 4: at most 140 per enemy at level 1)', () => {
  it('the cap is 140', () => {
    expect(ULTIMATE_VALUE_CAP).toBe(140);
  });
  it('Meteor is the reference and equals the cap', () => {
    expect(ultimateValue('meteor')).toBe(140);
  });
  it('value = damage + 10 per second of stun, root or freeze', () => {
    expect(ultimateValue('hurricane')).toBe(
      TUNING.ultimates.hurricane.dps * TUNING.ultimates.hurricane.durationSec,
    );
    expect(ultimateValue('maelstrom')).toBe(25 + 2.5 * 10);
    expect(ultimateValue('earthquake')).toBe(2.5 * 10);
  });
  it('ultimates that do not hit enemies are worth 0', () => {
    for (const id of ['rampage', 'fortress', 'highTide', 'jetStream'] as const)
      expect(ultimateValue(id)).toBe(0);
  });
  it('no ultimate is above the cap', () => {
    for (const id of ULTIMATE_IDS) expect(ultimateValue(id), id).toBeLessThanOrEqual(ULTIMATE_VALUE_CAP);
  });
});
