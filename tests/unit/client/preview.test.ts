import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { attackDue, previewYaw } from '../../../client/src/render/previewTiming';

/**
 * Stage 2f.2 (NOTES.md 2026-11-18): the pick screen's hero preview turns slowly and plays the
 * attack clip every few seconds. These are its pure timing helpers.
 */

describe('hero preview timing (2f.2)', () => {
  it('turns once per turnSec, wrapped to [0, 2π)', () => {
    expect(previewYaw(0, 14)).toBe(0);
    expect(previewYaw(3.5, 14)).toBeCloseTo(Math.PI / 2);
    expect(previewYaw(7, 14)).toBeCloseTo(Math.PI);
    expect(previewYaw(14, 14)).toBeCloseTo(0);
    expect(previewYaw(21, 14)).toBeCloseTo(Math.PI);
    for (const t of [0.1, 5, 13.99, 100, 1e6]) {
      const y = previewYaw(t, 14);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(2 * Math.PI);
    }
  });

  it('stays still on junk', () => {
    expect(previewYaw(Number.NaN, 14)).toBe(0);
    expect(previewYaw(5, 0)).toBe(0);
    expect(previewYaw(5, -1)).toBe(0);
    expect(previewYaw(5, Number.NaN)).toBe(0);
  });

  it('calls the attack once each time a multiple of everySec is crossed', () => {
    expect(attackDue(3.9, 4.1, 4)).toBe(true);
    expect(attackDue(4.1, 4.2, 4)).toBe(false);
    expect(attackDue(7.95, 8, 4)).toBe(true);
    expect(attackDue(8, 8.05, 4)).toBe(false);
    expect(attackDue(1, 2, 4)).toBe(false);
    // Stepping frame by frame for 12.5 s gives exactly 3 attacks.
    let n = 0;
    let prev = 0;
    for (let i = 1; i <= 750; i++) {
      const t = i / 60;
      if (attackDue(prev, t, 4)) n++;
      prev = t;
    }
    expect(n).toBe(3);
  });

  it('never attacks at the start, on a zero or backwards step, or on junk', () => {
    expect(attackDue(0, 0, 4)).toBe(false);
    expect(attackDue(5, 5, 4)).toBe(false);
    expect(attackDue(9, 3, 4)).toBe(false);
    expect(attackDue(Number.NaN, 5, 4)).toBe(false);
    expect(attackDue(3, Number.NaN, 4)).toBe(false);
    expect(attackDue(3, 5, 0)).toBe(false);
    expect(attackDue(3, 5, -4)).toBe(false);
    expect(attackDue(3, 5, Number.NaN)).toBe(false);
  });

  it('has positive, finite preview numbers in tuning', () => {
    const p = TUNING.client.preview;
    for (const [k, v] of Object.entries(p)) {
      expect(Number.isFinite(v), k).toBe(true);
      expect(v, k).toBeGreaterThan(0);
    }
    expect(p.lookHeight).toBeLessThan(p.camHeight + 1);
  });
});
