/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k map design, The Coil" and "Stage 3k planning"): The
 * Coil, a Citadel-only map of three rings. Outer: a wall with 3 gates and a loop road. Middle: two
 * interleaved spirals with connectors. Inner: open ground, short paths to the citadel (one splits).
 */
import { describe, expect, it } from 'vitest';
import { mapLayout, outsideWall } from '@crossfire/shared/rules/maps';
import { forEachRoad } from '@crossfire/shared/rules/paths';
import { TUNING } from '@crossfire/shared/tuning';
import { mapNeedsCitadel, resolveMapChoice } from '@crossfire/shared/rules/validation';
import { isMapId } from '@crossfire/shared/types';

const K = TUNING.maps.coil;
const G = TUNING.maps.gates;
const HOLD = TUNING.ring.holdRadius;
const RAD = Math.PI / 180;
const norm = (a: number) => ((a % 360) + 360) % 360;
const degOf = (x: number, z: number) => norm(Math.atan2(z, x) / RAD);

function segDist(ax: number, az: number, bx: number, bz: number, px: number, pz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(ax + dx * u - px, az + dz * u - pz);
}

describe('The Coil: the layout (JCCJ answer 1)', () => {
  const m = mapLayout('coil', TUNING, true);

  it('is a map id; built once; Citadel-only (the same layout with the flag off)', () => {
    expect(isMapId('coil')).toBe(true);
    expect(mapLayout('coil', TUNING, true)).toBe(m);
    expect(mapLayout('coil', TUNING, false)).toBe(m);
    expect(m.id).toBe('coil');
    expect(m.citadel).toBe(true);
    expect(m.network).not.toBeNull();
  });

  it('the wall at 55 m with 51 sides, gates at 90/210/330°, each piece as long as 3c’s', () => {
    expect(m.wall!.apothem).toBe(55);
    expect(m.wall!.sides).toBe(51);
    expect(m.gates.map((g) => Math.round(degOf(g.nx, g.nz)))).toEqual([90, 210, 330]);
    const piece = (ap: number, n: number) => 2 * ap * Math.tan(Math.PI / n);
    expect(Math.abs(piece(55, 51) - piece(G.apothem, G.sides))).toBeLessThan(0.15);
    expect(m.walls.filter((o) => o.kind === 'tower')).toHaveLength(6);
  });

  it('the drain ring at 47.5 m, the map edge at 68 m; the platform and starts unchanged', () => {
    expect(m.ring.radius).toBe(47.5);
    expect(m.ring.mapRadius).toBe(68);
    expect(m.ring.holdRadius).toBe(HOLD);
    expect(m.ring.heroStartRadius).toBe(TUNING.ring.heroStartRadius);
    // The drain covers at most the outer half of the outer ring (JCCJ decision 8).
    expect(m.ring.radius).toBeGreaterThanOrEqual((K.spiral.outerR + K.apothem) / 2);
  });

  it('spawns 59–64 m, outside the wall and inside the map edge', () => {
    expect(m.spawnMin).toBe(59);
    expect(m.spawnMax).toBe(64);
    expect(m.spawnMin).toBeGreaterThan(m.wall!.circumradius + 1);
    expect(m.spawnMax).toBeLessThan(m.ring.mapRadius - 1);
  });

  it('6–8 props (cover), all inside the wall, between the arms or in the inner ring', () => {
    expect(m.props.length).toBeGreaterThanOrEqual(6);
    expect(m.props.length).toBeLessThanOrEqual(8);
    for (const o of m.props) {
      const r = Math.hypot(o.x, o.z);
      expect(r).toBeLessThan(K.spiral.outerR);
      expect(r).toBeGreaterThan(HOLD + 5);
      expect(outsideWall(m, o.x, o.z)).toBe(false);
    }
    expect(m.obstacles).toHaveLength(m.walls.length + m.props.length);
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
    expect(n).toBeGreaterThan(50);
  });

  it('the loop road sits at 44 m, inside the drain (safe)', () => {
    const net = m.network!;
    let loop = 0;
    for (let i = 0; i < net.x.length; i++) {
      const r = Math.hypot(net.x[i]!, net.z[i]!);
      if (Math.abs(r - K.loopR) < 1e-6) loop++;
    }
    expect(K.loopR).toBe(44);
    expect(loop).toBeGreaterThanOrEqual(360 / K.loopStepDeg);
    expect(K.loopR).toBeLessThan(m.ring.radius);
  });

  it('two spirals, 40 → 20 m over one turn each, starting at 0° and 180°', () => {
    const net = m.network!;
    expect(K.spiral.startsDeg).toEqual([0, 180]);
    for (const [cls, start] of [
      [1, 0],
      [2, 180],
    ] as const) {
      const ends = new Set<number>();
      for (let r = 0; r < net.cls.length; r++) {
        if (net.cls[r] !== cls) continue;
        ends.add(net.from[r]!);
        ends.add(net.to[r]!);
      }
      expect(ends.size).toBe(360 / K.spiral.stepDeg + 1);
      let sawStart = false;
      let sawEnd = false;
      for (const i of ends) {
        const r = Math.hypot(net.x[i]!, net.z[i]!);
        const f = norm(degOf(net.x[i]!, net.z[i]!) - start) / 360;
        if (Math.abs(r - 40) < 1e-6 && f < 1e-6) sawStart = true;
        else if (Math.abs(r - 20) < 1e-6 && (f < 1e-6 || f > 1 - 1e-6)) sawEnd = true;
        else expect(r).toBeCloseTo(40 - 20 * f, 6);
      }
      expect(sawStart && sawEnd).toBe(true);
    }
  });

  it('the arms interleave: one spiral runs about 10 m from the other', () => {
    const net = m.network!;
    for (let r = 0; r < net.cls.length; r++) {
      if (net.cls[r] !== 1) continue;
      const i = net.from[r]!;
      const ri = Math.hypot(net.x[i]!, net.z[i]!);
      if (ri > 39 || ri < 21) continue;
      let best = Infinity;
      for (let q = 0; q < net.cls.length; q++) {
        if (net.cls[q] !== 2) continue;
        const a = net.from[q]!;
        const b = net.to[q]!;
        best = Math.min(best, segDist(net.x[a]!, net.z[a]!, net.x[b]!, net.z[b]!, net.x[i]!, net.z[i]!));
      }
      expect(best).toBeGreaterThan(9.3);
      expect(best).toBeLessThan(10.5);
    }
  });

  it('connectors every 90° join the two spirals (short radial roads, two-way)', () => {
    const net = m.network!;
    let n = 0;
    for (let r = 0; r < net.from.length; r++) {
      if (net.cls[r] !== 3) continue;
      n++;
      const a = net.from[r]!;
      const b = net.to[r]!;
      expect(degOf(net.x[a]!, net.z[a]!)).toBeCloseTo(degOf(net.x[b]!, net.z[b]!), 6);
      expect(Math.abs(Math.hypot(net.x[a]!, net.z[a]!) - Math.hypot(net.x[b]!, net.z[b]!))).toBeCloseTo(
        10,
        6,
      );
      // Two-way: the reverse road exists.
      expect(net.next[b]).toContain(a);
    }
    expect(n).toBe(2 * K.connectorsDeg.length);
  });

  it('the inner ring: two short paths in from the spiral ends, one splitting once', () => {
    const net = m.network!;
    const ends: number[] = [];
    for (let i = 0; i < net.next.length; i++) if (net.next[i]!.length === 0) ends.push(i);
    expect(ends).toHaveLength(3);
    for (const e of ends) expect(Math.hypot(net.x[e]!, net.z[e]!)).toBeCloseTo(HOLD, 6);
    let splits = 0;
    for (let i = 0; i < net.next.length; i++) {
      const r = Math.hypot(net.x[i]!, net.z[i]!);
      if (r < K.spiral.innerR - 1e-6 && net.next[i]!.length === 2) splits++;
    }
    expect(splits).toBe(1);
  });

  it('one entry per gate, at its inner mouth', () => {
    const net = m.network!;
    expect(net.entries).toHaveLength(3);
    net.entries.forEach((e, i) => {
      expect(net.x[e]).toBeCloseTo(m.gates[i]!.inX, 6);
      expect(net.z[e]).toBeCloseTo(m.gates[i]!.inZ, 6);
    });
  });

  it('the walk is long but bounded: the shortest road from each gate is 100–250 m', () => {
    const net = m.network!;
    for (const e of net.entries) {
      expect(net.d[e]).toBeGreaterThan(100);
      expect(net.d[e]).toBeLessThan(250);
    }
  });

  it('the other maps keep their layouts', () => {
    expect(mapLayout('gates', TUNING, true).wall!.apothem).toBeCloseTo(39, 9);
    expect(mapLayout('field').network).toBeNull();
  });
});

describe('The Coil needs the citadel (JCCJ answer 4)', () => {
  it('only The Coil needs it', () => {
    expect(mapNeedsCitadel('coil')).toBe(true);
    expect(mapNeedsCitadel('field')).toBe(false);
    expect(mapNeedsCitadel('gates')).toBe(false);
  });

  const cur = (citadel: boolean, map: 'field' | 'gates' | 'coil') => ({ citadel, map });

  it('The Coil with the citadel on is taken', () => {
    expect(resolveMapChoice(cur(true, 'field'), { mode: 'waves', citadel: true, map: 'coil' })).toEqual({
      citadel: true,
      map: 'coil',
    });
    expect(resolveMapChoice(cur(true, 'field'), { mode: 'waves', citadel: undefined, map: 'coil' })).toEqual({
      citadel: true,
      map: 'coil',
    });
  });

  it('The Coil without the citadel is refused', () => {
    expect(resolveMapChoice(cur(false, 'field'), { mode: 'waves', citadel: false, map: 'coil' })).toBeNull();
    expect(
      resolveMapChoice(cur(false, 'gates'), { mode: 'waves', citadel: undefined, map: 'coil' }),
    ).toBeNull();
  });

  it('Citadel off while on The Coil switches to Three gates', () => {
    expect(resolveMapChoice(cur(true, 'coil'), { mode: 'waves', citadel: false, map: undefined })).toEqual({
      citadel: false,
      map: 'gates',
    });
  });

  it('other choices pass as before', () => {
    expect(
      resolveMapChoice(cur(false, 'field'), { mode: 'endless', citadel: undefined, map: undefined }),
    ).toEqual({ citadel: false, map: 'field' });
    expect(resolveMapChoice(cur(true, 'coil'), { mode: 'waves', citadel: true, map: 'field' })).toEqual({
      citadel: true,
      map: 'field',
    });
  });
});
