/**
 * Quarry's Rampart (stage H4b, NOTES.md 2026-12-04): six touching pillars in an arc, solid like
 * columns, and the way units walk round it. Pure; the server and the bots share it.
 */
import { TUNING, type Tuning } from '../tuning';
import type { Pos } from './movement';
import { segmentBlocked, type Solid } from './obstacles';

/** A risen pillar. `group` is its cast; `seq` its place along the arc (0 to 5). */
export interface Pillar extends Solid {
  kind: 'pillar';
  group: number;
  seq: number;
}

/**
 * The pillar centres of a cast by a hero at (qx, qz) aiming at (ax, az): touching, on a circle of
 * `arcRadius` whose far point is the aim, so the wall bulges away from the caster. Aiming at
 * itself uses the facing. In order along the arc.
 */
export function rampartSpots(
  qx: number,
  qz: number,
  ax: number,
  az: number,
  facing: number,
  t: Tuning = TUNING,
): Pos[] {
  const R = t.ultimates.rampart;
  let ux = ax - qx;
  let uz = az - qz;
  const d = Math.hypot(ux, uz);
  if (d > 1e-6) {
    ux /= d;
    uz /= d;
  } else {
    ux = Math.sin(facing);
    uz = Math.cos(facing);
  }
  const cx = ax - ux * R.arcRadius;
  const cz = az - uz * R.arcRadius;
  const mid = Math.atan2(uz, ux);
  const step = 2 * Math.asin(R.pillarRadius / R.arcRadius);
  return Array.from({ length: R.pillars }, (_, i) => {
    const a = mid + (i - (R.pillars - 1) / 2) * step;
    return { x: cx + Math.cos(a) * R.arcRadius, z: cz + Math.sin(a) * R.arcRadius };
  });
}

/** Seconds after the cast at which pillar `i` is solid. */
export function pillarRiseSec(i: number, t: Tuning = TUNING): number {
  return t.ultimates.rampart.riseSec + i * t.ultimates.rampart.riseEverySec;
}

/** Clearance beyond touching at the way points round an end (m). */
const ROUND_PAD = 0.4;
/** The slack in the way's own line checks (m). */
const SLIM = 0.06;
/** A way point this near counts as reached (m). */
const REACHED = 0.35;

// Scratch for the four way points: two at each end, one either side of the wall.
const nx = [0, 0, 0, 0];
const nz = [0, 0, 0, 0];
const usable = [false, false, false, false];
const wall: Pillar[] = [];

function clear(x0: number, z0: number, x1: number, z1: number, radius: number): boolean {
  // A little slimmer: a unit resting against the wall is a hair inside it.
  return segmentBlocked(x0, z0, x1, z1, radius - SLIM, wall) < 0;
}

/**
 * The way round a Rampart for a unit of `radius` at (x, z) heading to (tx, tz): when a wall is in
 * the straight line, writes the next point of the shortest way past one of its ends into `out`
 * and returns true. An end whose way points lie inside any of `solids` is closed. False when
 * nothing is in the way, or both ends are closed (the unit waits against the wall).
 */
export function rampartDetour(
  x: number,
  z: number,
  radius: number,
  tx: number,
  tz: number,
  pillars: readonly Pillar[],
  solids: readonly Solid[],
  out: Pos,
): boolean {
  if (pillars.length === 0) return false;
  // The wall the straight line meets first.
  let group = -1;
  let first = Infinity;
  for (let i = 0; i < pillars.length; i++) {
    wall.length = 0;
    wall.push(pillars[i]!);
    const t = segmentBlocked(x, z, tx, tz, radius, wall);
    if (t >= 0 && t < first) {
      first = t;
      group = pillars[i]!.group;
    }
  }
  if (group < 0) return false;
  wall.length = 0;
  let lo: Pillar | undefined;
  let hi: Pillar | undefined;
  for (let i = 0; i < pillars.length; i++) {
    const p = pillars[i]!;
    if (p.group !== group) continue;
    wall.push(p);
    if (!lo || p.seq < lo.seq) lo = p;
    if (!hi || p.seq > hi.seq) hi = p;
  }
  if (!lo || !hi) return false;
  for (let k = 0; k < 4; k++) {
    const end = k < 2 ? lo : hi;
    // The neighbour gives the direction the wall runs at this end (a lone pillar: across the way).
    let next: Pillar | undefined;
    for (const p of wall) if (Math.abs(p.seq - end.seq) === 1) next = p;
    let ax = next ? end.x - next.x : (k < 2 ? 1 : -1) * -(tz - z);
    let az = next ? end.z - next.z : (k < 2 ? 1 : -1) * (tx - x);
    const len = Math.hypot(ax, az) || 1;
    ax /= len;
    az /= len;
    const side = k % 2 === 0 ? 1 : -1;
    const reach = end.r + radius + ROUND_PAD;
    nx[k] = end.x + (ax - az * side) * reach;
    nz[k] = end.z + (az + ax * side) * reach;
    usable[k] = true;
    for (let i = 0; i < solids.length; i++) {
      const o = solids[i]!;
      const min = o.r + radius - 0.05;
      if ((nx[k]! - o.x) ** 2 + (nz[k]! - o.z) ** 2 < min * min) {
        usable[k] = false;
        break;
      }
    }
  }
  let best = Infinity;
  for (let a = 0; a < 4; a++) {
    if (!usable[a]) continue;
    const da = Math.hypot(nx[a]! - x, nz[a]! - z);
    // A reached point is never aimed at again; the way goes on from it.
    if (da < REACHED || !clear(x, z, nx[a]!, nz[a]!, radius)) continue;
    if (clear(nx[a]!, nz[a]!, tx, tz, radius)) {
      const len = da + Math.hypot(tx - nx[a]!, tz - nz[a]!);
      if (len < best) {
        best = len;
        out.x = nx[a]!;
        out.z = nz[a]!;
      }
    }
    for (let b = 0; b < 4; b++) {
      if (b === a || !usable[b]) continue;
      if (!clear(nx[a]!, nz[a]!, nx[b]!, nz[b]!, radius) || !clear(nx[b]!, nz[b]!, tx, tz, radius)) continue;
      const len = da + Math.hypot(nx[b]! - nx[a]!, nz[b]! - nz[a]!) + Math.hypot(tx - nx[b]!, tz - nz[b]!);
      if (len < best) {
        best = len;
        out.x = nx[a]!;
        out.z = nz[a]!;
      }
    }
  }
  return best < Infinity;
}
