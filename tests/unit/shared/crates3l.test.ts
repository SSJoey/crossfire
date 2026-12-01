/**
 * Stage 3l (NOTES.md 2026-12-01, "Stage 3l planning"): on The Coil a crate lands in one of four
 * zones at equal odds (the inner ground from 5 m off the citadel's surface, lane 24, lane 34, and
 * lane 44 up to 1.5 m inside the wall), the zones split at the rock rows, then uniform by area.
 */
import { describe, expect, it } from 'vitest';
import { coilCrateSpot } from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';

const K = TUNING.maps.coil;
const HOLD = TUNING.ring.holdRadius;
const edges = [HOLD + K.crate.citadelGap, ...[...K.rows.radii].reverse(), K.apothem - K.crate.wallGap];

describe('The Coil 3l: crate zones', () => {
  const out = { x: 0, z: 0 };

  it('four zones at equal odds, split at the rows', () => {
    // Round 2: the smaller Coil.
    [HOLD + 5, 13.3, 18.3, 23.3, 26.8].forEach((v, i) => expect(edges[i]).toBeCloseTo(v, 6));
    const counts = [0, 0, 0, 0];
    const n = 4000;
    for (let i = 0; i < n; i++) {
      coilCrateSpot((i + 0.5) / n, 0.5, 0.25, out);
      const r = Math.hypot(out.x, out.z);
      const z = edges.findIndex((x, k) => k > 0 && r < x) - 1;
      counts[z]!++;
    }
    for (const c of counts) expect(Math.abs(c - n / 4)).toBeLessThan(3);
  });

  it('within a zone, uniform by area', () => {
    // Zone 2 (the middle lane, between its rows), u2 = 0.5.
    coilCrateSpot(0.6, 0.5, 0, out);
    const [a, b] = [edges[2]!, edges[3]!];
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(Math.sqrt((a * a + b * b) / 2), 6);
  });

  it('never closer than 5 m to the citadel’s surface, nor past 1.5 m inside the wall', () => {
    for (const u1 of [0, 0.999999])
      for (const u2 of [0, 0.999999]) {
        coilCrateSpot(u1, u2, 0.3, out);
        const r = Math.hypot(out.x, out.z);
        expect(r).toBeGreaterThanOrEqual(edges[0]! - 1e-9);
        expect(r).toBeLessThanOrEqual(edges[4]! + 1e-9);
      }
  });
});
