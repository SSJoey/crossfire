/**
 * Stage 9 (NOTES.md 2026-12-13, "Stage 9 planning"): the moving hold point's pure rules. Open field
 * only, Waves and Endless only; it moves after every 3rd wave, announced a wave ahead.
 */
import { describe, expect, it } from 'vitest';
import {
  announcesAtWave,
  holdMoveAfterWave,
  holdMovesIn,
  holdSites,
  nextHoldSite,
} from '@crossfire/shared/rules/hold';
import { citadelObstacle, obstaclesFor, surfaceDist } from '@crossfire/shared/rules/citadel';
import { constrainToArena } from '@crossfire/shared/rules/movement';
import { TUNING } from '@crossfire/shared/tuning';

const M = TUNING.movingHold;

describe('which maps and modes', () => {
  it('Open field in Waves and Endless only', () => {
    expect(holdMovesIn('field', 'waves')).toBe(true);
    expect(holdMovesIn('field', 'endless')).toBe(true);
    expect(holdMovesIn('field', 'holdout')).toBe(false);
    expect(holdMovesIn('field', 'holdoutEndless')).toBe(false);
    for (const m of ['gates', 'coil', 'plateau', 'spiral'] as const) {
      expect(holdMovesIn(m, 'waves')).toBe(false);
    }
  });
});

describe('when it moves', () => {
  it('after waves 3, 6, 9 (every 3), never after wave 0', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((w) => holdMoveAfterWave(w))).toEqual([3, 6, 9]);
    expect(holdMoveAfterWave(0)).toBe(false);
    expect(holdMoveAfterWave(1.5)).toBe(false);
    expect(M.everyWaves).toBe(3);
  });

  it('is announced at the start of the wave before the move (announceWaves 1: the move wave itself)', () => {
    expect(M.announceWaves).toBe(1);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((w) => announcesAtWave(w))).toEqual([3, 6, 9]);
  });
});

describe('the sites', () => {
  it('are 4 distinct points inside the drain ring, clear of its edge', () => {
    const s = holdSites();
    expect(s).toHaveLength(4);
    expect(new Set(s.map((p) => `${p.x.toFixed(3)},${p.z.toFixed(3)}`)).size).toBe(4);
    for (const p of s) expect(Math.hypot(p.x, p.z) + TUNING.ring.holdRadius).toBeLessThan(TUNING.ring.radius);
  });

  it('the start is the map centre, which is not one of the sites', () => {
    expect(M.start).toEqual({ x: 0, z: 0 });
    expect(holdSites().some((p) => p.x === 0 && p.z === 0)).toBe(false);
  });

  it('the next site is never the current one, and is deterministic for a roll', () => {
    const s = holdSites();
    for (const cur of [M.start, ...s]) {
      for (const roll of [0, 0.2, 0.5, 0.99, 1]) {
        const n = nextHoldSite(cur, roll);
        expect(n.x === cur.x && n.z === cur.z).toBe(false);
        expect(s).toContainEqual(n);
        expect(nextHoldSite(cur, roll)).toEqual(n);
      }
    }
  });

  it('every other site can come up (the roll spreads over them)', () => {
    const s = holdSites();
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const n = nextHoldSite(s[0]!, i / 20);
      seen.add(`${n.x},${n.z}`);
    }
    expect(seen.size).toBe(3);
  });
});

describe('a centre parameter, defaulting to the origin', () => {
  it('the citadel solid sits at the given centre; the default is the origin, same object per centre', () => {
    const a = citadelObstacle(TUNING);
    expect(a).toMatchObject({ x: 0, z: 0, r: TUNING.ring.holdRadius, kind: 'citadel' });
    const c = { x: 10, z: -4 };
    const b = citadelObstacle(TUNING, c);
    expect(b).toMatchObject({ x: 10, z: -4, kind: 'citadel' });
    expect(citadelObstacle(TUNING, c)).toBe(b);
    expect(citadelObstacle(TUNING, { x: 10, z: -4 })).toBe(b);
  });

  it('obstaclesFor ends with the moved citadel; the default list is unchanged', () => {
    const base = obstaclesFor(true, TUNING);
    expect(base[base.length - 1]).toMatchObject({ x: 0, z: 0, kind: 'citadel' });
    const moved = obstaclesFor(true, TUNING, undefined, { x: 8, z: 8 });
    expect(moved[moved.length - 1]).toMatchObject({ x: 8, z: 8, kind: 'citadel' });
    expect(moved).toHaveLength(base.length);
    expect(obstaclesFor(false, TUNING, undefined, { x: 8, z: 8 })).toBe(obstaclesFor(false, TUNING));
  });

  it('surfaceDist measures from the centre given', () => {
    expect(surfaceDist(5, 0, TUNING)).toBeCloseTo(5 - TUNING.ring.holdRadius);
    expect(surfaceDist(15, 0, TUNING, { x: 10, z: 0 })).toBeCloseTo(5 - TUNING.ring.holdRadius);
  });

  it('constrainToArena keeps a hero off the moved platform but still inside the map edge', () => {
    const c = { x: 10, z: 0 };
    const p = { x: 10.5, z: 0 };
    constrainToArena(p, TUNING.ring, 0.5, [], c);
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThanOrEqual(TUNING.ring.holdRadius - 1e-9);
    const q = { x: 0.1, z: 0 }; // the old centre is open ground now
    constrainToArena(q, TUNING.ring, 0.5, [], c);
    expect(q).toEqual({ x: 0.1, z: 0 });
    const far = { x: 100, z: 0 };
    constrainToArena(far, TUNING.ring, 0.5, [], c);
    expect(Math.hypot(far.x, far.z)).toBeCloseTo(TUNING.ring.mapRadius);
  });
});
