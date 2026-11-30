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
  buildNetwork,
  chainNetwork,
  ROAD_CONNECTOR,
  ROAD_PLAIN,
  ROAD_SPIRAL_A,
  ROAD_SPIRAL_B,
  type PathNetwork,
  type RoadSpec,
} from './paths';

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
  wall: WallShape | null;
  gates: readonly Gate[];
}

const RAD = Math.PI / 180;

interface Cached {
  field?: MapLayout;
  gates?: MapLayout;
  fieldC?: { src: readonly Obstacle[]; ring: Tuning['ring']; m: MapLayout };
  gatesC?: MapLayout;
  /** Stage 3k: The Coil (Citadel mode only, one layout). */
  coil?: MapLayout;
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
    wall: shape,
    gates: Object.freeze(gates),
  };
}

/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k map design, The Coil" and "Stage 3k planning"): The
 * Coil. Outer ring: 3c's wall at `coil.apothem` and a loop road; middle ring: two interleaved
 * spirals with connectors; inner ring: open ground, two short paths in (one splitting once).
 */
function buildCoil(t: Tuning): MapLayout {
  const K = t.maps.coil;
  const { shape, gates, walls } = buildWall(t, K.apothem, K.sides, K.firstEdgeDeg, K.gateAngles);
  const props = Object.freeze((K.obstacles as readonly Obstacle[]).map((o) => ({ ...o })));
  return {
    id: 'coil',
    citadel: true,
    ring: Object.freeze({ ...t.ring, radius: K.ringRadius, mapRadius: K.mapRadius }),
    spawnMin: K.spawnRadiusMin,
    spawnMax: K.spawnRadiusMax,
    sides: [],
    network: coilNetwork(t, gates),
    obstacles: Object.freeze([...walls, ...props]),
    walls: Object.freeze(walls),
    props,
    wall: shape,
    gates: Object.freeze(gates),
  };
}

/**
 * The Coil's roads. Entries: each gate's inner mouth (in gate order). The loop road (two-way, a
 * point every `loopStepDeg`), a spoke in from each gate and out to each spiral's start; the
 * spirals (one-way, inward); the connectors (two-way, radial, between the arms); the inner paths.
 */
function coilNetwork(t: Tuning, gates: readonly Gate[]): PathNetwork {
  const K = t.maps.coil;
  const S = K.spiral;
  const hold = t.ring.holdRadius;
  const pts: Pos[] = [];
  const roads: RoadSpec[] = [];
  const at = (r: number, deg: number): number => {
    pts.push({ x: Math.cos(deg * RAD) * r, z: Math.sin(deg * RAD) * r });
    return pts.length - 1;
  };
  const both = (a: number, b: number, cls: number) => roads.push([a, b, cls], [b, a, cls]);
  const norm = (deg: number) => ((deg % 360) + 360) % 360;
  const index = (deg: number, step: number): number => {
    const k = norm(deg) / step;
    if (Math.abs(k - Math.round(k)) > 1e-9) throw new Error(`The Coil: ${deg}° is not on a ${step}° grid`);
    return Math.round(k) % Math.round(360 / step);
  };
  const entries = gates.map((g) => {
    pts.push({ x: g.inX, z: g.inZ });
    return pts.length - 1;
  });
  // The loop road.
  const nLoop = Math.round(360 / K.loopStepDeg);
  const loop: number[] = [];
  for (let k = 0; k < nLoop; k++) loop.push(at(K.loopR, k * K.loopStepDeg));
  for (let k = 0; k < nLoop; k++) both(loop[k]!, loop[(k + 1) % nLoop]!, ROAD_PLAIN);
  gates.forEach((g, i) => roads.push([entries[i]!, loop[index(g.angle / RAD, K.loopStepDeg)]!]));
  // The spirals: one turn each, outerR → innerR.
  const nSp = Math.round(360 / S.stepDeg);
  const spirals = S.startsDeg.map((start, s) => {
    const nodes: number[] = [];
    for (let j = 0; j <= nSp; j++)
      nodes.push(at(S.outerR - ((S.outerR - S.innerR) * j) / nSp, start + j * S.stepDeg));
    for (let j = 0; j < nSp; j++)
      roads.push([nodes[j]!, nodes[j + 1]!, s === 0 ? ROAD_SPIRAL_A : ROAD_SPIRAL_B]);
    roads.push([loop[index(start, K.loopStepDeg)]!, nodes[0]!]);
    return { start, nodes };
  });
  // The connectors: at each angle, the two arms' points (never a start or an end).
  for (const deg of K.connectorsDeg) {
    const [a, b] = spirals.map((sp) => {
      const j = index(deg - sp.start, S.stepDeg);
      if (j === 0) throw new Error(`The Coil: a connector at ${deg}° meets a spiral's start`);
      return sp.nodes[j]!;
    });
    both(a!, b!, ROAD_CONNECTOR);
  }
  // The inner ring: A's end → a bend → the citadel; B's end → a split → two forks → the citadel.
  const I = K.inner;
  const [A, B] = spirals;
  const aBend = at(I.bendR, A!.start + I.bendDeg);
  roads.push([A!.nodes[nSp]!, aBend], [aBend, at(hold, A!.start + I.bendDeg)]);
  const split = at(I.splitR, B!.start);
  roads.push([B!.nodes[nSp]!, split]);
  for (const sgn of [-1, 1]) {
    const fork = at(I.forkR, B!.start + sgn * I.splitDeg);
    roads.push([split, fork], [fork, at(hold, B!.start + sgn * I.splitDeg)]);
  }
  return buildNetwork(pts, roads, entries, K.inwardFrac);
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
