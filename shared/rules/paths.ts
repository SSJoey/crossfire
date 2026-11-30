/**
 * Enemy roads (stage 3j, NOTES.md 2026-11-30, "Citadel fixes planned" and "For the 3j session"),
 * stored as a network: points, and the one-way roads between them toward the citadel. 3j's roads
 * are chains (one road out of each point); 3k adds junctions, which `nextNode` already chooses
 * between. A point with no road out is a road's end at the citadel's surface: it is drawn, but an
 * enemy never heads for it (it walks straight in from the last bend, as before 3j).
 * Built once per layout; the per-tick helpers allocate nothing.
 */
import type { Pos } from './movement';

export interface PathNetwork {
  /** Each point's position. */
  readonly x: Float64Array;
  readonly z: Float64Array;
  /** Each point's roads out (the points they lead to); empty at a road's end. */
  readonly next: readonly (readonly number[])[];
  /** Where each side's road starts: Open field side i, or Three gates gate i. */
  readonly entries: readonly number[];
}

/** A network from its points, its roads (from, to) and its entry points. */
export function buildNetwork(
  points: readonly Pos[],
  roads: readonly (readonly [number, number])[],
  entries: readonly number[],
): PathNetwork {
  const n = points.length;
  const x = new Float64Array(n);
  const z = new Float64Array(n);
  points.forEach((p, i) => {
    x[i] = p.x;
    z[i] = p.z;
  });
  const next: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of roads) next[a]!.push(b);
  return {
    x,
    z,
    next: Object.freeze(next.map((l) => Object.freeze(l))),
    entries: Object.freeze([...entries]),
  };
}

/** A network of chains: each chain's points in order, its first point an entry, its last an end. */
export function chainNetwork(chains: readonly (readonly Pos[])[]): PathNetwork {
  const points: Pos[] = [];
  const roads: [number, number][] = [];
  const entries: number[] = [];
  for (const c of chains) {
    const base = points.length;
    entries.push(base);
    c.forEach((p, k) => {
      points.push({ x: p.x, z: p.z });
      if (k > 0) roads.push([base + k - 1, base + k]);
    });
  }
  return buildNetwork(points, roads, entries);
}

/** True when the point has no road out (a road's end at the citadel). */
function isEnd(net: PathNetwork, node: number): boolean {
  return net.next[node]!.length === 0;
}

/**
 * The point to head for after `node`: one of its roads out (`rnd` picks only when there are
 * several, so a chain never draws a random number), or −1 when that point is a road's end, or
 * when `node` has no road out.
 */
export function nextNode(net: PathNetwork, node: number, rnd: () => number): number {
  const out = net.next[node];
  if (!out || out.length === 0) return -1;
  const n = out.length === 1 ? out[0]! : out[Math.min(out.length - 1, Math.floor(rnd() * out.length))]!;
  return isEnd(net, n) ? -1 : n;
}

/**
 * Rejoining (stage 3j, JCCJ answer 5): the nearest point on any road, and the point that road
 * leads to (the one to head for). −1 when that is a road's end (walk straight in) or the network
 * has no roads.
 */
export function nearestOnNetwork(net: PathNetwork, x: number, z: number): number {
  let best = -1;
  let bd = Infinity;
  for (let a = 0; a < net.next.length; a++) {
    const out = net.next[a]!;
    const ax = net.x[a]!;
    const az = net.z[a]!;
    for (let k = 0; k < out.length; k++) {
      const b = out[k]!;
      const dx = net.x[b]! - ax;
      const dz = net.z[b]! - az;
      const l2 = dx * dx + dz * dz;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const px = ax + dx * u - x;
      const pz = az + dz * u - z;
      const d = px * px + pz * pz;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
  }
  return best < 0 || isEnd(net, best) ? -1 : best;
}

/** The points from `start`, always taking the first road out, to a road's end (tests, drawing). */
export function routeFrom(net: PathNetwork, start: number): number[] {
  const r = [start];
  let n = start;
  // A network of chains always ends; the cap guards a loop.
  for (let i = 0; i < net.next.length && net.next[n]!.length > 0; i++) {
    n = net.next[n]![0]!;
    r.push(n);
  }
  return r;
}

/** Calls `fn` once per road, from its start point to its end point. */
export function forEachRoad(
  net: PathNetwork,
  fn: (ax: number, az: number, bx: number, bz: number) => void,
): void {
  for (let a = 0; a < net.next.length; a++)
    for (const b of net.next[a]!) fn(net.x[a]!, net.z[a]!, net.x[b]!, net.z[b]!);
}
