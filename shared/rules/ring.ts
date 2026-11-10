import { TUNING } from '../tuning';
import type { HeroStatus } from '../types';
import { applyDamage, applyHeal } from './health';

/** Strictly outside: a hero exactly on the edge counts as inside. */
export function isOutsideRing(x: number, z: number, radius = TUNING.ring.radius): boolean {
  return x * x + z * z > radius * radius;
}

/**
 * HP after one step of the soft edge: drain outside the ring, regen inside.
 * Downed and dead heroes are unaffected. Reaching 0 is allowed; the caller decides "downed".
 * `auraRegen` is Wellspring's HP/s (stage 1d.3): it adds to the regen inside and offsets the
 * drain outside (26 − 3 = a net 23 HP/s).
 */
export function ringHealth(
  hp: number,
  maxHp: number,
  x: number,
  z: number,
  dt: number,
  status: HeroStatus,
  ring = TUNING.ring,
  auraRegen = 0,
): number {
  if (status !== 'standing') return hp;
  const rate = isOutsideRing(x, z, ring.radius) ? auraRegen - ring.drainPerSec : ring.regenPerSec + auraRegen;
  return rate < 0 ? applyDamage(hp, -rate * dt) : applyHeal(hp, rate * dt, maxHp);
}
