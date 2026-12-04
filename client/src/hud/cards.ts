import { HEROES, heroKit, zoneKit, type HeroId } from '@crossfire/shared/heroes';
import { clampLevel } from '@crossfire/shared/rules/levels';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { heroText } from './abilities';

/**
 * Hero cards (stage 2f.1, NOTES.md 2026-11-18): each slot of a hero's kit with its numbers at
 * levels 1 to 3, read from `heroKit`, `zoneKit` and `TUNING.ultimates` so the text can't drift from
 * the game. The HUD's passive and aura lines are built from the same rows. Pure, and cached per
 * tuning: the lobby and a level-up read it, never a hot loop.
 */

export type CardSlot = 'hp' | 'basic' | 'q' | 'e' | 'passive' | 'aura' | 'u';

export interface CardRow {
  slot: CardSlot;
  /** The key or label: "Click", "Q", "Space"… */
  key: string;
  name: string;
  /** What stays the same at every level. */
  what: string;
  /** The text at levels 1, 2 and 3, or null when nothing in the row scales (E, the ultimate). */
  values: readonly string[] | null;
}

export interface HeroCard {
  id: HeroId;
  name: string;
  /** "Fire, ranged" */
  sub: string;
  rows: readonly CardRow[];
}

/** At most `d` decimals (a nudge so 3.45 shows as 3.5, not 3.4). Shared with the stat bars. */
export function num(x: number, d = 1): string {
  const p = 10 ** d;
  return String(Math.round(x * p + 1e-6) / p);
}

/** A multiplier's bonus part as a percentage: 0.85 → "15", 1.1 → "10". */
const pct = (m: number) => num(Math.abs(m - 1) * 100);
/** A fraction as a percentage: 0.3 → "30". */
const frac = (x: number) => num(x * 100);

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

const LEVELS = [1, 2, 3] as const;
const each = (f: (level: number) => string): string[] => LEVELS.map(f);

/** The ultimate's text per hero (no scaling: ultimates stay the same at every level). */
function ultWhat(id: HeroId, t: Tuning): string {
  const u = t.ultimates;
  let what: string;
  switch (id) {
    case 'ember':
      what = `marks a spot; ${num(u.meteor.delaySec)} s later ${num(u.meteor.damage)} damage within ${num(u.meteor.radius)} m, then burning ${num(u.meteor.burnDps)}/s for ${num(u.meteor.burnSec)} s`;
      break;
    case 'brand':
      what = `a ${num(u.inferno.radius)} m ring of fire on you for ${num(u.inferno.durationSec)} s: ${num(u.inferno.dps)} dps and burning ${num(u.inferno.burnDps)}/s`;
      break;
    case 'bastion':
      what = `a ${num(u.fortress.radius)} m dome for ${num(u.fortress.durationSec)} s: allies inside take ${pct(u.fortress.damageTakenMul)}% less damage`;
      break;
    case 'quarry':
      what = `${num(u.rampart.pillars)} stone pillars in an arc at the aim for ${num(u.rampart.durationSec)} s: nothing walks or shoots through them`;
      break;
    case 'tide':
      what = `downed allies within ${num(u.highTide.radius)} m stand up; standing ones heal ${frac(u.highTide.healFrac)}% of max health`;
      break;
    case 'surge':
      what = `enemies within ${num(u.freeze.radius)} m take ${num(u.freeze.damage)} damage, are frozen ${num(u.freeze.freezeSec)} s and take ${frac(u.freeze.bonus)}% more damage`;
      break;
    case 'gale':
      what = `for ${num(u.flurry.durationSec)} s you blink between enemies within ${num(u.flurry.radius)} m, ${num(u.flurry.damage)} damage a strike (up to ${num(u.flurry.perEnemy)} each); nothing can touch you`;
      break;
    case 'zephyr':
      what = `resets the Q and E cooldowns of allies within ${num(u.jetStream.radius)} m`;
      break;
  }
  return `${what} · level ${u.unlockLevel}, every ${num(u.cooldownSec)} s`;
}

function eWhat(id: HeroId, t: Tuning): string {
  const h = t.heroes;
  let what: string;
  switch (id) {
    case 'ember':
      what = `blink up to ${num(h.ember.utility.range)} m toward the aim, through rocks, leaving a ${num(h.ember.utility.trailSec)} s burning trail`;
      break;
    case 'bastion': {
      const u = h.bastion.utility;
      what = `take ${pct(u.damageTakenMul)}% less damage for ${num(u.durationSec)} s and taunt enemies within ${num(u.tauntRadius)} m`;
      break;
    }
    case 'tide':
      what = `heal yourself and allies within ${num(h.tide.utility.radius)} m for ${frac(h.tide.utility.healFrac)}% of max health`;
      break;
    case 'gale':
      what = `dash ${num(h.gale.utility.distance)} m, knocking enemies ${num(h.gale.utility.knockback)} m aside`;
      break;
    case 'brand': {
      const u = h.brand.utility;
      what = `rush ${num(u.distance)} m through enemies: ${num(u.damage)} damage and a ${num(u.stunSec)} s stun`;
      break;
    }
    case 'quarry': {
      const u = h.quarry.utility;
      what = `a ${num(u.length)} m spike line: ${num(u.damage)} damage and a ${num(u.stunSec)} s stun`;
      break;
    }
    case 'surge':
      what = `a ${num(h.surge.utility.shield)}-point shield for ${num(h.surge.utility.durationSec)} s`;
      break;
    case 'zephyr':
      what = `a ${num(h.zephyr.utility.length)} m wall for ${num(h.zephyr.utility.durationSec)} s: stops enemy bolts, slows enemies crossing, allied bolts +${num(h.zephyr.utility.boltBonus * 100)}%`;
      break;
  }
  return `${what} · every ${num(t.heroes[id].utility.cooldownSec)} s`;
}

/** The Q zone: its effect per level, and what stays fixed. */
function qRow(id: HeroId, t: Tuning): Pick<CardRow, 'what' | 'values'> {
  const z = t.zones;
  const zid = HEROES[id].zoneId;
  let extra = '';
  let values: string[];
  switch (zid) {
    case 'fire':
      values = each((l) => `${num(zoneKit('fire', l, t).dps)} dps`);
      break;
    case 'earth':
      extra = `stuns ${num(z.earth.stunSec)} s on landing; `;
      values = each((l) => {
        const k = zoneKit('earth', l, t);
        return `${num(k.impactDamage)} on landing, then ${num(k.dps)} dps`;
      });
      break;
    case 'water':
      extra = `pushes enemies ${num(z.water.pushDistance)} m away from you; `;
      values = each((l) => {
        const k = zoneKit('water', l, t);
        return `${num(k.impactDamage)} on landing, then ${num(k.dps)} dps`;
      });
      break;
    case 'air':
      extra = 'pulls enemies to the centre; ';
      values = each((l) => `${num(zoneKit('air', l, t).dps)} dps`);
      break;
    case 'flashpoint':
      extra = `the burn lasts ${num(z.flashpoint.burnSec)} s; an enemy that dies inside bursts (${num(z.flashpoint.burstRadius)} m); `;
      values = each((l) => {
        const k = zoneKit('flashpoint', l, t);
        return `${num(k.impactDamage)} on landing, ${num(k.dps)} dps, burns ${num(k.burnDps)}/s, bursts ${num(k.burstDamage)}`;
      });
      break;
    case 'rockfall':
      values = each((l) => {
        const k = zoneKit('rockfall', l, t);
        return `${num(k.dps)} dps, enemies take ${pct(k.damageTakenMul)}% more damage`;
      });
      break;
    case 'rain':
      values = each((l) => {
        const k = zoneKit('rain', l, t);
        return `allies heal ${num(k.healPerSec)} HP/s, enemies take ${num(k.dps)} dps`;
      });
      break;
    case 'storm':
      extra = `lightning every ${num(z.storm.intervalSec)} s, arcing to ${num(z.storm.arcs)} more for ${frac(z.storm.arcFrac)}%; `;
      values = each((l) => `${num(zoneKit('storm', l, t).strikeDamage)} a strike`);
      break;
  }
  return {
    what: `${extra}a ${num(z.radius)} m zone for ${num(z.durationSec)} s, up to ${num(z.castRange)} m away · every ${num(z.cooldownSec)} s`,
    values,
  };
}

/** The passive: `what` then the level's value reads as one sentence ("bolt hits" "burn 4/s for 2 s"). */
function passiveRow(id: HeroId, t: Tuning): Pick<CardRow, 'what' | 'values'> {
  switch (id) {
    case 'ember':
      return {
        what: 'bolt hits',
        values: each((l) => {
          const p = heroKit('ember', l, t).passive;
          return `burn ${num(p.burnDps)}/s for ${num(p.burnSec)} s`;
        }),
      };
    case 'bastion':
      return {
        what: 'when an enemy hits him',
        values: each((l) => `deals ${frac(heroKit('bastion', l, t).passive.reflectFrac)}% of it back`),
      };
    case 'tide':
      return {
        what: 'bolt hits',
        values: each((l) => {
          const p = heroKit('tide', l, t).passive;
          return `enemies deal ${pct(p.damageDealtMul)}% less for ${num(p.sec)} s`;
        }),
      };
    case 'gale':
      return {
        what: `each swing on the same enemy within ${num(t.heroes.gale.passive.windowSec)} s`,
        values: each((l) => {
          const p = heroKit('gale', l, t).passive;
          return `adds ${frac(p.perStack)}% damage, up to ${num(p.maxStacks)} stacks`;
        }),
      };
    case 'brand':
      return {
        what: 'a swing on a burning enemy',
        values: each((l) => `heals ${num(heroKit('brand', l, t).passive.healPerHit)} HP`),
      };
    case 'quarry':
      return {
        what: `every ${ordinal(t.heroes.quarry.passive.every)} bolt that hits`,
        values: each((l) => {
          const p = heroKit('quarry', l, t).passive;
          return `splashes ${frac(p.splashFrac)}% to enemies within ${num(p.splashRadius)} m`;
        }),
      };
    case 'surge':
      return {
        what: 'each swing that hits',
        values: each((l) => `heals ${num(heroKit('surge', l, t).passive.healPerHit)} HP`),
      };
    case 'zephyr':
      return {
        what: `bolts jump to a second enemy within ${num(t.heroes.zephyr.passive.radius)} m`,
        values: each((l) => `at ${frac(heroKit('zephyr', l, t).passive.damageFrac)}% damage`),
      };
  }
}

/** The aura: `what` then the level's value ("allies within 5 m" "take 15% less damage"). */
function auraRow(id: HeroId, t: Tuning): Pick<CardRow, 'what' | 'values'> {
  const r = num(t.heroes[id].aura.radius);
  const allies = `allies within ${r} m`;
  switch (id) {
    case 'ember':
      return {
        what: `within ${r} m`,
        values: each((l) => {
          const k = heroKit('ember', l, t);
          const p = k.passive;
          return `enemies take ${num(k.aura.dps)}/s; ally hits burn ${num(p.burnDps)}/s for ${num(p.burnSec)} s`;
        }),
      };
    case 'bastion':
      return {
        what: allies,
        values: each((l) => `take ${pct(heroKit('bastion', l, t).aura.damageTakenMul)}% less damage`),
      };
    case 'tide':
      return {
        what: allies,
        values: each((l) => `regenerate ${num(heroKit('tide', l, t).aura.regenPerSec)} HP/s`),
      };
    case 'gale':
      return {
        what: allies,
        values: each((l) => `attack ${pct(heroKit('gale', l, t).aura.attackRateMul)}% faster`),
      };
    case 'brand':
      return {
        what: allies,
        values: each((l) => {
          const a = heroKit('brand', l, t).aura;
          return `deal ${frac(a.burningBonus)}% more to burning enemies, ${frac(a.otherBonus)}% to others`;
        }),
      };
    case 'quarry':
      return {
        what: `allies within ${r} m, and Quarry`,
        values: each((l) => `earn ${frac(heroKit('quarry', l, t).aura.xpBonus)}% more XP from kills`),
      };
    case 'surge':
      return {
        what: allies,
        values: each((l) => `recharge Q and E ${pct(heroKit('surge', l, t).aura.cooldownRateMul)}% faster`),
      };
    case 'zephyr':
      return {
        what: allies,
        values: each(
          (l) =>
            `have bolts go on through the first enemy for ${frac(heroKit('zephyr', l, t).aura.pierceFrac)}%`,
        ),
      };
  }
}

function basicRow(id: HeroId, t: Tuning): Pick<CardRow, 'what' | 'values'> {
  const k = t.heroes[id];
  if ('bolt' in k) {
    return {
      what: `every ${num(k.bolt.intervalSec, 2)} s, ${num(k.bolt.range)} m range`,
      values: each((l) => `${num((heroKit(id, l, t) as typeof k).bolt.damage)} damage`),
    };
  }
  return {
    what: `every ${num(k.melee.intervalSec, 2)} s, ${num(k.melee.reach)} m reach`,
    values: each((l) => `${num((heroKit(id, l, t) as typeof k).melee.damage)} damage`),
  };
}

function build(id: HeroId, t: Tuning): HeroCard {
  const d = HEROES[id];
  return {
    id,
    name: d.name,
    sub: heroText(id).sub,
    rows: [
      {
        slot: 'hp',
        key: 'Health',
        name: 'Health',
        what: `moves ${num(t.heroes[id].speed)} m/s`,
        values: each((l) => `${num(heroKit(id, l, t).maxHp, 0)} HP`),
      },
      { slot: 'basic', key: 'Click', name: d.basicAttack, ...basicRow(id, t) },
      { slot: 'q', key: 'Q', name: d.zone, ...qRow(id, t) },
      { slot: 'e', key: 'E', name: d.utility, what: eWhat(id, t), values: null },
      { slot: 'passive', key: 'Passive', name: d.passive, ...passiveRow(id, t) },
      { slot: 'aura', key: 'Aura', name: d.aura, ...auraRow(id, t) },
      { slot: 'u', key: 'Space', name: d.ultimate, what: ultWhat(id, t), values: null },
    ],
  };
}

const cache = new WeakMap<Tuning, Map<HeroId, HeroCard>>();

/** A hero's card (built once per tuning). */
export function heroCard(id: HeroId, t: Tuning = TUNING): HeroCard {
  let byHero = cache.get(t);
  if (!byHero) {
    byHero = new Map();
    cache.set(t, byHero);
  }
  let c = byHero.get(id);
  if (!c) {
    c = build(id, t);
    byHero.set(id, c);
  }
  return c;
}

/** "Name · what value" for a scaled row at a level. */
function rowLine(id: HeroId, slot: 'passive' | 'aura', level: number, t: Tuning): string {
  const r = heroCard(id, t).rows.find((x) => x.slot === slot)!;
  return `${r.name} · ${r.what} ${r.values![clampLevel(level, t) - 1]}`;
}

/** The HUD's passive line at my level: "Passive: Kindle · bolt hits burn 4/s for 2 s". */
export function passiveLine(id: HeroId, level = 1, t: Tuning = TUNING): string {
  return `Passive: ${rowLine(id, 'passive', level, t)}`;
}

/** The HUD's aura line at my level: "Aura: Bulwark · allies within 5 m take 20% less damage". */
export function cardAuraLine(id: HeroId, level = 1, t: Tuning = TUNING): string {
  return `Aura: ${rowLine(id, 'aura', level, t)}`;
}
