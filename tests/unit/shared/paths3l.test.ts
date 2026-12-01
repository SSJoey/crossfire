/**
 * Stage 3l (NOTES.md 2026-12-01, "Stage 3l planning"): The Coil's network of lanes. Each lane is
 * a two-way ring; a one-way radial runs through each gap; each gate has a spoke to lane 44; the
 * last row's gaps lead to the citadel. 3k's rules choose: both 30° arcs from an arrival point to
 * a gap are inward; carrying on past a gap is the one loopback (JCCJ answer 2). Every route
 * without a loopback is about 103 m (JCCJ answer 1); with one, at most about 150 m. Rejoining
 * stays in the enemy's own lane.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout, rowBandOf } from '@crossfire/shared/rules/maps';
import {
  choiceCount,
  chooseRoad,
  isEnd,
  nearestRoad,
  pastNode,
  type PathNetwork,
} from '@crossfire/shared/rules/paths';
import { TUNING } from '@crossfire/shared/tuning';

const K = TUNING.maps.coil;
const RAD = Math.PI / 180;
const norm = (a: number) => ((a % 360) + 360) % 360;
const degOf = (x: number, z: number) => norm(Math.atan2(z, x) / RAD);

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

const m = mapLayout('coil', TUNING, true);
const net = m.network!;
const radius = (i: number) => Math.hypot(net.x[i]!, net.z[i]!);

/** A walk from `entry` with `rnd`, until the last point before a road's end (the enemy walks in from there). */
function walk(n: PathNetwork, entry: number, rnd: () => number, loopback: boolean | null) {
  let prev = -1;
  let node = entry;
  let used = loopback === null ? false : !loopback;
  let len = 0;
  let outward = 0;
  for (let i = 0; i < 1000; i++) {
    const choice = choiceCount(n, prev, node) >= 2;
    const r = chooseRoad(n, prev, node, used, null, K.leanK, rnd);
    if (r < 0) break;
    if (choice && n.linkOut[r]) {
      outward++;
      used = true;
    }
    len += Math.hypot(n.x[n.to[r]!]! - n.x[node]!, n.z[n.to[r]!]! - n.z[node]!);
    prev = node;
    node = n.to[r]!;
    if (isEnd(n, node)) break;
  }
  return { len, outward, end: node };
}

describe('The Coil 3l: routes', () => {
  it('the shortest road from each gate is about 103 m (JCCJ answer 1)', () => {
    for (const e of net.entries) {
      expect(net.d[e]).toBeGreaterThan(100);
      expect(net.d[e]).toBeLessThan(106);
    }
  });

  it('every walk without a loopback is about 103 m, to the citadel', () => {
    for (let s = 1; s <= 40; s++)
      for (const e of net.entries) {
        const w = walk(net, e, gen(s), false);
        expect(isEnd(net, w.end)).toBe(true);
        expect(w.outward).toBe(0);
        expect(w.len).toBeGreaterThan(100);
        expect(w.len).toBeLessThan(106);
      }
  });

  it('a walk takes at most one loopback, and is then at most about 150 m', () => {
    let loopbacks = 0;
    for (let s = 1; s <= 80; s++)
      for (const e of net.entries) {
        const w = walk(net, e, gen(s), null);
        expect(isEnd(net, w.end)).toBe(true);
        expect(w.outward).toBeLessThanOrEqual(1);
        expect(w.len).toBeLessThan(151);
        if (w.outward) loopbacks++;
      }
    expect(loopbacks).toBeGreaterThan(0);
  });

  it('a lane point between two gaps, reached from outside, is a junction with two inward roads', () => {
    let tested = 0;
    for (let i = 0; i < net.x.length; i++) {
      // The arrival points of lanes 34 and 24: a radial road comes in from outside.
      const rIn = net.from.findIndex((a, r) => net.to[r] === i && radius(a) > radius(i) + 5);
      if (rIn < 0 || isEnd(net, i) || radius(i) > K.lanesR[0]! + 1) continue;
      const from = net.from[rIn]!;
      expect(choiceCount(net, from, i)).toBe(2);
      for (const r of net.roadsOut[i]!) if (net.to[r] !== from) expect(net.linkOut[r]).toBe(0);
      tested++;
    }
    // 6 arrivals on lane 34, 6 on lane 24, 3 gate spokes onto lane 44.
    expect(tested).toBe(15);
  });

  it('at a gap: through it is inward; carrying on along the lane is the loopback', () => {
    let tested = 0;
    K.rows.radii.forEach((R, row) => {
      const lane = K.lanesR[row]!;
      for (let k = 0; k < 6; k++) {
        const g = norm(K.rows.gapStartDeg[row]! + k * K.rows.gapStepDeg);
        let p = -1;
        for (let i = 0; i < net.x.length; i++)
          if (Math.abs(radius(i) - lane) < 1e-6 && Math.abs(degOf(net.x[i]!, net.z[i]!) - g) < 1e-6) p = i;
        expect(p).toBeGreaterThanOrEqual(0);
        const out = net.roadsOut[p]!;
        const through = out.find((r) => radius(net.to[r]!) < R)!;
        expect(through).toBeDefined();
        expect(net.linkOut[through]).toBe(0);
        const along = out.filter((r) => r !== through);
        expect(along).toHaveLength(2);
        for (const r of along) expect(net.linkOut[r]).toBe(1);
        tested++;
      }
    });
    expect(tested).toBe(18);
  });

  it('6 roads end at the citadel, one through each of row 19’s gaps', () => {
    const ends: number[] = [];
    for (let i = 0; i < net.next.length; i++) if (isEnd(net, i)) ends.push(i);
    expect(ends).toHaveLength(6);
    for (const e of ends) expect(radius(e)).toBeCloseTo(TUNING.ring.holdRadius, 6);
  });
});

describe('The Coil 3l: rejoining stays in the lane', () => {
  it('the nearest inward road that starts in the enemy’s own band; none in the inner ground (walk straight in)', () => {
    const rnd = gen(5);
    let tested = 0;
    for (let i = 0; i < 2000; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = 5 + rnd() * 48;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const band = rowBandOf(m, x, z);
      const r = nearestRoad(net, x, z, K.rows.radii);
      if (band === 0) {
        expect(r).toBe(-1);
        tested++;
        continue;
      }
      expect(r).toBeGreaterThanOrEqual(0);
      expect(net.d[net.to[r]!]).toBeLessThan(net.d[net.from[r]!]!);
      expect(rowBandOf(m, net.x[net.from[r]!]!, net.z[net.from[r]!]!)).toBe(band);
      tested++;
    }
    expect(tested).toBe(2000);
  });

  it('beside a row, it never picks the road on the other side', () => {
    // 1 m inside row 39 at 30° (no gap): lane 34 is 4 m away, lane 44's road 6 m; lane 34 wins.
    const a = 30 * RAD;
    const r = nearestRoad(net, Math.cos(a) * 38, Math.sin(a) * 38, K.rows.radii);
    expect(Math.round(radius(net.from[r]!))).toBe(34);
    // 1 m outside it: lane 44.
    const q = nearestRoad(net, Math.cos(a) * 40, Math.sin(a) * 40, K.rows.radii);
    expect(Math.round(radius(net.from[q]!))).toBe(44);
  });

  it('without bands, rejoining is as before', () => {
    const rnd = gen(9);
    for (let i = 0; i < 200; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = 5 + rnd() * 48;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      expect(nearestRoad(net, x, z, [])).toBe(nearestRoad(net, x, z));
    }
  });
});

describe('3l: past a bend without touching it (found in the sim: a gate jam on Three gates)', () => {
  const g = mapLayout('gates', TUNING, true).network!;
  // Gate 90°'s road: 0 the inner mouth (36.5 m, 90°), 1 the bend (36 m, 103°), 2 the next (27 m, 75°).

  it('a brute pushed onto the next stretch (1.9 m off it, 2.6 m off its own) is past the bend', () => {
    expect(pastNode(g, 0, 1, -7.57, 32.57)).toBe(true);
  });

  it('on its own stretch, at the start or near the bend, it is not', () => {
    expect(pastNode(g, 0, 1, g.x[0]!, g.z[0]!)).toBe(false);
    expect(pastNode(g, 0, 1, -4, 36.3)).toBe(false);
  });

  it('no road behind (−1), or a real choice ahead: never', () => {
    expect(pastNode(g, -1, 1, -7.57, 32.57)).toBe(false);
    const c = mapLayout('coil', TUNING, true).network!;
    let tested = 0;
    for (let r = 0; r < c.from.length; r++) {
      const p = c.from[r]!;
      const i = c.to[r]!;
      if (choiceCount(c, p, i) < 2) continue;
      // Anywhere around the point: a choice is made at the point itself.
      for (const [dx, dz] of [
        [2, 0],
        [0, 2],
        [-2, 0],
        [0, -2],
      ])
        expect(pastNode(c, p, i, c.x[i]! + dx!, c.z[i]! + dz!)).toBe(false);
      tested++;
    }
    expect(tested).toBeGreaterThan(10);
  });
});
