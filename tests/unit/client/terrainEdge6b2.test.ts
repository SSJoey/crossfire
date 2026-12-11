/**
 * Stage 6b2 (NOTES.md "Stage 6b2 planning"): the two-level edge of a hit area on the Plateau. Where
 * a zone, combo, ultimate, lob mark, aura or Q preview crosses a height change, its edge follows the
 * drawn ground and drops straight down a cliff face, 0.1 m out from it; where its path is flat the
 * old flat edge keeps drawing.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { plateauRamps } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';
import { groundY, setGroundMap } from '../../../client/src/render/ground';
import {
  EdgeBuf,
  edgeCircle,
  edgeLane,
  flatAround,
  TerrainEdge,
} from '../../../client/src/render/terrainEdge';

const P = TUNING.maps.plateau;
const H = TUNING.client.plateau.height;
const E = TUNING.client.plateau.edge;
const ZR = TUNING.zones.radius;

afterEach(() => setGroundMap(mapLayout('field')));

/** Every vertex (x, y, z) of the built edge. */
function verts(b: EdgeBuf): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < b.floats; i += 3) out.push([b.pos[i]!, b.pos[i + 1]!, b.pos[i + 2]!]);
  return out;
}

/** The vertical strips: [x, z, low y, high y]. */
function steps(b: EdgeBuf): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let i = 0; i < b.steps; i++) {
    const k = i * 4;
    out.push([b.step[k]!, b.step[k + 1]!, b.step[k + 2]!, b.step[k + 3]!]);
  }
  return out;
}

/** True when (x, z) is within `d` m of one of the strips. */
function nearStep(b: EdgeBuf, x: number, z: number, d: number): boolean {
  return steps(b).some(([sx, sz]) => Math.hypot(x - sx, z - sz) <= d);
}

describe('flatAround: when the old flat edge is enough', () => {
  it('everywhere on the other maps', () => {
    setGroundMap(mapLayout('field'));
    expect(flatAround(0, 0, 8)).toBe(true);
    expect(flatAround(16, 0, 8)).toBe(true);
  });

  it('a circle wholly on the top or wholly below; not one across the cliff', () => {
    setGroundMap(mapLayout('plateau'));
    expect(flatAround(0, 0, ZR)).toBe(true);
    expect(flatAround(0, 0, P.radius - 0.5)).toBe(true);
    expect(flatAround(40, 0, ZR)).toBe(true);
    expect(flatAround(P.radius, 0, ZR)).toBe(false);
  });
});

describe('edgeCircle', () => {
  it('builds nothing for a flat circle', () => {
    setGroundMap(mapLayout('plateau'));
    const b = new EdgeBuf();
    expect(edgeCircle(0, 0, ZR, E.width, b)).toBe(false);
    expect(edgeCircle(40, 0, ZR, E.width, b)).toBe(false);
    setGroundMap(mapLayout('field'));
    expect(edgeCircle(P.radius, 0, ZR, E.width, b)).toBe(false);
  });

  it('a zone across the cliff (away from the ramps): two strips, from the ground to the top, 0.1 m out', () => {
    setGroundMap(mapLayout('plateau'));
    // 90° is between the ramps at 30° and 150°.
    const cx = 0;
    const cz = P.radius;
    const b = new EdgeBuf();
    expect(edgeCircle(cx, cz, ZR, E.width, b)).toBe(true);
    expect(b.steps).toBe(2);
    for (const [x, z, lo, hi] of steps(b)) {
      expect(Math.hypot(x, z)).toBeCloseTo(P.radius + E.faceOut, 1);
      expect(lo).toBeCloseTo(E.lift, 5);
      expect(hi).toBeCloseTo(H + E.lift, 5);
    }
  });

  it('every other vertex sits at the drawn ground + lift', () => {
    setGroundMap(mapLayout('plateau'));
    const b = new EdgeBuf();
    edgeCircle(0, P.radius, ZR, E.width, b);
    let checked = 0;
    for (const [x, y, z] of verts(b)) {
      if (nearStep(b, x, z, E.faceOut + E.width + 0.05)) continue;
      expect(y).toBeCloseTo(groundY(x, z) + E.lift, 1);
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('the band lies on the circle: outer vertices at r, inner at r − width (strips 0.1 m off it)', () => {
    setGroundMap(mapLayout('plateau'));
    const b = new EdgeBuf();
    const cz = P.radius;
    edgeCircle(0, cz, ZR, E.width, b);
    for (const [x, , z] of verts(b)) {
      const d = Math.hypot(x, z - cz);
      const slack = nearStep(b, x, z, E.width + 0.02) ? E.faceOut : 0;
      expect(d).toBeGreaterThan(ZR - E.width - 0.01 - slack);
      expect(d).toBeLessThan(ZR + 0.01 + slack);
    }
  });

  it('up a ramp: the band climbs with no strip where the circle runs along the slope', () => {
    setGroundMap(mapLayout('plateau'));
    const r = plateauRamps()[0]!;
    const a = r.along;
    // A small circle in the middle of a ramp's foot leg, inside its width.
    const u = a.len * 0.45;
    const cx = a.x + a.dx * u;
    const cz = a.z + a.dz * u;
    const b = new EdgeBuf();
    expect(edgeCircle(cx, cz, 1, E.width, b)).toBe(true);
    expect(b.steps).toBe(0);
  });

  it('across a ramp side wall (above its open foot): a strip as tall as the ramp there', () => {
    setGroundMap(mapLayout('plateau'));
    const r = plateauRamps()[0]!;
    const a = r.along;
    const u = a.len * 0.8;
    // Centre beside the ramp, on the side away from the cliff: the circle cuts one side wall.
    const nx = -a.dz;
    const nz = a.dx;
    const side = Math.hypot(a.x + a.dx * u + nx * 3, a.z + a.dz * u + nz * 3) > Math.hypot(a.x, a.z) ? 1 : -1;
    const cx = a.x + a.dx * u + nx * side * 2.6;
    const cz = a.z + a.dz * u + nz * side * 2.6;
    const rampH = groundY(a.x + a.dx * u, a.z + a.dz * u);
    expect(rampH).toBeGreaterThan(0.5);
    const b = new EdgeBuf();
    expect(edgeCircle(cx, cz, 1.6, E.width, b)).toBe(true);
    expect(b.steps).toBe(2);
    for (const [, , lo, hi] of steps(b)) {
      expect(lo).toBeCloseTo(E.lift, 5);
      expect(hi - lo).toBeGreaterThan(rampH - 0.3);
      expect(hi - lo).toBeLessThan(rampH + 0.3);
    }
  });

  it('reuses its buffers: building again allocates nothing and stays inside the cap', () => {
    setGroundMap(mapLayout('plateau'));
    const b = new EdgeBuf();
    edgeCircle(0, P.radius, ZR, E.width, b);
    const pos = b.pos;
    const step = b.step;
    const n = b.floats;
    edgeCircle(0, P.radius, ZR, E.width, b);
    expect(b.pos).toBe(pos);
    expect(b.step).toBe(step);
    expect(b.floats).toBe(n);
    // The largest hit area (High tide, 8 m) still fits.
    edgeCircle(0, P.radius, 8, E.width, b);
    expect(b.floats).toBeLessThanOrEqual(b.pos.length);
    expect(b.steps).toBe(2);
  });
});

describe('edgeLane: a lane combo across the cliff', () => {
  it('a 13 m lane pointing out over the cliff: two strips (one per long side)', () => {
    setGroundMap(mapLayout('plateau'));
    const L = TUNING.combos.line;
    const b = new EdgeBuf();
    // Centred on the cliff at 90°, pointing outwards (+z).
    expect(edgeLane(0, P.radius, 0, 1, L.width / 2, L.length / 2, 0.16, b)).toBe(true);
    expect(b.steps).toBe(2);
    for (const [, , lo, hi] of steps(b)) {
      expect(lo).toBeCloseTo(E.lift, 5);
      expect(hi).toBeCloseTo(H + E.lift, 5);
    }
  });

  it('a lane wholly on the top is flat', () => {
    setGroundMap(mapLayout('plateau'));
    const L = TUNING.combos.line;
    const b = new EdgeBuf();
    expect(edgeLane(0, 0, 0, 1, L.width / 2, L.length / 2, 0.16, b)).toBe(false);
  });
});

describe('TerrainEdge: the mesh', () => {
  it('draws only when its path is not flat, in its parent’s frame', () => {
    setGroundMap(mapLayout('plateau'));
    const t = new TerrainEdge();
    expect(t.circle(0, 0, ZR, E.width, 0, H, 0)).toBe(false);
    expect(t.mesh.visible).toBe(false);
    expect(t.circle(0, P.radius, ZR, E.width, 0, H, P.radius)).toBe(true);
    expect(t.mesh.visible).toBe(true);
    // The parent sits at (0, H, 16): the mesh cancels it, so its vertices are world positions.
    expect(t.mesh.position.toArray()).toEqual([-0, -H, -P.radius]);
    t.hide();
    expect(t.mesh.visible).toBe(false);
  });

  it('builds its geometry only when the centre or radius changes', () => {
    setGroundMap(mapLayout('plateau'));
    const t = new TerrainEdge();
    t.circle(0, P.radius, ZR, E.width, 0, 0, 0);
    const v = t.version;
    t.circle(0, P.radius, ZR, E.width, 0, 0, 0);
    expect(t.version).toBe(v);
    t.circle(0.5, P.radius, ZR, E.width, 0, 0, 0);
    expect(t.version).toBe(v + 1);
  });
});
