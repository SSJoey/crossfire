/**
 * Stage 3c: the map data and its pure rules (NOTES.md 2026-11-21, "Stage 3c planning").
 */
import { describe, expect, it } from 'vitest';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import {
  gateRoute,
  inGateSpan,
  mapLayout,
  nearestGate,
  outsideWall,
  spawnSpot,
} from '@crossfire/shared/rules/maps';
import { sanitizeMode } from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';
import { MAP_IDS, isMapId } from '@crossfire/shared/types';

const G = TUNING.maps.gates;
const deg = (d: number) => (d * Math.PI) / 180;

/** A seeded stream for spawn spots (mulberry32). */
function stream(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

describe('map ids', () => {
  it('four maps (stage 6a: Plateau), field first (the default)', () => {
    expect(MAP_IDS).toEqual(['field', 'gates', 'coil', 'plateau', 'spiral']);
    expect(isMapId('field')).toBe(true);
    expect(isMapId('gates')).toBe(true);
    for (const v of ['Gates', 'map', '', 2, null, undefined, '__proto__', 'toString', ['gates']])
      expect(isMapId(v), String(v)).toBe(false);
  });
});

describe("map 1 (Open field) is today's arena", () => {
  it('its solids are TUNING.arena.obstacles (the same array) and its ring is TUNING.ring', () => {
    const m = mapLayout('field');
    expect(m.obstacles).toBe(TUNING.arena.obstacles);
    expect(m.props).toBe(TUNING.arena.obstacles);
    expect(m.ring).toBe(TUNING.ring);
    expect(m.walls).toHaveLength(0);
    expect(m.gates).toHaveLength(0);
    expect(m.wall).toBeNull();
  });

  it("a cloned tuning gets its own clone's list", () => {
    const t = structuredClone(TUNING);
    expect(mapLayout('field', t).obstacles).toBe(t.arena.obstacles);
  });

  it('nothing is outside a wall and nothing is routed', () => {
    const m = mapLayout('field');
    expect(outsideWall(m, 35, 0)).toBe(false);
    const out = { x: 0, z: 0 };
    expect(gateRoute(m, 35, 0, 0.45, 0, 0, out)).toBe(false);
  });

  it('obstaclesFor with the citadel off is that same list; on adds the citadel last', () => {
    const m = mapLayout('field');
    expect(obstaclesFor(false, TUNING, m)).toBe(TUNING.arena.obstacles);
    expect(obstaclesFor(false)).toBe(TUNING.arena.obstacles);
    const on = obstaclesFor(true, TUNING, m);
    expect(on).toHaveLength(TUNING.arena.obstacles.length + 1);
    expect(on.at(-1)).toMatchObject({ kind: 'citadel' });
    expect(obstaclesFor(true)).toBe(on);
  });
});

describe('map 2 (Three gates)', () => {
  const m = mapLayout('gates');

  it('is built once per tuning object', () => {
    expect(mapLayout('gates')).toBe(m);
    expect(m.ring).toBe(TUNING.ring);
  });

  it('three gates at 90°, 210° and 330°', () => {
    expect(m.gates.map((g) => Math.round(((((g.angle * 180) / Math.PI) % 360) + 360) % 360))).toEqual([
      90, 210, 330,
    ]);
  });

  it('its solids are the walls (wall pieces and towers) plus the interior props', () => {
    expect(m.obstacles).toHaveLength(m.walls.length + m.props.length);
    for (const o of m.walls) expect(['wall', 'tower']).toContain(o.kind);
    for (const o of m.props) expect(['column', 'rock']).toContain(o.kind);
    expect(m.walls.filter((o) => o.kind === 'tower')).toHaveLength(6);
  });

  it('the wall is sealed except exactly 3 gaps of the gate width, at the gates', () => {
    const w = [...m.walls].sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
    const gaps: { gap: number; angle: number }[] = [];
    for (let i = 0; i < w.length; i++) {
      const a = w[i]!;
      const b = w[(i + 1) % w.length]!;
      const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
      if (gap >= 0) gaps.push({ gap, angle: Math.atan2(a.z + b.z, a.x + b.x) });
    }
    expect(gaps).toHaveLength(3);
    for (const g of gaps) expect(g.gap).toBeCloseTo(G.gateWidth, 1);
    const angles = gaps
      .map((g) => Math.round(((((g.angle * 180) / Math.PI) % 360) + 360) % 360))
      .sort((a, b) => a - b);
    expect(angles).toEqual([90, 210, 330]);
  });

  it('the wall stands at the apothem (26 m), well outside the ring and the crate band', () => {
    for (const o of m.walls) {
      const d = Math.hypot(o.x, o.z);
      expect(d).toBeGreaterThan(G.apothem - 0.01);
      // A tower stands just past its edge's corner (by under 0.1 m).
      expect(d).toBeLessThan(m.wall!.circumradius + 0.1);
      expect(d - o.r).toBeGreaterThan(TUNING.ring.radius + 4);
    }
  });

  it('the interior props are inside the wall, clear of it, of the gate corridors and of the hold point', () => {
    expect(m.props.length).toBeGreaterThanOrEqual(4);
    for (const p of m.props) {
      const d = Math.hypot(p.x, p.z);
      expect(d - p.r).toBeGreaterThan(5);
      expect(d + p.r).toBeLessThan(G.apothem - 3);
      for (const g of m.gates) {
        // Not inside a gate's own 4 m corridor where it meets the wall.
        const lat = Math.abs(p.x * g.tx + p.z * g.tz);
        const rad = p.x * g.nx + p.z * g.nz;
        if (rad > G.apothem - 6) expect(lat - p.r).toBeGreaterThan(G.gateWidth / 2);
      }
    }
  });

  it('inside, outside and the gate span', () => {
    expect(outsideWall(m, 0, 0)).toBe(false);
    expect(outsideWall(m, 20, 0)).toBe(false);
    expect(outsideWall(m, 30, 0)).toBe(true);
    // In a gate's opening (on the wall line) the span says so; between gates it doesn't.
    const g = m.gates[0]!;
    expect(inGateSpan(m, g.nx * G.apothem, g.nz * G.apothem, 0)).toBe(true);
    expect(inGateSpan(m, g.nx * G.apothem + g.tx * 3, g.nz * G.apothem + g.tz * 3, 0)).toBe(false);
    expect(inGateSpan(m, 26, 0, 0)).toBe(false);
  });

  it('the nearest gate', () => {
    expect(nearestGate(m, 0, 30)).toBe(0);
    expect(nearestGate(m, Math.cos(deg(200)) * 30, Math.sin(deg(200)) * 30)).toBe(1);
    expect(nearestGate(m, Math.cos(deg(-20)) * 30, Math.sin(deg(-20)) * 30)).toBe(2);
  });

  it('same side: no route', () => {
    const out = { x: 0, z: 0 };
    expect(gateRoute(m, 10, 0, 0.45, 0, 0, out)).toBe(false);
    expect(gateRoute(m, 30, 0, 0.45, 32, 5, out)).toBe(false);
  });

  it('outside, far from a gate: a detour along the outside, turning toward the nearest gate', () => {
    const out = { x: 0, z: 0 };
    // At 0°: the nearest gate is 330°, so the detour turns clockwise (negative angles).
    expect(gateRoute(m, 32, 0, 0.45, 0, 0, out)).toBe(true);
    const a = Math.atan2(out.z, out.x);
    expect(a).toBeLessThan(0);
    expect(a).toBeGreaterThan(-deg(G.approachDeg) - 1e-6);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(G.apothem + G.orbit, 5);
    // The straight line there never touches the wall.
    expect(segmentHitsWall(m, 32, 0, out.x, out.z, 0.45)).toBe(false);
  });

  it('outside, near a gate: its outer mouth, then (in the corridor) its inner mouth', () => {
    const g = m.gates[0]!;
    const out = { x: 0, z: 0 };
    const ax = Math.cos(g.angle + deg(10)) * 31;
    const az = Math.sin(g.angle + deg(10)) * 31;
    expect(gateRoute(m, ax, az, 0.45, 0, 0, out)).toBe(true);
    expect(out.x).toBeCloseTo(g.outX, 5);
    expect(out.z).toBeCloseTo(g.outZ, 5);
    expect(gateRoute(m, g.outX, g.outZ, 0.45, 0, 0, out)).toBe(true);
    expect(out.x).toBeCloseTo(g.inX, 5);
    expect(out.z).toBeCloseTo(g.inZ, 5);
    expect(Math.hypot(g.inX, g.inZ)).toBeCloseTo(G.apothem - G.mouth, 5);
  });

  it('inside, target outside: the inner mouth, then the outer mouth', () => {
    const g = m.gates[1]!;
    const out = { x: 0, z: 0 };
    const tx = Math.cos(g.angle) * 34;
    const tz = Math.sin(g.angle) * 34;
    expect(gateRoute(m, Math.cos(g.angle) * 10, Math.sin(g.angle) * 10, 0.45, tx, tz, out)).toBe(true);
    expect(out.x).toBeCloseTo(g.inX, 5);
    expect(out.z).toBeCloseTo(g.inZ, 5);
    expect(gateRoute(m, g.inX, g.inZ, 0.45, tx, tz, out)).toBe(true);
    expect(out.x).toBeCloseTo(g.outX, 5);
    expect(out.z).toBeCloseTo(g.outZ, 5);
  });

  it('obstaclesFor: the gates list, plus the citadel when on', () => {
    expect(obstaclesFor(false, TUNING, m)).toBe(m.obstacles);
    const on = obstaclesFor(true, TUNING, m);
    expect(on).toHaveLength(m.obstacles.length + 1);
    expect(on.at(-1)).toMatchObject({ kind: 'citadel' });
    expect(obstaclesFor(true, TUNING, m)).toBe(on);
  });

  it('spawn spots: near a gate, outside the wall, clear of every solid', () => {
    const rnd = stream(7);
    const out = { x: 0, z: 0 };
    const perGate = [0, 0, 0];
    for (let i = 0; i < 600; i++) {
      spawnSpot(m, rnd, out);
      const d = Math.hypot(out.x, out.z);
      expect(d).toBeGreaterThanOrEqual(G.spawnRadiusMin - 1e-9);
      expect(d).toBeLessThanOrEqual(G.spawnRadiusMax + 1e-9);
      expect(outsideWall(m, out.x, out.z)).toBe(true);
      for (const o of m.obstacles) expect(Math.hypot(out.x - o.x, out.z - o.z)).toBeGreaterThan(o.r + 1.2);
      const g = nearestGate(m, out.x, out.z);
      const ga = m.gates[g]!.angle;
      let da = Math.atan2(out.z, out.x) - ga;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      expect(Math.abs(da)).toBeLessThanOrEqual(deg(G.spawnArcDeg) + 1e-9);
      perGate[g]!++;
    }
    // A random gate per spawn: each gets a fair share.
    for (const c of perGate) expect(c).toBeGreaterThan(150);
  });
});

describe('setMode payloads with a map (stage 3c)', () => {
  it('accepts a map id, alone with the mode or with the citadel flag', () => {
    expect(sanitizeMode({ mode: 'waves', map: 'gates' })).toEqual({
      mode: 'waves',
      citadel: undefined,
      map: 'gates',
    });
    expect(sanitizeMode({ mode: 'endless', citadel: true, map: 'field' })).toEqual({
      mode: 'endless',
      citadel: true,
      map: 'field',
    });
  });

  it('the old payloads keep the map (map undefined)', () => {
    expect(sanitizeMode({ mode: 'waves' })).toEqual({ mode: 'waves', citadel: undefined, map: undefined });
    expect(sanitizeMode({ mode: 'waves', citadel: false })).toEqual({
      mode: 'waves',
      citadel: false,
      map: undefined,
    });
  });

  it('refuses a fake map, a bad key or too many keys', () => {
    const junk: unknown[] = [
      { mode: 'waves', map: 2 },
      { mode: 'waves', map: 'Gates' },
      { mode: 'waves', map: '__proto__' },
      { mode: 'waves', map: 'toString' },
      { mode: 'waves', map: null },
      { mode: 'waves', map: ['gates'] },
      { mode: 'waves', map: { id: 'gates' } },
      { mode: 'waves', map: 'gates', citadel: 'yes' },
      { mode: 'waves', citadel: true, map: 'gates', extra: 1 },
      { mode: 'waves', mapp: 'gates' },
      { map: 'gates' },
      { citadel: true, map: 'gates' },
    ];
    for (const j of junk) expect(sanitizeMode(j), JSON.stringify(j)).toBeNull();
  });
});

/** Does a circle of `pad` moving from (x0, z0) to (x1, z1) touch a wall piece or tower? */
function segmentHitsWall(
  m: ReturnType<typeof mapLayout>,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  pad: number,
): boolean {
  for (let k = 0; k <= 100; k++) {
    const x = x0 + ((x1 - x0) * k) / 100;
    const z = z0 + ((z1 - z0) * k) / 100;
    for (const o of m.walls) if (Math.hypot(x - o.x, z - o.z) < o.r + pad) return true;
  }
  return false;
}
