import { HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';
import { cardAuraLine } from './cards';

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

/**
 * "Aura: Heat · enemies within 4 m burn 3/s", from the tuning numbers at a level (stage 2f.1: the
 * hero card's aura row, so the HUD and the card agree).
 */
export function auraLine(hero: HeroId, t: Tuning = TUNING, level = 1): string {
  return cardAuraLine(hero, level, t);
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
