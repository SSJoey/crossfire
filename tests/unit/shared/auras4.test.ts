import { describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES, heroKit } from '@crossfire/shared/heroes';
import {
  auraBurn,
  auraFuryBonus,
  auraMask,
  auraPierceFrac,
  auraXpMul,
  auraDamageMul,
  auraRegen,
  auraAttackInterval,
  auraCooldownRate,
  qCooldownRate,
  type AuraSource,
} from '@crossfire/shared/rules/auras';
import { addBonuses } from '@crossfire/shared/rules/bonuses';
import { damageTaken } from '@crossfire/shared/rules/abilities';
import { HERO_LEVEL_FIELDS } from '@crossfire/shared/rules/levels';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';

/** Stage H2 (NOTES.md 2026-12-02, Hero rework): the new passives and auras, as pure rules. */
const src = (heroId: AuraSource['heroId'], x = 0, z = 0, level = 1): AuraSource => ({
  heroId,
  x,
  z,
  status: 'standing',
  level,
});

describe('H2 starting values (the hero rework entry)', () => {
  const H = TUNING.heroes;
  it('Kindling, Kindled fury, Retribution, Bulwark', () => {
    expect(H.ember.aura).toEqual({ radius: 5, dps: 3 });
    expect(H.brand.aura).toEqual({ radius: 5, burningBonus: 0.2, otherBonus: 0.05 });
    expect(H.bastion.passive).toEqual({ reflectFrac: 0.4 });
    expect(H.bastion.aura).toEqual({ radius: 5, damageTakenMul: 0.8 });
  });
  it('Shrapnel, Prospector, Sapping bolts, Wellspring', () => {
    expect(H.quarry.passive).toEqual({ every: 3, splashFrac: 0.5, splashRadius: 1.5 });
    expect(H.quarry.aura).toEqual({ radius: 7, xpBonus: 0.25 });
    expect(H.tide.passive).toEqual({ damageDealtMul: 0.8, sec: 2 });
    expect(H.tide.aura).toEqual({ radius: 5, regenPerSec: 5 });
  });
  it('Mist, Shred, Gust, Piercing winds', () => {
    expect(H.surge.aura).toEqual({ radius: 5, cooldownRateMul: 1.2 });
    expect(H.gale.passive).toEqual({ perStack: 0.1, maxStacks: 3, windowSec: 3 });
    expect(H.gale.aura).toEqual({ radius: 5, attackRateMul: 1.15 });
    expect(H.zephyr.aura).toEqual({ radius: 5, pierceFrac: 0.5 });
  });
  it('the passive and aura names', () => {
    const n = (k: 'passive' | 'aura') => HERO_IDS.map((id) => HEROES[id][k]);
    expect(n('passive')).toEqual([
      'Kindle',
      'Retribution',
      'Sapping bolts',
      'Shred',
      'Bloodfire',
      'Shrapnel',
      'Lifetide',
      'Ricochet',
    ]);
    expect(n('aura')).toEqual([
      'Kindling',
      'Bulwark',
      'Wellspring',
      'Gust',
      'Kindled fury',
      'Prospector',
      'Mist',
      'Piercing winds',
    ]);
  });
});

describe('every new level-scaled field is on the list (rule 6)', () => {
  const scaled = (id: (typeof HERO_IDS)[number], block: string) =>
    HERO_LEVEL_FIELDS[id].filter((f) => f.block === block).map((f) => f.key);
  it('lists the percentages and flat HP/s, never radii, durations or counts', () => {
    expect(scaled('bastion', 'passive')).toEqual(['reflectFrac']);
    expect(scaled('bastion', 'aura')).toEqual(['damageTakenMul']);
    expect(scaled('brand', 'aura').sort()).toEqual(['burningBonus', 'otherBonus']);
    expect(scaled('quarry', 'passive')).toEqual(['splashFrac']);
    expect(scaled('quarry', 'aura')).toEqual(['xpBonus']);
    expect(scaled('tide', 'passive')).toEqual(['damageDealtMul']);
    expect(scaled('tide', 'aura')).toEqual(['regenPerSec']);
    expect(scaled('gale', 'passive')).toEqual(['perStack']);
    expect(scaled('zephyr', 'aura')).toEqual(['pierceFrac']);
    expect(scaled('ember', 'aura')).toEqual(['dps']);
  });
  it('level 2 and 3 values (×1.15, ×1.30; a multiplier scales its bonus part)', () => {
    expect(heroKit('bastion', 2).passive.reflectFrac).toBeCloseTo(0.46, 9);
    expect(heroKit('bastion', 3).aura.damageTakenMul).toBeCloseTo(1 - 0.2 * 1.3, 9);
    expect(heroKit('brand', 3).aura.burningBonus).toBeCloseTo(0.26, 9);
    expect(heroKit('quarry', 2).aura.xpBonus).toBeCloseTo(0.2875, 9);
    expect(heroKit('tide', 2).aura.regenPerSec).toBeCloseTo(5.75, 9);
    expect(heroKit('zephyr', 3).aura.pierceFrac).toBeCloseTo(0.65, 9);
    expect(heroKit('gale', 2).passive.maxStacks).toBe(3);
    expect(heroKit('quarry', 3).aura.radius).toBe(7);
  });
});

describe('aura bits and who gets them', () => {
  it('Kindling and Prospector take the two free bits', () => {
    expect(AURA_BITS.kindling).toBe(64);
    expect(AURA_BITS.prospector).toBe(128);
    expect(AURA_BITS.kindledFury).toBe(8);
    expect(AURA_BITS.piercing).toBe(32);
  });

  it('Bulwark, Kindling and Kindled fury are for allies only: the owner gets none', () => {
    const b = src('bastion');
    const e = src('ember');
    const r = src('brand');
    expect(auraMask(b, [b], TUNING)).toBe(0);
    expect(auraMask(e, [e], TUNING)).toBe(0);
    expect(auraMask(r, [r], TUNING)).toBe(0);
    const ally = src('quarry', 3, 0);
    expect(auraMask(ally, [b, e, r, ally], TUNING)).toBe(
      AURA_BITS.bulwark | AURA_BITS.kindling | AURA_BITS.kindledFury | AURA_BITS.prospector,
    );
  });

  it('the owner still counts for Wellspring, Gust, Mist, Prospector and Piercing winds', () => {
    for (const [hero, bit] of [
      ['tide', AURA_BITS.wellspring],
      ['gale', AURA_BITS.gust],
      ['surge', AURA_BITS.mist],
      ['quarry', AURA_BITS.prospector],
      ['zephyr', AURA_BITS.piercing],
    ] as const) {
      const s = src(hero);
      expect(auraMask(s, [s], TUNING)).toBe(bit);
    }
  });

  it('Kindling reaches 5 m, Prospector 7 m', () => {
    const e = src('ember');
    const q = src('quarry');
    expect(auraMask(src('gale', 5, 0), [e], TUNING) & AURA_BITS.kindling).toBe(AURA_BITS.kindling);
    expect(auraMask(src('gale', 5.1, 0), [e], TUNING) & AURA_BITS.kindling).toBe(0);
    expect(auraMask(src('gale', 7, 0), [q], TUNING) & AURA_BITS.prospector).toBe(AURA_BITS.prospector);
    expect(auraMask(src('gale', 7.1, 0), [q], TUNING) & AURA_BITS.prospector).toBe(0);
  });
});

describe('what each aura gives', () => {
  const mask = (bit: number, level = 1) => {
    // Pack by asking auraMask with a source at that level, standing beside an ally.
    const hero = {
      [AURA_BITS.bulwark]: 'bastion',
      [AURA_BITS.wellspring]: 'tide',
      [AURA_BITS.gust]: 'gale',
      [AURA_BITS.kindledFury]: 'brand',
      [AURA_BITS.mist]: 'surge',
      [AURA_BITS.piercing]: 'zephyr',
      [AURA_BITS.kindling]: 'ember',
      [AURA_BITS.prospector]: 'quarry',
    }[bit] as AuraSource['heroId'];
    return auraMask(src('gale', 1, 0), [src(hero, 0, 0, level)], TUNING);
  };

  it('Bulwark 20% less, Wellspring +5 HP/s, Gust 15% faster, Mist 20%', () => {
    expect(auraDamageMul(mask(AURA_BITS.bulwark))).toBeCloseTo(0.8, 9);
    expect(auraRegen(mask(AURA_BITS.wellspring))).toBe(5);
    expect(auraAttackInterval(0.45, mask(AURA_BITS.gust))).toBeCloseTo(0.45 / 1.15, 9);
    expect(auraCooldownRate(mask(AURA_BITS.mist))).toBeCloseTo(1.2, 9);
  });

  it('Kindled fury: +20% to a burning enemy, +5% to any other; 0 without it', () => {
    const m = mask(AURA_BITS.kindledFury);
    expect(auraFuryBonus(m, true)).toBeCloseTo(0.2, 9);
    expect(auraFuryBonus(m, false)).toBeCloseTo(0.05, 9);
    expect(auraFuryBonus(0, true)).toBe(0);
    expect(auraFuryBonus(mask(AURA_BITS.kindledFury, 3), true)).toBeCloseTo(0.26, 9);
  });

  it("Kindling is Ember's Kindle burn at the aura's level; none without it", () => {
    expect(auraBurn(0)).toBeNull();
    expect(auraBurn(mask(AURA_BITS.kindling))).toEqual({ burnDps: 4, burnSec: 2 });
    expect(auraBurn(mask(AURA_BITS.kindling, 2))!.burnDps).toBeCloseTo(4.6, 9);
  });

  it('Prospector multiplies kill XP by 1.25 (1.2875 at level 2); Piercing winds pass 50%', () => {
    expect(auraXpMul(0)).toBe(1);
    expect(auraXpMul(mask(AURA_BITS.prospector))).toBeCloseTo(1.25, 9);
    expect(auraXpMul(mask(AURA_BITS.prospector, 2))).toBeCloseTo(1.2875, 9);
    expect(auraPierceFrac(0)).toBe(0);
    expect(auraPierceFrac(mask(AURA_BITS.piercing))).toBe(0.5);
  });
});

describe('Retribution replaces Steadfast: Bastion takes the whole hit', () => {
  it('no flat 15% any more; Stone skin still cuts 60%', () => {
    expect(damageTaken(100, 'bastion', false)).toBe(100);
    expect(damageTaken(100, 'bastion', true)).toBeCloseTo(40, 9);
    expect(damageTaken(100, 'gale', false)).toBe(100);
  });
});

describe('rule 3: bonuses add', () => {
  it('two +20% bonuses on one enemy make +40%, not +44%', () => {
    expect(addBonuses(0.2, 0.2)).toBeCloseTo(1.4, 9);
    expect(addBonuses(0.2, 0.2)).not.toBeCloseTo(1.44, 3);
  });
  it('none make ×1, and a missing bonus counts as 0', () => {
    expect(addBonuses()).toBe(1);
    expect(addBonuses(0, 0.05)).toBeCloseTo(1.05, 9);
  });
});

describe('rule 5: the Mist floor', () => {
  it("Ember's 5 s Q with Mist's 20% stays at the zone's 4.2 s", () => {
    const rate = qCooldownRate(1.2, 5, 4.2);
    expect(5 / rate).toBeCloseTo(4.2, 9);
  });
  it('a cut that stays above the floor is untouched; no Mist is ×1', () => {
    expect(qCooldownRate(1.1, 5, 4.2)).toBeCloseTo(1.1, 9);
    expect(qCooldownRate(1, 5, 4.2)).toBe(1);
  });
  it('a Q already below its zone duration gets no cut at all (and is never slowed)', () => {
    expect(qCooldownRate(1.2, 3, 4.2)).toBe(1);
  });
  it('every Mist level (1.2, 1.23, 1.26) is held to 4.2 s', () => {
    for (const lvl of [1, 2, 3]) {
      const r = qCooldownRate(heroKit('surge', lvl).aura.cooldownRateMul, 5, 4.2);
      expect(5 / r).toBeGreaterThanOrEqual(4.2 - 1e-9);
    }
  });
});
