import { describe, expect, it } from 'vitest';
import {
  auraAttackInterval,
  auraCooldownRate,
  auraDamageMul,
  auraFuryBonus,
  auraMask,
  auraRegen,
  heatLevel,
  inAura,
  type AuraSource,
} from '@crossfire/shared/rules/auras';
import { heroDamageTaken } from '@crossfire/shared/rules/pickups';
import { ringHealth } from '@crossfire/shared/rules/ring';
import { HEROES, HERO_IDS } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';

const H = TUNING.heroes;
const R = TUNING.ring.radius;

function src(heroId: AuraSource['heroId'], x: number, z: number, status: AuraSource['status'] = 'standing') {
  return { heroId, x, z, status };
}

// Stage H2 (NOTES.md 2026-12-02): the starting values live in auras4.test.ts; this file keeps the
// rules that did not change (distance, once per target, downed heroes, Wellspring, Gust).
describe('aura starting values', () => {
  it('Bulwark 5 m ×0.8, Wellspring 5 m 5 HP/s, Gust 5 m ×1.15', () => {
    expect(H.bastion.aura).toEqual({ radius: 5, damageTakenMul: 0.8 });
    expect(H.tide.aura).toEqual({ radius: 5, regenPerSec: 5 });
    expect(H.gale.aura).toEqual({ radius: 5, attackRateMul: 1.15 });
  });

  it('every hero has an aura name', () => {
    expect(HERO_IDS.map((id) => HEROES[id].aura)).toEqual([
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

  it('the eight auras have distinct bits', () => {
    expect(AURA_BITS).toEqual({
      bulwark: 1,
      wellspring: 2,
      gust: 4,
      kindledFury: 8,
      mist: 16,
      piercing: 32,
      kindling: 64,
      prospector: 128,
    });
  });
});

describe('inAura', () => {
  it('exactly on the radius counts as inside; just past it does not', () => {
    expect(inAura(5, 0, 5)).toBe(true);
    expect(inAura(3, 4, 5)).toBe(true);
    expect(inAura(5.001, 0, 5)).toBe(false);
  });
});

describe('auraMask (what a hero is under)', () => {
  const me = { x: 0, z: 0, status: 'standing' as const };

  it('nothing nearby: 0', () => {
    expect(auraMask(me, [src('bastion', 20, 0)])).toBe(0);
  });

  it('each ally aura within 5 m sets its bit (Ember gives Kindling now)', () => {
    expect(auraMask(me, [src('bastion', 5, 0)])).toBe(AURA_BITS.bulwark);
    expect(auraMask(me, [src('tide', 0, 4)])).toBe(AURA_BITS.wellspring);
    expect(auraMask(me, [src('gale', -3, -3)])).toBe(AURA_BITS.gust);
    expect(auraMask(me, [src('ember', 1, 0)])).toBe(AURA_BITS.kindling);
  });

  it('different auras combine', () => {
    const all = auraMask(me, [
      src('bastion', 1, 0),
      src('tide', 0, 1),
      src('gale', 1, 1),
      src('ember', 0, 0),
    ]);
    expect(all).toBe(AURA_BITS.bulwark | AURA_BITS.wellspring | AURA_BITS.gust | AURA_BITS.kindling);
  });

  it('the owner counts for Wellspring but not for Bulwark (stage H2: allies only)', () => {
    const b = src('bastion', 7, 7);
    expect(auraMask(b, [b])).toBe(0);
    const t = src('tide', 7, 7);
    expect(auraMask(t, [t])).toBe(AURA_BITS.wellspring);
  });

  it('downed or dead heroes give off no aura', () => {
    expect(auraMask(me, [src('bastion', 1, 0, 'downed')])).toBe(0);
    expect(auraMask(me, [src('tide', 1, 0, 'dead')])).toBe(0);
  });

  it('downed or dead heroes receive no aura', () => {
    const sources = [src('bastion', 1, 0), src('tide', 0, 1)];
    expect(auraMask({ x: 0, z: 0, status: 'downed' }, sources)).toBe(0);
    expect(auraMask({ x: 0, z: 0, status: 'dead' }, sources)).toBe(0);
  });
});

describe('once per target', () => {
  it('two Bastions still give one ×0.8', () => {
    const mask = auraMask({ x: 0, z: 0, status: 'standing' }, [src('bastion', 1, 0), src('bastion', -1, 0)]);
    expect(auraDamageMul(mask)).toBeCloseTo(0.8, 9);
  });

  it('two Tides still give 5 HP/s', () => {
    const mask = auraMask({ x: 0, z: 0, status: 'standing' }, [src('tide', 1, 0), src('tide', -1, 0)]);
    expect(auraRegen(mask)).toBe(5);
  });
});

describe('Bulwark multiplies with Stone skin and flak', () => {
  const B = AURA_BITS.bulwark;

  it('any hero: ×0.8', () => {
    expect(heroDamageTaken(100, 'ember', false, 0, B)).toBeCloseTo(80, 9);
    expect(heroDamageTaken(100, 'ember', false, 0, 0)).toBeCloseTo(100, 9);
  });

  it('Bastion has no Steadfast now: only the aura (when an ally gives it)', () => {
    expect(heroDamageTaken(100, 'bastion', false, 0, 0)).toBeCloseTo(100, 9);
    expect(heroDamageTaken(100, 'bastion', false, 0, B)).toBeCloseTo(80, 9);
  });

  it('Bastion in Stone skin with flak: 0.4 × 0.4 × 0.8, never 0', () => {
    expect(heroDamageTaken(100, 'bastion', true, 3, B)).toBeCloseTo(100 * 0.4 * 0.4 * 0.8, 9);
  });

  it('other bits do not reduce damage', () => {
    expect(heroDamageTaken(100, 'tide', false, 0, AURA_BITS.wellspring | AURA_BITS.gust)).toBeCloseTo(100, 9);
  });
});

describe('Wellspring works everywhere', () => {
  const W = auraRegen(AURA_BITS.wellspring);

  it('inside the ring: 7 + 5 HP/s, capped at max', () => {
    expect(ringHealth(100, 400, 3, 3, 1, 'standing', TUNING.ring, W)).toBeCloseTo(112, 9);
    expect(ringHealth(395, 400, 3, 3, 1, 'standing', TUNING.ring, W)).toBe(400);
  });

  it('outside the ring: the 26 HP/s drain becomes a net 21', () => {
    expect(ringHealth(400, 400, R + 2, 0, 1, 'standing', TUNING.ring, W)).toBeCloseTo(379, 9);
  });

  it('a downed hero gains nothing', () => {
    expect(ringHealth(0, 400, 0, 3, 1, 'downed', TUNING.ring, W)).toBe(0);
  });

  it('without the bit: 0', () => {
    expect(auraRegen(AURA_BITS.bulwark | AURA_BITS.gust)).toBe(0);
  });
});

describe('Gust: basic attacks 15% faster', () => {
  it('divides the interval by 1.15 with the bit, unchanged without', () => {
    expect(auraAttackInterval(0.45, AURA_BITS.gust)).toBeCloseTo(0.45 / 1.15, 9);
    expect(auraAttackInterval(0.55, 0)).toBe(0.55);
    expect(auraAttackInterval(0.8, AURA_BITS.bulwark)).toBe(0.8);
  });
});

describe('stage 2c and H2 auras', () => {
  const me = { x: 0, z: 0, status: 'standing' as const };

  it('Brand, Surge, Zephyr and Quarry set their bits', () => {
    expect(auraMask(me, [src('brand', 5, 0)])).toBe(AURA_BITS.kindledFury);
    expect(auraMask(me, [src('surge', 0, 5)])).toBe(AURA_BITS.mist);
    expect(auraMask(me, [src('zephyr', -4, 0)])).toBe(AURA_BITS.piercing);
    expect(auraMask(me, [src('quarry', 6.5, 0)])).toBe(AURA_BITS.prospector);
  });

  it('each kind counts once, and a downed source gives nothing', () => {
    expect(auraMask(me, [src('brand', 1, 0), src('brand', 0, 1)])).toBe(AURA_BITS.kindledFury);
    expect(auraMask(me, [src('surge', 1, 0, 'downed')])).toBe(0);
    expect(auraFuryBonus(AURA_BITS.kindledFury | AURA_BITS.kindledFury, true)).toBeCloseTo(0.2, 9);
  });

  it('Kindled fury is a bonus (0 without it), not a multiplier', () => {
    expect(auraFuryBonus(0, false)).toBe(0);
    expect(auraFuryBonus(AURA_BITS.gust, true)).toBe(0);
  });

  it('Kindled fury and Gust stack: +5% damage and 15% faster attacks', () => {
    const mask = AURA_BITS.kindledFury | AURA_BITS.gust;
    const dps = (20 * (1 + auraFuryBonus(mask, false))) / auraAttackInterval(0.5, mask);
    expect(dps).toBeCloseTo((20 / 0.5) * 1.05 * 1.15, 9);
  });

  it('Mist: Q and E cooldowns run ×1.2; 1 without it', () => {
    expect(auraCooldownRate(AURA_BITS.mist)).toBeCloseTo(1.2, 9);
    expect(auraCooldownRate(AURA_BITS.bulwark)).toBe(1);
  });
});

describe("the damage in Ember's aura (2026-12-04)", () => {
  it('covers 5 m, edge included', () => {
    expect(heatLevel(5, 0, [src('ember', 0, 0)])).toBe(1);
    expect(heatLevel(5.01, 0, [src('ember', 0, 0)])).toBe(0);
  });

  it('only a standing Ember gives it', () => {
    expect(heatLevel(1, 0, [src('ember', 0, 0, 'downed')])).toBe(0);
    expect(heatLevel(1, 0, [src('bastion', 0, 0)])).toBe(0);
  });

  it('the highest level in range counts, and names its source', () => {
    const out = { index: -1 };
    const list = [src('ember', 0, 0), { ...src('ember', 1, 0), level: 3 }];
    expect(heatLevel(0, 0, list, TUNING, out)).toBe(3);
    expect(out.index).toBe(1);
  });
});
