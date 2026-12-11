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

/** Tells `groundY` which map is drawn. Call it whenever the layout changes. */
export function setGroundMap(m: MapLayout): void {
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
  outer2 = reach * reach;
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
