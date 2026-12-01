/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k map design, The Coil" and "Stage 3k planning"): The
 * Coil, a Citadel-only map of three rings. Outer: a wall with 3 gates and a loop road. Stage 3l
 * replaced the spirals, connectors and inner paths with lanes and rock rows (maps3l.test.ts); the
 * tests of those were removed here.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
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

  it('the wall (3l round 2: 28.3 m, 27 sides), gates at 90/210/330°, each piece about as long as 3c’s', () => {
    expect(m.wall!.apothem).toBe(K.apothem);
    expect(m.wall!.sides).toBe(K.sides);
    expect(m.gates.map((g) => Math.round(degOf(g.nx, g.nz)))).toEqual([90, 210, 330]);
    const piece = (ap: number, n: number) => 2 * ap * Math.tan(Math.PI / n);
    expect(Math.abs(piece(K.apothem, K.sides) - piece(G.apothem, G.sides))).toBeLessThan(0.3);
    expect(m.walls.filter((o) => o.kind === 'tower')).toHaveLength(6);
  });

  it('the drain ring and the map edge (3l round 2: 26.6 and 41 m); the platform and starts unchanged', () => {
    expect(m.ring.radius).toBe(K.ringRadius);
    expect(m.ring.mapRadius).toBe(K.mapRadius);
    expect(m.ring.holdRadius).toBe(HOLD);
    expect(m.ring.heroStartRadius).toBe(TUNING.ring.heroStartRadius);
    // The drain covers at most the outer half of the outer ring (JCCJ decision 8).
    expect(m.ring.radius).toBeGreaterThanOrEqual((K.rows.radii[0]! + K.apothem) / 2);
  });

  it('spawns outside the wall and inside the map edge', () => {
    expect(m.spawnMin).toBe(K.spawnRadiusMin);
    expect(m.spawnMax).toBe(K.spawnRadiusMax);
    expect(m.spawnMin).toBeGreaterThan(m.wall!.circumradius + 1);
    expect(m.spawnMax).toBeLessThan(m.ring.mapRadius - 1);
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

  it('the loop road (3l: the outer lane) sits inside the drain (safe)', () => {
    const net = m.network!;
    let loop = 0;
    for (let i = 0; i < net.x.length; i++) {
      const r = Math.hypot(net.x[i]!, net.z[i]!);
      if (Math.abs(r - K.lanesR[0]!) < 1e-6) loop++;
    }
    expect(loop).toBeGreaterThanOrEqual(360 / K.laneStepDeg);
    expect(K.lanesR[0]).toBeLessThan(m.ring.radius);
  });

  it('one entry per gate, at its inner mouth', () => {
    const net = m.network!;
    expect(net.entries).toHaveLength(3);
    net.entries.forEach((e, i) => {
      expect(net.x[e]).toBeCloseTo(m.gates[i]!.inX, 6);
      expect(net.z[e]).toBeCloseTo(m.gates[i]!.inZ, 6);
    });
  });

  it('the walk is bounded: the shortest road from each gate is 50–80 m (3k: 100–250; 3l round 2)', () => {
    const net = m.network!;
    for (const e of net.entries) {
      expect(net.d[e]).toBeGreaterThan(50);
      expect(net.d[e]).toBeLessThan(80);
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
