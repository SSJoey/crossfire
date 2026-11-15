import { HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';

/** Aura text and ring choice for the HUD and the renderer (stage 1d.3). Pure, so it is unit-tested. */

export type AuraStyle = 'heat' | 'bulwark' | 'wellspring' | 'gust';

const STYLE: Readonly<Record<HeroId, AuraStyle>> = {
  ember: 'heat',
  bastion: 'bulwark',
  tide: 'wellspring',
  gale: 'gust',
  // Stand-ins (stage 2c.1): the element partner's ring until 2c.3 adds the new styles.
  brand: 'heat',
  quarry: 'bulwark',
  surge: 'wellspring',
  zephyr: 'gust',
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
  let what: string;
  if (hero === 'ember') what = `enemies within ${r} m burn ${num(h.ember.aura.dps)}/s`;
  else if (hero === 'bastion')
    what = `allies within ${r} m take ${num((1 - h.bastion.aura.damageTakenMul) * 100)}% less damage`;
  else if (hero === 'tide') what = `allies within ${r} m regenerate ${num(h.tide.aura.regenPerSec)} HP/s`;
  else what = `allies within ${r} m attack ${num((h.gale.aura.attackRateMul - 1) * 100)}% faster`;
  return `Aura: ${HEROES[hero].aura} · ${what}`;
}

const CHIPS: readonly (readonly [number, string])[] = [
  [AURA_BITS.bulwark, HEROES.bastion.aura],
  [AURA_BITS.wellspring, HEROES.tide.aura],
  [AURA_BITS.gust, HEROES.gale.aura],
];

/** The auras I stand in, as chip names, always in the order Bulwark, Wellspring, Gust. */
export function auraChips(mask: number): string[] {
  const out: string[] = [];
  for (const [bit, name] of CHIPS) if ((mask & bit) !== 0) out.push(name);
  return out;
}
