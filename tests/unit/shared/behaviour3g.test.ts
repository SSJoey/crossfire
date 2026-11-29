import { describe, expect, it } from 'vitest';
import {
  flankAngle,
  formationSpot,
  huntTarget,
  pickFlankGates,
  pickFlankSides,
  type HuntHero,
} from '@crossfire/shared/rules/behaviour';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';

/** Stage 3g (NOTES.md 2026-11-29, "Stage 3g planning"): the pure behaviour rules. */
const B = TUNING.enemies.behaviour;
const RAD = Math.PI / 180;

/** A small seeded generator for the tests (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gapDeg(a: number, b: number): number {
  const d = Math.abs(((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  return d / RAD;
}

function h(x: number, z: number, status: HeroStatus = 'standing', holdingRevive = false): HuntHero {
  return { x, z, status, holdingRevive };
}

describe('flanking: 2 or 3 sides, at least 90° apart', () => {
  it('over many seeds: k is 2 or 3, both happen, every pair ≥ 90° apart', () => {
    const out: number[] = [];
    const seen = new Set<number>();
    for (let s = 1; s <= 400; s++) {
      const k = pickFlankSides(seeded(s), out);
      seen.add(k);
      expect(k).toBeGreaterThanOrEqual(B.flank.sidesMin);
      expect(k).toBeLessThanOrEqual(B.flank.sidesMax);
      for (let i = 0; i < k; i++)
        for (let j = i + 1; j < k; j++) expect(gapDeg(out[i]!, out[j]!)).toBeGreaterThanOrEqual(90 - 1e-9);
    }
    expect([...seen].sort()).toEqual([2, 3]);
  });

  it('the same seed gives the same sides', () => {
    const a: number[] = [];
    const b: number[] = [];
    const ka = pickFlankSides(seeded(7), a);
    const kb = pickFlankSides(seeded(7), b);
    expect(ka).toBe(kb);
    expect(a.slice(0, ka)).toEqual(b.slice(0, kb));
  });

  it('a spawn angle stays within spreadDeg of its side', () => {
    const rnd = seeded(3);
    for (let i = 0; i < 500; i++) {
      const side = rnd() * 2 * Math.PI;
      expect(gapDeg(flankAngle(side, rnd), side)).toBeLessThanOrEqual(B.flank.spreadDeg + 1e-9);
    }
  });

  it('gates: 2 or 3 distinct gate indices out of 3', () => {
    const out: number[] = [];
    const seen = new Set<number>();
    for (let s = 1; s <= 200; s++) {
      const k = pickFlankGates(seeded(s), 3, out);
      seen.add(k);
      const picked = out.slice(0, k);
      expect(new Set(picked).size).toBe(k);
      for (const g of picked) expect(g >= 0 && g < 3).toBe(true);
    }
    expect([...seen].sort()).toEqual([2, 3]);
  });

  it('gates: never more sides than gates', () => {
    const out: number[] = [];
    for (let s = 1; s <= 50; s++) expect(pickFlankGates(seeded(s), 2, out)).toBe(2);
  });
});

describe('formation: the spot beyond the brute', () => {
  const out = { x: 0, z: 0 };

  it('a brute 4 m out: the spot is on the same line, at the keep distance', () => {
    expect(formationSpot(0, 0, 4, 0, 9, out)).toBe(true);
    expect(out.x).toBeCloseTo(9, 9);
    expect(out.z).toBeCloseTo(0, 9);
  });

  it('a brute 11 m out: the spot is `behind` m beyond it', () => {
    expect(formationSpot(1, 1, 1, 12, 9, out)).toBe(true);
    expect(out.x).toBeCloseTo(1, 9);
    expect(out.z).toBeCloseTo(1 + 11 + B.formation.behind, 9);
  });

  it('a brute on top of its target: no spot', () => {
    expect(formationSpot(2, 2, 2, 2, 9, out)).toBe(false);
  });
});

describe('hunting the downed', () => {
  const R = B.hunt.radius;

  it('a reviver of a downed body within the hunt radius comes first', () => {
    // Body at (5, 0); reviver at (6, 0) holding F; a plain standing hero nearer the enemy.
    const hs = [h(5, 0, 'downed'), h(6, 0, 'standing', true), h(1, 0)];
    expect(huntTarget(0, 0, 'rusher', hs)).toBe(1);
  });

  it('nobody reviving: rushers and brutes go for the body; rangeds and the boss do not', () => {
    const hs = [h(5, 0, 'downed'), h(1, 0)];
    expect(huntTarget(0, 0, 'rusher', hs)).toBe(0);
    expect(huntTarget(0, 0, 'brute', hs)).toBe(0);
    expect(huntTarget(0, 0, 'ranged', hs)).toBe(-1);
    expect(huntTarget(0, 0, 'boss', hs)).toBe(-1);
  });

  it('rangeds hunt revivers; the boss never hunts', () => {
    const hs = [h(5, 0, 'downed'), h(6, 0, 'standing', true)];
    expect(huntTarget(0, 0, 'ranged', hs)).toBe(1);
    expect(huntTarget(0, 0, 'boss', hs)).toBe(-1);
  });

  it('a body beyond the hunt radius draws nobody', () => {
    const hs = [h(R + 0.5, 0, 'downed'), h(R + 1, 0, 'standing', true)];
    expect(huntTarget(0, 0, 'rusher', hs)).toBe(-1);
  });

  it('a dead body is not hunted, and nor is its reviver', () => {
    const hs = [h(3, 0, 'dead'), h(4, 0, 'standing', true)];
    expect(huntTarget(0, 0, 'rusher', hs)).toBe(-1);
  });

  it('holding F with the nearest body dead (a downed one farther) is not reviving the downed', () => {
    // The revive rule works on the nearest body: here the dead one at (4.5, 0).
    const hs = [h(4.5, 0, 'dead'), h(6.9, 0, 'downed'), h(5, 0, 'standing', true)];
    // Not a reviver of the downed body, so the rusher goes for the downed body itself.
    expect(huntTarget(0, 0, 'rusher', hs)).toBe(1);
  });

  it('holding F out of revive reach is not reviving', () => {
    const hs = [h(5, 0, 'downed'), h(5 + TUNING.revive.radius + 0.5, 0, 'standing', true)];
    expect(huntTarget(0, 0, 'rusher', hs)).toBe(0);
  });

  it('two revivers: the nearer one to the enemy', () => {
    const hs = [h(5, 0, 'downed'), h(6, 0, 'standing', true), h(4, 0, 'standing', true)];
    expect(huntTarget(0, 0, 'rusher', hs)).toBe(2);
  });

  it('no downed hero: -1', () => {
    expect(huntTarget(0, 0, 'rusher', [h(1, 0), h(2, 0, 'standing', true)])).toBe(-1);
  });
});
