import { TUNING, type Tuning } from '../tuning';
import { PASSIVE_IDS, type PassiveId } from '../types';

/** How many times a hero has taken each passive this run (stage 1d). */
export type PassiveCounts = Record<PassiveId, number>;

export function emptyPassives(): PassiveCounts {
  const c = {} as PassiveCounts;
  for (const id of PASSIVE_IDS) c[id] = 0;
  return c;
}

export interface PassiveStats {
  maxHpMul: number;
  speedMul: number;
  /** Basic attacks only (not the gun, mortar, zones or combos). */
  damageMul: number;
  /** Q and E cooldowns. */
  cooldownMul: number;
  /** HP per second added to the regen inside the ring. */
  regenAdd: number;
  /** How fast this hero revives others (1 = normal). */
  reviveRate: number;
  /** This hero's zone radius (not the fuse distance or combo shapes). */
  zoneRadiusMul: number;
  /** The drain outside the ring. */
  drainMul: number;
}

/** What a hero's picks add up to. Multipliers stack by multiplying; regen adds; floors and a cap apply. */
export function passiveStats(c: PassiveCounts, t: Tuning = TUNING): PassiveStats {
  const p = t.passives;
  return {
    maxHpMul: p.maxHpStep ** c.vigor,
    speedMul: p.speedStep ** c.swift,
    damageMul: p.damageStep ** c.might,
    cooldownMul: Math.max(p.cooldownFloor, p.cooldownStep ** c.haste),
    regenAdd: p.regenAdd * c.mend,
    reviveRate: Math.min(p.reviveRateCap, p.reviveRateStep ** c.rescue),
    zoneRadiusMul: p.zoneRadiusStep ** c.reach,
    drainMul: Math.max(p.drainFloor, p.drainStep ** c.grit),
  };
}

/** Three (by default) different passives, drawn with `rand` (uniform in [0, 1)). */
export function rollOffers(rand: () => number, n: number = TUNING.intermission.offers): PassiveId[] {
  const pool: PassiveId[] = [...PASSIVE_IDS];
  const out: PassiveId[] = [];
  const k = Math.min(n, pool.length);
  for (let i = 0; i < k; i++) {
    const j = Math.min(pool.length - 1, Math.floor(rand() * pool.length));
    out.push(pool[j]!);
    pool.splice(j, 1);
  }
  return out;
}

/** The pick a player who didn't choose gets at the timeout: one of their offers, at random. */
export function timeoutPick(offers: readonly PassiveId[], u: number): PassiveId {
  return offers[Math.min(offers.length - 1, Math.max(0, Math.floor(u * offers.length)))]!;
}

/** An intermission follows every 3rd cleared wave. */
export function isIntermissionAfter(wave: number, t: Tuning = TUNING): boolean {
  return wave > 0 && wave % t.intermission.everyWaves === 0;
}
