import { HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';
import { cardAuraLine } from './cards';

/** Aura text and ring choice for the HUD and the renderer (stage 1d.3). Pure, so it is unit-tested. */

export type AuraStyle =
  | 'kindling'
  | 'bulwark'
  | 'wellspring'
  | 'gust'
  // Stage 2c.3.
  | 'kindledFury'
  | 'prospector'
  | 'mist'
  | 'piercing';

const STYLE: Readonly<Record<HeroId, AuraStyle>> = {
  ember: 'kindling',
  bastion: 'bulwark',
  tide: 'wellspring',
  gale: 'gust',
  brand: 'kindledFury',
  quarry: 'prospector',
  surge: 'mist',
  zephyr: 'piercing',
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
 * "Aura: Kindling · allies within 5 m set enemies burning", from the tuning numbers at a level (stage 2f.1: the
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
  [AURA_BITS.kindledFury, HEROES.brand.aura],
  [AURA_BITS.mist, HEROES.surge.aura],
  [AURA_BITS.piercing, HEROES.zephyr.aura],
  // Stage H2: Kindling and Prospector work on allies now.
  [AURA_BITS.kindling, HEROES.ember.aura],
  [AURA_BITS.prospector, HEROES.quarry.aura],
];

/** The auras I stand in, as chip names, in bit order: Bulwark, Wellspring, Gust, Kindled fury, Mist, Piercing winds, Kindling, Prospector. */
export function auraChips(mask: number): string[] {
  const out: string[] = [];
  for (const [bit, name] of CHIPS) if ((mask & bit) !== 0) out.push(name);
  return out;
}
