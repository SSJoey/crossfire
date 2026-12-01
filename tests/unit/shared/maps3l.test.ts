/**
 * Stage 3l (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" and "Stage 3l planning"): The Coil's
 * spirals give way to three concentric lanes between rock rows. Round 2 (NOTES.md 2026-12-01, "The Coil
 * made smaller"): lanes 25.8/20.8/15.8 m, rows 23.3/18.3/13.3 m, half a lane clear either side.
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
  Array.from({ length: 360 / K.rows.gapStepDeg[row]! }, (_, i) =>
    norm(K.rows.gapStartDeg[row]! + i * K.rows.gapStepDeg[row]!),
  );
const [L0, L1, L2] = K.lanesR as [number, number, number];
const [R0, R1, R2] = K.rows.radii as [number, number, number];
/** Stage 3l round 2: the drawn lane's half width (0.8 m): also the clear space either side of it. */
const HALF = TUNING.client.coil.road.width / 2;

describe('The Coil 3l: lanes and rock rows', () => {
  it('round 2: lanes at 25.8, 20.8 and 15.8 m; rows at 23.3, 18.3 and 13.3 m (the inner ground 19 → 13.3 m, −30%)', () => {
    expect(K.lanesR).toEqual([25.8, 20.8, 15.8]);
    expect(K.rows.radii).toEqual([23.3, 18.3, 13.3]);
    expect(R2).toBeCloseTo(19 * 0.7, 6);
    // Each row sits halfway between its lanes.
    expect(R0).toBeCloseTo((L0 + L1) / 2, 6);
    expect(R1).toBeCloseTo((L1 + L2) / 2, 6);
  });

  it('round 2: half a lane clear either side of every lane (a 3.2 m corridor), the wall’s inner face included', () => {
    const face = (r: number) => r - K.rows.circleR;
    const out = (r: number) => r + K.rows.circleR;
    // Lane edge to the rock (or wall) surface on each side: half a lane.
    expect(m.wall!.apothem - K.rows.circleR - (L0 + HALF)).toBeCloseTo(HALF, 6);
    expect(L0 - HALF - out(R0)).toBeCloseTo(HALF, 6);
    expect(face(R0) - (L1 + HALF)).toBeCloseTo(HALF, 6);
    expect(L1 - HALF - out(R1)).toBeCloseTo(HALF, 6);
    expect(face(R1) - (L2 + HALF)).toBeCloseTo(HALF, 6);
    expect(L2 - HALF - out(R2)).toBeCloseTo(HALF, 6);
    // The boss fits a corridor.
    expect(4 * HALF).toBeGreaterThan(2 * TUNING.enemies.boss.radius);
  });

  it('the spirals are gone (no spiral, connectorsDeg or inner in the tuning)', () => {
    expect('spiral' in K).toBe(false);
    expect('connectorsDeg' in K).toBe(false);
    expect('inner' in K).toBe(false);
  });

  it('every row circle sits on its row, kind "barrier", part of the solids', () => {
    expect(barriers.length).toBeGreaterThan(100);
    expect(barriers.length).toBeLessThan(300);
    for (const o of barriers) {
      const r = Math.hypot(o.x, o.z);
      expect(K.rows.radii.some((R) => Math.abs(r - R) < 1e-6)).toBe(true);
      expect(o.r).toBe(K.rows.circleR);
    }
    expect(m.barriers).toEqual(barriers);
    expect(m.obstacles).toHaveLength(m.walls.length + m.barriers.length + m.props.length);
  });

  it('6, 6 and 2 gaps (round 2: at most 2 roads into the citadel); the gates are midpoints of the outer row’s gaps', () => {
    expect(gapsOf(0)).toEqual([0, 60, 120, 180, 240, 300]);
    expect(gapsOf(1)).toEqual([30, 90, 150, 210, 270, 330]);
    expect(gapsOf(2)).toEqual([0, 180]);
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
      expect(gapPairs).toBe(gapsOf(row).length);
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

  it('the band of a point: 3 beyond the outer row, then 2, 1, and 0 inside the inner row', () => {
    expect(rowBandOf(m, L0, 0)).toBe(3);
    expect(rowBandOf(m, 0, L1)).toBe(2);
    expect(rowBandOf(m, -L2, 0)).toBe(1);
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

  it('cover: three columns in the inner ground, 8.4 m out (round 2), off the inner radials', () => {
    expect(m.props).toHaveLength(3);
    for (const o of m.props) {
      expect(o.kind).toBe('column');
      expect(Math.hypot(o.x, o.z)).toBeGreaterThan(HOLD + 5);
      expect(Math.hypot(o.x, o.z)).toBeCloseTo(8.4, 1);
      expect(Math.hypot(o.x, o.z)).toBeLessThan(R2 - 2);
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

  it('round 2: the wall on the outer lane (28.3 m, 27 sides), the drain at its outer edge, spawns 32–37, map edge 41', () => {
    expect(m.wall!.apothem).toBe(28.3);
    expect(m.wall!.sides).toBe(27);
    expect(m.gates.map((g) => Math.round(degOf(g.nx, g.nz)))).toEqual([90, 210, 330]);
    expect(m.ring.radius).toBeCloseTo(L0 + HALF, 6);
    expect(m.spawnMin).toBe(32);
    expect(m.spawnMax).toBe(37);
    expect(m.spawnMin).toBeGreaterThan(m.wall!.circumradius + 1);
    expect(m.ring.mapRadius).toBe(41);
    expect(m.spawnMax).toBeLessThan(m.ring.mapRadius - 1);
    // Each gate opens straight onto the outer lane: its entry is that lane's point.
    m.network!.entries.forEach((e, i) => {
      expect(Math.hypot(m.network!.x[e]!, m.network!.z[e]!)).toBeCloseTo(L0, 6);
      expect(m.network!.x[e]).toBeCloseTo(m.gates[i]!.inX, 6);
    });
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
    const a = at(91, L0 - 0.5);
    const b = at(100, L0);
    expect(rowGapRoute(m, a.x, a.z, b.x, b.z, out)).toBe(false);
    expect(rowGapRoute(mapLayout('gates', TUNING, true), a.x, a.z, 0, 0, out)).toBe(false);
  });

  it('across the outer row at 91°: the gap whose way round is shortest (120°, then 60° for a target at 80°)', () => {
    const e = at(91, R0 + 1.6);
    let h = at(100, L1);
    expect(rowGapRoute(m, e.x, e.z, h.x, h.z, out)).toBe(true);
    expect(Math.round(degOf(out.x, out.z))).toBe(120);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(R0, 6);
    h = at(80, L1);
    rowGapRoute(m, e.x, e.z, h.x, h.z, out);
    expect(Math.round(degOf(out.x, out.z))).toBe(60);
  });

  it('two rows away: the next row first (inward and outward)', () => {
    const e = at(90, L0);
    const h = at(90, L2);
    rowGapRoute(m, e.x, e.z, h.x, h.z, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(R0, 6);
    rowGapRoute(m, h.x, h.z, e.x, e.z, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(R1, 6);
  });

  it('in the gap: on to 2 m past it, on the target’s side', () => {
    const e = at(120, R0 + 0.4);
    const h = at(100, L1);
    rowGapRoute(m, e.x, e.z, h.x, h.z, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(R0 - 2, 6);
    expect(Math.round(degOf(out.x, out.z))).toBe(120);
  });
});
