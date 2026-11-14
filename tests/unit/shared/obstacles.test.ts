/** Stage 2b.1: solid round obstacles (NOTES.md 2026-11-14, "Stage 2b planning"). */
import { describe, expect, it } from 'vitest';
import {
  pushOutOfObstacles,
  segmentBlocked,
  steerAround,
  type Obstacle,
} from '@crossfire/shared/rules/obstacles';
import { crateDistance } from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';

const col: Obstacle[] = [{ x: 0, z: 10, r: 1, kind: 'column' }];

describe('pushOutOfObstacles', () => {
  it('pushes a circle out along the normal and reports it', () => {
    const p = { x: 0.3, z: 9 };
    expect(pushOutOfObstacles(p, 0.5, col)).toBe(true);
    expect(Math.hypot(p.x, p.z - 10)).toBeCloseTo(1.5, 9);
  });

  it('leaves a circle that only touches alone', () => {
    const p = { x: 0, z: 8.5 };
    expect(pushOutOfObstacles(p, 0.5, col)).toBe(false);
    expect(p).toEqual({ x: 0, z: 8.5 });
  });

  it('slides: walking into a column at an angle keeps the sideways part', () => {
    const p = { x: -0.2, z: 8.4 };
    for (let i = 0; i < 40; i++) {
      p.x += 0.1;
      p.z += 0.1;
      pushOutOfObstacles(p, 0.5, col);
      expect(Math.hypot(p.x, p.z - 10)).toBeGreaterThanOrEqual(1.5 - 1e-9);
    }
    // It got round the column instead of sticking to its face.
    expect(p.x).toBeGreaterThan(1.5);
  });

  it('a circle exactly on the centre goes out a fixed way', () => {
    const p = { x: 0, z: 10 };
    pushOutOfObstacles(p, 0.5, col);
    expect(Math.hypot(p.x, p.z - 10)).toBeCloseTo(1.5, 9);
  });
});

describe('segmentBlocked', () => {
  it('returns the fraction of the first hit', () => {
    expect(segmentBlocked(0, 0, 0, 20, 0, col)).toBeCloseTo(9 / 20, 9);
    expect(segmentBlocked(0, 0, 0, 20, 0.5, col)).toBeCloseTo(8.5 / 20, 9);
  });

  it('returns -1 for a miss, a short segment and a tangent line', () => {
    expect(segmentBlocked(3, 0, 3, 20, 0, col)).toBe(-1);
    expect(segmentBlocked(0, 0, 0, 8, 0, col)).toBe(-1);
    expect(segmentBlocked(1, 0, 1, 20, 0, col)).toBe(-1);
  });

  it('returns 0 when the start is inside an obstacle', () => {
    expect(segmentBlocked(0, 10.2, 0, 30, 0, col)).toBe(0);
  });

  it('picks the nearest of several', () => {
    const two: Obstacle[] = [{ x: 0, z: 15, r: 1, kind: 'rock' }, ...col];
    expect(segmentBlocked(0, 0, 0, 20, 0, two)).toBeCloseTo(9 / 20, 9);
  });
});

describe('steerAround', () => {
  const out = { x: 0, z: 0 };
  it('keeps a clear heading', () => {
    steerAround(5, 0, 0, 1, 0.5, 3, col, out);
    expect(out.x).toBeCloseTo(0, 9);
    expect(out.z).toBeCloseTo(1, 9);
  });

  it('turns along the side of a column in the way, still a unit vector going forward', () => {
    steerAround(0.4, 7.5, 0, 1, 0.5, 3, col, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(1, 9);
    expect(out.x).toBeGreaterThan(0.3); // off-centre to +x: goes round on the +x side
    expect(out.z).toBeGreaterThanOrEqual(0);
  });

  it('a dead-centre approach picks one side, every time', () => {
    steerAround(0, 7.5, 0, 1, 0.5, 3, col, out);
    const first = out.x;
    expect(Math.abs(first)).toBeGreaterThan(0.3);
    steerAround(0, 7.5, 0, 1, 0.5, 3, col, out);
    expect(out.x).toBe(first);
  });
});

describe('the map v2 layout (TUNING.arena.obstacles)', () => {
  const obs = TUNING.arena.obstacles;
  it('6 columns of 0.6 m at 9–12 m and 4 rocks of 1.4 m at 14–17 m', () => {
    const cols = obs.filter((o) => o.kind === 'column');
    const rocks = obs.filter((o) => o.kind === 'rock');
    expect(obs).toHaveLength(10);
    expect(cols).toHaveLength(6);
    expect(rocks).toHaveLength(4);
    for (const c of cols) {
      expect(c.r).toBe(0.6);
      expect(Math.hypot(c.x, c.z)).toBeGreaterThanOrEqual(9);
      expect(Math.hypot(c.x, c.z)).toBeLessThanOrEqual(12);
    }
    for (const r of rocks) {
      expect(r.r).toBe(1.4);
      expect(Math.hypot(r.x, r.z)).toBeGreaterThanOrEqual(14);
      expect(Math.hypot(r.x, r.z)).toBeLessThanOrEqual(17);
    }
  });

  it('gaps of at least 3 m between obstacles (the boss gets through)', () => {
    for (let i = 0; i < obs.length; i++)
      for (let j = i + 1; j < obs.length; j++) {
        const a = obs[i]!;
        const b = obs[j]!;
        expect(Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r).toBeGreaterThanOrEqual(3);
      }
    expect(2 * TUNING.enemies.boss.radius).toBeLessThan(3);
  });

  it('nothing within 5 m of the hold point, everything inside the ring', () => {
    for (const o of obs) {
      const d = Math.hypot(o.x, o.z);
      expect(d - o.r).toBeGreaterThanOrEqual(5);
      expect(d + o.r).toBeLessThanOrEqual(TUNING.ring.radius);
    }
  });

  it('clear of the crate band and the spawn band', () => {
    const crateMin = crateDistance(0);
    for (const o of obs) {
      const d = Math.hypot(o.x, o.z);
      expect(d + o.r + TUNING.pickups.grabRadius).toBeLessThan(crateMin);
      expect(d + o.r).toBeLessThan(TUNING.waves.spawnRadiusMin);
    }
  });
});
