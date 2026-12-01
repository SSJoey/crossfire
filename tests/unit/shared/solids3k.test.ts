/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k planning", JCCJ answer 3): the tick passed 10 ms on
 * The Coil, so before any of JCCJ's levers, a speed-up that changes nothing: a unit whose reach
 * can't touch the wall's band of radii checks the solids without the wall circles (the same
 * order). Each obstacle rule must give exactly the same answer with the short list.
 */
import { describe, expect, it } from 'vitest';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { mapLayout } from '@crossfire/shared/rules/maps';
import {
  bandSolids,
  pushOutOfObstacles,
  segmentBlocked,
  solidsNear,
  steerAround,
} from '@crossfire/shared/rules/obstacles';
import { TUNING } from '@crossfire/shared/tuning';
import type { MapId } from '@crossfire/shared/types';

function gen(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LOOK = TUNING.arena.steerLookAhead;
// A push-out moves a unit at most its radius plus the largest solid's (1.5 m): the World's slack.
const PUSH_SLACK = 3.5;

describe('the wall band', () => {
  it('Open field has no wall: the short list is the list itself', () => {
    const list = obstaclesFor(true, TUNING, mapLayout('field', TUNING, true));
    const b = bandSolids(list);
    expect(b.inner).toBe(list);
    expect(solidsNear(b, 0, 0, 5)).toBe(list);
  });

  for (const [id, citadel] of [
    ['gates', false],
    ['gates', true],
    ['coil', true],
  ] as [MapId, boolean][]) {
    const m = mapLayout(id, TUNING, citadel);
    const list = obstaclesFor(citadel, TUNING, m);
    const b = bandSolids(list);

    it(`${id}${citadel ? ' (Citadel)' : ''}: the short list keeps every other solid, in order; built once`, () => {
      expect(bandSolids(list)).toBe(b);
      // Stage 3l: The Coil's rock rows are bands too (solids3l.test.ts).
      expect(b.inner).toEqual(
        list.filter((o) => o.kind !== 'wall' && o.kind !== 'tower' && o.kind !== 'barrier'),
      );
      expect(b.inner.length).toBeLessThan(list.length);
      expect(solidsNear(b, 0, 0, 3)).toBe(b.inner);
      expect(solidsNear(b, m.wall!.apothem, 0, 1)).toEqual(list.filter((o) => o.kind !== 'barrier'));
    });

    it(`${id}${citadel ? ' (Citadel)' : ''}: steering, push-out and blocking give the same answers`, () => {
      const rnd = gen(id.length + (citadel ? 7 : 0));
      const R = m.ring.mapRadius;
      const full = { x: 0, z: 0 };
      const short = { x: 0, z: 0 };
      let shortUsed = 0;
      for (let i = 0; i < 4000; i++) {
        const a = rnd() * Math.PI * 2;
        const r = rnd() * R;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const h = rnd() * Math.PI * 2;
        const rad = 0.3 + rnd() * 1.2;
        const near = solidsNear(b, x, z, rad + LOOK + 0.5);
        if (near === b.inner) shortUsed++;
        steerAround(x, z, Math.cos(h), Math.sin(h), rad, LOOK, list, full);
        steerAround(x, z, Math.cos(h), Math.sin(h), rad, LOOK, near, short);
        expect(short).toEqual(full);
        const step = rnd() * 2;
        const nb = solidsNear(b, x, z, step + rad + 0.5);
        expect(segmentBlocked(x, z, x + Math.cos(h) * step, z + Math.sin(h) * step, rad, nb)).toBe(
          segmentBlocked(x, z, x + Math.cos(h) * step, z + Math.sin(h) * step, rad, list),
        );
        const p1 = { x, z };
        const p2 = { x, z };
        pushOutOfObstacles(p1, rad, list);
        pushOutOfObstacles(p2, rad, solidsNear(b, x, z, rad + PUSH_SLACK));
        expect(p2).toEqual(p1);
      }
      // Most of the field is away from the wall.
      expect(shortUsed).toBeGreaterThan(1000);
    });
  }
});
