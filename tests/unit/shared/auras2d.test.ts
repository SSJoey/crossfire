/**
 * Stage 2d.1: auras by the source hero's level (NOTES.md 2026-11-16). An aura kind still counts
 * once per target, at the highest level among the sources in range. `auraMask` returns the old
 * mask in its low byte (each kind at level 1), plus a byte for "level 2 or more" and one for
 * "level 3", so a plain Phase 1 mask still reads as level 1.
 */
import { describe, expect, it } from 'vitest';
import { heroKit, type HeroId } from '@crossfire/shared/heroes';
import {
  auraAttackInterval,
  auraBasicDamageMul,
  auraCooldownRate,
  auraDamageMul,
  auraLevel,
  auraMask,
  auraRangeMul,
  auraRegen,
  heatLevel,
  quicksandLevel,
  type AuraSource,
} from '@crossfire/shared/rules/auras';
import { damageTaken } from '@crossfire/shared/rules/abilities';
import { heroDamageTaken } from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';

const H = TUNING.heroes;

function src(heroId: HeroId, x: number, z: number, level = 1, status: AuraSource['status'] = 'standing') {
  return { heroId, x, z, status, level };
}
const me = { x: 0, z: 0, status: 'standing' as const };

describe('packed aura levels', () => {
  it('the low byte is the Phase 1 mask; a level-1 source gives exactly the old bit', () => {
    expect(auraMask(me, [src('bastion', 1, 0)])).toBe(AURA_BITS.bulwark);
    expect(auraMask(me, [src('bastion', 1, 0), src('tide', 0, 1)])).toBe(
      AURA_BITS.bulwark | AURA_BITS.wellspring,
    );
  });

  it('reads back each kind at its source level; 0 outside', () => {
    const lv = auraMask(me, [src('bastion', 1, 0, 2), src('gale', 0, 1, 3), src('surge', 1, 1, 1)]);
    expect(lv & 0xff).toBe(AURA_BITS.bulwark | AURA_BITS.gust | AURA_BITS.mist);
    expect(auraLevel(lv, AURA_BITS.bulwark)).toBe(2);
    expect(auraLevel(lv, AURA_BITS.gust)).toBe(3);
    expect(auraLevel(lv, AURA_BITS.mist)).toBe(1);
    expect(auraLevel(lv, AURA_BITS.fury)).toBe(0);
    // A plain old mask is level 1.
    expect(auraLevel(AURA_BITS.farsight, AURA_BITS.farsight)).toBe(1);
  });

  it('the strongest source in range wins; one out of range or not standing never counts', () => {
    const lv = auraMask(me, [
      src('tide', 1, 0, 1),
      src('tide', 0, 1, 3),
      src('tide', 2, 0, 2),
      src('bastion', 1, 0, 3, 'downed'),
      src('bastion', 9, 0, 3),
      src('bastion', 0, 2, 1),
    ]);
    expect(auraLevel(lv, AURA_BITS.wellspring)).toBe(3);
    expect(auraLevel(lv, AURA_BITS.bulwark)).toBe(1);
  });

  it('a source without a level is level 1; a junk level clamps', () => {
    expect(
      auraLevel(auraMask(me, [{ heroId: 'gale', x: 1, z: 0, status: 'standing' }]), AURA_BITS.gust),
    ).toBe(1);
    expect(auraLevel(auraMask(me, [src('gale', 1, 0, 7)]), AURA_BITS.gust)).toBe(3);
  });

  it('a target that is not standing gets nothing', () => {
    expect(auraMask({ x: 0, z: 0, status: 'downed' }, [src('bastion', 1, 0, 3)])).toBe(0);
  });
});

describe('the aura factors at levels 1 to 3', () => {
  const at = (heroId: HeroId, level: number) => auraMask(me, [src(heroId, 1, 0, level)]);

  it.each([1, 2, 3])('level %i: each factor reads the source kit at that level', (level) => {
    expect(auraDamageMul(at('bastion', level))).toBeCloseTo(
      heroKit('bastion', level).aura.damageTakenMul,
      10,
    );
    expect(auraRegen(at('tide', level))).toBeCloseTo(heroKit('tide', level).aura.regenPerSec, 10);
    expect(auraAttackInterval(0.5, at('gale', level))).toBeCloseTo(
      0.5 / heroKit('gale', level).aura.attackRateMul,
      10,
    );
    expect(auraBasicDamageMul(at('brand', level))).toBeCloseTo(
      heroKit('brand', level).aura.basicDamageMul,
      10,
    );
    expect(auraCooldownRate(at('surge', level))).toBeCloseTo(
      heroKit('surge', level).aura.cooldownRateMul,
      10,
    );
    expect(auraRangeMul(at('zephyr', level))).toBeCloseTo(heroKit('zephyr', level).aura.rangeMul, 10);
  });

  it('level 3 numbers: Bulwark ×0.805, Wellspring 3.9 HP/s, Fury ×1.13, Mist ×1.13, Farsight ×1.195', () => {
    expect(auraDamageMul(at('bastion', 3))).toBeCloseTo(0.805, 10);
    expect(auraRegen(at('tide', 3))).toBeCloseTo(3.9, 10);
    expect(auraBasicDamageMul(at('brand', 3))).toBeCloseTo(1.13, 10);
    expect(auraCooldownRate(at('surge', 3))).toBeCloseTo(1.13, 10);
    expect(auraRangeMul(at('zephyr', 3))).toBeCloseTo(1.195, 10);
  });

  it('none outside an aura', () => {
    expect(auraDamageMul(0)).toBe(1);
    expect(auraRegen(0)).toBe(0);
    expect(auraAttackInterval(0.5, 0)).toBe(0.5);
    expect(auraBasicDamageMul(0)).toBe(1);
    expect(auraCooldownRate(0)).toBe(1);
    expect(auraRangeMul(0)).toBe(1);
  });
});

describe('Heat and Quicksand by level (enemy-side)', () => {
  it('the highest level among standing sources in range; 0 = none', () => {
    expect(heatLevel(1, 0, [src('ember', 0, 0, 1), src('ember', 2, 0, 3)])).toBe(3);
    expect(heatLevel(1, 0, [src('ember', 0, 0, 2), src('ember', 9, 0, 3)])).toBe(2);
    expect(heatLevel(1, 0, [src('ember', 0, 0, 3, 'downed')])).toBe(0);
    expect(heatLevel(1, 0, [src('bastion', 0, 0, 3)])).toBe(0);
    expect(quicksandLevel(1, 0, [src('quarry', 0, 0, 2)])).toBe(2);
    expect(quicksandLevel(H.quarry.aura.radius + 0.01, 0, [src('quarry', 0, 0, 2)])).toBe(0);
  });
});

describe('Steadfast by level', () => {
  it('Bastion takes × the level-3 Steadfast; Stone skin stays at level 1', () => {
    const s3 = heroKit('bastion', 3).passive.damageTakenMul;
    expect(s3).toBeCloseTo(1 - 0.15 * 1.3, 10);
    expect(damageTaken(100, 'bastion', false, TUNING, 3)).toBeCloseTo(100 * s3, 10);
    expect(damageTaken(100, 'bastion', true, TUNING, 3)).toBeCloseTo(
      100 * s3 * H.bastion.utility.damageTakenMul,
      10,
    );
    expect(heroDamageTaken(100, 'bastion', false, 0, 0, TUNING, 3)).toBeCloseTo(100 * s3, 10);
    // Level 1 is unchanged, and another hero takes the full hit at any level.
    expect(damageTaken(100, 'bastion', false)).toBeCloseTo(100 * H.bastion.passive.damageTakenMul, 10);
    expect(damageTaken(100, 'gale', false, TUNING, 3)).toBe(100);
  });
});
