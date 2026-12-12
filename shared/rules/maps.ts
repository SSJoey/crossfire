/**
 * Maps (stage 3c, NOTES.md 2026-11-21, "Stage 3c planning"): each map's solids, its wall and gates,
 * and the pure rules the server, the bots and the client share. Map 1, Open field, is today's
 * arena exactly (`TUNING.arena.obstacles`, the same array). Map 2, Three gates, closes the field
 * with a wall of circles (a regular polygon of straight edges) and 3 gates. Layouts are built once
 * per tuning object; the per-tick helpers allocate nothing.
 */
import { TUNING, type Tuning } from '../tuning';
import type { MapId } from '../types';
import type { Pos } from './movement';
import type { Obstacle, Solid } from './obstacles';
import {
  bandOf,
  buildNetwork,
  chainNetwork,
  ROAD_CONNECTOR,
  ROAD_DARK,
  ROAD_LIGHT,
  ROAD_PLAIN,
  type PathNetwork,
  type RoadSpec,
} from './paths';
import { cliffSolids, plateauRamps } from './plateau';
import { spiralRoad, spiralWalls } from './spiral';

/** A gate: the edge normal (out), the tangent, and the two mouths enemies are routed through. */
export interface Gate {
  /** The edge normal's angle (radians). */
  angle: number;
  nx: number;
  nz: number;
  /** The edge's direction (the normal turned +90°). */
  tx: number;
  tz: number;
  /** `orbit` m outside the wall line, on the normal. */
  outX: number;
  outZ: number;
  /** `mouth` m inside the wall line, on the normal. */
  inX: number;
  inZ: number;
}

/** The wall's polygon: the apothem, the edge count, the first edge normal, the corner radius. */
export interface WallShape {
  apothem: number;
  sides: number;
  /** The first edge normal's angle (radians); the others follow every `step`. */
  offset: number;
  step: number;
  circumradius: number;
}

export interface MapLayout {
  id: MapId;
  /**
   * Stage 3j: the Citadel-mode layout (×`citadel.scale`, with roads). Normal mode is the layout
   * of before 3j, the same objects.
   */
  citadel: boolean;
  /**
   * The drain edge, the map clamp, the hold platform, the starts. Normal mode: `TUNING.ring`
   * itself on both maps; stage 3j, Citadel mode: a copy with the radius and map edge ×1.5.
   */
  ring: Tuning['ring'];
  /** Where enemies spawn (m from the centre): Open field the waves' radii, Three gates its own. */
  spawnMin: number;
  spawnMax: number;
  /** Stage 3j: Open field's road sides in Citadel mode (radians); empty otherwise. */
  sides: readonly number[];
  /** Stage 3j: the enemy roads in Citadel mode; null in normal mode. */
  network: PathNetwork | null;
  /** Every solid: on Open field the arena list itself; on Three gates the walls then the props. */
  obstacles: readonly Solid[];
  /** The wall's circles and the gate towers (kind 'wall' / 'tower'); empty on Open field. */
  walls: readonly Solid[];
  /** The columns and rocks drawn with their art. */
  props: readonly Obstacle[];
  /**
   * Stage 3l: The Coil's rock rows (kind 'barrier'), part of `obstacles`; empty elsewhere. They
   * block movement only: shots use `shotSolids`.
   */
  barriers: readonly Solid[];
  wall: WallShape | null;
  gates: readonly Gate[];
  /**
   * Stage 8: what stops enemies, when that is more than `obstacles` (The Spiral's sealed walls
   * join the list here and not in `obstacles`, so heroes and shots cross them). Absent elsewhere.
   */
  enemySolids?: readonly Solid[];
}

const RAD = Math.PI / 180;
const NONE: readonly Solid[] = Object.freeze([]);

interface Cached {
  field?: MapLayout;
  gates?: MapLayout;
  fieldC?: { src: readonly Obstacle[]; ring: Tuning['ring']; m: MapLayout };
  gatesC?: MapLayout;
  /** Stage 3k: The Coil (Citadel mode only, one layout). */
  coil?: MapLayout;
  /** Stage 6a: the Plateau (one layout with the citadel on or off). */
  plateau?: MapLayout;
  /** Stage 8: The Spiral (one layout with the citadel on or off). */
  spiral?: MapLayout;
}

const cache = new WeakMap<Tuning, Cached>();

/**
 * A map's layout, built once per tuning object (Open field again if its arena list changes).
 * Stage 3j: `citadel` gives the Citadel-mode layout (×`citadel.scale`, with its roads). Stage 3k:
 * The Coil is Citadel-only, so it gives the same layout whatever the flag.
 */
export function mapLayout(id: MapId = 'field', t: Tuning = TUNING, citadel = false): MapLayout {
  let c = cache.get(t);
  if (!c) {
    c = {};
    cache.set(t, c);
  }
  if (id === 'coil') return (c.coil ??= buildCoil(t));
  if (id === 'plateau') return (c.plateau ??= buildPlateau(t));
  if (id === 'spiral') return (c.spiral ??= buildSpiral(t));
  if (citadel) {
    if (id === 'gates') return (c.gatesC ??= withRoads(buildGates(t, t.citadel.scale), t));
    if (!c.fieldC || c.fieldC.src !== t.arena.obstacles || c.fieldC.ring !== t.ring)
      c.fieldC = { src: t.arena.obstacles, ring: t.ring, m: withRoads(buildField(t, t.citadel.scale), t) };
    return c.fieldC.m;
  }
  if (id === 'gates') return (c.gates ??= buildGates(t, 1));
  if (!c.field || c.field.obstacles !== t.arena.obstacles || c.field.ring !== t.ring)
    c.field = buildField(t, 1);
  return c.field;
}

/** A prop moved out from the centre by `s` (its size kept). */
function scaled(o: Obstacle, s: number): Obstacle {
  return { x: o.x * s, z: o.z * s, r: o.r, kind: o.kind };
}

/** The ring at `s`: the drain edge and the map edge scaled, the rest as it is. */
function ringAt(t: Tuning, s: number): Tuning['ring'] {
  return s === 1
    ? t.ring
    : Object.freeze({ ...t.ring, radius: t.ring.radius * s, mapRadius: t.ring.mapRadius * s });
}

function buildField(t: Tuning, s: number): MapLayout {
  const props = s === 1 ? t.arena.obstacles : Object.freeze(t.arena.obstacles.map((o) => scaled(o, s)));
  return {
    id: 'field',
    citadel: s !== 1,
    ring: ringAt(t, s),
    spawnMin: t.waves.spawnRadiusMin * s,
    spawnMax: t.waves.spawnRadiusMax * s,
    sides: s === 1 ? [] : Object.freeze(t.citadel.paths.sidesDeg.map((d) => d * RAD)),
    network: null,
    obstacles: props,
    walls: [],
    props,
    barriers: NONE,
    wall: null,
    gates: [],
  };
}

/**
 * Stage 3j: a Citadel layout's roads and road rocks. Open field: the template turned to each
 * side. Three gates: from each gate's inner mouth, the template's bends inside it. Each road ends
 * at the citadel's surface, in line with its last bend.
 */
function withRoads(m: MapLayout, t: Tuning): MapLayout {
  const P = t.citadel.paths;
  const hold = t.ring.holdRadius;
  const angles = m.gates.length > 0 ? m.gates.map((g) => g.angle) : m.sides;
  const polar = (a: number, p: { r: number; deg: number }): Pos => ({
    x: Math.cos(a + p.deg * RAD) * p.r,
    z: Math.sin(a + p.deg * RAD) * p.r,
  });
  const chains = angles.map((a, i) => {
    const g = m.gates[i];
    const mouth = g ? Math.hypot(g.inX, g.inZ) : Infinity;
    const pts: Pos[] = g ? [{ x: g.inX, z: g.inZ }] : [];
    for (const p of P.template) if (p.r < mouth) pts.push(polar(a, p));
    const last = P.template.at(-1)!;
    pts.push(polar(a, { r: hold, deg: last.deg }));
    return pts;
  });
  const rocks: Obstacle[] = [];
  for (const a of angles) for (const p of P.rocks) rocks.push({ ...polar(a, p), r: P.rockR, kind: 'rock' });
  const props = Object.freeze([...m.props, ...rocks]);
  return {
    ...m,
    props,
    obstacles: Object.freeze([...m.walls, ...props]),
    network: chainNetwork(chains),
  };
}

/** A wall of circles at `apothem` with `sides` edges, its gates and its shape (3c's rules). */
function buildWall(
  t: Tuning,
  apothem: number,
  sides: number,
  firstEdgeDeg: number,
  gateAngles: readonly number[],
): { shape: WallShape; gates: Gate[]; walls: Solid[] } {
  const g = t.maps.gates;
  const step = (2 * Math.PI) / sides;
  const offset = firstEdgeDeg * RAD;
  const half = apothem * Math.tan(step / 2);
  const shape: WallShape = {
    apothem,
    sides,
    offset,
    step,
    circumradius: apothem / Math.cos(step / 2),
  };
  const gates: Gate[] = gateAngles.map((deg) => {
    const a = deg * RAD;
    const nx = Math.cos(a);
    const nz = Math.sin(a);
    return {
      angle: a,
      nx,
      nz,
      tx: -nz,
      tz: nx,
      outX: nx * (apothem + g.orbit),
      outZ: nz * (apothem + g.orbit),
      inX: nx * (apothem - g.mouth),
      inZ: nz * (apothem - g.mouth),
    };
  });
  // The tower centres sit `gateWidth / 2 + towerR` either side of the gate, on the wall line.
  const towerOff = g.gateWidth / 2 + g.towerR;
  const walls: Solid[] = [];
  for (let k = 0; k < sides; k++) {
    const a = offset + k * step;
    const nx = Math.cos(a);
    const nz = Math.sin(a);
    const tx = -nz;
    const tz = nx;
    const cx = nx * apothem;
    const cz = nz * apothem;
    const gate = gates.find(
      (q) => Math.abs(Math.atan2(Math.sin(q.angle - a), Math.cos(q.angle - a))) < step / 4,
    );
    if (gate) {
      for (const s of [-1, 1])
        walls.push({ x: cx + tx * s * towerOff, z: cz + tz * s * towerOff, r: g.towerR, kind: 'tower' });
    }
    // Circles from one corner to the next (the corner itself belongs to this edge's start); on a
    // gate edge only the stretch beyond each tower.
    const n = Math.ceil((2 * half) / g.wallSpacing);
    for (let i = 0; i < n; i++) {
      const s = -half + (i * 2 * half) / n;
      if (gate && Math.abs(s) < towerOff + g.towerR * 0.5) continue;
      walls.push({ x: cx + tx * s, z: cz + tz * s, r: g.wallCircleR, kind: 'wall' });
    }
  }
  // A wall circle a tower already covers (a corner next to a gate) would only blur the gap.
  const towers = walls.filter((o) => o.kind === 'tower');
  for (let i = walls.length - 1; i >= 0; i--) {
    const o = walls[i]!;
    if (o.kind === 'wall' && towers.some((q) => Math.hypot(o.x - q.x, o.z - q.z) + o.r <= q.r + 0.3))
      walls.splice(i, 1);
  }
  return { shape, gates, walls };
}

function buildGates(t: Tuning, s: number): MapLayout {
  const g = t.maps.gates;
  const { shape, gates, walls } = buildWall(
    t,
    g.apothem * s,
    Math.round(g.sides * s),
    g.firstEdgeDeg,
    g.gateAngles,
  );
  const own = g.obstacles as readonly Obstacle[];
  const props = s === 1 ? own : Object.freeze(own.map((o) => scaled(o, s)));
  return {
    id: 'gates',
    citadel: s !== 1,
    ring: ringAt(t, s),
    spawnMin: g.spawnRadiusMin * s,
    spawnMax: g.spawnRadiusMax * s,
    sides: [],
    network: null,
    obstacles: Object.freeze([...walls, ...props]),
    walls: Object.freeze(walls),
    props,
    barriers: NONE,
    wall: shape,
    gates: Object.freeze(gates),
  };
}

/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k map design, The Coil" and "Stage 3k planning"): The
 * Coil, its wall and gates. Stage 3l (NOTES.md 2026-12-01, "Stage 3l planning"): three lanes
 * between rock rows, each row with a gap every 60°, offset 30° from the next row's.
 */
function buildCoil(t: Tuning): MapLayout {
  const K = t.maps.coil;
  const { shape, gates, walls } = buildWall(t, K.apothem, K.sides, K.firstEdgeDeg, K.gateAngles);
  const props = Object.freeze((K.obstacles as readonly Obstacle[]).map((o) => ({ ...o })));
  const barriers = Object.freeze(coilRows(t));
  return {
    id: 'coil',
    citadel: true,
    ring: Object.freeze({ ...t.ring, radius: K.ringRadius, mapRadius: K.mapRadius }),
    spawnMin: K.spawnRadiusMin,
    spawnMax: K.spawnRadiusMax,
    sides: [],
    network: coilNetwork(t, gates),
    obstacles: Object.freeze([...walls, ...barriers, ...props]),
    walls: Object.freeze(walls),
    props,
    barriers,
    wall: shape,
    gates: Object.freeze(gates),
  };
}

/**
 * Stage 6a: the Plateau. Its solids are the cliff's circles; each road starts out at its foot's
 * angle, enters the ramp at its mouth and climbs to the citadel.
 */
function buildPlateau(t: Tuning): MapLayout {
  const P = t.maps.plateau;
  const hold = t.ring.holdRadius;
  const chains = plateauRamps(t).map((r, i) => {
    const a = P.rampAnglesDeg[i]! * RAD;
    const f = a - P.footSpanDeg * RAD;
    return [
      { x: Math.cos(f) * P.spawnRadius, z: Math.sin(f) * P.spawnRadius },
      r.approach,
      r.mouth,
      r.turn,
      r.top,
      { x: Math.cos(a) * hold, z: Math.sin(a) * hold },
    ];
  });
  return {
    id: 'plateau',
    citadel: true,
    ring: Object.freeze({ ...t.ring, radius: P.ringRadius, mapRadius: P.mapRadius }),
    spawnMin: P.spawnRadius - 2,
    spawnMax: P.spawnRadius + 2,
    sides: Object.freeze(P.rampAnglesDeg.map((d) => d * RAD)),
    network: chainNetwork(chains),
    obstacles: cliffSolids(t),
    walls: [],
    props: Object.freeze([]),
    barriers: NONE,
    wall: null,
    gates: [],
  };
}

/** Stage 8: The Spiral, its one road and the enemy-only walls beside it. */
function buildSpiral(t: Tuning): MapLayout {
  const S = t.maps.spiral;
  const props: readonly Solid[] = Object.freeze([]);
  return {
    id: 'spiral',
    citadel: true,
    ring: Object.freeze({ ...t.ring, radius: S.ringRadius, mapRadius: S.mapRadius }),
    spawnMin: S.spawnRadius - 2,
    spawnMax: S.spawnRadius + 2,
    sides: Object.freeze([0]),
    network: chainNetwork([spiralRoad(t).map((p) => ({ x: p.x, z: p.z }))]),
    obstacles: props,
    enemySolids: Object.freeze([...props, ...spiralWalls(t)]),
    walls: [],
    props: Object.freeze([]),
    barriers: NONE,
    wall: null,
    gates: [],
  };
}

/** Stage 3l: a row's gap angles (degrees). */
function rowGaps(t: Tuning, row: number): number[] {
  const R = t.maps.coil.rows;
  const step = R.gapStepDeg[row]!;
  const n = Math.round(360 / step);
  return Array.from({ length: n }, (_, i) => R.gapStartDeg[row]! + i * step);
}

/**
 * Stage 3l: the rock rows. Between two gaps, the rocks nearest each gap sit `gapWidth / 2 +
 * circleR` from the gap's centre (a chord), and the rest fill the arc between them evenly, at
 * most `spacing` apart (touching or overlapping), so nothing slips through but at a gap.
 */
function coilRows(t: Tuning): Solid[] {
  const R = t.maps.coil.rows;
  const out: Solid[] = [];
  R.radii.forEach((radius, row) => {
    const half = Math.asin((R.gapWidth / 2 + R.circleR) / radius);
    const step = R.gapStepDeg[row]! * RAD;
    // The chord between neighbours is at most `spacing`.
    const maxStep = 2 * Math.asin(R.spacing / (2 * radius));
    for (const g of rowGaps(t, row)) {
      const a0 = g * RAD + half;
      const span = step - 2 * half;
      const n = Math.ceil(span / maxStep - 1e-9);
      for (let i = 0; i <= n; i++) {
        const a = a0 + (span * i) / n;
        out.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius, r: R.circleR, kind: 'barrier' });
      }
    }
  });
  return out;
}

/**
 * The Coil's roads (stage 3l). Entries: each gate's inner mouth (in gate order), with a spoke to
 * the outer lane's point at the gate's angle (round 2: the lane point itself when the mouth is on
 * it). Each lane is a two-way ring (a point every `laneStepDeg`;
 * lane 44 plain, lane 34 dark, lane 24 light). A one-way radial (class connector) runs through
 * each gap of each row, from its lane's point to the next lane's point at the same angle; row
 * 19's radials end at the citadel's surface.
 */
function coilNetwork(t: Tuning, gates: readonly Gate[]): PathNetwork {
  const K = t.maps.coil;
  const hold = t.ring.holdRadius;
  const pts: Pos[] = [];
  const roads: RoadSpec[] = [];
  const at = (r: number, deg: number): number => {
    pts.push({ x: Math.cos(deg * RAD) * r, z: Math.sin(deg * RAD) * r });
    return pts.length - 1;
  };
  const norm = (deg: number) => ((deg % 360) + 360) % 360;
  const n = Math.round(360 / K.laneStepDeg);
  const index = (deg: number): number => {
    const k = norm(deg) / K.laneStepDeg;
    if (Math.abs(k - Math.round(k)) > 1e-9)
      throw new Error(`The Coil: ${deg}° is not on a ${K.laneStepDeg}° grid`);
    return Math.round(k) % n;
  };
  const classes = [ROAD_PLAIN, ROAD_DARK, ROAD_LIGHT];
  const lanes = K.lanesR.map((r, li) => {
    const ring: number[] = [];
    for (let k = 0; k < n; k++) ring.push(at(r, k * K.laneStepDeg));
    for (let k = 0; k < n; k++) {
      const cls = classes[li] ?? ROAD_PLAIN;
      roads.push([ring[k]!, ring[(k + 1) % n]!, cls], [ring[(k + 1) % n]!, ring[k]!, cls]);
    }
    return ring;
  });
  // Each gate's entry: its inner mouth, with a spoke to the outer lane; round 2: when the mouth
  // falls on the outer lane, that lane point itself (no spoke).
  const entries = gates.map((g) => {
    const lp = lanes[0]![index(g.angle / RAD)]!;
    if (Math.hypot(pts[lp]!.x - g.inX, pts[lp]!.z - g.inZ) < 1e-6) return lp;
    pts.push({ x: g.inX, z: g.inZ });
    roads.push([pts.length - 1, lp]);
    return pts.length - 1;
  });
  K.rows.radii.forEach((_, row) => {
    for (const g of rowGaps(t, row)) {
      const from = lanes[row]![index(g)]!;
      const to = row + 1 < lanes.length ? lanes[row + 1]![index(g)]! : at(hold, g);
      roads.push([from, to, ROAD_CONNECTOR]);
    }
  });
  return buildNetwork(pts, roads, entries, K.inwardFrac);
}

/**
 * Stage 3l: which band of The Coil's rows (x, z) lies in: 0 inside the innermost row, up to the
 * number of rows beyond the outermost. Always 0 on a map with no rows.
 */
export function rowBandOf(m: MapLayout, x: number, z: number): number {
  return bandOf(Math.hypot(x, z), rowRadiiOf(m));
}

const NO_ROWS: readonly number[] = Object.freeze([]);
const rowRadii = new WeakMap<MapLayout, readonly number[]>();

/** Stage 3l: a layout's row radii, read off its barriers (built once; empty with no rows). */
export function rowRadiiOf(m: MapLayout): readonly number[] {
  if (m.barriers.length === 0) return NO_ROWS;
  let r = rowRadii.get(m);
  if (!r) {
    const set: number[] = [];
    for (const o of m.barriers) {
      const d = Math.hypot(o.x, o.z);
      if (!set.some((q) => Math.abs(q - d) < 1e-6)) set.push(d);
    }
    r = Object.freeze(set);
    rowRadii.set(m, r);
  }
  return r;
}

/**
 * Stage 3l (found in the sim: an assassin pressed against row 39 for 30 minutes): a unit at (x, z)
 * going for (tx, tz) in another band of The Coil's rows heads for a gap in the next row between
 * them, the one that makes the walk via its centre shortest. In the gap (within half its width of
 * the centre) it heads for a point `GAP_PAST` m beyond it, toward the target. Writes the point
 * into `out` and returns true; false in the same band, or on a map with no rows. Allocates nothing.
 */
export function rowGapRoute(
  m: MapLayout,
  x: number,
  z: number,
  tx: number,
  tz: number,
  out: Pos,
  t: Tuning = TUNING,
): boolean {
  const radii = rowRadiiOf(m);
  if (radii.length === 0) return false;
  const re = Math.hypot(x, z);
  const rt = Math.hypot(tx, tz);
  const be = bandOf(re, radii);
  const bt = bandOf(rt, radii);
  if (be === bt) return false;
  // The next row toward the target: the largest radius inside the unit, or the smallest outside.
  const R = t.maps.coil.rows;
  let row = -1;
  for (let i = 0; i < R.radii.length; i++) {
    const r = R.radii[i]!;
    if (bt < be ? r < re && (row < 0 || r > R.radii[row]!) : r > re && (row < 0 || r < R.radii[row]!))
      row = i;
  }
  if (row < 0) return false;
  const rr = R.radii[row]!;
  let best = Infinity;
  let gx = 0;
  let gz = 0;
  const gs = R.gapStepDeg[row]!;
  const n = Math.round(360 / gs);
  for (let k = 0; k < n; k++) {
    const a = (R.gapStartDeg[row]! + k * gs) * RAD;
    const cx = Math.cos(a) * rr;
    const cz = Math.sin(a) * rr;
    const d = Math.hypot(cx - x, cz - z) + Math.hypot(tx - cx, tz - cz);
    if (d < best) {
      best = d;
      gx = cx;
      gz = cz;
    }
  }
  if (Math.hypot(gx - x, gz - z) <= R.gapWidth / 2) {
    // In the gap: on to just past it, on the target's side of the row.
    const k = (rr + (bt < be ? -GAP_PAST : GAP_PAST)) / rr;
    out.x = gx * k;
    out.z = gz * k;
  } else {
    out.x = gx;
    out.z = gz;
  }
  return true;
}

/** Stage 3l: how far past a gap a unit crossing a row heads (m). */
const GAP_PAST = 2;

const knocks = new WeakMap<MapLayout, readonly Solid[]>();
/** Stage 3l: what stops a knockback: the wall's circles and towers, and The Coil's rows. */
export function knockList(m: MapLayout): readonly Solid[] {
  if (m.barriers.length === 0) return m.walls;
  let k = knocks.get(m);
  if (!k) {
    k = Object.freeze([...m.walls, ...m.barriers]);
    knocks.set(m, k);
  }
  return k;
}

const shots = new WeakMap<readonly Solid[], readonly Solid[]>();
/**
 * Stage 3l (JCCJ answer 4): the solids that block shots, aim and sight: a list without The
 * Coil's rock rows (the list itself when it has none). Built once per list.
 */
export function shotSolids(m: MapLayout): readonly Solid[] {
  return shotList(m.obstacles);
}

/** `shotSolids` for any list of solids (a run's list includes the citadel). */
export function shotList(list: readonly Solid[]): readonly Solid[] {
  let s = shots.get(list);
  if (!s) {
    // Stage 6a: nor do the Plateau's cliffs.
    const f = list.filter((o) => o.kind !== 'barrier' && o.kind !== 'cliff');
    s = f.length === list.length ? list : Object.freeze(f);
    shots.set(list, s);
  }
  return s;
}

/** True when (x, z) is beyond the wall's line (the polygon); always false on a map with no wall. */
export function outsideWall(m: MapLayout, x: number, z: number): boolean {
  const w = m.wall;
  if (!w) return false;
  const d2 = x * x + z * z;
  if (d2 <= w.apothem * w.apothem) return false;
  if (d2 > w.circumradius * w.circumradius) return true;
  // The edge facing this point: its normal is the nearest multiple of `step` from `offset`.
  const k = Math.round((Math.atan2(z, x) - w.offset) / w.step);
  const a = w.offset + k * w.step;
  return x * Math.cos(a) + z * Math.sin(a) > w.apothem;
}

/** The gate whose normal points nearest to (x, z)'s direction (0 at the centre or with no gates). */
export function nearestGate(m: MapLayout, x: number, z: number): number {
  let best = 0;
  let bestDot = -Infinity;
  for (let i = 0; i < m.gates.length; i++) {
    const g = m.gates[i]!;
    const d = x * g.nx + z * g.nz;
    if (d > bestDot) {
      bestDot = d;
      best = i;
    }
  }
  return best;
}

/**
 * True when (x, z) is in a gate's passage: within `gateWidth / 2 − margin` of the nearest gate's
 * normal, between its inner and outer mouths (a little beyond each).
 */
export function inGateSpan(m: MapLayout, x: number, z: number, margin: number, t: Tuning = TUNING): boolean {
  if (!m.wall || m.gates.length === 0) return false;
  const G = t.maps.gates;
  const g = m.gates[nearestGate(m, x, z)]!;
  const rad = x * g.nx + z * g.nz;
  const lat = Math.abs(x * g.tx + z * g.tz);
  const ap = m.wall.apothem;
  return lat <= G.gateWidth / 2 - margin && rad >= ap - G.mouth - 1 && rad <= ap + G.orbit + 1;
}

/**
 * Routing through the gates (no pathfinding): when a unit of `radius` at (x, z) and its target at
 * (tx, tz) are on opposite sides of the wall, writes the waypoint to head for into `out` and
 * returns true. Outside: along the outside toward the nearest gate (at most `approachDeg` at a
 * time), then its outer mouth, then (in the passage) its inner mouth. Inside: the nearest gate's
 * inner mouth, then its outer mouth. On the same side, or on a map with no wall, returns false.
 */
export function gateRoute(
  m: MapLayout,
  x: number,
  z: number,
  radius: number,
  tx: number,
  tz: number,
  out: Pos,
  t: Tuning = TUNING,
): boolean {
  if (!m.wall) return false;
  const meOut = outsideWall(m, x, z);
  if (meOut === outsideWall(m, tx, tz)) return false;
  const G = t.maps.gates;
  const g = m.gates[nearestGate(m, x, z)]!;
  const rad = x * g.nx + z * g.nz;
  const lat = Math.abs(x * g.tx + z * g.tz);
  const fits = lat <= Math.max(0.2, G.gateWidth / 2 - radius - 0.1);
  const ap = m.wall.apothem;
  if (meOut) {
    if (fits && rad <= ap + G.orbit + 0.5) {
      out.x = g.inX;
      out.z = g.inZ;
      return true;
    }
    let da = g.angle - Math.atan2(z, x);
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const max = G.approachDeg * RAD;
    if (Math.abs(da) <= max) {
      out.x = g.outX;
      out.z = g.outZ;
    } else {
      const a = Math.atan2(z, x) + Math.sign(da) * max;
      const r = ap + G.orbit;
      out.x = Math.cos(a) * r;
      out.z = Math.sin(a) * r;
    }
    return true;
  }
  if (fits && rad >= ap - G.mouth - 0.5) {
    out.x = g.outX;
    out.z = g.outZ;
  } else {
    out.x = g.inX;
    out.z = g.inZ;
  }
  return true;
}

/**
 * A spawn spot on a walled map: a random gate (stage 3g: or gate `gate`, the wave's flank side),
 * within `spawnArcDeg` of its angle, between the spawn radii, re-rolled while it is within
 * `spawnClearance` of a solid (the last try is kept). `rnd` returns [0, 1). Writes into `out`.
 */
export function spawnSpot(m: MapLayout, rnd: () => number, out: Pos, t: Tuning = TUNING, gate = -1): void {
  const G = t.maps.gates;
  for (let k = 0; k < G.spawnRerollTries; k++) {
    const gi = gate >= 0 ? gate : Math.min(m.gates.length - 1, Math.floor(rnd() * m.gates.length));
    const a = m.gates[gi]!.angle + (rnd() * 2 - 1) * G.spawnArcDeg * RAD;
    const r = m.spawnMin + rnd() * (m.spawnMax - m.spawnMin);
    out.x = Math.cos(a) * r;
    out.z = Math.sin(a) * r;
    if (clearOf(out.x, out.z, G.spawnClearance, m.obstacles)) return;
  }
}

function clearOf(x: number, z: number, gap: number, list: readonly Solid[]): boolean {
  for (let i = 0; i < list.length; i++) {
    const o = list[i]!;
    const dx = x - o.x;
    const dz = z - o.z;
    const min = o.r + gap;
    if (dx * dx + dz * dz < min * min) return false;
  }
  return true;
}
