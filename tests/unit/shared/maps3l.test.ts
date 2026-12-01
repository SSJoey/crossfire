/**
 * Stage 3l (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" and "Stage 3l planning"): The Coil's
 * spirals give way to three concentric lanes (44, 34, 24 m) between rock rows (39, 29, 19 m).
 * Each row has 6 gaps, every 60°, offset 30° from the next row's; the rows block movement only.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout, rowBandOf, rowGapRoute, shotSolids } from '@crossfire/shared/rules/maps';
import { forEachRoad } from '@crossfire/shared/rules/paths';
import { TUNING } from '@crossfire/shared/tuning';

const K = TUNING.maps.coil;
const HOLD = TUNING.ring.holdRadius;
const RAD = Math.PI / 180;
const norm = (a: number) => ((a % 360) + 360) % 360;
const degOf = (x: number, z: number) => norm(Math.atan2(z, x) / RAD);
const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

function segDist(ax: number, az: number, bx: number, bz: number, px: number, pz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(ax + dx * u - px, az + dz * u - pz);
}

const m = mapLayout('coil', TUNING, true);
const barriers = m.obstacles.filter((o) => o.kind === 'barrier');
const gapsOf = (row: number) =>
  Array.from({ length: 360 / K.rows.gapStepDeg }, (_, i) =>
    norm(K.rows.gapStartDeg[row]! + i * K.rows.gapStepDeg),
  );

describe('The Coil 3l: lanes and rock rows', () => {
  it('three lanes at 44, 34 and 24 m; rows at 39, 29 and 19 m', () => {
    expect(K.lanesR).toEqual([44, 34, 24]);
    expect(K.rows.radii).toEqual([39, 29, 19]);
    // Each row sits halfway between its lanes (the last one between lane 24 and the inner ground).
    expect(K.rows.radii[0]).toBe((K.lanesR[0]! + K.lanesR[1]!) / 2);
    expect(K.rows.radii[1]).toBe((K.lanesR[1]! + K.lanesR[2]!) / 2);
  });

  it('the spirals are gone (no spiral, connectorsDeg or inner in the tuning)', () => {
    expect('spiral' in K).toBe(false);
    expect('connectorsDeg' in K).toBe(false);
    expect('inner' in K).toBe(false);
  });

  it('every row circle sits on its row, kind "barrier", part of the solids', () => {
    expect(barriers.length).toBeGreaterThan(200);
    expect(barriers.length).toBeLessThan(400);
    for (const o of barriers) {
      const r = Math.hypot(o.x, o.z);
      expect(K.rows.radii.some((R) => Math.abs(r - R) < 1e-6)).toBe(true);
      expect(o.r).toBe(K.rows.circleR);
    }
    expect(m.barriers).toEqual(barriers);
    expect(m.obstacles).toHaveLength(m.walls.length + m.barriers.length + m.props.length);
  });

  it('6 gaps per row, at 0/60/…, 30/90/… and 0/60/…: the gates are midpoints of row 39’s gaps', () => {
    expect(gapsOf(0)).toEqual([0, 60, 120, 180, 240, 300]);
    expect(gapsOf(1)).toEqual([30, 90, 150, 210, 270, 330]);
    expect(gapsOf(2)).toEqual([0, 60, 120, 180, 240, 300]);
    for (const g of K.gateAngles) expect(Math.min(...gapsOf(0).map((a) => angDiff(a, g)))).toBe(30);
  });

  K.rows.radii.forEach((R, row) => {
    const circles = barriers.filter((o) => Math.abs(Math.hypot(o.x, o.z) - R) < 1e-6);

    it(`row ${R} m: tight between gaps (neighbours touch or overlap)`, () => {
      const byAngle = circles.map((o) => degOf(o.x, o.z)).sort((a, b) => a - b);
      const chord = (a: number, b: number) => 2 * R * Math.sin((angDiff(a, b) * RAD) / 2);
      let gapPairs = 0;
      for (let i = 0; i < byAngle.length; i++) {
        const a = byAngle[i]!;
        const b = byAngle[(i + 1) % byAngle.length]!;
        // The pair straddles a gap when the gap's angle lies between them.
        const span = norm(b - a);
        if (gapsOf(row).some((g) => norm(g - a) < span)) {
          gapPairs++;
          continue;
        }
        expect(chord(a, b)).toBeLessThanOrEqual(2 * K.rows.circleR + 1e-6);
      }
      expect(gapPairs).toBe(6);
    });

    it(`row ${R} m: each gap is ${K.rows.gapWidth} m between rock surfaces, wider than the boss + 1 m`, () => {
      for (const g of gapsOf(row)) {
        // Across the radial a unit walks through the gap: the nearest rock centre to that line.
        const fx = Math.cos(g * RAD) * (R + 5);
        const fz = Math.sin(g * RAD) * (R + 5);
        const tx = Math.cos(g * RAD) * (R - 5);
        const tz = Math.sin(g * RAD) * (R - 5);
        const nearest = Math.min(...circles.map((o) => segDist(fx, fz, tx, tz, o.x, o.z)));
        const width = 2 * (nearest - K.rows.circleR);
        expect(width).toBeCloseTo(K.rows.gapWidth, 6);
        expect(width).toBeGreaterThanOrEqual(2 * TUNING.enemies.boss.radius + 1);
      }
    });
  });

  it('no unit fits between rocks of a row except at a gap (smallest enemy at 1.2 m from the row)', () => {
    const small = 0.4;
    for (const R of K.rows.radii) {
      for (let a = 0; a < 360; a += 0.25) {
        const x = Math.cos(a * RAD) * R;
        const z = Math.sin(a * RAD) * R;
        const clear = barriers.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + small);
        const row = K.rows.radii.indexOf(R);
        const nearGap = gapsOf(row).some((g) => angDiff(g, a) * RAD * R < K.rows.gapWidth / 2 + 0.01);
        if (clear) expect(nearGap, `${R} m at ${a}°`).toBe(true);
      }
    }
  });

  it('the band of a point: 3 beyond row 39, then 2, 1, and 0 inside row 19', () => {
    expect(rowBandOf(m, 50, 0)).toBe(3);
    expect(rowBandOf(m, 0, 34)).toBe(2);
    expect(rowBandOf(m, -24, 0)).toBe(1);
    expect(rowBandOf(m, 5, 5)).toBe(0);
    expect(rowBandOf(mapLayout('gates', TUNING, true), 30, 0)).toBe(0);
  });

  it('shots fly over the rows: the shot list is every solid but the barriers', () => {
    const s = shotSolids(m);
    expect(s.some((o) => o.kind === 'barrier')).toBe(false);
    expect(s).toHaveLength(m.obstacles.length - m.barriers.length);
    const g = mapLayout('gates', TUNING, true);
    expect(shotSolids(g)).toBe(g.obstacles);
    expect(shotSolids(m)).toBe(s);
  });

  it('cover: three columns in the inner ground, about 12 m out, off the inner radials', () => {
    expect(m.props).toHaveLength(3);
    for (const o of m.props) {
      expect(o.kind).toBe('column');
      expect(Math.hypot(o.x, o.z)).toBeGreaterThan(HOLD + 5);
      expect(Math.hypot(o.x, o.z)).toBeLessThan(K.rows.radii[2]! - 2);
    }
  });

  it(`every road keeps ${TUNING.citadel.paths.clearance} m clear of every solid`, () => {
    let n = 0;
    forEachRoad(m.network!, (ax, az, bx, bz) => {
      n++;
      for (const o of m.obstacles) {
        const gap = segDist(ax, az, bx, bz, o.x, o.z) - o.r;
        expect(gap, `${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`).toBeGreaterThanOrEqual(
          TUNING.citadel.paths.clearance,
        );
      }
    });
    expect(n).toBeGreaterThan(100);
  });

  it('every lane is a ring of points on its radius, every 10°', () => {
    const net = m.network!;
    for (const L of K.lanesR) {
      const angles = new Set<number>();
      for (let i = 0; i < net.x.length; i++)
        if (Math.abs(Math.hypot(net.x[i]!, net.z[i]!) - L) < 1e-6)
          angles.add(Math.round(degOf(net.x[i]!, net.z[i]!)));
      expect(angles.size).toBe(360 / K.laneStepDeg);
    }
  });

  it('a road crosses a row only through a gap (radially, at the gap’s angle)', () => {
    const net = m.network!;
    for (let r = 0; r < net.from.length; r++) {
      const a = net.from[r]!;
      const b = net.to[r]!;
      const ra = Math.hypot(net.x[a]!, net.z[a]!);
      const rb = Math.hypot(net.x[b]!, net.z[b]!);
      K.rows.radii.forEach((R, row) => {
        if ((ra - R) * (rb - R) >= 0) return;
        const ang = degOf(net.x[a]!, net.z[a]!);
        expect(gapsOf(row).some((g) => angDiff(g, ang) < 1e-6)).toBe(true);
        expect(angDiff(ang, degOf(net.x[b]!, net.z[b]!))).toBeLessThan(1e-6);
      });
    }
  });

  it('the wall, gates, drain and spawns are unchanged from 3k; the drain is outside lane 44', () => {
    expect(m.wall!.apothem).toBe(55);
    expect(m.gates.map((g) => Math.round(degOf(g.nx, g.nz)))).toEqual([90, 210, 330]);
    expect(m.ring.radius).toBe(47.5);
    expect(m.ring.radius).toBeGreaterThan(K.lanesR[0]! + 1);
    expect(m.spawnMin).toBe(59);
    expect(m.spawnMax).toBe(64);
  });

  it('the other maps have no barriers', () => {
    expect(mapLayout('gates', TUNING, true).barriers).toEqual([]);
    expect(mapLayout('field').barriers).toEqual([]);
  });
});

describe('The Coil 3l: through a gap to a target across a row (found in the sim)', () => {
  const out = { x: 0, z: 0 };
  const at = (deg: number, r: number) => ({ x: Math.cos(deg * RAD) * r, z: Math.sin(deg * RAD) * r });

  it('in the same band, or on a map with no rows: no route', () => {
    const a = at(91, 41);
    const b = at(100, 44);
    expect(rowGapRoute(m, a.x, a.z, b.x, b.z, out)).toBe(false);
    expect(rowGapRoute(mapLayout('gates', TUNING, true), a.x, a.z, 0, 0, out)).toBe(false);
  });

  it('across row 39 at 91°: the gap whose way round is shortest (120°, then 60° for a target at 80°)', () => {
    const e = at(91, 40.6);
    let h = at(100, 34);
    expect(rowGapRoute(m, e.x, e.z, h.x, h.z, out)).toBe(true);
    expect(Math.round(degOf(out.x, out.z))).toBe(120);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(39, 6);
    h = at(80, 34);
    rowGapRoute(m, e.x, e.z, h.x, h.z, out);
    expect(Math.round(degOf(out.x, out.z))).toBe(60);
  });

  it('two rows away: the next row first (inward and outward)', () => {
    const e = at(90, 44);
    const h = at(90, 24);
    rowGapRoute(m, e.x, e.z, h.x, h.z, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(39, 6);
    rowGapRoute(m, h.x, h.z, e.x, e.z, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(19 + 10, 6);
  });

  it('in the gap: on to 2 m past it, on the target’s side', () => {
    const e = at(120, 39.4);
    const h = at(100, 34);
    rowGapRoute(m, e.x, e.z, h.x, h.z, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(37, 6);
    expect(Math.round(degOf(out.x, out.z))).toBe(120);
  });
});
