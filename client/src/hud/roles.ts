import { ELEMENT_COLOR, HEROES, isHeroId } from '@crossfire/shared/heroes';
import { cssColor } from './colors';

/**
 * Stage P1a (JCCJ 2026-12-06 point 5): "Ranged · Fire" beside each name in the lobby's player
 * list, in the element's colour. An unknown hero gets an empty label.
 */
export function roleLabel(hero: string): { text: string; color: string } {
  if (!isHeroId(hero)) return { text: '', color: '' };
  const h = HEROES[hero];
  const style = h.style === 'ranged' ? 'Ranged' : 'Melee';
  const element = h.element.charAt(0).toUpperCase() + h.element.slice(1);
  return { text: `${style} · ${element}`, color: cssColor(ELEMENT_COLOR[h.element]) };
}
