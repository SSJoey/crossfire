import { describe, expect, it } from 'vitest';
import {
  auraAttackInterval,
  auraBasicDamageMul,
  auraCooldownRate,
  auraDamageMul,
  auraMask,
  auraRegen,
  inAura,
  inHeat,
  inQuicksand,
  auraRangeMul,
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

describe('aura starting values (NOTES.md 2026-11-10)', () => {
  it('Heat 4 m 3 dmg/s, Bulwark 5 m ×0.85, Wellspring 5 m 3 HP/s, Gust 5 m ×1.1 attack rate', () => {
    expect(H.ember.aura).toEqual({ radius: 4, dps: 3 });
    expect(H.bastion.aura).toEqual({ radius: 5, damageTakenMul: 0.85 });
    expect(H.tide.aura).toEqual({ radius: 5, regenPerSec: 3 });
    expect(H.gale.aura).toEqual({ radius: 5, attackRateMul: 1.1 });
  });

  it('every hero has an aura name', () => {
    expect(HERO_IDS.map((id) => HEROES[id].aura)).toEqual([
      'Heat',
      'Bulwark',
      'Wellspring',
      'Gust',
      'Fury',
      'Quicksand',
      'Mist',
      'Farsight',
    ]);
  });

  it('the six hero-side auras have distinct bits (Fury, Mist and Farsight: stage 2c)', () => {
    expect(AURA_BITS).toEqual({ bulwark: 1, wellspring: 2, gust: 4, fury: 8, mist: 16, farsight: 32 });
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

  it('each ally aura within 5 m sets its bit; Ember gives heroes nothing', () => {
    expect(auraMask(me, [src('bastion', 5, 0)])).toBe(AURA_BITS.bulwark);
    expect(auraMask(me, [src('tide', 0, 4)])).toBe(AURA_BITS.wellspring);
    expect(auraMask(me, [src('gale', -3, -3)])).toBe(AURA_BITS.gust);
    expect(auraMask(me, [src('ember', 1, 0)])).toBe(0);
  });

  it('different auras combine', () => {
    const all = auraMask(me, [
      src('bastion', 1, 0),
      src('tide', 0, 1),
      src('gale', 1, 1),
      src('ember', 0, 0),
    ]);
    expect(all).toBe(AURA_BITS.bulwark | AURA_BITS.wellspring | AURA_BITS.gust);
  });

  it('the owner counts: a lone Bastion is under its own Bulwark', () => {
    const b = src('bastion', 7, 7);
    expect(auraMask(b, [b])).toBe(AURA_BITS.bulwark);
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
  it('two Bastions still give one ×0.85', () => {
    const mask = auraMask({ x: 0, z: 0, status: 'standing' }, [src('bastion', 1, 0), src('bastion', -1, 0)]);
    expect(auraDamageMul(mask)).toBeCloseTo(0.85, 9);
  });

  it('two Tides still give 3 HP/s', () => {
    const mask = auraMask({ x: 0, z: 0, status: 'standing' }, [src('tide', 1, 0), src('tide', -1, 0)]);
    expect(auraRegen(mask)).toBe(3);
  });
});

describe('Bulwark multiplies with Steadfast, Stone skin and flak', () => {
  const B = AURA_BITS.bulwark;

  it('any hero: ×0.85', () => {
    expect(heroDamageTaken(100, 'ember', false, 0, B)).toBeCloseTo(85, 9);
    expect(heroDamageTaken(100, 'ember', false, 0, 0)).toBeCloseTo(100, 9);
  });

  it('Bastion: Steadfast × Bulwark = 0.85 × 0.85', () => {
    expect(heroDamageTaken(100, 'bastion', false, 0, B)).toBeCloseTo(100 * 0.85 * 0.85, 9);
  });

  it('Bastion in Stone skin with flak: 0.85 × 0.4 × 0.4 × 0.85, never 0', () => {
    expect(heroDamageTaken(100, 'bastion', true, 3, B)).toBeCloseTo(100 * 0.85 * 0.4 * 0.4 * 0.85, 9);
  });

  it('other bits do not reduce damage', () => {
    expect(heroDamageTaken(100, 'tide', false, 0, AURA_BITS.wellspring | AURA_BITS.gust)).toBeCloseTo(100, 9);
  });
});

describe('Wellspring works everywhere', () => {
  const W = auraRegen(AURA_BITS.wellspring);

  it('inside the ring: 7 + 3 HP/s, capped at max', () => {
    expect(ringHealth(100, 400, 3, 3, 1, 'standing', TUNING.ring, W)).toBeCloseTo(110, 9);
    expect(ringHealth(395, 400, 3, 3, 1, 'standing', TUNING.ring, W)).toBe(400);
  });

  it('outside the ring: the 26 HP/s drain becomes a net 23', () => {
    expect(ringHealth(400, 400, R + 2, 0, 1, 'standing', TUNING.ring, W)).toBeCloseTo(377, 9);
  });

  it('a downed hero gains nothing', () => {
    expect(ringHealth(0, 400, 0, 3, 1, 'downed', TUNING.ring, W)).toBe(0);
  });

  it('without the bit: 0', () => {
    expect(auraRegen(AURA_BITS.bulwark | AURA_BITS.gust)).toBe(0);
  });
});

describe('Gust: basic attacks 10% faster', () => {
  it('divides the interval by 1.1 with the bit, unchanged without', () => {
    expect(auraAttackInterval(0.45, AURA_BITS.gust)).toBeCloseTo(0.45 / 1.1, 9);
    expect(auraAttackInterval(0.55, 0)).toBe(0.55);
    expect(auraAttackInterval(0.8, AURA_BITS.bulwark)).toBe(0.8);
  });
});

describe('Heat (enemies near a standing Ember)', () => {
  it('within 4 m of a standing Ember, edge included', () => {
    expect(inHeat(4, 0, [src('ember', 0, 0)])).toBe(true);
    expect(inHeat(4.01, 0, [src('ember', 0, 0)])).toBe(false);
  });

  it('a downed Ember or another hero gives no Heat', () => {
    expect(inHeat(1, 0, [src('ember', 0, 0, 'downed')])).toBe(false);
    expect(inHeat(1, 0, [src('bastion', 0, 0)])).toBe(false);
  });
});

describe('stage 2c auras (NOTES.md 2026-11-15)', () => {
  const me = { x: 0, z: 0, status: 'standing' as const };

  it('starting values: Fury ×1.10, Quicksand 4 m 15%, Mist ×1.1, Farsight ×1.15', () => {
    expect(H.brand.aura).toEqual({ radius: 5, basicDamageMul: 1.1 });
    expect(H.quarry.aura).toEqual({ radius: 4, slowFrac: 0.15 });
    expect(H.surge.aura).toEqual({ radius: 5, cooldownRateMul: 1.1 });
    expect(H.zephyr.aura).toEqual({ radius: 5, rangeMul: 1.15 });
  });

  it('Brand, Surge and Zephyr set their bits; Quarry (enemy-side, like Heat) sets none', () => {
    expect(auraMask(me, [src('brand', 5, 0)])).toBe(AURA_BITS.fury);
    expect(auraMask(me, [src('surge', 0, 5)])).toBe(AURA_BITS.mist);
    expect(auraMask(me, [src('zephyr', -4, 0)])).toBe(AURA_BITS.farsight);
    expect(auraMask(me, [src('quarry', 1, 0)])).toBe(0);
  });

  it('each kind counts once, and a downed source gives nothing', () => {
    expect(auraMask(me, [src('brand', 1, 0), src('brand', 0, 1)])).toBe(AURA_BITS.fury);
    expect(auraMask(me, [src('surge', 1, 0, 'downed')])).toBe(0);
    expect(auraBasicDamageMul(AURA_BITS.fury | AURA_BITS.fury)).toBeCloseTo(1.1, 9);
  });

  it('Fury: ×1.1 on basic attack damage, 1 without it', () => {
    expect(auraBasicDamageMul(AURA_BITS.fury)).toBeCloseTo(1.1, 9);
    expect(auraBasicDamageMul(0)).toBe(1);
    expect(auraBasicDamageMul(AURA_BITS.gust)).toBe(1);
  });

  it('Fury and Gust stack by multiplying: 10% more damage and 10% faster attacks', () => {
    const mask = AURA_BITS.fury | AURA_BITS.gust;
    const dps = (20 * auraBasicDamageMul(mask)) / auraAttackInterval(0.5, mask);
    expect(dps).toBeCloseTo((20 / 0.5) * 1.1 * 1.1, 9);
  });

  it('Mist: Q and E cooldowns run ×1.1; 1 without it', () => {
    expect(auraCooldownRate(AURA_BITS.mist)).toBeCloseTo(1.1, 9);
    expect(auraCooldownRate(AURA_BITS.bulwark)).toBe(1);
  });

  it('Farsight: range and reach ×1.15; 1 without it', () => {
    expect(auraRangeMul(AURA_BITS.farsight)).toBeCloseTo(1.15, 9);
    expect(auraRangeMul(0)).toBe(1);
  });

  it('Quicksand: within 4 m of a standing Quarry, not past it, not from a downed one', () => {
    expect(inQuicksand(4, 0, [src('quarry', 0, 0)])).toBe(true);
    expect(inQuicksand(4.01, 0, [src('quarry', 0, 0)])).toBe(false);
    expect(inQuicksand(1, 0, [src('quarry', 0, 0, 'downed')])).toBe(false);
    expect(inQuicksand(1, 0, [src('ember', 0, 0)])).toBe(false);
  });
});
