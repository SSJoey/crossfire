import { TUNING, type Tuning } from '../tuning';
import type { EnemyKind, HeroStatus } from '../types';

/**
 * Stage 3h (NOTES.md 2026-11-29, "Stage 3h planning"): the rules of the shieldbearer, archer and
 * assassin. Pure and allocation-free.
 */

/**
 * Does a shield facing `facing` (radians, `atan2(x, z)` as everywhere) stop a projectile
 * travelling along (dirX, dirZ)? Yes when it comes from within `arcDeg` of the facing: the angle
 * between the facing and the direction the shot comes from (−dir) is at most `arcDeg`.
 */
export function shieldBlocks(facing: number, dirX: number, dirZ: number, arcDeg: number): boolean {
  const len = Math.hypot(dirX, dirZ);
  if (len < 1e-9) return false;
  const cos = -(dirX * Math.sin(facing) + dirZ * Math.cos(facing)) / len;
  return cos >= Math.cos((arcDeg * Math.PI) / 180) - 1e-9;
}

export interface AssassinHero {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  status: HeroStatus;
  /** Stage H4b: in a Flurry (never picked). */
  away?: boolean;
}

/**
 * The assassin's target, as an index into `heroes`, or -1 with nobody standing. The standing hero
 * with the lowest HP fraction below `lowHpFrac`; with nobody that low, the standing hero farthest
 * from any other standing hero (a lone hero is the pick). Ties go to the earlier index (the
 * earlier joiner).
 */
export function assassinPick(heroes: readonly AssassinHero[], t: Tuning = TUNING): number {
  const low = t.enemies.assassin.lowHpFrac;
  let best = -1;
  let bestFrac = low;
  for (let i = 0; i < heroes.length; i++) {
    const h = heroes[i]!;
    if (h.status !== 'standing' || h.away || h.maxHp <= 0) continue;
    const f = h.hp / h.maxHp;
    if (f < bestFrac - 1e-12) {
      bestFrac = f;
      best = i;
    }
  }
  if (best >= 0) return best;
  let bestGap = -1;
  for (let i = 0; i < heroes.length; i++) {
    const h = heroes[i]!;
    if (h.status !== 'standing' || h.away) continue;
    let gap = Infinity;
    for (let j = 0; j < heroes.length; j++) {
      if (j === i) continue;
      const o = heroes[j]!;
      if (o.status !== 'standing' || o.away) continue;
      const d2 = (o.x - h.x) ** 2 + (o.z - h.z) ** 2;
      if (d2 < gap) gap = d2;
    }
    if (gap > bestGap + 1e-9) {
      bestGap = gap;
      best = i;
    }
  }
  return best;
}

/** Kinds that mages and archers hold behind (stage 3g's brute; stage 3h adds the shieldbearer). */
export function isAnchor(kind: EnemyKind): boolean {
  return kind === 'brute' || kind === 'shield';
}

/** Kinds that keep their distance, shoot bolts and hold behind anchors. */
export function isShooter(kind: EnemyKind): boolean {
  return kind === 'ranged' || kind === 'archer';
}

/** The assassin's dash hit at a level: `dash.damage` × the same level step as its swing (capped). */
export function dashDamage(level: number, t: Tuning = TUNING): number {
  const a = t.enemies.assassin;
  const steps = Math.max(1, Math.floor(level) || 1) - 1;
  return a.dash.damage * Math.min(1 + a.levelDamageStep * steps, a.levelDamageCap);
}

/**
 * The closest the point (px, pz) comes to the segment from (x, z) along (dirX, dirZ) (a unit
 * vector) for `len` metres, as the distance along it (0..len): where a dash meets its target.
 */
export function alongSegment(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  len: number,
  px: number,
  pz: number,
): number {
  const s = (px - x) * dirX + (pz - z) * dirZ;
  return s < 0 ? 0 : s > len ? len : s;
}

/**
 * A facing turned from `facing` toward `target` by at most `maxStep` radians, the short way round
 * (stage 3h: the shieldbearer's limited turn). With `maxStep` ≥ π it lands on `target`.
 */
export function turnToward(facing: number, target: number, maxStep: number): number {
  const diff = Math.atan2(Math.sin(target - facing), Math.cos(target - facing));
  if (Math.abs(diff) <= maxStep) return target;
  return facing + Math.sign(diff) * maxStep;
}
