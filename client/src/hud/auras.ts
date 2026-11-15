import { HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';

/** Aura text and ring choice for the HUD and the renderer (stage 1d.3). Pure, so it is unit-tested. */

export type AuraStyle =
  | 'heat'
  | 'bulwark'
  | 'wellspring'
  | 'gust'
  // Stage 2c.3.
  | 'fury'
  | 'quicksand'
  | 'mist'
  | 'farsight';

const STYLE: Readonly<Record<HeroId, AuraStyle>> = {
  ember: 'heat',
  bastion: 'bulwark',
  tide: 'wellspring',
  gale: 'gust',
  brand: 'fury',
  quarry: 'quicksand',
  surge: 'mist',
  zephyr: 'farsight',
};

/** The ring style of a hero's aura. */
export function auraStyle(hero: HeroId): AuraStyle {
  return STYLE[hero];
}

/** The radius of a hero's aura (m). */
export function auraRadius(hero: HeroId, t: Tuning = TUNING): number {
  return t.heroes[hero].aura.radius;
}

/** Rounds to at most one decimal, for text. */
function num(x: number): string {
  return String(Math.round(x * 10) / 10);
}

/** "Aura: Heat · enemies within 4 m burn 3/s", from the tuning numbers. */
export function auraLine(hero: HeroId, t: Tuning = TUNING): string {
  const h = t.heroes;
  const r = num(auraRadius(hero, t));
  const pct = (x: number) => num(x * 100);
  let what: string;
  switch (hero) {
    case 'ember':
      what = `enemies within ${r} m burn ${num(h.ember.aura.dps)}/s`;
      break;
    case 'bastion':
      what = `allies within ${r} m take ${pct(1 - h.bastion.aura.damageTakenMul)}% less damage`;
      break;
    case 'tide':
      what = `allies within ${r} m regenerate ${num(h.tide.aura.regenPerSec)} HP/s`;
      break;
    case 'gale':
      what = `allies within ${r} m attack ${pct(h.gale.aura.attackRateMul - 1)}% faster`;
      break;
    case 'brand':
      what = `allies within ${r} m deal ${pct(h.brand.aura.basicDamageMul - 1)}% more basic damage`;
      break;
    case 'quarry':
      what = `enemies within ${r} m move ${pct(h.quarry.aura.slowFrac)}% slower`;
      break;
    case 'surge':
      what = `allies within ${r} m recharge Q and E ${pct(h.surge.aura.cooldownRateMul - 1)}% faster`;
      break;
    case 'zephyr':
      what = `allies within ${r} m get ${pct(h.zephyr.aura.rangeMul - 1)}% more range and reach`;
      break;
  }
  return `Aura: ${HEROES[hero].aura} · ${what}`;
}

const CHIPS: readonly (readonly [number, string])[] = [
  [AURA_BITS.bulwark, HEROES.bastion.aura],
  [AURA_BITS.wellspring, HEROES.tide.aura],
  [AURA_BITS.gust, HEROES.gale.aura],
  // Stage 2c.3.
  [AURA_BITS.fury, HEROES.brand.aura],
  [AURA_BITS.mist, HEROES.surge.aura],
  [AURA_BITS.farsight, HEROES.zephyr.aura],
];

/** The auras I stand in, as chip names, in the order Bulwark, Wellspring, Gust, Fury, Mist, Farsight. */
export function auraChips(mask: number): string[] {
  const out: string[] = [];
  for (const [bit, name] of CHIPS) if ((mask & bit) !== 0) out.push(name);
  return out;
}
