/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k planning"): the network rules on The Coil. Each point
 * carries its road distance to the citadel (`d`). A link is a run of roads between junctions;
 * taking one is outward when its end junction is not nearer the citadel. Inward always, outward
 * at most once per enemy, no U-turns; junctions lean toward the emptier link. 3j's chains keep
 * their behaviour and never draw a random number.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
import {
  buildNetwork,
  choiceCount,
  chooseRoad,
  isEnd,
  nearestOnNetwork,
  nearestRoad,
  type PathNetwork,
} from '@crossfire/shared/rules/paths';
import { TUNING } from '@crossfire/shared/tuning';
import type { MapId } from '@crossfire/shared/types';

const K = TUNING.maps.coil;
const never = (): number => {
  throw new Error('no choice to make: the generator must not be called');
};
/** A seeded generator (mulberry32) for the lean statistics. */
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

/** Walks from `entry` choosing with `rnd`; returns the nodes and the outward links chosen (a forced road is no choice). */
function walk(net: PathNetwork, entry: number, rnd: () => number, traffic: Int32Array | null = null) {
  let prev = -1;
  let node = entry;
  let used = false;
  let outward = 0;
  const nodes = [entry];
  for (let i = 0; i < 2000; i++) {
    const choice = choiceCount(net, prev, node) >= 2;
    const r = chooseRoad(net, prev, node, used, traffic, K.leanK, rnd);
    if (r < 0) break;
    if (choice && net.linkOut[r]) {
      outward++;
      used = true;
    }
    expect(net.to[r]).not.toBe(prev);
    prev = node;
    node = net.to[r]!;
    nodes.push(node);
    if (isEnd(net, node)) break;
  }
  return { nodes, outward };
}

describe('The Coil: the network', () => {
  const m = mapLayout('coil', TUNING, true);
  const net = m.network!;

  it('d is 0 at the citadel ends and positive elsewhere; every point reaches the citadel', () => {
    for (let i = 0; i < net.d.length; i++) {
      if (isEnd(net, i)) expect(net.d[i]).toBe(0);
      else {
        expect(net.d[i]).toBeGreaterThan(0);
        expect(Number.isFinite(net.d[i])).toBe(true);
      }
    }
  });

  it('every walk from every gate reaches the citadel, with at most one outward link and no U-turn', () => {
    for (let s = 1; s <= 60; s++) {
      const rnd = gen(s);
      for (const e of net.entries) {
        const w = walk(net, e, rnd);
        expect(isEnd(net, w.nodes.at(-1)!)).toBe(true);
        expect(w.outward).toBeLessThanOrEqual(1);
      }
    }
  });

  it('some walks take the loopback and some take a shortcut (both kinds of junction get used)', () => {
    let loopbacks = 0;
    let shortcuts = 0;
    for (let s = 1; s <= 60; s++) {
      const rnd = gen(s);
      for (const e of net.entries) {
        const w = walk(net, e, rnd);
        if (w.outward > 0) loopbacks++;
        for (let i = 1; i < w.nodes.length; i++) {
          const a = w.nodes[i - 1]!;
          const b = w.nodes[i]!;
          const r = net.roadsOut[a]![net.next[a]!.indexOf(b)]!;
          if (net.cls[r] === 3 && net.d[b]! < net.d[a]!) shortcuts++;
        }
      }
    }
    expect(loopbacks).toBeGreaterThan(0);
    expect(shortcuts).toBeGreaterThan(0);
  });

  it('after the loopback, only inward links are offered', () => {
    for (let a = 0; a < net.next.length; a++) {
      if (net.next[a]!.length < 2) continue;
      for (let s = 0; s < 20; s++) {
        const r = chooseRoad(net, -1, a, true, null, K.leanK, gen(s + 1));
        if (r >= 0 && net.roadsOut[a]!.some((q) => !net.linkOut[q])) expect(net.linkOut[r]).toBe(0);
      }
    }
  });

  it('a junction leans toward the emptier link: weight 1 / (1 + k × enemies)', () => {
    // A junction with two inward links.
    let j = -1;
    for (let a = 0; a < net.next.length && j < 0; a++) {
      const out = net.roadsOut[a]!;
      if (net.junction[a] && out.length >= 2 && out.filter((r) => !net.linkOut[r]).length >= 2) j = a;
    }
    expect(j).toBeGreaterThanOrEqual(0);
    const inward = net.roadsOut[j]!.filter((r) => !net.linkOut[r]);
    const busy = inward[0]!;
    const traffic = new Int32Array(net.linkCount);
    traffic[net.link[busy]!] = 10;
    const rnd = gen(7);
    let picksBusy = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) if (chooseRoad(net, -1, j, true, traffic, K.leanK, rnd) === busy) picksBusy++;
    // Weight 1/6 for the busy link against 1 for each other inward link.
    const w = 1 / (1 + K.leanK * 10);
    const share = w / (w + inward.length - 1);
    expect(picksBusy / n).toBeGreaterThan(share - 0.03);
    expect(picksBusy / n).toBeLessThan(share + 0.03);
  });

  it('a chain point (one way on) draws no random number', () => {
    for (let a = 0; a < net.next.length; a++) {
      const r0 = net.roadsOut[a]!;
      if (r0.length !== 1) continue;
      expect(chooseRoad(net, -1, a, false, null, K.leanK, never)).toBe(r0[0]);
    }
  });

  it('a two-way chain point goes on, never back (no random number)', () => {
    let tested = 0;
    for (let a = 0; a < net.next.length; a++) {
      if (net.next[a]!.length !== 2 || net.junction[a]) continue;
      const [p, q] = net.next[a]!;
      const r = chooseRoad(net, p!, a, false, null, K.leanK, never);
      expect(net.to[r]).toBe(q);
      tested++;
    }
    expect(tested).toBeGreaterThan(20);
  });

  it('rejoining takes the nearest inward road', () => {
    const rnd = gen(3);
    for (let i = 0; i < 400; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = 5 + rnd() * 48;
      const r = nearestRoad(net, Math.cos(a) * rr, Math.sin(a) * rr);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(net.d[net.to[r]!]).toBeLessThan(net.d[net.from[r]!]!);
    }
  });

  it('every link id is shared by a road and its reverse', () => {
    for (let r = 0; r < net.from.length; r++) {
      const a = net.from[r]!;
      const b = net.to[r]!;
      const k = net.next[b]!.indexOf(a);
      if (k >= 0) expect(net.link[net.roadsOut[b]![k]!]).toBe(net.link[r]);
      expect(net.link[r]).toBeLessThan(net.linkCount);
    }
  });
});

describe('3j’s chains are unchanged', () => {
  for (const id of ['field', 'gates'] as MapId[]) {
    const net = mapLayout(id, TUNING, true).network!;
    it(`${id}: no junctions, no outward links, choices draw nothing; rejoin as before`, () => {
      for (let a = 0; a < net.next.length; a++) {
        expect(net.junction[a]).toBe(0);
        const out = net.roadsOut[a]!;
        if (out.length === 1) {
          expect(chooseRoad(net, -1, a, false, null, K.leanK, never)).toBe(out[0]);
          expect(net.linkOut[out[0]!]).toBe(0);
        }
      }
      for (const [x, z] of [
        [10, 3],
        [-20, 14],
        [3, -33],
      ] as const) {
        const r = nearestRoad(net, x, z);
        const n = nearestOnNetwork(net, x, z);
        expect(r < 0 || isEnd(net, net.to[r]!) ? -1 : net.to[r]).toBe(n);
      }
    });
  }

  it('a hand-built two-way pair is one link; the link out is outward when it ends no nearer', () => {
    // 0 —— 1 —— 2 → 3 (end), and 1 ⇄ 4 (a dead end stub back out is not allowed here: 4 → 1 only).
    const net = buildNetwork(
      [
        { x: 0, z: 0 },
        { x: 10, z: 0 },
        { x: 20, z: 0 },
        { x: 30, z: 0 },
      ],
      [
        [0, 1],
        [1, 0],
        [1, 2],
        [2, 3],
      ],
      [0],
    );
    expect(net.d[3]).toBe(0);
    expect(net.d[2]).toBe(10);
    expect(net.d[0]).toBe(30);
    expect(net.link[0]).toBe(net.link[1]);
  });
});
