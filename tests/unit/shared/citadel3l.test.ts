/**
 * Stage 3l (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" 4 and "Stage 3l planning"): on every
 * Citadel map, a skeleton takes aggro within a 3 m edge gap (was 5 m); the leash is 10 m (was
 * 14 m); more than 3 s outside the 3 m zone sends it back to the citadel. The zone stops at a
 * rock row (a hero across one doesn't threaten).
 */
import { describe, expect, it } from 'vitest';
import { HERO_RADIUS } from '@crossfire/shared/heroes';
import { inThreat } from '@crossfire/shared/rules/citadel';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { bandSolids, solidsNear } from '@crossfire/shared/rules/obstacles';
import { TUNING } from '@crossfire/shared/tuning';

const C = TUNING.citadel;
const e = 0.45;
const h = HERO_RADIUS;

describe('the 3l aggro numbers', () => {
  it('a 3 m threat gap, a 10 m leash, 3 s outside the zone', () => {
    expect(C.threatGap).toBe(3);
    expect(C.aggroLeash).toBe(10);
    expect(C.aggroOutSec).toBe(3);
  });

  it('a 3 m edge gap: in; 3.01 m: out', () => {
    expect(inThreat(10, 0, e, 10 - (e + h + 3), 0, h)).toBe(true);
    expect(inThreat(10, 0, e, 10 - (e + h + 3.01), 0, h)).toBe(false);
  });
});

describe('the zone stops at a rock row', () => {
  const m = mapLayout('coil', TUNING, true);
  const rows = bandSolids(m.barriers);
  // Round 2: the outer row at 23.3 m; 1.6 m either side of it (the lanes' near edges).
  const R0 = TUNING.maps.coil.rows.radii[0]!;
  const at = (deg: number, r: number) => ({
    x: Math.cos((deg * Math.PI) / 180) * r,
    z: Math.sin((deg * Math.PI) / 180) * r,
  });

  it('across the outer row (no gap at 30°): no threat; the same distance on one side: threat', () => {
    const en = at(30, R0 + 1.6);
    const hero = at(30, R0 - 1.6);
    const near = solidsNear(rows, en.x, en.z, 5);
    expect(near.length).toBeGreaterThan(0);
    expect(inThreat(en.x, en.z, e, hero.x, hero.z, h, TUNING)).toBe(true);
    expect(inThreat(en.x, en.z, e, hero.x, hero.z, h, TUNING, near)).toBe(false);
    // 3.2 m along the outer lane instead.
    const side = at(30 + (3.2 / (R0 + 1.6)) * (180 / Math.PI), R0 + 1.6);
    expect(inThreat(en.x, en.z, e, side.x, side.z, h, TUNING, near)).toBe(true);
  });

  it('through a gap (the outer row at 0°): threat', () => {
    const en = at(0, R0 + 1.6);
    const hero = at(0, R0 - 1.6);
    expect(inThreat(en.x, en.z, e, hero.x, hero.z, h, TUNING, solidsNear(rows, en.x, en.z, 5))).toBe(true);
  });

  it('a column between them doesn’t block it (only rows do)', () => {
    const col = m.props[0]!;
    const d = Math.hypot(col.x, col.z);
    const ux = col.x / d;
    const uz = col.z / d;
    const en = { x: ux * (d + 1.6), z: uz * (d + 1.6) };
    const hero = { x: ux * (d - 1.6), z: uz * (d - 1.6) };
    expect(inThreat(en.x, en.z, e, hero.x, hero.z, h, TUNING, solidsNear(rows, en.x, en.z, 5))).toBe(true);
  });
});
