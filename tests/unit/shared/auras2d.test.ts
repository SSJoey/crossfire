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
  auraBurn,
  auraCooldownRate,
  auraDamageMul,
  auraFuryBonus,
  auraLevel,
  auraMask,
  auraPierceFrac,
  auraRegen,
  auraXpMul,
  type AuraSource,
} from '@crossfire/shared/rules/auras';
import { damageTaken } from '@crossfire/shared/rules/abilities';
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
    expect(auraLevel(lv, AURA_BITS.kindledFury)).toBe(0);
    // A plain old mask is level 1.
    expect(auraLevel(AURA_BITS.piercing, AURA_BITS.piercing)).toBe(1);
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
    expect(auraFuryBonus(at('brand', level), true)).toBeCloseTo(
      heroKit('brand', level).aura.burningBonus,
      10,
    );
    expect(auraFuryBonus(at('brand', level), false)).toBeCloseTo(heroKit('brand', level).aura.otherBonus, 10);
    expect(auraXpMul(at('quarry', level))).toBeCloseTo(1 + heroKit('quarry', level).aura.xpBonus, 10);
    expect(auraBurn(at('ember', level))!.burnDps).toBeCloseTo(heroKit('ember', level).passive.burnDps, 10);
    expect(auraCooldownRate(at('surge', level))).toBeCloseTo(
      heroKit('surge', level).aura.cooldownRateMul,
      10,
    );
    expect(auraPierceFrac(at('zephyr', level))).toBeCloseTo(heroKit('zephyr', level).aura.pierceFrac, 10);
  });

  it('level 3 numbers: Bulwark ×0.74, Wellspring 6.5 HP/s, Kindled fury +26%, Mist ×1.26, Piercing 65%', () => {
    expect(auraDamageMul(at('bastion', 3))).toBeCloseTo(0.74, 10);
    expect(auraRegen(at('tide', 3))).toBeCloseTo(6.5, 10);
    expect(auraFuryBonus(at('brand', 3), true)).toBeCloseTo(0.26, 10);
    expect(auraCooldownRate(at('surge', 3))).toBeCloseTo(1.26, 10);
    expect(auraPierceFrac(at('zephyr', 3))).toBeCloseTo(0.65, 10);
  });

  it('none outside an aura', () => {
    expect(auraDamageMul(0)).toBe(1);
    expect(auraRegen(0)).toBe(0);
    expect(auraAttackInterval(0.5, 0)).toBe(0.5);
    expect(auraFuryBonus(0, true)).toBe(0);
    expect(auraCooldownRate(0)).toBe(1);
    expect(auraPierceFrac(0)).toBe(0);
    expect(auraXpMul(0)).toBe(1);
    expect(auraBurn(0)).toBeNull();
  });
});

describe('Retribution by level', () => {
  it('Bastion reflects 40%, 46%, 52%; Stone skin stays at level 1 and is the only reduction', () => {
    expect(heroKit('bastion', 1).passive.reflectFrac).toBeCloseTo(0.4, 10);
    expect(heroKit('bastion', 2).passive.reflectFrac).toBeCloseTo(0.46, 10);
    expect(heroKit('bastion', 3).passive.reflectFrac).toBeCloseTo(0.52, 10);
    expect(damageTaken(100, 'bastion', false)).toBe(100);
    expect(damageTaken(100, 'bastion', true)).toBeCloseTo(100 * H.bastion.utility.damageTakenMul, 10);
    expect(damageTaken(100, 'gale', false)).toBe(100);
  });
});
