import { TUNING } from '@crossfire/shared/tuning';

/**
 * Stage 3a (NOTES.md 2026-11-21): the citadel bar's numbers and the under-attack arrow's
 * placement, pure (the DOM side is citadelBar.ts).
 */
export interface CitadelBarView {
  /** Health as a share of max, 0..1. */
  frac: number;
  /** "1234 / 2000": health rounded up, so 0 shows only once it fell. */
  text: string;
}

export function citadelBarView(on: boolean, hp: number, maxHp: number): CitadelBarView | null {
  if (!on) return null;
  const max = Number.isFinite(maxHp) && maxHp > 0 ? Math.round(maxHp) : 0;
  const cur = Number.isFinite(hp) ? Math.min(max, Math.max(0, Math.ceil(hp - 1e-6))) : 0;
  return { frac: max > 0 ? cur / max : 0, text: `${cur} / ${max}` };
}

/** True while the last hit (client clock, s; −1 = none yet) is at most `hitMarkerSec` old. */
export function markerActive(lastHitSec: number, nowSec: number, t = TUNING): boolean {
  return lastHitSec >= 0 && nowSec - lastHitSec <= t.citadel.hitMarkerSec + 1e-9;
}

export interface EdgeArrow {
  x: number;
  y: number;
  /** Screen angle the arrow points along (radians, 0 = right, y down). */
  angle: number;
}

/**
 * Where the arrow goes for a citadel at screen point (sx, sy) on a `w` × `h` view: null when the
 * point is on screen; otherwise on the box `margin` px inside the edge, on the line from the
 * screen centre toward the point.
 */
export function edgeArrow(sx: number, sy: number, w: number, h: number, margin: number): EdgeArrow | null {
  if (sx >= 0 && sx <= w && sy >= 0 && sy <= h) return null;
  const cx = w / 2;
  const cy = h / 2;
  const dx = sx - cx;
  const dz = sy - cy;
  const hx = Math.max(0, cx - margin);
  const hy = Math.max(0, cy - margin);
  const kx = Math.abs(dx) > 1e-9 ? hx / Math.abs(dx) : Infinity;
  const ky = Math.abs(dz) > 1e-9 ? hy / Math.abs(dz) : Infinity;
  const k = Math.min(kx, ky);
  return { x: cx + dx * k, y: cy + dz * k, angle: Math.atan2(dz, dx) };
}
