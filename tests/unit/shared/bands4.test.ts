/**
 * Stage H1 (NOTES.md 2026-12-02, "Hero rework", rule 1): every pick-screen stat of the 8 heroes lies
 * in a 25% band: the lowest is at least 75% of the highest. Range has two bands, melee and ranged.
 */
import { describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { heroStats, type StatKey } from '../../../client/src/hud/statBars';

const BAND = 0.75 - 1e-9;

function ratio(vals: number[]): number {
  return Math.min(...vals) / Math.max(...vals);
}
const live = (key: StatKey, ids: readonly HeroId[] = HERO_IDS) => ids.map((id) => heroStats(id)[key]);
const MELEE = HERO_IDS.filter((id) => HEROES[id].style === 'melee');
const RANGED = HERO_IDS.filter((id) => HEROES[id].style === 'ranged');

/** The entry's target Area values (zone power) once H3 has changed the Qs: Ember, Brand, Bastion, Quarry, Tide, Surge, Gale, Zephyr. */
const TARGET_AREA = [58.8, 67.2, 65.2, 58.8, 57.6, 50.4, 52.8, 51.0];

describe('25% bands across the 8 heroes (live kit)', () => {
  for (const key of ['health', 'damage', 'speed'] as const) {
    it(`${key}: lowest ≥ 75% of highest`, () => {
      expect(ratio(live(key))).toBeGreaterThanOrEqual(BAND);
    });
  }
  it('range: melee heroes in one band, ranged heroes in another', () => {
    expect(MELEE).toHaveLength(4);
    expect(RANGED).toHaveLength(4);
    expect(ratio(live('range', MELEE))).toBeGreaterThanOrEqual(BAND);
    expect(ratio(live('range', RANGED))).toBeGreaterThanOrEqual(BAND);
  });
  it('the new health, speed and ranges', () => {
    expect(HERO_IDS.map((id) => TUNING.heroes[id].maxHp)).toEqual([380, 500, 390, 400, 475, 410, 460, 375]);
    expect(HERO_IDS.map((id) => TUNING.heroes[id].speed)).toEqual([5.4, 4.8, 5.4, 6.4, 5.2, 5.6, 5.0, 5.8]);
    expect(HERO_IDS.map((id) => heroStats(id).range)).toEqual([11, 2.5, 12.5, 2.2, 2.4, 14.5, 2.8, 13.5]);
  });
  it('the damage per second as the entry lists it (rounded)', () => {
    const want: Record<HeroId, number> = {
      ember: 40,
      brand: 44,
      bastion: 36,
      quarry: 35,
      tide: 33,
      surge: 38,
      gale: 42,
      zephyr: 37,
    };
    for (const id of HERO_IDS) expect(Math.round(heroStats(id).damage), id).toBe(want[id]);
  });
});

describe('the Area band', () => {
  it('holds on the entry’s target numbers (50.4 to 67.2)', () => {
    expect(ratio(TARGET_AREA)).toBeGreaterThanOrEqual(BAND);
  });
  it('holds on the live kit (stage H3), which is on the target numbers', () => {
    expect(ratio(live('area'))).toBeGreaterThanOrEqual(BAND);
    // TARGET_AREA is in the entry's order, not HERO_IDS'.
    const order: HeroId[] = ['ember', 'brand', 'bastion', 'quarry', 'tide', 'surge', 'gale', 'zephyr'];
    order.forEach((id, i) => expect(heroStats(id).area, id).toBeCloseTo(TARGET_AREA[i]!, 9));
  });
  it('Quarry, Surge, Bastion, Ember and Brand are already on their target numbers', () => {
    const t = (id: HeroId) => heroStats(id).area;
    expect(t('ember')).toBeCloseTo(58.8, 9);
    expect(t('brand')).toBeCloseTo(67.2, 9);
    expect(t('bastion')).toBeCloseTo(65.2, 9);
    expect(t('quarry')).toBeCloseTo(58.8, 9);
    expect(t('surge')).toBeCloseTo(50.4, 9);
  });
});
