/**
 * Audit 4, B1 (NOTES.md 2026-11-19): a hero resting against a column or rock (left there by the
 * push-out, a rounding error either side of the edge) could blink or dash straight through it.
 * Gust dash, Flame step and Charge all use `blinkTarget` / `dashStep`. A touching start that
 * heads in must be blocked at once; one that heads away must still move freely.
 */
import { describe, expect, it } from 'vitest';
import { HERO_RADIUS } from '@crossfire/shared/heroes';
import { blinkTarget, dashStep } from '@crossfire/shared/rules/abilities';
import { stepHero } from '@crossfire/shared/rules/movement';
import type { Pos } from '@crossfire/shared/rules/movement';
import { TUNING } from '@crossfire/shared/tuning';

const OBS = TUNING.arena.obstacles;
const DT = 1 / 20;
const SPEED = 5;
const BLINK = 8;

interface Rest {
  p: Pos;
  /** Unit vector from the obstacle's centre to the hero. */
  ux: number;
  uz: number;
}

/** Walks a hero head-on into obstacle `i` from angle `a`; null if it doesn't end up touching. */
function restAgainst(i: number, a: number): Rest | null {
  const o = OBS[i]!;
  const R = o.r + HERO_RADIUS;
  const ux = Math.cos(a);
  const uz = Math.sin(a);
  const p: Pos = { x: o.x + ux * (R + 2), z: o.z + uz * (R + 2) };
  for (let k = 0; k < 40; k++) stepHero(p, -ux, -uz, SPEED, DT);
  const d = Math.hypot(p.x - o.x, p.z - o.z);
  if (Math.abs(d - R) > 1e-3) return null; // the ring or another obstacle got in the way
  return { p, ux: (p.x - o.x) / d, uz: (p.z - o.z) / d };
}

/** The hero is still on the near side of obstacle `i` (it didn't come out beyond it). */
function nearSide(i: number, r: Rest, q: Pos): boolean {
  const o = OBS[i]!;
  return (q.x - o.x) * r.ux + (q.z - o.z) * r.uz > 0;
}

describe('audit 4, B1: no blink or dash through an obstacle from a touching start', () => {
  it('blink and dash into every obstacle from 360 directions stop on the near side', () => {
    let tried = 0;
    let through = 0;
    const out: Pos = { x: 0, z: 0 };
    for (let i = 0; i < OBS.length; i++) {
      for (let deg = 0; deg < 360; deg++) {
        const r = restAgainst(i, (deg * Math.PI) / 180);
        if (!r) continue;
        tried++;
        // Sideways offsets of the aim, all still through the obstacle's grown circle.
        for (const off of [0, 0.3, 0.6, 1.0]) {
          const ax = r.p.x - r.ux * BLINK - r.uz * off;
          const az = r.p.z - r.uz * BLINK + r.ux * off;
          blinkTarget(r.p.x, r.p.z, ax, az, BLINK, out);
          if (!nearSide(i, r, out)) through++;
          const q: Pos = { x: r.p.x, z: r.p.z };
          const len = Math.hypot(ax - q.x, az - q.z);
          for (let k = 0; k < 10; k++) {
            if (dashStep(q, (ax - r.p.x) / len, (az - r.p.z) / len, 16, DT)) break;
          }
          if (!nearSide(i, r, q)) through++;
        }
      }
    }
    expect(tried).toBeGreaterThan(OBS.length * 200);
    expect(through).toBe(0);
  });

  it('a hero touching an obstacle still blinks and dashes away the full distance', () => {
    const out: Pos = { x: 0, z: 0 };
    let tried = 0;
    for (let i = 0; i < OBS.length; i++) {
      for (let deg = 0; deg < 360; deg += 15) {
        const r = restAgainst(i, (deg * Math.PI) / 180);
        if (!r) continue;
        // Away from the obstacle, 2 m (short, so the ring and other obstacles stay out of it).
        const ax = r.p.x + r.ux * 2;
        const az = r.p.z + r.uz * 2;
        if (Math.hypot(ax, az) > TUNING.ring.mapRadius - 1) continue;
        tried++;
        blinkTarget(r.p.x, r.p.z, ax, az, BLINK, out);
        expect(Math.hypot(out.x - r.p.x, out.z - r.p.z)).toBeCloseTo(2, 3);
        const q: Pos = { x: r.p.x, z: r.p.z };
        expect(dashStep(q, r.ux, r.uz, 10, DT)).toBe(false);
        expect(Math.hypot(q.x - r.p.x, q.z - r.p.z)).toBeCloseTo(0.5, 6);
      }
    }
    expect(tried).toBeGreaterThan(OBS.length * 10);
  });
});
