/**
 * Stage 6a (NOTES.md 2026-12-08, "Plateau planning"): the Plateau's raised ground and one-way
 * cliffs. The physics stays flat. A body is "up" when it stands on the raised region (the disc, or
 * a ramp: a leg along the cliff foot, then one turn and a radial leg in); nothing below can enter
 * it except at a ramp's foot, so up or down is read from the position alone, with no state to
 * sync. The cliff is a chain of circles (kind 'cliff') just inside the region's outline: bodies
 * below are pushed out of them like any solid, bodies above and shots ignore them. Everything is
 * built once per tuning object; the per-tick helpers allocate nothing.
 */
import { TUNING, type Tuning } from '../tuning';
import type { Pos } from './movement';
import { segmentBlocked, type Solid } from './obstacles';

const RAD = Math.PI / 180;
const EPS = 1e-6;
/** How finely `cliffBetween` samples a line (m). */
const SAMPLE = 0.25;

/** One straight leg: from (x, z) along the unit (dx, dz) for `len` m. */
interface Leg {
  x: number;
  z: number;
  dx: number;
  dz: number;
  len: number;
}

export interface Ramp {
  /** The leg along the cliff foot, from the foot to the turn. */
  readonly along: Leg;
  /** The leg from the turn in to the top. */
  readonly climb: Leg;
  /** Road points: before the mouth (below), just inside it, the turn, the top. */
  readonly approach: Pos;
  readonly mouth: Pos;
  readonly turn: Pos;
  readonly top: Pos;
}

interface Geom {
  readonly ramps: readonly Ramp[];
  readonly cliffs: readonly Solid[];
  /** Nothing is raised beyond this from the centre (m). */
  readonly outer: number;
  /** `rampRoute`'s points and the walking distance between each pair (Infinity: no way). */
  readonly nodes: readonly Pos[];
  readonly dist: Float64Array;
}

const cache = new WeakMap<Tuning, Geom>();

function geom(t: Tuning): Geom {
  let g = cache.get(t);
  if (!g) {
    g = build(t);
    cache.set(t, g);
  }
  return g;
}

/** The ramps' road points (for the map's roads and the drawing). */
export function plateauRamps(t: Tuning = TUNING): readonly Ramp[] {
  return geom(t).ramps;
}

/** The cliff's circles. */
export function cliffSolids(t: Tuning = TUNING): readonly Solid[] {
  return geom(t).cliffs;
}

function pol(r: number, rad: number): Pos {
  return { x: Math.cos(rad) * r, z: Math.sin(rad) * r };
}

function leg(a: Pos, b: Pos): Leg {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: a.x, z: a.z, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, len };
}

function onLeg(l: Leg, x: number, z: number, half: number): boolean {
  const u = (x - l.x) * l.dx + (z - l.z) * l.dz;
  if (u < -EPS || u > l.len + EPS) return false;
  return Math.abs((z - l.z) * l.dx - (x - l.x) * l.dz) <= half + EPS;
}

function raised(ramps: readonly Ramp[], x: number, z: number, t: Tuning): boolean {
  const P = t.maps.plateau;
  const R = P.radius + EPS;
  if (x * x + z * z <= R * R) return true;
  const half = P.rampWidth / 2;
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i]!;
    if (onLeg(r.along, x, z, half) || onLeg(r.climb, x, z, half)) return true;
    if ((x - r.turn.x) ** 2 + (z - r.turn.z) ** 2 <= (half + EPS) ** 2) return true;
  }
  return false;
}

/** True on the raised ground (the plateau or a ramp). */
export function isUp(x: number, z: number, t: Tuning = TUNING): boolean {
  const g = geom(t);
  if (x * x + z * z > g.outer * g.outer) return false;
  return raised(g.ramps, x, z, t);
}

function footAt(ramps: readonly Ramp[], x: number, z: number, t: Tuning): boolean {
  const P = t.maps.plateau;
  for (let i = 0; i < ramps.length; i++) {
    const l = ramps[i]!.along;
    const u = (x - l.x) * l.dx + (z - l.z) * l.dz;
    if (u < -P.footApproach || u > P.footOpen) continue;
    if (Math.abs((z - l.z) * l.dx - (x - l.x) * l.dz) <= P.rampWidth / 2 + EPS) return true;
  }
  return false;
}

/** True at a ramp's foot, where a body may step up or down (no cliff there). */
export function atFoot(x: number, z: number, t: Tuning = TUNING): boolean {
  return footAt(geom(t).ramps, x, z, t);
}

/**
 * True when a cliff lies on the straight line between two points: somewhere along it the ground
 * changes level away from a ramp's foot. Melee, revives, pick-ups and bodies don't reach across.
 */
export function cliffBetween(x0: number, z0: number, x1: number, z1: number, t: Tuning = TUNING): boolean {
  const g = geom(t);
  const R = t.maps.plateau.radius;
  const d0 = x0 * x0 + z0 * z0;
  const d1 = x1 * x1 + z1 * z1;
  // Both on the disc (it is convex): no cliff.
  if (d0 <= R * R && d1 <= R * R) return false;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.ceil(len / SAMPLE));
  let was = raised(g.ramps, x0, z0, t);
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const z = z0 + ((z1 - z0) * i) / n;
    const now = raised(g.ramps, x, z, t);
    if (now !== was && !footAt(g.ramps, x, z, t)) return true;
    was = now;
  }
  return false;
}

/** Moves a point that stepped off the raised ground back to the nearest spot on it. */
export function keepUp(p: Pos, t: Tuning = TUNING): void {
  if (isUp(p.x, p.z, t)) return;
  const g = geom(t);
  const P = t.maps.plateau;
  const half = P.rampWidth / 2 - EPS;
  const d = Math.hypot(p.x, p.z);
  const k = d > EPS ? (P.radius - EPS) / d : 0;
  let bx = p.x * k;
  let bz = p.z * k;
  let best = (bx - p.x) ** 2 + (bz - p.z) ** 2;
  const consider = (x: number, z: number): void => {
    const q = (x - p.x) ** 2 + (z - p.z) ** 2;
    if (q < best) {
      best = q;
      bx = x;
      bz = z;
    }
  };
  for (const r of g.ramps) {
    for (const l of [r.along, r.climb]) {
      const u = Math.max(0, Math.min(l.len, (p.x - l.x) * l.dx + (p.z - l.z) * l.dz));
      const v = Math.max(-half, Math.min(half, (p.z - l.z) * l.dx - (p.x - l.x) * l.dz));
      consider(l.x + l.dx * u - l.dz * v, l.z + l.dz * u + l.dx * v);
    }
    const tx = p.x - r.turn.x;
    const tz = p.z - r.turn.z;
    const td = Math.hypot(tx, tz);
    if (td > EPS) consider(r.turn.x + (tx / td) * half, r.turn.z + (tz / td) * half);
  }
  p.x = bx;
  p.z = bz;
}

/** What a step did: nothing special, it was stopped at the edge, or the body went down it. */
export const CLIFF_STEP = { same: 0, held: 1, fell: 2 } as const;
export type CliffStep = (typeof CLIFF_STEP)[keyof typeof CLIFF_STEP];

/**
 * The one-way rule for a body that moved from (x0, z0) to `p`. Away from a ramp's foot: nothing
 * climbs (`p` goes back), and a body above leaves the edge only when `mayDrop` (a hero's own
 * move, or a push); otherwise it is kept up.
 */
export function cliffStep(p: Pos, x0: number, z0: number, mayDrop: boolean, t: Tuning = TUNING): CliffStep {
  const was = isUp(x0, z0, t);
  if (isUp(p.x, p.z, t) === was || atFoot(p.x, p.z, t)) return CLIFF_STEP.same;
  if (!was) {
    p.x = x0;
    p.z = z0;
    return CLIFF_STEP.held;
  }
  if (mayDrop) return CLIFF_STEP.fell;
  keepUp(p, t);
  return CLIFF_STEP.held;
}

const upLists = new WeakMap<readonly Solid[], readonly Solid[]>();

/** A list without its cliff circles (the list itself when it has none). Built once per list. */
export function upList(list: readonly Solid[]): readonly Solid[] {
  let u = upLists.get(list);
  if (!u) {
    const f = list.filter((o) => o.kind !== 'cliff');
    u = f.length === list.length ? list : Object.freeze(f);
    upLists.set(list, u);
  }
  return u;
}

/** True when the list belongs to a map with cliffs. */
export function hasCliffs(list: readonly Solid[]): boolean {
  return upList(list) !== list;
}

/** The solids a body at (x, z) is stopped by: above, the cliffs don't count. */
export function levelList(
  list: readonly Solid[],
  x: number,
  z: number,
  t: Tuning = TUNING,
): readonly Solid[] {
  const u = upList(list);
  return u !== list && isUp(x, z, t) ? u : list;
}

/**
 * Can a body of `radius` walk straight there? No cliff on the line; and going up from below, its
 * width must clear the cliff's ends beside a foot (a width over `FIT` still squeezes in).
 */
function open(x: number, z: number, tx: number, tz: number, radius: number, t: Tuning): boolean {
  if (cliffBetween(x, z, tx, tz, t)) return false;
  if (radius <= 0 || isUp(x, z, t) || !isUp(tx, tz, t)) return true;
  return segmentBlocked(x, z, tx, tz, Math.min(radius, FIT), geom(t).cliffs) < 0;
}

const FIT = 0.6;

/** A node this near is passed already (m): head for the one after it. */
const ARRIVED = 0.7;
const scratch = { goal: new Float64Array(0), cost: new Float64Array(0) };

/**
 * Where to head from (x, z) for (tx, tz) when a cliff is between them: the best of a few fixed
 * points (round each ramp, its mouth, turn and top) that can be walked to in a straight line.
 * Writes it into `out` and returns true; false when the way is straight.
 */
export function rampRoute(
  x: number,
  z: number,
  tx: number,
  tz: number,
  out: Pos,
  t: Tuning = TUNING,
  radius = 0,
): boolean {
  if (open(x, z, tx, tz, radius, t)) return false;
  const g = geom(t);
  const n = g.nodes.length;
  if (scratch.goal.length < n) {
    scratch.goal = new Float64Array(n);
    scratch.cost = new Float64Array(n);
  }
  const { goal, cost } = scratch;
  goal.fill(Infinity);
  // Each node's walk to the target, through the nodes the target can be seen from.
  for (let j = 0; j < n; j++) {
    const q = g.nodes[j]!;
    const last = Math.hypot(tx - q.x, tz - q.z);
    if (cliffBetween(q.x, q.z, tx, tz, t)) continue;
    for (let i = 0; i < n; i++) {
      const v = g.dist[i * n + j]! + last;
      if (v < goal[i]!) goal[i] = v;
    }
  }
  for (let i = 0; i < n; i++) {
    const q = g.nodes[i]!;
    const d = Math.hypot(q.x - x, q.z - z);
    cost[i] = d < ARRIVED ? Infinity : d + goal[i]!;
  }
  // Cheapest first; the first one in plain sight wins.
  for (;;) {
    let best = -1;
    for (let i = 0; i < n; i++) if (cost[i]! < Infinity && (best < 0 || cost[i]! < cost[best]!)) best = i;
    if (best < 0) return false;
    const q = g.nodes[best]!;
    if (open(x, z, q.x, q.z, radius, t)) {
      out.x = q.x;
      out.z = q.z;
      return true;
    }
    cost[best] = Infinity;
  }
}

function build(t: Tuning): Geom {
  const P = t.maps.plateau;
  const half = P.rampWidth / 2;
  const ramps: Ramp[] = P.rampAnglesDeg.map((deg) => {
    const a = deg * RAD;
    const foot = pol(P.legR, a - P.footSpanDeg * RAD);
    const turn = pol(P.legR, a);
    const top = pol(P.topR, a);
    const along = leg(foot, turn);
    return {
      along,
      climb: leg(turn, top),
      approach: { x: foot.x - along.dx * P.footApproach, z: foot.z - along.dz * P.footApproach },
      mouth: { x: foot.x + along.dx * (P.footOpen / 2), z: foot.z + along.dz * (P.footOpen / 2) },
      turn,
      top,
    };
  });
  const outer = P.legR + half;

  // The cliff: points along every edge of every shape, kept where they are on the region's
  // outline; each gets a circle just inside it.
  const cliffs: Solid[] = [];
  const cr = P.cliffCircleR;
  const edge = (x: number, z: number, nx: number, nz: number): void => {
    // Not an outline point if the ground just outward is raised too.
    if (raised(ramps, x + nx * 0.05, z + nz * 0.05, t)) return;
    const cx = x - nx * cr;
    const cz = z - nz * cr;
    cliffs.push({ x: cx, z: cz, r: cr, kind: 'cliff' });
  };
  const around = (cx: number, cz: number, r: number): void => {
    const n = Math.ceil((2 * Math.PI * r) / P.cliffSpacing);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      const x = cx + nx * r;
      const z = cz + nz * r;
      // The foot stays open.
      if (!footAt(ramps, x, z, t)) edge(x, z, nx, nz);
    }
  };
  around(0, 0, P.radius);
  for (const r of ramps) {
    around(r.turn.x, r.turn.z, half);
    for (const l of [r.along, r.climb]) {
      const n = Math.ceil(l.len / P.cliffSpacing);
      for (let i = 0; i <= n; i++) {
        const u = (l.len * i) / n;
        if (l === r.along && u < P.footOpen) continue;
        for (const s of [-1, 1]) {
          const nx = -l.dz * s;
          const nz = l.dx * s;
          edge(l.x + l.dx * u + nx * half, l.z + l.dz * u + nz * half, nx, nz);
        }
      }
    }
  }

  // `rampRoute`'s points: each ramp's own, the ground behind and outside it, and a ring round all.
  const nodes: Pos[] = [];
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i]!;
    const a = P.rampAnglesDeg[i]! * RAD;
    const span = P.footSpanDeg * RAD;
    nodes.push(r.approach, r.mouth, r.turn, r.top);
    // The pocket between the leg and the cliff.
    nodes.push(pol(P.radius + 1, a - span / 2));
  }
  for (let deg = 0; deg < 360; deg += P.routeRingStepDeg) nodes.push(pol(P.routeRingR, deg * RAD));
  const n = nodes.length;
  const dist = new Float64Array(n * n).fill(Infinity);
  for (let i = 0; i < n; i++) {
    dist[i * n + i] = 0;
    for (let j = 0; j < n; j++) {
      const a = nodes[i]!;
      const b = nodes[j]!;
      if (i !== j && !sampledCliff(ramps, a, b, t)) dist[i * n + j] = Math.hypot(b.x - a.x, b.z - a.z);
    }
  }
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = dist[i * n + k]! + dist[k * n + j]!;
        if (v < dist[i * n + j]!) dist[i * n + j] = v;
      }
  return { ramps, cliffs: Object.freeze(cliffs), outer, nodes, dist };
}

/** `cliffBetween` while the geometry is still being built. */
function sampledCliff(ramps: readonly Ramp[], a: Pos, b: Pos, t: Tuning): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / SAMPLE));
  let was = raised(ramps, a.x, a.z, t);
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n;
    const z = a.z + ((b.z - a.z) * i) / n;
    const now = raised(ramps, x, z, t);
    if (now !== was && !footAt(ramps, x, z, t)) return true;
    was = now;
  }
  return false;
}
