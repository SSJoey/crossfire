/**
 * Map v2 (stage 2b): solid round obstacles on the XZ plane. Units are circles, shots are points.
 * Pure and allocation-free: the server runs these for every hero, enemy and shot each tick.
 */
import type { Pos } from './movement';

/**
 * Any solid circle the physics blocks on: an arena obstacle, or (stage 3a) the citadel. The
 * helpers below take these, so the citadel joins a run's list without being an arena obstacle.
 */
export interface Solid {
  x: number;
  z: number;
  r: number;
  /** What it is (only for looks and tests; the physics ignores it). */
  kind?: string;
}

/** An arena obstacle: a solid circle with a look (`TUNING.arena.obstacles`). */
export interface Obstacle extends Solid {
  kind: 'column' | 'rock';
}

/** Deeper than this inside an obstacle counts as "starting inside" (above it is float noise). */
const INSIDE_EPS = 1e-6;

/**
 * Pushes a circle of `radius` at `p` out of every obstacle it overlaps, along the line from the
 * obstacle's centre, so a unit walking into one slides along it. A circle exactly on a centre
 * goes out toward the hold point. Returns whether it moved. Gaps between map obstacles are wider
 * than any unit, so one pass is enough there; a Rampart's pillars touch (stage H4b), so after
 * touching one the pass repeats until nothing moves.
 */
export function pushOutOfObstacles(p: Pos, radius: number, obstacles: readonly Solid[]): boolean {
  pillarTouched = false;
  const moved = pushPass(p, radius, obstacles);
  for (let k = 0; pillarTouched && k < PILLAR_PASSES; k++) {
    const x = p.x;
    const z = p.z;
    pushPass(p, radius, obstacles);
    if (Math.abs(p.x - x) + Math.abs(p.z - z) < 1e-6) break;
  }
  return moved;
}

const PILLAR_PASSES = 12;
let pillarTouched = false;

/** One pass over the obstacles. */
function pushPass(p: Pos, radius: number, obstacles: readonly Solid[]): boolean {
  let moved = false;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i]!;
    const min = o.r + radius;
    let dx = p.x - o.x;
    let dz = p.z - o.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) continue;
    if (o.kind === 'pillar') pillarTouched = true;
    let d = Math.sqrt(d2);
    if (d < 1e-9) {
      dx = -o.x;
      dz = -o.z;
      d = Math.hypot(dx, dz);
      if (d < 1e-9) {
        dx = 1;
        dz = 0;
        d = 1;
      }
    }
    p.x = o.x + (dx / d) * min;
    p.z = o.z + (dz / d) * min;
    moved = true;
  }
  return moved;
}

/**
 * The first point where a circle of `pad` moving from (x0, z0) to (x1, z1) touches an obstacle,
 * as a fraction t of the way (0..1), or −1 if the path is clear. Grazing the edge is clear. A
 * start clearly inside an obstacle returns 0. A start resting on the edge that moves away is clear.
 */
export function segmentBlocked(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  pad: number,
  obstacles: readonly Solid[],
): number {
  let best = -1;
  for (let i = 0; i < obstacles.length; i++) {
    const t = hitT(obstacles[i]!, x0, z0, x1 - x0, z1 - z0, pad);
    if (t === 0) return 0;
    if (t > 0 && (best < 0 || t < best)) best = t;
  }
  return best;
}

/** `segmentBlocked` against one obstacle: the hit fraction in 0..1, or −1. */
function hitT(o: Solid, x0: number, z0: number, dx: number, dz: number, pad: number): number {
  const R = o.r + pad;
  const fx = x0 - o.x;
  const fz = z0 - o.z;
  const c = fx * fx + fz * fz - R * R;
  if (c < -INSIDE_EPS) return 0;
  const a = dx * dx + dz * dz;
  if (a < 1e-12) return -1;
  const b = fx * dx + fz * dz;
  // Audit 4, B1: a start on the edge (float noise either side) that heads in is blocked at once;
  // one that heads away stays clear.
  if (c <= INSIDE_EPS && b < 0) return 0;
  const disc = b * b - a * c;
  if (disc <= 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  return t < 0 || t > 1 ? -1 : t;
}

/**
 * Steering for units that walk in straight lines (enemies, bots): if an obstacle lies within
 * `lookAhead` m along the unit direction (dirX, dirZ), heads along the tangent of that obstacle
 * (grown by `radius`) on the side away from its centre. A dead-centre approach always takes the
 * same side, so a unit never flip-flops. Writes a unit vector into `out`. `skip` (stage 3a) is an
 * obstacle the unit is walking at on purpose (the citadel it attacks): it is never steered around.
 */
export function steerAround(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  radius: number,
  lookAhead: number,
  obstacles: readonly Solid[],
  out: Pos,
  skip?: Solid,
): void {
  out.x = dirX;
  out.z = dirZ;
  let o: Solid | null = null;
  let bestT = Infinity;
  for (let i = 0; i < obstacles.length; i++) {
    const q = obstacles[i]!;
    if (q === skip) continue;
    // The nearest obstacle ahead wins.
    const t = hitT(q, x, z, dirX * lookAhead, dirZ * lookAhead, radius);
    if (t >= 0 && t < bestT) {
      bestT = t;
      o = q;
    }
  }
  if (!o) return;
  const cx = o.x - x;
  const cz = o.z - z;
  const dist = Math.hypot(cx, cz);
  if (dist < 1e-9) return;
  const ux = cx / dist;
  const uz = cz / dist;
  const R = o.r + radius;
  const alpha = dist <= R ? Math.PI / 2 : Math.asin(R / dist);
  // Which side the centre is on: > 0 means the centre is on the −x-ish side of the heading.
  const cross = dirX * cz - dirZ * cx;
  const th = cross >= 0 ? -alpha : alpha;
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  out.x = ux * cs - uz * sn;
  out.z = ux * sn + uz * cs;
}

/**
 * Where segment A (ax, az)→(bx, bz) crosses segment C (cx, cz)→(dx, dz), as a fraction t of the
 * way along A (0..1, both ends included), or −1 if they don't cross. Parallel segments never
 * cross. Zephyr's Wind wall against an enemy bolt's step (stage 2c). Allocates nothing.
 */
export function segmentsCross(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): number {
  const rx = bx - ax;
  const rz = bz - az;
  const sx = dx - cx;
  const sz = dz - cz;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-12) return -1;
  const qx = cx - ax;
  const qz = cz - az;
  const t = (qx * sz - qz * sx) / den;
  const u = (qx * rz - qz * rx) / den;
  const eps = 1e-9;
  return t < -eps || t > 1 + eps || u < -eps || u > 1 + eps ? -1 : Math.min(1, Math.max(0, t));
}

/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k planning", JCCJ answer 3): a list of solids with its
 * wall circles and gate towers split off by the band of radii they cover. A unit whose reach
 * can't touch that band gets the same list without them (`solidsNear`), in the same order, so
 * every rule above gives the same answer for less work. Built once per list. Stage 3l: The Coil's
 * rock rows (kind 'barrier') are bands too; overlapping bands merge, so there is one band per wall
 * or row, and a unit gets the list without every band its reach can't touch.
 */
export interface BandedSolids {
  readonly all: readonly Solid[];
  /** `all` without any banded solid (the list itself when it has none). */
  readonly inner: readonly Solid[];
  /** Each band's nearest and farthest reach from the centre (m), nearest first. */
  readonly bands: readonly { readonly min: number; readonly max: number }[];
  /** Each solid's band (−1: not banded), parallel to `all`. */
  readonly bandOf: Int8Array;
  /** The lists by band mask, built when first asked for (mask 0 is `inner`, all bands `all`). */
  readonly lists: (readonly Solid[] | undefined)[];
}

const bands = new WeakMap<readonly Solid[], BandedSolids>();

const BANDED = new Set(['wall', 'tower', 'barrier', 'cliff']);

export function bandSolids(all: readonly Solid[]): BandedSolids {
  let b = bands.get(all);
  if (b) return b;
  // Each banded solid's interval of radii, merged where they overlap.
  const spans: { min: number; max: number }[] = [];
  for (const o of all) {
    if (!o.kind || !BANDED.has(o.kind)) continue;
    const d = Math.hypot(o.x, o.z);
    spans.push({ min: d - o.r, max: d + o.r });
  }
  spans.sort((p, q) => p.min - q.min);
  const merged: { min: number; max: number }[] = [];
  for (const s of spans) {
    const last = merged.at(-1);
    if (last && s.min <= last.max) last.max = Math.max(last.max, s.max);
    else merged.push({ ...s });
  }
  if (merged.length > 7) throw new Error(`bandSolids: ${merged.length} bands (at most 7)`);
  const bandOf = new Int8Array(all.length).fill(-1);
  const inner: Solid[] = [];
  all.forEach((o, i) => {
    if (o.kind && BANDED.has(o.kind)) {
      const d = Math.hypot(o.x, o.z);
      bandOf[i] = merged.findIndex((m) => d - o.r >= m.min - 1e-9 && d + o.r <= m.max + 1e-9);
    } else inner.push(o);
  });
  const lists: (readonly Solid[] | undefined)[] = new Array(1 << merged.length).fill(undefined);
  const innerList = inner.length === all.length ? all : Object.freeze(inner);
  lists[0] = innerList;
  lists[(1 << merged.length) - 1] = all;
  b = { all, inner: innerList, bands: Object.freeze(merged), bandOf, lists };
  bands.set(all, b);
  return b;
}

/**
 * The solids a unit at (x, z) can touch within `reach` m: the list without every band out of
 * reach, in the original order (the same object each time for the same bands).
 */
export function solidsNear(b: BandedSolids, x: number, z: number, reach: number): readonly Solid[] {
  if (b.inner === b.all) return b.all;
  const d = Math.sqrt(x * x + z * z);
  let mask = 0;
  for (let i = 0; i < b.bands.length; i++) {
    const s = b.bands[i]!;
    if (!(d + reach < s.min || d - reach > s.max)) mask |= 1 << i;
  }
  let l = b.lists[mask];
  if (!l) {
    const f: Solid[] = [];
    for (let i = 0; i < b.all.length; i++) {
      const k = b.bandOf[i]!;
      if (k < 0 || mask & (1 << k)) f.push(b.all[i]!);
    }
    l = Object.freeze(f);
    b.lists[mask] = l;
  }
  return l;
}

/** Cell size (m) and the largest reach (m) `solidsAround` answers from its grid. */
const CELL = 4;
const GRID_REACH = 6;

interface SolidGrid {
  minX: number;
  minZ: number;
  nx: number;
  nz: number;
  cells: (readonly Solid[])[];
}

const grids = new WeakMap<BandedSolids, SolidGrid>();
const NONE: readonly Solid[] = Object.freeze([]);

function buildGrid(all: readonly Solid[]): SolidGrid {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const o of all) {
    minX = Math.min(minX, o.x - o.r);
    minZ = Math.min(minZ, o.z - o.r);
    maxX = Math.max(maxX, o.x + o.r);
    maxZ = Math.max(maxZ, o.z + o.r);
  }
  if (all.length === 0) return { minX: 0, minZ: 0, nx: 0, nz: 0, cells: [] };
  minX -= GRID_REACH;
  minZ -= GRID_REACH;
  const nx = Math.ceil((maxX + GRID_REACH - minX) / CELL);
  const nz = Math.ceil((maxZ + GRID_REACH - minZ) / CELL);
  const cells: (readonly Solid[])[] = new Array<readonly Solid[]>(nx * nz);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x0 = minX + ix * CELL;
      const z0 = minZ + iz * CELL;
      const list: Solid[] = [];
      // In the original order: the rules' answers depend on it where solids overlap.
      for (const o of all) {
        const dx = Math.max(x0 - o.x, 0, o.x - (x0 + CELL));
        const dz = Math.max(z0 - o.z, 0, o.z - (z0 + CELL));
        const lim = o.r + GRID_REACH;
        if (dx * dx + dz * dz <= lim * lim) list.push(o);
      }
      cells[iz * nx + ix] = list.length === 0 ? NONE : Object.freeze(list);
    }
  }
  return { minX, minZ, nx, nz, cells };
}

/**
 * Tick budget stage (NOTES.md 2026-12-07): the solids a unit at (x, z) can touch within `reach`
 * m (up to 6), from a grid of 4 m cells: a subset of `solidsNear`'s list in the same order, so
 * pushing out and steering give the same answers on a far shorter list. A longer reach falls
 * back to `solidsNear`. The grid is built on first use, once per list.
 */
export function solidsAround(b: BandedSolids, x: number, z: number, reach: number): readonly Solid[] {
  if (!(reach <= GRID_REACH)) return solidsNear(b, x, z, reach);
  let g = grids.get(b);
  if (!g) {
    g = buildGrid(b.all);
    grids.set(b, g);
  }
  const ix = Math.floor((x - g.minX) / CELL);
  const iz = Math.floor((z - g.minZ) / CELL);
  if (ix < 0 || iz < 0 || ix >= g.nx || iz >= g.nz) return NONE;
  return g.cells[iz * g.nx + ix]!;
}
