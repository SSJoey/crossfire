/**
 * Stage 2h.1: damage numbers, the pure rules (JCCJ, NOTES.md 2026-11-18, "Stage 2h planning").
 * Whole numbers with signs: dealt "-24" (JCCJ 2026-11-19), taken "-24", healed "+15". Per-tick amounts are summed
 * over a 0.4 s window; an amount under 0.5 shows nothing.
 */
import { describe, expect, it } from 'vitest';
import { numberText, roundAmount, shownAmount, windowDue } from '@crossfire/shared/rules/numbers';
import { TUNING } from '@crossfire/shared/tuning';
import { SERVER_MSG } from '@crossfire/shared/types';

describe('the numbers tuning and message', () => {
  it('has the approved starting value and the message name', () => {
    expect(TUNING.numbers).toEqual({ windowSec: 0.4 });
    expect(SERVER_MSG.numbers).toBe('numbers');
  });
});

describe('numberText', () => {
  it('dealt and taken a minus, healed a plus (JCCJ 2026-11-19)', () => {
    expect(numberText('dealt', 24)).toBe('-24');
    expect(numberText('taken', 24)).toBe('-24');
    expect(numberText('healed', 15)).toBe('+15');
  });

  it('rounds to whole numbers', () => {
    expect(numberText('dealt', 23.6)).toBe('-24');
    expect(numberText('dealt', 23.4)).toBe('-23');
    expect(numberText('healed', 0.5)).toBe('+1');
  });

  it('shows nothing under 0.5, for zero, negative or junk amounts', () => {
    for (const a of [0.49, 0, -5, Number.NaN, Number.POSITIVE_INFINITY])
      expect(numberText('dealt', a)).toBe('');
  });
});

describe('shownAmount and roundAmount', () => {
  it('0.5 and up shows; under it does not', () => {
    expect(shownAmount(0.5)).toBe(true);
    expect(shownAmount(120)).toBe(true);
    expect(shownAmount(0.49)).toBe(false);
    expect(shownAmount(Number.NaN)).toBe(false);
    expect(shownAmount(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it('rounds half up', () => {
    expect(roundAmount(0.5)).toBe(1);
    expect(roundAmount(2.49)).toBe(2);
    expect(roundAmount(12.5)).toBe(13);
  });
});

describe('windowDue', () => {
  const w = TUNING.numbers.windowSec;
  it('is due once the window has passed since the first amount', () => {
    expect(windowDue(1, 1, w)).toBe(false);
    expect(windowDue(1, 1.35, w)).toBe(false);
    expect(windowDue(1, 1.4, w)).toBe(true);
    expect(windowDue(1, 2, w)).toBe(true);
  });

  it('counts 8 ticks of 0.05 s as a full window despite float steps', () => {
    let t = 0;
    for (let i = 0; i < 8; i++) t += 1 / TUNING.tickHz;
    expect(windowDue(0, t, w)).toBe(true);
  });
});
