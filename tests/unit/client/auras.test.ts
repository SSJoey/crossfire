import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';
import { auraChips, auraLine, auraRadius, auraStyle } from '../../../client/src/hud/auras';
import { auraPulse, auraTime } from '../../../client/src/render/auras';

describe('the HUD aura line (1d.3)', () => {
  it('names my aura and what it does, with the tuning numbers', () => {
    expect(auraLine('ember')).toBe('Aura: Heat · enemies within 4 m burn 3/s');
    expect(auraLine('bastion')).toBe('Aura: Bulwark · allies within 5 m take 15% less damage');
    expect(auraLine('tide')).toBe('Aura: Wellspring · allies within 5 m regenerate 3 HP/s');
    expect(auraLine('gale')).toBe('Aura: Gust · allies within 5 m attack 10% faster');
  });

  it('follows the tuning', () => {
    const t = structuredClone(TUNING);
    t.heroes.bastion.aura.damageTakenMul = 0.8;
    t.heroes.bastion.aura.radius = 6;
    expect(auraLine('bastion', t)).toBe('Aura: Bulwark · allies within 6 m take 20% less damage');
  });
});

describe('the HUD aura chips (1d.3)', () => {
  it('none without bits', () => {
    expect(auraChips(0)).toEqual([]);
  });

  it('one chip per bit, always in the order Bulwark, Wellspring, Gust', () => {
    expect(auraChips(AURA_BITS.gust | AURA_BITS.bulwark)).toEqual(['Bulwark', 'Gust']);
    expect(auraChips(7)).toEqual(['Bulwark', 'Wellspring', 'Gust']);
  });

  it('ignores unknown bits from a bad patch', () => {
    expect(auraChips(8 | 16 | 128 | AURA_BITS.wellspring)).toEqual(['Wellspring']);
  });
});

describe('aura rings (1d.3)', () => {
  it('one style per hero, at its tuning radius', () => {
    expect(auraStyle('ember')).toBe('heat');
    expect(auraStyle('bastion')).toBe('bulwark');
    expect(auraStyle('tide')).toBe('wellspring');
    expect(auraStyle('gale')).toBe('gust');
    expect(auraRadius('ember')).toBe(4);
    expect(auraRadius('gale')).toBe(5);
  });

  it('the shader clock freezes with a paused dt and wraps to stay precise', () => {
    expect(auraTime(10, 0)).toBe(10);
    expect(auraTime(10, 0.5)).toBeCloseTo(10.5, 9);
    // Wraps after 1200 s (a whole number of every style's period), so float32 keeps its precision.
    expect(auraTime(1199.9, 0.2)).toBeCloseTo(0.1, 6);
  });
});

describe('the soft aura pulse (1d.3 follow-up, NOTES.md 2026-11-11)', () => {
  const P = TUNING.client.aura.pulse;

  it('starting values: a 2.4 s breath down to 55% and back, over a faint fill', () => {
    expect(P).toEqual({ periodSec: 2.4, low: 0.55, fill: 0.18 });
  });

  it('peaks at 1 at the start of each period and dips to `low` halfway', () => {
    expect(auraPulse(0)).toBeCloseTo(1, 9);
    expect(auraPulse(P.periodSec / 2)).toBeCloseTo(P.low, 9);
    expect(auraPulse(P.periodSec)).toBeCloseTo(1, 9);
    expect(auraPulse(P.periodSec * 0.25)).toBeCloseTo((1 + P.low) / 2, 9);
  });

  it('stays within [low, 1] and is seamless across the 1200 s clock wrap', () => {
    for (let t = 0; t < 10; t += 0.07) {
      expect(auraPulse(t)).toBeGreaterThanOrEqual(P.low - 1e-9);
      expect(auraPulse(t)).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(Math.abs(1200 / P.periodSec - Math.round(1200 / P.periodSec))).toBeLessThan(1e-6);
    expect(auraPulse(1200)).toBeCloseTo(auraPulse(0), 6);
  });
});
