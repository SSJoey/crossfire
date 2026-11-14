import { TUNING, type Tuning } from './tuning';
import type { PickupId } from './types';

/**
 * The four Phase 1 heroes (stage 1b; NOTES.md 2026-11-09). Names, element, attack style and
 * art live here; every number lives in `TUNING.heroes` and is read through `heroKit`.
 */
export const HERO_IDS = ['ember', 'bastion', 'tide', 'gale'] as const;
export type HeroId = (typeof HERO_IDS)[number];
export const ELEMENT_IDS = ['fire', 'earth', 'water', 'air'] as const;
export type Element = (typeof ELEMENT_IDS)[number];

/**
 * The collision radius every hero kit shares (a test checks it). The shared movement rules use it
 * as the default, so client prediction and the server agree. Stage 2b.1.
 */
export const HERO_RADIUS = TUNING.heroes.ember.radius;

/** Element colours for auras, bolts and zones (look test). Art, not tuning. */
export const ELEMENT_COLOR: Readonly<Record<Element, number>> = {
  fire: 0xff6a2b,
  earth: 0xc9934a,
  water: 0x3fa7ff,
  air: 0xbdf5ff,
};

/**
 * Player colours (stage 1f): ground ring, name tag and team panel. One per seat, given in join
 * order (`nextColor`). None is gold (my own ring's outline), an element colour or enemy violet.
 * Art, not tuning.
 */
export const PLAYER_COLORS: readonly number[] = [
  0xff4d6d, // red
  0x3ddc84, // green
  0x4f6bff, // royal blue
  0xff8fd0, // pink
  0xb8f040, // lime
  0x22c7b8, // teal
  0xf5f5f5, // white
  0xd65cff, // magenta
];

/** An element as the byte synced in `BoltState.element`. */
export function elementIndex(el: Element): number {
  return ELEMENT_IDS.indexOf(el);
}

/** The element of a synced byte (an unknown byte reads as fire). */
export function elementAt(i: number): Element {
  return ELEMENT_IDS[i] ?? 'fire';
}
export type AttackStyle = 'ranged' | 'melee';

export interface HeroDef {
  id: HeroId;
  name: string;
  element: Element;
  style: AttackStyle;
  /** KayKit Adventurers model. */
  model: string;
  /** Model parts kept by the asset pipeline (everything else is dropped). */
  props: readonly string[];
  /** Colour multiplied over the whole model (Tide's blue recolour), or null. */
  tint: number | null;
  basicAttack: string;
  zone: string;
  utility: string;
  passive: string;
  /** The aura around the hero (stage 1d.3); numbers in `TUNING.heroes[id].aura`. */
  aura: string;
}

export const HEROES: Readonly<Record<HeroId, HeroDef>> = {
  ember: {
    id: 'ember',
    name: 'Ember',
    element: 'fire',
    style: 'ranged',
    model: 'Mage',
    props: ['2H_Staff'],
    tint: null,
    basicAttack: 'Fire bolt',
    zone: 'Fire zone',
    utility: 'Flame step',
    passive: 'Kindle',
    aura: 'Heat',
  },
  bastion: {
    id: 'bastion',
    name: 'Bastion',
    element: 'earth',
    style: 'melee',
    model: 'Knight',
    props: ['1H_Sword', 'Round_Shield'],
    tint: null,
    basicAttack: 'Sword chop',
    zone: 'Quake slam',
    utility: 'Stone skin',
    passive: 'Steadfast',
    aura: 'Bulwark',
  },
  tide: {
    id: 'tide',
    name: 'Tide',
    element: 'water',
    style: 'ranged',
    model: 'Rogue_Hooded',
    props: ['1H_Crossbow'],
    tint: 0xa9c6ff,
    basicAttack: 'Water bolt',
    zone: 'Tidal pool',
    utility: 'Mending wave',
    passive: 'Undertow',
    aura: 'Wellspring',
  },
  gale: {
    id: 'gale',
    name: 'Gale',
    element: 'air',
    style: 'melee',
    model: 'Rogue',
    props: ['Knife', 'Knife_Offhand'],
    tint: null,
    basicAttack: 'Twin daggers',
    zone: 'Cyclone',
    utility: 'Gust dash',
    passive: 'Tailwind',
    aura: 'Gust',
  },
};

/** True only for one of the four hero ids (own keys only: `__proto__` and friends fail). */
export function isHeroId(x: unknown): x is HeroId {
  return typeof x === 'string' && (HERO_IDS as readonly string[]).includes(x);
}

export type HeroKit<H extends HeroId = HeroId> = Tuning['heroes'][H];

/**
 * A hero's numbers at a level. Every kit number is read through here, so in-run XP (parked,
 * NOTES.md 2026-11-09) can scale them later. Phase 1 has no levels: `level` is always 1.
 */
export function heroKit<H extends HeroId>(id: H, _level = 1, t: Tuning = TUNING): HeroKit<H> {
  return t.heroes[id];
}

/**
 * The six combos (stage 1c; look test). When two different players' zones of different elements
 * overlap within the window, they fuse: the element pair picks the combo (its effect), the two
 * heroes' attack styles pick the shape (shared/rules/combos.ts). Names and colours are art; every
 * number lives in `TUNING.combos`.
 */
export const COMBO_IDS = ['steam', 'magma', 'firestorm', 'mud', 'squall', 'dustDevil'] as const;
export type ComboId = (typeof COMBO_IDS)[number];
/** blind: no walking, no swings. burn/storm: damage (storm's zone also drifts). root: no walking. */
export type ComboEffect = 'blind' | 'burn' | 'storm' | 'root' | 'push' | 'pull';

export interface ComboDef {
  id: ComboId;
  name: string;
  effect: ComboEffect;
  elements: readonly [Element, Element];
  /** Two effect colours (look test). */
  colors: readonly [number, number];
  /** Popup line (look test). */
  what: string;
}

export const COMBOS: Readonly<Record<ComboId, ComboDef>> = {
  steam: {
    id: 'steam',
    name: 'Steam burst',
    effect: 'blind',
    elements: ['fire', 'water'],
    colors: [0xffffff, 0xa8dcff],
    what: 'enemies miss',
  },
  magma: {
    id: 'magma',
    name: 'Magma',
    effect: 'burn',
    elements: ['earth', 'fire'],
    colors: [0xff4a10, 0xffb020],
    what: 'burns the ground',
  },
  firestorm: {
    id: 'firestorm',
    name: 'Firestorm',
    effect: 'storm',
    elements: ['air', 'fire'],
    colors: [0xff7a2b, 0xfff0b0],
    what: 'hunts the horde',
  },
  mud: {
    id: 'mud',
    name: 'Mud',
    effect: 'root',
    elements: ['earth', 'water'],
    colors: [0x8a6438, 0x5a86b0],
    what: 'roots them',
  },
  squall: {
    id: 'squall',
    name: 'Squall',
    effect: 'push',
    elements: ['air', 'water'],
    colors: [0x8fd8ff, 0xffffff],
    what: 'blasts them back',
  },
  dustDevil: {
    id: 'dustDevil',
    name: 'Dust devil',
    effect: 'pull',
    elements: ['air', 'earth'],
    colors: [0xd9b87a, 0xf5e6c0],
    what: 'drags them in',
  },
};

/** Power-up names for the crate tag and the Crate slot (stage 1d; look test). Text, not tuning. */
export const PICKUPS: Readonly<Record<PickupId, { name: string; text: string }>> = {
  gun: { name: 'Gun', text: '30 shots replace your attack' },
  mortar: { name: 'Mortar strike', text: 'click the ground to call it in' },
  steroids: { name: 'Steroids', text: 'restores 40% health' },
  flak: { name: 'Flak vest', text: 'takes far less damage for 8 s' },
};

export function isPickupId(x: unknown): x is PickupId {
  return typeof x === 'string' && Object.prototype.hasOwnProperty.call(PICKUPS, x);
}
