/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k map design, The Coil" decision 9 and "Stage 3k
 * planning"): on The Coil a crate lands anywhere across the three rings. A ring at equal odds
 * (not per square metre), then a spot uniform by area; at least 5 m off the citadel's surface and
 * inside the wall. Roads are allowed. Solids are the World's re-roll, as on the other maps.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { coilCrateSpot } from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';

const K = TUNING.maps.coil;
const HOLD = TUNING.ring.holdRadius;

describe('The Coil: crate spots', () => {
  const m = mapLayout('coil', TUNING, true);
  const out = { x: 0, z: 0 };

  it('the three rings at equal odds', () => {
    const counts = [0, 0, 0];
    const n = 3000;
    for (let i = 0; i < n; i++) {
      coilCrateSpot((i + 0.5) / n, 0.5, 0.25, out);
      const r = Math.hypot(out.x, out.z);
      counts[r < K.spiral.innerR ? 0 : r < K.spiral.outerR ? 1 : 2]!++;
    }
    for (const c of counts) expect(Math.abs(c - n / 3)).toBeLessThan(3);
  });

  it('within a ring, uniform by area (the median radius splits the area)', () => {
    // The middle ring (u1 in [1/3, 2/3)), u2 = 0.5: the radius whose disc splits the ring's area.
    coilCrateSpot(0.5, 0.5, 0, out);
    const r = Math.hypot(out.x, out.z);
    const a = K.spiral.innerR;
    const b = K.spiral.outerR;
    expect(r).toBeCloseTo(Math.sqrt((a * a + b * b) / 2), 6);
  });

  it(`at least ${K.crate.citadelGap} m off the citadel's surface and ${K.crate.wallGap} m inside the wall`, () => {
    for (const u1 of [0, 0.999999]) {
      for (const u2 of [0, 0.999999]) {
        coilCrateSpot(u1, u2, 0.3, out);
        const r = Math.hypot(out.x, out.z);
        expect(r).toBeGreaterThanOrEqual(HOLD + K.crate.citadelGap - 1e-9);
        expect(r).toBeLessThanOrEqual(m.wall!.apothem - K.crate.wallGap + 1e-9);
      }
    }
  });

  it('the angle follows u3', () => {
    coilCrateSpot(0.5, 0.5, 0.25, out);
    expect(Math.atan2(out.z, out.x)).toBeCloseTo(Math.PI / 2, 6);
  });
});
