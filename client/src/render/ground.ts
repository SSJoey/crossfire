import type { MapLayout } from '@crossfire/shared/rules/maps';
import { plateauRamps, type Ramp } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';

/**
 * Stage 6b1 (NOTES.md "Stage 6b planning"): how high the drawn ground is at (x, z). Look only: the
 * physics is flat. 0 on every map but the Plateau. There the disc is `height` m up, and each ramp
 * climbs from 0 at its foot at an even slope, with a flat landing `landingHalf` m either side of
 * its turn, to the full height where it meets the disc. Allocation-free; call it per unit per frame.
 */

interface RampH {
  readonly r: Ramp;
  /** Height at the start of the landing (before the turn) and at its end (m). */
  readonly h0: number;
  readonly h1: number;
  /** Where the climb meets the disc, measured from the turn (m). */
  readonly edge: number;
  readonly slope: number;
}

let ramps: readonly RampH[] = [];
let active = false;
let outer2 = 0;
let outer = 0;
let version = 0;

/** Bumped by every `setGroundMap`, so drawings built on the old ground know to rebuild. */
export function groundVersion(): number {
  return version;
}

/** Tells `groundY` which map is drawn. Call it whenever the layout changes. */
export function setGroundMap(m: MapLayout): void {
  version++;
  active = m.id === 'plateau';
  if (!active) {
    ramps = [];
    return;
  }
  const P = TUNING.maps.plateau;
  const C = TUNING.client.plateau;
  const half = C.landingHalf;
  ramps = plateauRamps().map((r) => {
    const edge = Math.hypot(r.climb.x, r.climb.z) - P.radius;
    // One slope over the walked length, not counting the landing.
    const slope = C.height / (r.along.len - half + (edge - half));
    const h0 = slope * (r.along.len - half);
    return { r, h0, h1: h0, edge, slope };
  });
  const reach = P.legR + P.rampWidth;
  outer = reach;
  outer2 = reach * reach;
}

/**
 * Stage 6b2: true when the drawn ground under a circle at (cx, cz) of radius `r` is certainly one
 * height (no Plateau, wholly on its disc, or wholly beyond its ramps). False means "maybe not".
 */
export function flatAround(cx: number, cz: number, r: number): boolean {
  if (!active) return true;
  const d = Math.hypot(cx, cz);
  return d + r < TUNING.maps.plateau.radius || d - r > outer;
}

/**
 * Stage 6b2: the horizontal normal of the nearest height step (the disc's rim, a ramp's side or its
 * turn), pointing away from the raised side. Written into `out`; call it only near a step.
 */
export function stepNormal(x: number, z: number, out: { x: number; z: number }): void {
  const R = TUNING.maps.plateau.radius;
  const half = TUNING.maps.plateau.rampWidth / 2;
  const d = Math.hypot(x, z) || 1;
  let best = Math.abs(d - R);
  out.x = x / d;
  out.z = z / d;
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i]!.r;
    for (let k = 0; k < 2; k++) {
      const l = k === 0 ? r.along : r.climb;
      const u = (x - l.x) * l.dx + (z - l.z) * l.dz;
      if (u < 0 || u > l.len) continue;
      const perp = (z - l.z) * l.dx - (x - l.x) * l.dz;
      const dist = Math.abs(Math.abs(perp) - half);
      if (dist < best) {
        best = dist;
        const s = perp >= 0 ? 1 : -1;
        out.x = -l.dz * s;
        out.z = l.dx * s;
      }
    }
    const t = r.turn;
    const dt = Math.hypot(x - t.x, z - t.z) || 1;
    const dist = Math.abs(dt - half);
    if (dist < best) {
      best = dist;
      out.x = (x - t.x) / dt;
      out.z = (z - t.z) / dt;
    }
  }
}

/** The drawn height of the ground at (x, z) (m). */
export function groundY(x: number, z: number): number {
  if (!active) return 0;
  const C = TUNING.client.plateau;
  const R = TUNING.maps.plateau.radius;
  const d2 = x * x + z * z;
  if (d2 <= R * R) return C.height;
  if (d2 > outer2) return 0;
  const half = TUNING.maps.plateau.rampWidth / 2;
  const land = C.landingHalf;
  for (let i = 0; i < ramps.length; i++) {
    const k = ramps[i]!;
    // Past the landing the climb decides; before it, the along leg (their bands overlap at the turn).
    const c = k.r.climb;
    const uc = (x - c.x) * c.dx + (z - c.z) * c.dz;
    const inClimb = uc >= 0 && uc <= c.len && Math.abs((z - c.z) * c.dx - (x - c.x) * c.dz) <= half;
    if (inClimb && uc > land) return Math.min(C.height, k.h1 + (uc - land) * k.slope);
    const a = k.r.along;
    const ua = (x - a.x) * a.dx + (z - a.z) * a.dz;
    if (ua >= 0 && ua <= a.len && Math.abs((z - a.z) * a.dx - (x - a.x) * a.dz) <= half) {
      return ua <= a.len - land ? ua * k.slope : k.h0;
    }
    if (inClimb) return k.h1;
    if ((x - c.x) ** 2 + (z - c.z) ** 2 <= half * half) return k.h0;
  }
  return 0;
}
