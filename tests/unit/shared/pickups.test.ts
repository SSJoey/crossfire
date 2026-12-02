import { describe, expect, it } from 'vitest';
import {
  canUseSlot,
  clampMark,
  crateDistance,
  crateKind,
  flakMul,
  heroDamageTaken,
  nextCrateDelay,
  resolveGrab,
  shellImpactSec,
  slotFull,
  steroidsHp,
  type Grabber,
} from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';
import { PICKUP_IDS } from '@crossfire/shared/types';

const P = TUNING.pickups;

function g(x: number, z: number, patch: Partial<Grabber> = {}): Grabber {
  return { x, z, status: 'standing', crate: '', armed: '', ...patch };
}

describe('crate spawns (look test)', () => {
  it('lands 1.8–4.2 m past the ring edge', () => {
    expect(crateDistance(0)).toBeCloseTo(TUNING.ring.radius + 1.8, 9);
    expect(crateDistance(1)).toBeCloseTo(TUNING.ring.radius + 4.2, 9);
    for (let u = 0; u < 1; u += 0.01) {
      const d = crateDistance(u);
      expect(d).toBeGreaterThanOrEqual(TUNING.ring.radius + 1.8 - 1e-9);
      expect(d).toBeLessThanOrEqual(TUNING.ring.radius + 4.2 + 1e-9);
    }
  });

  it('comes 9–13 s after the previous one; the first at 4 s', () => {
    expect(P.firstCrateSec).toBe(4);
    expect(nextCrateDelay(0)).toBeCloseTo(9, 9);
    expect(nextCrateDelay(0.999999)).toBeCloseTo(13, 4);
    expect(P.maxCrates).toBe(2);
  });

  // Stage 3d: eight kinds at even odds (the four of 1d first), so the bins are eighths.
  it('is one of the kinds at even odds', () => {
    expect(crateKind(0)).toBe('gun');
    expect(crateKind(0.13)).toBe('mortar');
    expect(crateKind(0.26)).toBe('steroids');
    expect(crateKind(0.38)).toBe('flak');
    expect(crateKind(0.999999)).toBe('amphetamines');
    const seen = new Set<string>();
    for (let u = 0; u < 1; u += 0.05) seen.add(crateKind(u));
    expect([...seen].sort()).toEqual([...PICKUP_IDS].sort());
  });
});

describe('resolveGrab', () => {
  it('needs a standing hero within 1.1 m', () => {
    expect(P.grabRadius).toBe(1.1);
    expect(resolveGrab(0, 0, [g(1.1, 0)])).toBe(0);
    expect(resolveGrab(0, 0, [g(1.11, 0)])).toBe(-1);
  });

  it('two heroes on one crate: the nearer one gets it', () => {
    expect(resolveGrab(0, 0, [g(0.9, 0), g(0.3, 0)])).toBe(1);
  });

  it('a tie goes to the earlier joiner (lower index)', () => {
    expect(resolveGrab(0, 0, [g(0.5, 0), g(-0.5, 0)])).toBe(0);
    expect(resolveGrab(0, 0, [g(0, 0.5), g(0.5, 0), g(-0.5, 0)])).toBe(0);
  });

  it('downed and dead heroes cannot grab', () => {
    expect(resolveGrab(0, 0, [g(0, 0, { status: 'downed' }), g(0, 0, { status: 'dead' })])).toBe(-1);
    expect(resolveGrab(0, 0, [g(0, 0, { status: 'dead' }), g(1, 0)])).toBe(1);
  });

  it('a full slot cannot grab (held crate or armed gun/mortar)', () => {
    expect(slotFull(g(0, 0, { crate: 'flak' }))).toBe(true);
    expect(slotFull(g(0, 0, { armed: 'gun' }))).toBe(true);
    expect(slotFull(g(0, 0))).toBe(false);
    expect(resolveGrab(0, 0, [g(0.1, 0, { crate: 'gun' }), g(0.9, 0)])).toBe(1);
    expect(resolveGrab(0, 0, [g(0.1, 0, { armed: 'mortar' })])).toBe(-1);
  });
});

describe('canUseSlot (R)', () => {
  it('needs a standing hero with a crate and nothing armed', () => {
    expect(canUseSlot('standing', 'gun', '')).toBe(true);
    expect(canUseSlot('standing', '', '')).toBe(false);
    expect(canUseSlot('downed', 'steroids', '')).toBe(false);
    expect(canUseSlot('dead', 'steroids', '')).toBe(false);
    expect(canUseSlot('standing', 'flak', 'gun')).toBe(false);
  });
});

describe('mortar', () => {
  it('3 shells land at 1.1, 1.42 and 1.74 s after the mark', () => {
    expect(P.mortar.shells).toBe(3);
    expect(shellImpactSec(0)).toBeCloseTo(1.1, 9);
    expect(shellImpactSec(1)).toBeCloseTo(1.42, 9);
    expect(shellImpactSec(2)).toBeCloseTo(1.74, 9);
  });

  it('look-test damage, radius, knockback and scatter', () => {
    expect(P.mortar.damage).toBe(90);
    expect(P.mortar.radius).toBe(2.9);
    expect(P.mortar.knockback).toBe(9);
    expect(P.mortar.scatter).toBe(1.6);
  });

  it('a mark outside the map is clamped to the 40 m edge', () => {
    const out = { x: 0, z: 0 };
    clampMark(80, 0, out);
    expect(out.x).toBeCloseTo(TUNING.ring.mapRadius, 9);
    expect(out.z).toBeCloseTo(0, 9);
    clampMark(30, 40, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(40, 9);
    expect(out.x / out.z).toBeCloseTo(30 / 40, 9);
    clampMark(5, -6, out);
    expect(out).toEqual({ x: 5, z: -6 });
  });
});

describe('steroids and flak vest', () => {
  it('steroids heal +40% of max HP, capped at max', () => {
    expect(steroidsHp(100, 400)).toBeCloseTo(260, 9);
    expect(steroidsHp(360, 400)).toBe(400);
    expect(steroidsHp(400, 400)).toBe(400);
  });

  it('flak takes ×0.4 while it runs', () => {
    expect(P.flak.durationSec).toBe(8);
    expect(flakMul(8)).toBeCloseTo(0.4, 9);
    expect(flakMul(0.01)).toBeCloseTo(0.4, 9);
    expect(flakMul(0)).toBe(1);
    expect(heroDamageTaken(10, 'ember', false, 5)).toBeCloseTo(4, 9);
    expect(heroDamageTaken(10, 'ember', false, 0)).toBeCloseTo(10, 9);
  });

  it('flak multiplies with Bastion (Stone skin ×0.4 × flak ×0.4; no Steadfast since H2)', () => {
    expect(heroDamageTaken(100, 'bastion', true, 3)).toBeCloseTo(100 * 0.4 * 0.4, 9);
    expect(heroDamageTaken(100, 'bastion', false, 3)).toBeCloseTo(100 * 0.4, 9);
  });
});

describe('gun (look test)', () => {
  it('30 shots, 13 damage every 0.11 s, range 16 m, 46 m/s', () => {
    expect(P.gun).toMatchObject({ shots: 30, damage: 13, intervalSec: 0.11, range: 16, speed: 46 });
  });
});
