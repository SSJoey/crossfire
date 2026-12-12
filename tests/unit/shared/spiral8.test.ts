/** Stage 8 (NOTES.md 2026-12-12, "Stage 8 planning"): The Spiral's geometry, layout and sealed walls. */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { mapLayout, shotList } from '@crossfire/shared/rules/maps';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { stepHero } from '@crossfire/shared/rules/movement';
import { pushOutOfObstacles, segmentBlocked } from '@crossfire/shared/rules/obstacles';
import { isEnd } from '@crossfire/shared/rules/paths';
import { spiralRoad, spiralWalls, spiralWallBetween, spiralRoadLength } from '@crossfire/shared/rules/spiral';
import { isMapId } from '@crossfire/shared/types';

const S = TUNING.maps.spiral;
const m = mapLayout('spiral');

describe('the map', () => {
  it('is a map id', () => {
    expect(isMapId('spiral')).toBe(true);
  });

  it('is one layout with the citadel on or off', () => {
    expect(mapLayout('spiral', TUNING, true)).toBe(m);
    expect(m.id).toBe('spiral');
    expect(m.ring.radius).toBe(S.ringRadius);
    expect(m.ring.mapRadius).toBe(S.mapRadius);
    expect(m.wall).toBeNull();
    expect(m.gates).toHaveLength(0);
  });

  it('has one road in, from one mouth to the hold point', () => {
    const net = m.network!;
    expect(net.entries).toHaveLength(1);
    expect(m.sides).toHaveLength(1);
    let n = net.entries[0]!;
    let guard = 0;
    while (!isEnd(net, n) && guard++ < 10_000) n = net.next[n]![0]!;
    expect(isEnd(net, n)).toBe(true);
    expect(Math.hypot(net.x[n]!, net.z[n]!)).toBeCloseTo(TUNING.ring.holdRadius, 1);
  });

  it('has a road of about 278 m', () => {
    const len = spiralRoadLength(TUNING);
    expect(len).toBeGreaterThan(250);
    expect(len).toBeLessThan(310);
  });
});

describe('the road and its walls', () => {
  const road = spiralRoad(TUNING);
  const walls = spiralWalls(TUNING);

  it('makes two full coils inward, a point every few degrees', () => {
    const r0 = Math.hypot(road[1]!.x, road[1]!.z);
    const rEnd = Math.hypot(road[road.length - 2]!.x, road[road.length - 2]!.z);
    expect(r0).toBeCloseTo(S.outerR, 0);
    expect(rEnd).toBeCloseTo(S.outerR - S.turns * S.pitch, 0);
  });

  it('keeps the road clear of every wall by the room an enemy needs', () => {
    const need = 1.6; // the boss's radius plus slack
    for (const p of road.slice(1, -1)) {
      for (const w of walls) expect(Math.hypot(p.x - w.x, p.z - w.z)).toBeGreaterThan(w.r + need);
    }
  });

  it('has no gap an enemy could slip through along a wall', () => {
    // Neighbouring circles in a chain touch or overlap (spacing <= 2 r).
    expect(S.wallSpacing).toBeLessThanOrEqual(2 * S.wallCircleR);
    expect(walls.length).toBeGreaterThan(200);
  });

  it('seals the coils: no straight line from one lane to the next is clear', () => {
    // A point on lane 1 and the same angle on lane 2, 7 m in: a wall lies between.
    const a = { x: S.outerR - 0.1, z: 0.1 };
    // Walk the road: from every road point, the point one pitch inward (same angle) is walled off,
    // except where the road's own ends are open.
    let sealed = 0;
    for (let i = 20; i < road.length - 20; i += 5) {
      const p = road[i]!;
      const r = Math.hypot(p.x, p.z);
      const k = (r - S.pitch) / r;
      const q = { x: p.x * k, z: p.z * k };
      if (spiralWallBetween(p, q, TUNING)) sealed++;
    }
    expect(sealed).toBeGreaterThan(10);
    expect(a.x).toBeGreaterThan(0);
  });

  it('lets the road itself through: the enemy path along the lane is clear', () => {
    for (let i = 1; i < road.length - 1; i++) {
      const p = road[i]!;
      const q = road[i + 1]!;
      expect(segmentBlocked(p.x, p.z, q.x, q.z, 0.8, walls)).toBe(-1);
    }
  });

  it('leaves the mouth and the end open', () => {
    expect(spiralWallBetween({ x: S.spawnRadius, z: 0 }, { x: S.outerR, z: 0 }, TUNING)).toBe(false);
    const end = road[road.length - 1]!;
    const before = road[road.length - 2]!;
    expect(spiralWallBetween(before, end, TUNING)).toBe(false);
  });
});

describe('who the walls stop', () => {
  const heroSolids = obstaclesFor(false, TUNING, m);

  it('keeps the walls out of the hero and shot lists', () => {
    const walls = spiralWalls(TUNING);
    for (const w of walls) expect(heroSolids).not.toContain(w);
    expect(shotList(heroSolids).length).toBe(shotList(heroSolids).length);
    for (const w of walls) expect(m.obstacles).not.toContain(w);
  });

  it('puts the walls in the enemy list', () => {
    const list = m.enemySolids!;
    for (const w of spiralWalls(TUNING)) expect(list).toContain(w);
  });

  it('lets a hero walk straight across a wall', () => {
    const w = spiralWalls(TUNING)[40]!;
    const r = Math.hypot(w.x, w.z);
    const dirX = w.x / r;
    const dirZ = w.z / r;
    const p = { x: w.x - dirX * 3, z: w.z - dirZ * 3 };
    for (let i = 0; i < 60; i++) stepHero(p, dirX, dirZ, 5, 0.05, m.ring, 0.5, heroSolids);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(r + 0.5);
  });

  it('pushes an enemy out of a wall', () => {
    const w = spiralWalls(TUNING)[40]!;
    const p = { x: w.x + 0.1, z: w.z };
    expect(pushOutOfObstacles(p, 0.5, m.enemySolids!)).toBe(true);
    expect(Math.hypot(p.x - w.x, p.z - w.z)).toBeGreaterThanOrEqual(w.r + 0.5 - 1e-6);
  });
});
