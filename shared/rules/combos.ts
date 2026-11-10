import { COMBOS, COMBO_IDS, type AttackStyle, type ComboId, type Element } from '../heroes';
import { TUNING } from '../tuning';
import type { Pos } from './movement';

/**
 * Combo rules (stage 1c). Pure: the server sim and the client cue both use them.
 * The element pair picks the combo; the two heroes' attack styles pick the shape.
 */
export const COMBO_SHAPES = ['line', 'burst', 'zone'] as const;
export type ComboShape = (typeof COMBO_SHAPES)[number];

type ComboTuning = typeof TUNING.combos;

const EPS = 1e-9;

/** The combo two elements fuse into, in either order; null for the same element. */
export function comboFor(a: Element, b: Element): ComboId | null {
  if (a === b) return null;
  for (const id of COMBO_IDS) {
    const [x, y] = COMBOS[id].elements;
    if ((x === a && y === b) || (x === b && y === a)) return id;
  }
  return null;
}

/** ranged + ranged = line, melee + melee = burst, mixed = zone. */
export function comboShape(a: AttackStyle, b: AttackStyle): ComboShape {
  if (a === 'ranged' && b === 'ranged') return 'line';
  if (a === 'melee' && b === 'melee') return 'burst';
  return 'zone';
}

/** What the fuse rule needs to know about a zone. */
export interface FuseZone {
  uid: number;
  ownerId: string;
  element: Element;
  x: number;
  z: number;
  /** Sim time of the cast (s). */
  castAtSec: number;
  fused: boolean;
}

/**
 * True if the new zone may fuse with an older one: two different zones, neither fused, different
 * owners and elements, centres within `fuseDistance`, the older one at most `windowSec` old.
 */
export function canFuse(
  older: FuseZone,
  newer: FuseZone,
  nowSec: number,
  t: ComboTuning = TUNING.combos,
): boolean {
  if (older.uid === newer.uid || older.fused || newer.fused) return false;
  if (older.ownerId === newer.ownerId || older.element === newer.element) return false;
  if (nowSec - older.castAtSec > t.windowSec + EPS) return false;
  const dx = older.x - newer.x;
  const dz = older.z - newer.z;
  const d = t.fuseDistance + EPS;
  return dx * dx + dz * dz <= d * d;
}

/**
 * Index (in zones[0..count)) of the zone the new one fuses with: the oldest eligible one, ties
 * broken by the lowest uid. -1 if none.
 */
export function pickPartner(
  zones: readonly FuseZone[],
  count: number,
  newer: FuseZone,
  nowSec: number,
  t: ComboTuning = TUNING.combos,
): number {
  let best = -1;
  for (let i = 0; i < count; i++) {
    const z = zones[i]!;
    if (!canFuse(z, newer, nowSec, t)) continue;
    if (best < 0) {
      best = i;
      continue;
    }
    const b = zones[best]!;
    if (z.castAtSec < b.castAtSec - EPS || (Math.abs(z.castAtSec - b.castAtSec) <= EPS && z.uid < b.uid))
      best = i;
  }
  return best;
}

/** A line's unit direction: from the hold point out through the centre, else along `facing`. */
export function lineDir(
  cx: number,
  cz: number,
  facing: number,
  out: Pos,
  t: ComboTuning = TUNING.combos,
): void {
  const d = Math.hypot(cx, cz);
  if (d < t.line.minCentreDist) {
    out.x = Math.sin(facing);
    out.z = Math.cos(facing);
  } else {
    out.x = cx / d;
    out.z = cz / d;
  }
}

/** True if (px, pz) is inside the line from centre (cx, cz) along the unit (dirX, dirZ). */
export function inLine(
  px: number,
  pz: number,
  cx: number,
  cz: number,
  dirX: number,
  dirZ: number,
  t: ComboTuning = TUNING.combos,
): boolean {
  const l = t.line;
  const dx = px - (cx - dirX * l.backOffset);
  const dz = pz - (cz - dirZ * l.backOffset);
  const along = dx * dirX + dz * dirZ;
  const side = Math.abs(dx * dirZ - dz * dirX);
  return along > 0 && along < l.length && side < l.width / 2 + l.sideSlack;
}

/** The burst ring's front radius at an age. */
export function burstRadius(age: number, t: ComboTuning = TUNING.combos): number {
  const b = t.burst;
  return b.radius * Math.min(1, Math.max(0, age) / b.growSec);
}

/** True if a distance from the burst centre is inside the ring band at an age. */
export function inBurstBand(d: number, age: number, t: ComboTuning = TUNING.combos): boolean {
  const r = burstRadius(age, t);
  return d < r + t.burst.bandSlack && d > r - t.burst.bandDepth;
}

/** True if a distance from the combo centre is inside the combo zone's disc. */
export function inComboDisc(d: number, t: ComboTuning = TUNING.combos): boolean {
  return d < t.zone.radius;
}
