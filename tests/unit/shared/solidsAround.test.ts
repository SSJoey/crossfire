/**
 * Tick budget stage (NOTES.md 2026-12-07): `solidsAround` hands an enemy only the solids within
 * reach of its grid cell, in the original order, so pushing out and steering give exactly the
 * answers they give with `solidsNear`'s longer list.
 */
import { describe, expect, it } from 'vitest';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { mapLayout } from '@crossfire/shared/rules/maps';
import type { MapId } from '@crossfire/shared/types';
import {
  bandSolids,
  pushOutOfObstacles,
  solidsAround,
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
const CASES: [MapId, boolean][] = [
  ['field', false],
  ['field', true],
  ['gates', false],
  ['gates', true],
  ['coil', false],
  ['coil', true],
];

describe('solidsAround', () => {
  for (const [id, citadel] of CASES) {
    const m = mapLayout(id, TUNING, citadel);
    const list = obstaclesFor(citadel, TUNING, m);
    const b = bandSolids(list);
    const span = id === 'field' ? 40 : citadel ? 62 : 45;

    it(`${id}, citadel ${citadel}: a subsequence of the whole list`, () => {
      const r = gen(11);
      for (let i = 0; i < 2000; i++) {
        const x = (r() * 2 - 1) * span;
        const z = (r() * 2 - 1) * span;
        let k = 0;
        for (const o of solidsAround(b, x, z, 1 + PUSH_SLACK)) {
          k = list.indexOf(o, k);
          expect(k).toBeGreaterThanOrEqual(0);
        }
      }
    });

    it(`${id}, citadel ${citadel}: pushing out and steering match solidsNear exactly`, () => {
      const r = gen(23);
      for (let i = 0; i < 4000; i++) {
        const rad = 0.4 + r() * 1.1;
        // A unit stands clear of every solid, then takes a step (a tick's walk and knockback).
        const s0 = { x: (r() * 2 - 1) * span, z: (r() * 2 - 1) * span };
        for (let k = 0; k < 20; k++) pushOutOfObstacles(s0, rad, list);
        const sa = r() * Math.PI * 2;
        const x = s0.x + Math.sin(sa) * r() * 0.8;
        const z = s0.z + Math.cos(sa) * r() * 0.8;
        const a = { x, z };
        const c = { x, z };
        const p1 = pushOutOfObstacles(a, rad, solidsNear(b, x, z, rad + PUSH_SLACK));
        const p2 = pushOutOfObstacles(c, rad, solidsAround(b, x, z, rad + PUSH_SLACK));
        expect(c).toEqual(a);
        expect(p2).toBe(p1);
        const ang = r() * Math.PI * 2;
        const o1 = { x: 0, z: 0 };
        const o2 = { x: 0, z: 0 };
        const reach = rad + LOOK + 0.5;
        steerAround(x, z, Math.sin(ang), Math.cos(ang), rad, LOOK, solidsNear(b, x, z, reach), o1);
        steerAround(x, z, Math.sin(ang), Math.cos(ang), rad, LOOK, solidsAround(b, x, z, reach), o2);
        expect(o2).toEqual(o1);
      }
    });
  }

  it('a reach beyond the grid margin falls back to solidsNear', () => {
    const m = mapLayout('coil', TUNING, true);
    const b = bandSolids(obstaclesFor(true, TUNING, m));
    expect(solidsAround(b, 20, 0, 30)).toBe(solidsNear(b, 20, 0, 30));
  });

  it('is far shorter than solidsNear in The Coil lanes', () => {
    const m = mapLayout('coil', TUNING, true);
    const b = bandSolids(obstaclesFor(true, TUNING, m));
    for (const rr of [15, 20, 25]) {
      const near = solidsNear(b, rr, 0.5, 1 + PUSH_SLACK).length;
      const around = solidsAround(b, rr, 0.5, 1 + PUSH_SLACK).length;
      expect(around).toBeLessThan(near / 3);
    }
  });
});
