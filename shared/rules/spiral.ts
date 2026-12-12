/**
 * Stage 8 (NOTES.md 2026-12-12, "Stage 8 planning"): The Spiral's road and sealed walls. One road
 * winds inward in `turns` full coils from a mouth on the +x axis; the walls are one spiral of
 * circles half a pitch either side of it (kind 'sealed'): solid for enemies only, so heroes, shots
 * and zones cross them. Pure and built once per tuning object; the per-tick helper allocates
 * nothing.
 */
import { TUNING, type Tuning } from '../tuning';
import type { Pos } from './movement';
import { bandSolids, segmentBlocked, solidsAround, type BandedSolids, type Solid } from './obstacles';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;

/** The road's radius at angle `a` (radians along the spiral, from the mouth). */
function roadR(S: Tuning['maps']['spiral'], a: number): number {
  return S.outerR - (S.pitch * a) / TAU;
}

interface Geom {
  readonly road: readonly Pos[];
  readonly walls: readonly Solid[];
  readonly bands: BandedSolids;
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

function build(t: Tuning): Geom {
  const S = t.maps.spiral;
  const road: Pos[] = [{ x: S.spawnRadius, z: 0 }];
  const end = S.turns * TAU;
  const n = Math.round(end / (S.stepDeg * RAD));
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * end;
    const r = roadR(S, a);
    road.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
  road.push({ x: t.ring.holdRadius, z: 0 });
  // The walls: one spiral, half a pitch outside the road, going on `turns + 1` turns so the last
  // coil's inner wall is part of it. It starts after the mouth and stops short of the road's end.
  const walls: Solid[] = [];
  const from = S.wallStartDeg * RAD;
  const to = (S.turns + 1) * TAU - S.wallEndGapDeg * RAD;
  let a = from;
  while (a <= to) {
    const r = roadR(S, a) + S.pitch / 2;
    walls.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: S.wallCircleR, kind: 'sealed' });
    // Step along the curve by the spacing (the curve's speed is about r per radian).
    a += S.wallSpacing / Math.hypot(r, S.pitch / TAU);
  }
  const list = Object.freeze(walls);
  return { road: Object.freeze(road), walls: list, bands: bandSolids(list) };
}

/** The road's points: the mouth, the spiral every `stepDeg`, then the hold point. */
export function spiralRoad(t: Tuning = TUNING): readonly Pos[] {
  return geom(t).road;
}

/** The sealed walls (kind 'sealed'): solid for enemies only. */
export function spiralWalls(t: Tuning = TUNING): readonly Solid[] {
  return geom(t).walls;
}

/** The road's length (m). */
export function spiralRoadLength(t: Tuning = TUNING): number {
  const r = geom(t).road;
  let len = 0;
  for (let i = 1; i < r.length; i++) len += Math.hypot(r[i]!.x - r[i - 1]!.x, r[i]!.z - r[i - 1]!.z);
  return len;
}

/**
 * True when a sealed wall lies between two points (a melee enemy can't reach across it). Short
 * lines read the walls round their middle from the 4 m grid; a longer one reads them all.
 */
export function spiralWallBetween(a: Pos, b: Pos, t: Tuning = TUNING): boolean {
  const g = geom(t);
  const half = Math.hypot(b.x - a.x, b.z - a.z) / 2;
  const list = solidsAround(g.bands, (a.x + b.x) / 2, (a.z + b.z) / 2, half + 0.5);
  return segmentBlocked(a.x, a.z, b.x, b.z, 0, list) >= 0;
}
