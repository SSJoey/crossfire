import { HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { SoundName } from '../sound/recipes';
import { cdFrac } from './abilities';

/**
 * Stage 2e.2: the client side of ultimates (NOTES.md 2026-11-17). Pure: the Space slot's look,
 * the toast text, and which sound and burst each hero's ultimate gets.
 */

export interface UltSlotView {
  /** Below the unlock level: dimmed, with the `tag`. */
  locked: boolean;
  /** Unlocked and off cooldown: the gold edge. */
  ready: boolean;
  /** Cooldown shade, 0..1 of the cooldown. */
  frac: number;
  /** "Lv 3" while locked, else ''. */
  tag: string;
}

const view: UltSlotView = { locked: true, ready: false, frac: 0, tag: '' };
const LOCK_TAG = `Lv ${TUNING.ultimates.unlockLevel}`;

/** The Space slot for my level and cooldown left. One shared object (no allocation per frame). */
export function ultSlotView(level: number, uCd: number): UltSlotView {
  const u = TUNING.ultimates;
  view.locked = !(level >= u.unlockLevel);
  view.frac = view.locked ? 0 : cdFrac(uCd, u.cooldownSec);
  view.ready = !view.locked && view.frac === 0;
  view.tag = view.locked ? LOCK_TAG : '';
  return view;
}

/**
 * Stage H4b: this hero is in a Flurry (the server moves it; my camera holds on the return point
 * and nothing is predicted).
 */
export function inFlurry(hero: string, status: string, ultT: number): boolean {
  return hero === 'gale' && status === 'standing' && ultT > 0;
}

/** "Ana: Meteor", shown to everyone when a hero casts its ultimate. */
export function ultToast(name: string, hero: HeroId): string {
  return `${name}: ${HEROES[hero].ultimate}`;
}

const ULT_SOUND: Readonly<Record<HeroId, SoundName>> = {
  ember: 'ult.meteor',
  brand: 'ult.inferno',
  bastion: 'ult.fortress',
  quarry: 'ult.rampart',
  tide: 'ult.highTide',
  surge: 'ult.freeze',
  gale: 'ult.flurry',
  zephyr: 'ult.jetStream',
};

export function ultSound(hero: HeroId): SoundName {
  return ULT_SOUND[hero];
}

export interface UltBurst {
  color: number;
  r0: number;
  r1: number;
  life: number;
  sparks: number;
  shake: number;
}

/** The one-shot cast art: a ground ring from r0 to r1 m, sparks and a camera shake. */
export function ultBurst(hero: HeroId): UltBurst {
  return TUNING.client.ult.bursts[hero];
}
