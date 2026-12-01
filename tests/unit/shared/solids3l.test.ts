/**
 * Stage 3l (NOTES.md 2026-12-01, "Stage 3l planning"): The Coil's rock rows are more bands of
 * solids. 3k's short lists grow to one band per wall or row: a unit gets the solids without every
 * band its reach can't touch, in the same order, so every obstacle rule gives the same answer.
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
const PUSH_SLACK = 3.5;
const m = mapLayout('coil', TUNING, true);
const list = obstaclesFor(true, TUNING, m);
const b = bandSolids(list);

describe('The Coil 3l: one band per wall or row', () => {
  it('four bands: the wall (with its towers) and the three rows', () => {
    expect(b.bands).toHaveLength(4);
    expect(b.inner).toEqual(
      list.filter((o) => o.kind !== 'wall' && o.kind !== 'tower' && o.kind !== 'barrier'),
    );
  });

  it('a unit in the middle of a lane gets the list without any band; built once', () => {
    expect(bandSolids(list)).toBe(b);
    // Round 2: the middle lane, 1.6 m from the rocks either side.
    expect(solidsNear(b, TUNING.maps.coil.lanesR[1]!, 0, 1)).toBe(b.inner);
    expect(solidsNear(b, 0, 0, 3)).toBe(b.inner);
  });

  it('beside a row: the short list plus that row only, in the original order; the same object each time', () => {
    const R0 = TUNING.maps.coil.rows.radii[0]!;
    const near = solidsNear(b, R0 - 1.1, 0, 0.5);
    expect(near).toEqual(
      list.filter(
        (o) =>
          (o.kind !== 'wall' && o.kind !== 'tower' && o.kind !== 'barrier') ||
          (o.kind === 'barrier' && Math.abs(Math.hypot(o.x, o.z) - R0) < 1e-6),
      ),
    );
    expect(solidsNear(b, 0, R0 - 1.1, 0.5)).toBe(near);
  });

  it('a reach over every band gives the whole list itself', () => {
    expect(solidsNear(b, 0, 0, 100)).toBe(list);
  });

  it('steering, push-out and blocking give the same answers as the whole list', () => {
    const rnd = gen(31);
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
      if (near.length < list.length) shortUsed++;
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
    expect(shortUsed).toBeGreaterThan(3500);
  });
});
