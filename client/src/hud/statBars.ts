import { HERO_IDS, HEROES, heroKit, zoneKit, type HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { num } from './cards';

/**
 * Hero stat bars on the pick screen (JCCJ, NOTES.md 2026-11-19): five stats at level 1, computed
 * from the kit so they can't drift from the game, each scaled from the weakest of the 8 heroes
 * (`TUNING.client.statBars.minFrac` of a bar) to the strongest (a full bar). Pure, cached per tuning.
 */

export const STAT_KEYS = ['health', 'damage', 'range', 'area', 'speed'] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export type HeroStats = Record<StatKey, number>;

export interface StatBar {
  key: StatKey;
  label: string;
  /** The value as shown: "400", "36.4/s", "12 m", "58.8 per zone", "5.4 m/s". */
  text: string;
  /** Bar length, `minFrac`..1. */
  frac: number;
}

export const STAT_LABEL: Record<StatKey, string> = {
  health: 'Health',
  damage: 'Damage',
  range: 'Range',
  area: 'Area',
  speed: 'Speed',
};

const TEXT: Record<StatKey, (v: number) => string> = {
  health: (v) => num(v, 0),
  damage: (v) => `${num(v)}/s`,
  range: (v) => `${num(v)} m`,
  area: (v) => `${num(v)} per zone`,
  speed: (v) => `${num(v)} m/s`,
};

interface AttackBlock {
  damage: number;
  intervalSec: number;
  range?: number;
  reach?: number;
}

/** Health; basic attack damage per second (passives not counted); bolt range or melee reach; one zone cast's damage to an enemy standing in it; move speed. */
function compute(id: HeroId, t: Tuning): HeroStats {
  const k = heroKit(id, 1, t) as unknown as {
    maxHp: number;
    speed: number;
    bolt?: AttackBlock;
    melee?: AttackBlock;
  };
  const atk = (k.bolt ?? k.melee)!;
  const z = zoneKit(HEROES[id].zoneId, 1, t) as unknown as {
    dps: number;
    impactDamage?: number;
    burnDps?: number;
    burnSec?: number;
  };
  return {
    health: k.maxHp,
    damage: atk.damage / atk.intervalSec,
    range: atk.range ?? atk.reach ?? 0,
    area: z.dps * t.zones.durationSec + (z.impactDamage ?? 0) + (z.burnDps ?? 0) * (z.burnSec ?? 0),
    speed: k.speed,
  };
}

interface Built {
  stats: Map<HeroId, HeroStats>;
  bars: Map<HeroId, readonly StatBar[]>;
}

const cache = new WeakMap<Tuning, Built>();

function build(t: Tuning): Built {
  const stats = new Map<HeroId, HeroStats>();
  for (const id of HERO_IDS) stats.set(id, compute(id, t));
  const min = t.client.statBars.minFrac;
  const bars = new Map<HeroId, readonly StatBar[]>();
  for (const id of HERO_IDS) {
    const s = stats.get(id)!;
    bars.set(
      id,
      STAT_KEYS.map((key) => {
        let lo = Infinity;
        let hi = -Infinity;
        for (const o of stats.values()) {
          lo = Math.min(lo, o[key]);
          hi = Math.max(hi, o[key]);
        }
        const frac = hi > lo ? min + ((1 - min) * (s[key] - lo)) / (hi - lo) : 1;
        return { key, label: STAT_LABEL[key], text: TEXT[key](s[key]), frac };
      }),
    );
  }
  return { stats, bars };
}

function built(t: Tuning): Built {
  let b = cache.get(t);
  if (!b) {
    b = build(t);
    cache.set(t, b);
  }
  return b;
}

/** A hero's five raw stats at level 1. */
export function heroStats(id: HeroId, t: Tuning = TUNING): HeroStats {
  return built(t).stats.get(id)!;
}

/** A hero's five bars, in `STAT_KEYS` order. */
export function statBars(id: HeroId, t: Tuning = TUNING): readonly StatBar[] {
  return built(t).bars.get(id)!;
}
