/**
 * Where a ray from (ox, oy, oz) along (dx, dy, dz) meets the ground (y = 0).
 * Writes into `out` and returns true; returns false (leaving `out` alone) when the ray is
 * parallel to the ground or points away from it.
 */
export function rayToGround(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  out: { x: number; z: number },
): boolean {
  if (dy > -1e-6) return false;
  const t = -oy / dy;
  if (t < 0) return false;
  out.x = ox + dx * t;
  out.z = oz + dz * t;
  return true;
}

/** Pulls a point back inside the map circle. */
export function clampToMap(out: { x: number; z: number }, radius: number): void {
  const d = Math.hypot(out.x, out.z);
  if (d > radius) {
    out.x *= radius / d;
    out.z *= radius / d;
  }
}

/** The highest ground the ray walk looks for (m); the Plateau's top is the tallest. */
const MAX_HEIGHT = 2.5;
/** How far the ray walk steps along a unit direction (m). */
const WALK_STEP = 0.4;

/**
 * Stage 6b1: where a ray meets the drawn ground when it is not flat (the Plateau's raised top).
 * Walks the ray down from the height of the tallest ground and takes the first point at or below
 * the ground, refined by bisection. Writes into `out`; false when the ray points up.
 */
export function rayToHeight(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  out: { x: number; z: number },
  heightAt: (x: number, z: number) => number,
): boolean {
  if (dy > -1e-6) return false;
  const tEnd = -oy / dy;
  if (tEnd < 0) return false;
  const below = (t: number) => oy + dy * t <= heightAt(ox + dx * t, oz + dz * t);
  let lo = Math.max(0, (MAX_HEIGHT - oy) / dy);
  let hi = tEnd;
  for (let t = lo; t < tEnd;) {
    const next = Math.min(tEnd, t + WALK_STEP);
    if (below(next)) {
      hi = next;
      break;
    }
    lo = t = next;
  }
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (below(mid)) hi = mid;
    else lo = mid;
  }
  out.x = ox + dx * hi;
  out.z = oz + dz * hi;
  return true;
}
