/**
 * Stage 3j (NOTES.md 2026-11-30, "Citadel fixes planned", answers 7 and 8): the threat radius
 * that replaces "a hero in the way", the repair at a wave's end and the longer break.
 */
import { describe, expect, it } from 'vitest';
import { HERO_RADIUS } from '@crossfire/shared/heroes';
import { citadelRepair, inThreat } from '@crossfire/shared/rules/citadel';
import { TUNING } from '@crossfire/shared/tuning';

const C = TUNING.citadel;

describe('the threat radius (5 m; 3 m since 3l)', () => {
  // An enemy at (10, 0); hero radius h, enemy radius e.
  const e = 0.45;
  const h = HERO_RADIUS;
  const gap = C.threatGap;

  it('3 m (5 m in 3j), with a 6 s aggro and a 10 m leash (14 m in 3j); 3l changed the numbers', () => {
    expect(gap).toBe(3);
    expect(C.aggroSec).toBe(6);
    expect(C.aggroLeash).toBe(10);
  });

  it('the gap: in; 0.01 m more: out', () => {
    expect(inThreat(10, 0, e, 10 - (e + h + gap), 0, h)).toBe(true);
    expect(inThreat(10, 0, e, 10 - (e + h + gap + 0.01), 0, h)).toBe(false);
  });

  it('in any direction: ahead, behind, beside', () => {
    const d = e + h + gap - 0.01;
    for (const deg of [0, 45, 90, 135, 180, 270]) {
      const a = (deg * Math.PI) / 180;
      expect(inThreat(10, 0, e, 10 + Math.cos(a) * d, Math.sin(a) * d, h), `${deg}°`).toBe(true);
    }
  });

  it('touching or overlapping counts', () => {
    expect(inThreat(10, 0, e, 10, 0, h)).toBe(true);
    expect(inThreat(10, 0, e, 10.3, 0, h)).toBe(true);
  });

  it('a bigger body (the boss) reaches further by its radius', () => {
    const big = 1.2;
    expect(inThreat(10, 0, big, 10 - (big + h + gap - 0.01), 0, h)).toBe(true);
    expect(inThreat(10, 0, e, 10 - (big + h + gap - 0.01), 0, h)).toBe(false);
  });
});

describe('the repair at a wave’s end (10% of max in 3j; 5% since 3l round 2, JCCJ)', () => {
  it('adds 5% of max health', () => {
    expect(C.repairFrac).toBe(0.05);
    expect(citadelRepair(1000, 2000)).toBe(100);
  });

  it('never above max: only what is missing', () => {
    expect(citadelRepair(1950, 2000)).toBe(50);
    expect(citadelRepair(2000, 2000)).toBe(0);
  });

  it('a fallen citadel (0 HP) or none (max 0) gets nothing', () => {
    expect(citadelRepair(0, 2000)).toBe(0);
    expect(citadelRepair(0, 0)).toBe(0);
  });
});

describe('the break in Citadel mode', () => {
  it('is 6 s (normal mode keeps 2 s)', () => {
    expect(C.breakSec).toBe(6);
    expect(TUNING.waves.breakSec).toBe(2);
  });
});
