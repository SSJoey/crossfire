import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';
import { auraChips, auraLine, auraRadius, auraStyle } from '../../../client/src/hud/auras';
import { auraMotif, auraPulse, auraTime, motifAngle } from '../../../client/src/render/auras';

describe('the HUD aura line (1d.3)', () => {
  it('names my aura and what it does, with the tuning numbers', () => {
    expect(auraLine('ember')).toBe('Aura: Heat · enemies within 4 m burn 3/s');
    expect(auraLine('bastion')).toBe('Aura: Bulwark · allies within 5 m take 15% less damage');
    expect(auraLine('tide')).toBe('Aura: Wellspring · allies within 5 m regenerate 3 HP/s');
    expect(auraLine('gale')).toBe('Aura: Gust · allies within 5 m attack 10% faster');
    // Stage 2c.3.
    expect(auraLine('brand')).toBe('Aura: Fury · allies within 5 m deal 10% more basic damage');
    expect(auraLine('quarry')).toBe('Aura: Quicksand · enemies within 4 m move 15% slower');
    expect(auraLine('surge')).toBe('Aura: Mist · allies within 5 m recharge Q and E 10% faster');
    expect(auraLine('zephyr')).toBe('Aura: Farsight · allies within 5 m get 15% more range and reach');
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

  it('stage 2c.3: Fury, Mist and Farsight chips follow, in that order', () => {
    expect(auraChips(AURA_BITS.farsight | AURA_BITS.fury)).toEqual(['Fury', 'Farsight']);
    expect(auraChips(63)).toEqual(['Bulwark', 'Wellspring', 'Gust', 'Fury', 'Mist', 'Farsight']);
  });

  it('ignores unknown bits from a bad patch', () => {
    expect(auraChips(64 | 128 | AURA_BITS.wellspring)).toEqual(['Wellspring']);
  });
});

describe('aura rings (1d.3)', () => {
  it('one style per hero, at its tuning radius', () => {
    expect(auraStyle('ember')).toBe('heat');
    expect(auraStyle('bastion')).toBe('bulwark');
    expect(auraStyle('tide')).toBe('wellspring');
    expect(auraStyle('gale')).toBe('gust');
    // Stage 2c.3: a style of their own for the new four.
    expect(auraStyle('brand')).toBe('fury');
    expect(auraStyle('quarry')).toBe('quicksand');
    expect(auraStyle('surge')).toBe('mist');
    expect(auraStyle('zephyr')).toBe('farsight');
    expect(new Set(HERO_IDS.map(auraStyle)).size).toBe(8);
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

describe('per-player aura motifs (1g.1)', () => {
  it('one motif per colour slot, 0–7; out of range falls back to the first', () => {
    for (let i = 0; i < 8; i++) expect(auraMotif(i)).toBe(i);
    expect(auraMotif(8)).toBe(0);
    expect(auraMotif(-1)).toBe(0);
    expect(auraMotif(2.5)).toBe(0);
    expect(auraMotif(Number.NaN)).toBe(0);
  });

  it('the motifs turn once every turnSec, with no jump at the 1200 s clock wrap', () => {
    const M = TUNING.client.auraMotif;
    expect(1200 % M.turnSec).toBe(0);
    expect(motifAngle(0)).toBeCloseTo(0, 9);
    expect(motifAngle(M.turnSec / 4)).toBeCloseTo(Math.PI / 2, 9);
    const before = motifAngle(1200 - 1e-6);
    const after = motifAngle(auraTime(1200 - 1e-6, 2e-6));
    const d = Math.abs(Math.atan2(Math.sin(before - after), Math.cos(before - after)));
    expect(d).toBeLessThan(1e-4);
  });
});
