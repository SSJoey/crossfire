/**
 * Enemy roads (stage 3j, NOTES.md 2026-11-30, "Citadel fixes planned" and "For the 3j session"),
 * stored as a network: points, and the roads between them toward the citadel. 3j's roads are
 * chains (one road out of each point). Stage 3k (NOTES.md 2026-11-30, "Stage 3k planning") adds
 * The Coil's junctions and two-way roads: each point carries `d`, its road distance to the
 * citadel; a link is a run of roads between junctions, and taking one is outward when the
 * junction at its end is no nearer the citadel. A point with no road out is a road's end at the
 * citadel's surface: it is drawn, but an enemy never heads for it (it walks straight in from the
 * last bend, as before 3j). Built once per layout; the per-tick helpers allocate nothing.
 */
import type { Pos } from './movement';
import { cliffBetween } from './plateau';

/**
 * Stage 3k: a road's drawing class: a plain road, the dark shade, the light shade, or a
 * connector. Stage 3l: on The Coil, lane 34 is dark, lane 24 light, the radials through the gaps
 * connectors (3k: the two spirals and the roads between them).
 */
export const ROAD_PLAIN = 0;
export const ROAD_DARK = 1;
export const ROAD_LIGHT = 2;
export const ROAD_CONNECTOR = 3;

export interface PathNetwork {
  /** Each point's position. */
  readonly x: Float64Array;
  readonly z: Float64Array;
  /** Each point's roads out (the points they lead to); empty at a road's end. */
  readonly next: readonly (readonly number[])[];
  /** Stage 3k: each point's roads out as road indices (parallel to `next`). */
  readonly roadsOut: readonly (readonly number[])[];
  /** Where each side's road starts: Open field side i, or gate i (Three gates, The Coil). */
  readonly entries: readonly number[];
  /** Stage 3k: each road's start and end points. */
  readonly from: Int32Array;
  readonly to: Int32Array;
  /** Stage 3k: each road's drawing class (`ROAD_*`). */
  readonly cls: Uint8Array;
  /** Stage 3k: each point's road distance to the nearest road's end (m; Infinity if none). */
  readonly d: Float64Array;
  /** Stage 3k: 1 at a junction (some arrival there has two or more roads on: a real choice). */
  readonly junction: Uint8Array;
  /** Stage 3k: each road's link (shared with its reverse), for the traffic counts. */
  readonly link: Int32Array;
  readonly linkCount: number;
  /**
   * Stage 3k: 1 when the walk along a road (through every point with one road on) to the next
   * choice, or a road's end, brings the citadel nearer by less than half its length (`inwardFrac`):
   * the loopback, allowed once per enemy.
   */
  readonly linkOut: Uint8Array;
}

/** A road: from, to, and its drawing class (plain if left out). */
export type RoadSpec = readonly [number, number] | readonly [number, number, number];

/**
 * A network from its points, its roads (from, to[, class]) and its entry points. A road is
 * inward when the walk along it (to the next choice) brings the citadel nearer by at least
 * `inwardFrac` of the walk's length; otherwise it is outward (the loopback).
 */
export function buildNetwork(
  points: readonly Pos[],
  roads: readonly RoadSpec[],
  entries: readonly number[],
  inwardFrac = 0.5,
): PathNetwork {
  const n = points.length;
  const nr = roads.length;
  const x = new Float64Array(n);
  const z = new Float64Array(n);
  points.forEach((p, i) => {
    x[i] = p.x;
    z[i] = p.z;
  });
  const from = new Int32Array(nr);
  const to = new Int32Array(nr);
  const cls = new Uint8Array(nr);
  const next: number[][] = Array.from({ length: n }, () => []);
  const roadsOut: number[][] = Array.from({ length: n }, () => []);
  const prevOf: number[][] = Array.from({ length: n }, () => []);
  roads.forEach((r, i) => {
    from[i] = r[0];
    to[i] = r[1];
    cls[i] = r[2] ?? ROAD_PLAIN;
    next[r[0]]!.push(r[1]);
    roadsOut[r[0]]!.push(i);
    prevOf[r[1]]!.push(i);
  });
  const len = (r: number) => Math.hypot(x[to[r]!]! - x[from[r]!]!, z[to[r]!]! - z[from[r]!]!);

  // d: Dijkstra from every road's end over the reversed roads (small networks: a plain scan).
  const d = new Float64Array(n).fill(Infinity);
  const done = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (next[i]!.length === 0 && prevOf[i]!.length > 0) d[i] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && d[i]! < Infinity && (u < 0 || d[i]! < d[u]!)) u = i;
    if (u < 0) break;
    done[u] = 1;
    for (const r of prevOf[u]!) {
      const a = from[r]!;
      const v = d[u]! + len(r);
      if (v < d[a]!) d[a] = v;
    }
  }

  // Neighbours (either way), junctions, and links (runs of roads through two-neighbour points).
  const nbrs: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  for (let r = 0; r < nr; r++) {
    nbrs[from[r]!]!.add(to[r]!);
    nbrs[to[r]!]!.add(from[r]!);
  }
  const entrySet = new Set(entries);
  // The roads on from `q` when arriving from `p` (−1: none), the road back excluded.
  const onward = (p: number, q: number) => roadsOut[q]!.filter((r) => to[r] !== p);
  // A junction: some arrival there has two or more roads on (a real choice).
  const junction = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const arrivals = prevOf[i]!.map((r) => from[r]!);
    if (entrySet.has(i)) arrivals.push(-1);
    if (arrivals.some((p) => onward(p, i).length >= 2)) junction[i] = 1;
  }
  // Links, for the traffic counts: a road and its reverse, and the roads either side of a point
  // with exactly two neighbours (union-find over roads).
  const through = (i: number) => nbrs[i]!.size === 2 && !entrySet.has(i);
  const parent = Int32Array.from({ length: nr }, (_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]!]!;
    return a;
  };
  const join = (a: number, b: number) => {
    parent[find(a)] = find(b);
  };
  const roadAt = new Map<string, number>();
  for (let r = 0; r < nr; r++) roadAt.set(`${from[r]},${to[r]}`, r);
  for (let r = 0; r < nr; r++) {
    const back = roadAt.get(`${to[r]},${from[r]}`);
    if (back !== undefined) join(r, back);
    if (through(to[r]!)) for (const q of roadsOut[to[r]!]!) if (to[q] !== from[r]) join(r, q);
  }
  const link = new Int32Array(nr);
  const ids = new Map<number, number>();
  for (let r = 0; r < nr; r++) {
    const root = find(r);
    if (!ids.has(root)) ids.set(root, ids.size);
    link[r] = ids.get(root)!;
  }
  // Outward: the walk along a road, through every forced point (one road on), to the next choice
  // or a road's end, brings the citadel nearer by less than `inwardFrac` of its length. (A walk
  // the long way round The Coil's loop gains a few centimetres over 138 m: outward.)
  const linkOut = new Uint8Array(nr);
  for (let r = 0; r < nr; r++) {
    let p = from[r]!;
    let q = to[r]!;
    let walked = len(r);
    for (let k = 0; k < nr; k++) {
      const on = onward(p, q);
      if (on.length !== 1) break;
      p = q;
      q = to[on[0]!]!;
      walked += len(on[0]!);
    }
    if (d[from[r]!]! - d[q]! < inwardFrac * walked - 1e-9) linkOut[r] = 1;
  }
  return {
    x,
    z,
    next: Object.freeze(next.map((l) => Object.freeze(l))),
    roadsOut: Object.freeze(roadsOut.map((l) => Object.freeze(l))),
    entries: Object.freeze([...entries]),
    from,
    to,
    cls,
    d,
    junction,
    link,
    linkCount: ids.size,
    linkOut,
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
export function isEnd(net: PathNetwork, node: number): boolean {
  return net.next[node]!.length === 0;
}

/**
 * The point to head for after `node`: one of its roads out (`rnd` picks only when there are
 * several, so a chain never draws a random number), or −1 when that point is a road's end, or
 * when `node` has no road out. (3j's chooser; the World uses `chooseRoad` since 3k.)
 */
export function nextNode(net: PathNetwork, node: number, rnd: () => number): number {
  const out = net.next[node];
  if (!out || out.length === 0) return -1;
  const n = out.length === 1 ? out[0]! : out[Math.min(out.length - 1, Math.floor(rnd() * out.length))]!;
  return isEnd(net, n) ? -1 : n;
}

/**
 * Stage 3k: how many roads on from `node` when arriving from `prev` (−1: none), the road back
 * excluded (or all of them, when only the road back is left). Two or more is a real choice.
 */
export function choiceCount(net: PathNetwork, prev: number, node: number): number {
  const out = net.roadsOut[node];
  if (!out) return 0;
  let n = 0;
  for (let i = 0; i < out.length; i++) if (net.to[out[i]!] !== prev) n++;
  return n > 0 ? n : out.length;
}

/**
 * Stage 3k: the road to take out of `node`, arriving from `prev` (−1: none), or −1 with no road
 * out. Never straight back to `prev`, unless nothing else is left. A single road on is forced:
 * it draws no random number and ignores the loopback. At a real choice, with the loopback used,
 * outward links are left out (unless every road on is outward), and the rest are weighed
 * 1 / (1 + k × the enemies on each link (`traffic`; null: none)).
 */
export function chooseRoad(
  net: PathNetwork,
  prev: number,
  node: number,
  loopbackUsed: boolean,
  traffic: Int32Array | null,
  k: number,
  rnd: () => number,
): number {
  const out = net.roadsOut[node];
  if (!out || out.length === 0) return -1;
  if (out.length === 1) return out[0]!;
  const n = choiceCount(net, prev, node);
  const back = n < out.length ? prev : -2;
  if (n === 1) {
    for (let i = 0; i < out.length; i++) if (net.to[out[i]!] !== back) return out[i]!;
  }
  // With the loopback used, inward roads only, if there are any.
  let strict = false;
  if (loopbackUsed)
    for (let i = 0; i < out.length; i++) {
      const r = out[i]!;
      if (net.to[r] !== back && !net.linkOut[r]) strict = true;
    }
  let total = 0;
  let last = -1;
  for (let i = 0; i < out.length; i++) {
    const r = out[i]!;
    if (net.to[r] === back || (strict && net.linkOut[r])) continue;
    total += traffic ? 1 / (1 + k * traffic[net.link[r]!]!) : 1;
    last = r;
  }
  let u = rnd() * total;
  for (let i = 0; i < out.length; i++) {
    const r = out[i]!;
    if (net.to[r] === back || (strict && net.linkOut[r])) continue;
    u -= traffic ? 1 / (1 + k * traffic[net.link[r]!]!) : 1;
    if (u < 0) return r;
  }
  return last;
}

/**
 * Stage 3l (found in the Three gates Citadel sim: a 30-minute gate jam): true when a unit at
 * (x, z), heading for `node` from `prev`, is already on the stretch after it: nearer that stretch
 * than its own and past the point along it. A brute pushed past a bend without coming within
 * `advanceDist` of it turned back into the crowd behind it, for good. Only where the way on is
 * forced (one road on, or a road's end); a real choice is made at the point itself.
 */
export function pastNode(net: PathNetwork, prev: number, node: number, x: number, z: number): boolean {
  if (prev < 0 || node < 0 || choiceCount(net, prev, node) !== 1) return false;
  const out = net.roadsOut[node]!;
  let nx = -1;
  for (let i = 0; i < out.length; i++)
    if (net.to[out[i]!] !== prev || out.length === 1) nx = net.to[out[i]!]!;
  if (nx < 0) return false;
  const ax = net.x[node]!;
  const az = net.z[node]!;
  const dx = net.x[nx]! - ax;
  const dz = net.z[nx]! - az;
  // Past the point along the next stretch, and nearer it than the stretch it came along.
  if ((x - ax) * dx + (z - az) * dz <= 0) return false;
  return (
    segDist2(ax, az, net.x[nx]!, net.z[nx]!, x, z) < segDist2(net.x[prev]!, net.z[prev]!, ax, az, x, z) - 1e-9
  );
}

/** The squared distance from (px, pz) to the segment (ax, az)–(bx, bz). */
function segDist2(ax: number, az: number, bx: number, bz: number, px: number, pz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  const ex = ax + dx * u - px;
  const ez = az + dz * u - pz;
  return ex * ex + ez * ez;
}

/**
 * Rejoining (stage 3j, JCCJ answer 5; stage 3k: inward roads only): the nearest road on the whole
 * network that leads nearer the citadel, as a road index; −1 when the network has none. Stage
 * 3l: with `rows` (The Coil's row radii), only a road that starts in the same band as (x, z), so
 * an enemy never heads for a road across a rock row.
 */
export function nearestRoad(
  net: PathNetwork,
  x: number,
  z: number,
  rows: readonly number[] = [],
  cliffs = false,
): number {
  let best = -1;
  let bd = Infinity;
  const band = rows.length > 0 ? bandOf(Math.sqrt(x * x + z * z), rows) : 0;
  for (let r = 0; r < net.from.length; r++) {
    const a = net.from[r]!;
    const b = net.to[r]!;
    if (!(net.d[b]! < net.d[a]!)) continue;
    if (rows.length > 0 && bandOf(Math.hypot(net.x[a]!, net.z[a]!), rows) !== band) continue;
    // Stage 6a: never a road across a cliff.
    if (cliffs && cliffBetween(x, z, net.x[b]!, net.z[b]!)) continue;
    const ax = net.x[a]!;
    const az = net.z[a]!;
    const dx = net.x[b]! - ax;
    const dz = net.z[b]! - az;
    const l2 = dx * dx + dz * dz;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const px = ax + dx * u - x;
    const pz = az + dz * u - z;
    const dd = px * px + pz * pz;
    if (dd < bd) {
      bd = dd;
      best = r;
    }
  }
  return best;
}

/** Stage 3l: a radius's band among row radii: how many of them lie inside it. */
export function bandOf(r: number, rows: readonly number[]): number {
  let n = 0;
  for (let i = 0; i < rows.length; i++) if (r > rows[i]!) n++;
  return n;
}

/**
 * Rejoining as 3j had it: the point the nearest road leads to (the one to head for), or −1 when
 * that is a road's end (walk straight in) or the network has no roads.
 */
export function nearestOnNetwork(net: PathNetwork, x: number, z: number): number {
  const r = nearestRoad(net, x, z);
  return r < 0 || isEnd(net, net.to[r]!) ? -1 : net.to[r]!;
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
