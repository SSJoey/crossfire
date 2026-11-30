/**
 * Stage 3j (NOTES.md 2026-11-30, "Citadel fixes planned"): in Citadel mode both maps are ×1.5
 * (the ring, the map edge, the spawns, the props and the Three gates wall), and carry the enemy
 * road network. Normal mode is today's layout, the same objects.
 */
import { describe, expect, it } from 'vitest';
import { gateRoute, inGateSpan, mapLayout, outsideWall } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import type { MapId } from '@crossfire/shared/types';

const S = TUNING.citadel.scale;
const G = TUNING.maps.gates;
const deg = (a: number) => Math.round(((((a * 180) / Math.PI) % 360) + 360) % 360);

describe('normal mode keeps the layouts of before 3j', () => {
  for (const id of ['field', 'gates'] as MapId[]) {
    it(`${id}: the same object as mapLayout(id), the shared ring, no network`, () => {
      const m = mapLayout(id, TUNING, false);
      expect(m).toBe(mapLayout(id));
      expect(m.ring).toBe(TUNING.ring);
      expect(m.citadel).toBe(false);
      expect(m.network).toBeNull();
    });
  }

  it('Open field normal keeps the arena list itself, and the wave spawn radii', () => {
    const m = mapLayout('field');
    expect(m.obstacles).toBe(TUNING.arena.obstacles);
    expect(m.spawnMin).toBe(TUNING.waves.spawnRadiusMin);
    expect(m.spawnMax).toBe(TUNING.waves.spawnRadiusMax);
    expect(m.sides).toHaveLength(0);
  });

  it('Three gates normal keeps its 26 m wall with 24 sides, and its spawn radii', () => {
    const m = mapLayout('gates');
    expect(m.wall!.apothem).toBe(G.apothem);
    expect(m.wall!.sides).toBe(G.sides);
    expect(m.spawnMin).toBe(G.spawnRadiusMin);
    expect(m.spawnMax).toBe(G.spawnRadiusMax);
  });
});

describe('Citadel mode: ×1.5', () => {
  for (const id of ['field', 'gates'] as MapId[]) {
    const m = mapLayout(id, TUNING, true);
    const n = mapLayout(id);

    it(`${id}: built once per tuning; flagged; a network`, () => {
      expect(mapLayout(id, TUNING, true)).toBe(m);
      expect(m.citadel).toBe(true);
      expect(m.id).toBe(id);
      expect(m.network).not.toBeNull();
    });

    it(`${id}: the ring 30 m, the map 60 m; the platform, the starts and the drain unchanged`, () => {
      expect(m.ring.radius).toBeCloseTo(TUNING.ring.radius * S, 9);
      expect(m.ring.radius).toBeCloseTo(30, 9);
      expect(m.ring.mapRadius).toBeCloseTo(60, 9);
      expect(m.ring.holdRadius).toBe(TUNING.ring.holdRadius);
      expect(m.ring.heroStartRadius).toBe(TUNING.ring.heroStartRadius);
      expect(m.ring.drainPerSec).toBe(TUNING.ring.drainPerSec);
      expect(m.ring.regenPerSec).toBe(TUNING.ring.regenPerSec);
    });

    it(`${id}: the spawn radii ×1.5`, () => {
      expect(m.spawnMin).toBeCloseTo(n.spawnMin * S, 9);
      expect(m.spawnMax).toBeCloseTo(n.spawnMax * S, 9);
    });

    it(`${id}: every prop of normal mode is there at ×1.5 its position, with its radius`, () => {
      for (const p of n.props) {
        const q = m.props.find((o) => Math.hypot(o.x - p.x * S, o.z - p.z * S) < 1e-6);
        expect(q, `${p.kind} at ${p.x}, ${p.z}`).toBeDefined();
        expect(q!.r).toBe(p.r);
        expect(q!.kind).toBe(p.kind);
      }
    });

    it(`${id}: plus two rocks per road, which are props (solid)`, () => {
      const extra = m.props.length - n.props.length;
      expect(extra).toBe(TUNING.citadel.paths.rocks.length * m.network!.entries.length);
      for (const p of m.props) expect(m.obstacles).toContain(p);
    });
  }

  it('Open field: 3 sides at 90/210/330°, one road each', () => {
    const m = mapLayout('field', TUNING, true);
    expect(m.sides.map(deg)).toEqual([90, 210, 330]);
    expect(m.network!.entries).toHaveLength(3);
    expect(m.wall).toBeNull();
  });

  it('Three gates: the wall at 39 m with 36 sides, the gates at 90/210/330°, one road per gate', () => {
    const m = mapLayout('gates', TUNING, true);
    expect(m.wall!.apothem).toBeCloseTo(39, 9);
    expect(m.wall!.sides).toBe(36);
    expect(m.gates.map((g) => deg(g.angle))).toEqual([90, 210, 330]);
    expect(m.network!.entries).toHaveLength(3);
    expect(m.walls.filter((o) => o.kind === 'tower')).toHaveLength(6);
    // The gate's own size doesn't scale.
    const w = [...m.walls].sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
    const gaps: number[] = [];
    for (let i = 0; i < w.length; i++) {
      const a = w[i]!;
      const b = w[(i + 1) % w.length]!;
      const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
      if (gap >= 0) gaps.push(gap);
    }
    expect(gaps).toHaveLength(3);
    for (const g of gaps) expect(g).toBeCloseTo(G.gateWidth, 1);
  });

  it('Three gates: the wall rules read the bigger wall', () => {
    const m = mapLayout('gates', TUNING, true);
    expect(outsideWall(m, 35, 0)).toBe(false);
    expect(outsideWall(m, 45, 0)).toBe(true);
    // In the 90° gate's passage at 39 m; not at the normal map's 26 m.
    expect(inGateSpan(m, 0, 39, 0)).toBe(true);
    expect(inGateSpan(m, 0, 26, 0)).toBe(false);
    const out = { x: 0, z: 0 };
    expect(gateRoute(m, 0, 42, 0.45, 0, 0, out)).toBe(true);
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.z).toBeCloseTo(39 - G.mouth, 6);
  });

  it('a cloned tuning gets its own layouts', () => {
    const t = structuredClone(TUNING);
    expect(mapLayout('field', t, true)).not.toBe(mapLayout('field', TUNING, true));
    expect(mapLayout('field', t, true).ring.radius).toBeCloseTo(30, 9);
  });
});
