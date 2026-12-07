import { TUNING, type Tuning } from './tuning';
import {
  clampLevel,
  HERO_LEVEL_FIELDS,
  levelMul,
  scaleFields,
  ZONE_LEVEL_FIELDS,
  type LevelField,
} from './rules/levels';
import type { PickupId } from './types';

/**
 * The heroes: the four of Phase 1 (stage 1b; NOTES.md 2026-11-09), then the four of stage 2c
 * (NOTES.md 2026-11-15). Names, element, attack style and art live here; every number lives in
 * `TUNING.heroes` and is read through `heroKit`.
 */
export const HERO_IDS = ['ember', 'bastion', 'tide', 'gale', 'brand', 'quarry', 'surge', 'zephyr'] as const;
export type HeroId = (typeof HERO_IDS)[number];

/**
 * Q zone ids (stage 2c): one per hero. Each has its effect numbers in `TUNING.zones[id]`. The
 * first four are the element zones of Phase 1; combos still read only the element and style.
 */
export const ZONE_IDS = ['fire', 'earth', 'water', 'air', 'flashpoint', 'rockfall', 'rain', 'storm'] as const;
export type ZoneId = (typeof ZONE_IDS)[number];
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
 * Stage 3b (NOTES.md 2026-11-21): the citadel power each element gives, its name and the short
 * label on the bar's chips. Names, not tuning (the numbers are `TUNING.citadel.powers`).
 */
export const CITADEL_POWERS: Readonly<Record<Element, { name: string; short: string }>> = {
  fire: { name: 'Firebolts', short: 'Fire' },
  earth: { name: 'Stone ward', short: 'Stone' },
  water: { name: 'Spring', short: 'Spring' },
  air: { name: 'Gale pulse', short: 'Gale' },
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
  /**
   * The model file tools/assets.mjs writes for this hero (stage 2c.2): two heroes can share a
   * body, so each has its own file.
   */
  file: string;
  /** Model parts kept by the asset pipeline (everything else is dropped). */
  props: readonly string[];
  /** Colour multiplied over the whole model (Tide's blue recolour), or null. */
  tint: number | null;
  basicAttack: string;
  /** The Q zone's name (shown in the HUD). */
  zone: string;
  /** The Q zone's effect (stage 2c): which `TUNING.zones` block and server rule it uses. */
  zoneId: ZoneId;
  utility: string;
  passive: string;
  /** The aura around the hero (stage 1d.3); numbers in `TUNING.heroes[id].aura`. */
  aura: string;
  /** The level-3 ultimate (stage 2e); numbers in `TUNING.ultimates`. */
  ultimate: string;
}

export const HEROES: Readonly<Record<HeroId, HeroDef>> = {
  ember: {
    id: 'ember',
    name: 'Ember',
    element: 'fire',
    style: 'ranged',
    model: 'Mage',
    file: 'Mage.glb',
    props: ['2H_Staff'],
    tint: null,
    basicAttack: 'Fire bolt',
    zone: 'Fire zone',
    zoneId: 'fire',
    utility: 'Flame step',
    passive: 'Kindle',
    aura: 'Kindling',
    ultimate: 'Meteor',
  },
  bastion: {
    id: 'bastion',
    name: 'Bastion',
    element: 'earth',
    style: 'melee',
    model: 'Knight',
    file: 'Knight.glb',
    props: ['1H_Sword', 'Round_Shield'],
    tint: null,
    basicAttack: 'Sword chop',
    zone: 'Quake slam',
    zoneId: 'earth',
    utility: 'Stone skin',
    passive: 'Retribution',
    aura: 'Bulwark',
    ultimate: 'Fortress',
  },
  tide: {
    id: 'tide',
    name: 'Tide',
    element: 'water',
    style: 'ranged',
    model: 'Rogue_Hooded',
    file: 'Rogue_Hooded.glb',
    props: ['1H_Crossbow'],
    tint: 0xa9c6ff,
    basicAttack: 'Water bolt',
    zone: 'Tidal pool',
    zoneId: 'water',
    utility: 'Mending wave',
    passive: 'Sapping bolts',
    aura: 'Wellspring',
    ultimate: 'High tide',
  },
  gale: {
    id: 'gale',
    name: 'Gale',
    element: 'air',
    style: 'melee',
    model: 'Rogue',
    file: 'Rogue.glb',
    props: ['Knife', 'Knife_Offhand'],
    tint: null,
    basicAttack: 'Twin daggers',
    zone: 'Cyclone',
    zoneId: 'air',
    utility: 'Gust dash',
    passive: 'Shred',
    aura: 'Gust',
    ultimate: 'Flurry',
  },
  // ---- stage 2c (NOTES.md 2026-11-15): looks from the plan; tints from the 2c.3 answers ----
  brand: {
    id: 'brand',
    name: 'Brand',
    element: 'fire',
    style: 'melee',
    model: 'Barbarian',
    file: 'Barbarian.glb',
    props: ['1H_Axe', 'shield_spikes'],
    tint: null,
    basicAttack: 'Axe chop',
    zone: 'Flashpoint',
    zoneId: 'flashpoint',
    utility: 'Charge',
    passive: 'Bloodfire',
    aura: 'Kindled fury',
    ultimate: 'Inferno',
  },
  quarry: {
    id: 'quarry',
    name: 'Quarry',
    element: 'earth',
    style: 'ranged',
    model: 'Rogue',
    file: 'Rogue_Quarry.glb',
    props: ['2H_Crossbow'],
    tint: 0xe8d0a0,
    basicAttack: 'Stone bolt',
    zone: 'Rockfall',
    zoneId: 'rockfall',
    utility: 'Spike line',
    passive: 'Shrapnel',
    aura: 'Prospector',
    ultimate: 'Rampart',
  },
  surge: {
    id: 'surge',
    name: 'Surge',
    element: 'water',
    style: 'melee',
    model: 'Knight',
    file: 'Knight_Surge.glb',
    props: ['axe_2handed'],
    tint: 0x8fb4ff,
    basicAttack: 'Axe cleave',
    zone: 'Healing rain',
    zoneId: 'rain',
    utility: 'Tidal guard',
    passive: 'Lifetide',
    aura: 'Mist',
    ultimate: 'Freeze',
  },
  zephyr: {
    id: 'zephyr',
    name: 'Zephyr',
    element: 'air',
    style: 'ranged',
    model: 'Mage',
    file: 'Mage_Zephyr.glb',
    props: ['1H_Wand', 'Spellbook_open'],
    tint: 0xe4ecff,
    basicAttack: 'Wind bolt',
    zone: 'Storm cell',
    zoneId: 'storm',
    utility: 'Wind wall',
    passive: 'Ricochet',
    aura: 'Piercing winds',
    ultimate: 'Jet stream',
  },
};

/** True only for one of the hero ids (own keys only: `__proto__` and friends fail). */
export function isHeroId(x: unknown): x is HeroId {
  return typeof x === 'string' && (HERO_IDS as readonly string[]).includes(x);
}

export type HeroKit<H extends HeroId = HeroId> = Tuning['heroes'][H];

/**
 * Scaled copies per level, keyed by the base block (so a test tuning gets its own). Index 0 is
 * level 2. Built on first use; kits are read-only after that.
 */
const levelCache = new WeakMap<object, object[]>();

function atLevel<T extends object>(base: T, fields: readonly LevelField[], level: number, t: Tuning): T {
  const l = clampLevel(level, t);
  if (l === 1) return base;
  let list = levelCache.get(base);
  if (!list) {
    list = [];
    for (let k = 2; k <= t.levels.max; k++) list.push(scaleFields(base, fields, levelMul(k, t)));
    levelCache.set(base, list);
  }
  return list[l - 2] as T;
}

/**
 * A hero's numbers at a level (stage 2d, NOTES.md 2026-11-16). Every kit number is read through
 * here. Level 1 is the tuning block itself; levels 2 and 3 are precomputed copies with the fields
 * in `HERO_LEVEL_FIELDS` scaled, so reading them allocates nothing.
 */
export function heroKit<H extends HeroId>(id: H, level = 1, t: Tuning = TUNING): HeroKit<H> {
  return atLevel(t.heroes[id], HERO_LEVEL_FIELDS[id], level, t);
}

export type ZoneKit<Z extends ZoneId = ZoneId> = Tuning['zones'][Z];

/** A Q zone's effect numbers at its caster's level when cast (stage 2d), like `heroKit`. */
export function zoneKit<Z extends ZoneId>(id: Z, level = 1, t: Tuning = TUNING): ZoneKit<Z> {
  return atLevel(t.zones[id], ZONE_LEVEL_FIELDS[id], level, t);
}

/** The numbers of a dash E (stage 2c): Gale's Gust dash and Brand's Charge. */
export interface DashKit {
  distance: number;
  durationSec: number;
  /** Enemies whose circle comes within this of the hero's path are hit (once per dash). */
  pathWidth: number;
}

/**
 * A hero's dash numbers (its utility block), or null if its E isn't a dash. The server's dash and own-hero
 * prediction both read it, so they agree (stage 2c.1).
 */
export function dashKit(id: HeroId, t: Tuning = TUNING): DashKit | null {
  // The kit's own block (no allocation: the server reads it every dash tick).
  return id === 'gale' || id === 'brand' ? t.heroes[id].utility : null;
}

/**
 * The ten combos (stage 1c; element-based since stage C1). When two different players' zones
 * overlap within the window, they fuse: the element pair picks the combo (its effect) and its fixed
 * shape (shared/rules/combos.ts), whatever the heroes' attack styles. Six pairs are cross-element;
 * four are signatures (the same element twice). Names and colours are art; every number lives in
 * `TUNING.combos`.
 */
export const COMBO_IDS = [
  'steam',
  'magma',
  'firestorm',
  'mud',
  'squall',
  'dustDevil',
  'conflagration',
  'landslide',
  'deluge',
  'hurricaneCombo',
] as const;
export type ComboId = (typeof COMBO_IDS)[number];
/**
 * blind: no walking, no swings. burn/storm: damage (storm's zone also drifts). root: no walking.
 * conflagration: deaths inside burst (Flashpoint's rule). landslide: a stun and +30% damage taken.
 * deluge: enemies slowed, allies healed. (Hurricane is a `pull` that throws everything out at its end.)
 * none: only the generic rate (no combo uses it since C2).
 */
export type ComboEffect =
  'blind' | 'burn' | 'storm' | 'root' | 'push' | 'pull' | 'conflagration' | 'landslide' | 'deluge' | 'none';
/** Same three shapes as `ComboShape` in shared/rules/combos.ts. */
export type ComboShapeId = 'line' | 'burst' | 'zone';

export interface ComboDef {
  id: ComboId;
  name: string;
  effect: ComboEffect;
  /** Fixed per pair (C1): Steam burst is a burst, Squall a line, the rest 5 s zones. */
  shape: ComboShapeId;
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
    shape: 'burst',
    elements: ['fire', 'water'],
    colors: [0xffffff, 0xa8dcff],
    what: 'enemies miss',
  },
  magma: {
    id: 'magma',
    name: 'Magma',
    effect: 'burn',
    shape: 'zone',
    elements: ['earth', 'fire'],
    colors: [0xff4a10, 0xffb020],
    what: 'burns the ground',
  },
  firestorm: {
    id: 'firestorm',
    name: 'Firestorm',
    effect: 'storm',
    shape: 'zone',
    elements: ['air', 'fire'],
    colors: [0xff7a2b, 0xfff0b0],
    what: 'hunts the horde',
  },
  mud: {
    id: 'mud',
    name: 'Mud',
    effect: 'root',
    shape: 'zone',
    elements: ['earth', 'water'],
    colors: [0x8a6438, 0x5a86b0],
    what: 'roots them',
  },
  squall: {
    id: 'squall',
    name: 'Squall',
    effect: 'push',
    shape: 'line',
    elements: ['air', 'water'],
    colors: [0x8fd8ff, 0xffffff],
    what: 'blasts them back',
  },
  dustDevil: {
    id: 'dustDevil',
    name: 'Dust devil',
    effect: 'pull',
    shape: 'zone',
    elements: ['air', 'earth'],
    colors: [0xd9b87a, 0xf5e6c0],
    what: 'drags them in',
  },
  conflagration: {
    id: 'conflagration',
    name: 'Conflagration',
    effect: 'conflagration',
    shape: 'zone',
    elements: ['fire', 'fire'],
    colors: [0xff3a1a, 0xfff0d0],
    what: 'sets everything ablaze',
  },
  landslide: {
    id: 'landslide',
    name: 'Landslide',
    effect: 'landslide',
    shape: 'zone',
    elements: ['earth', 'earth'],
    colors: [0xb08a50, 0x6b4a28],
    what: 'buries them',
  },
  deluge: {
    id: 'deluge',
    name: 'Deluge',
    effect: 'deluge',
    shape: 'zone',
    elements: ['water', 'water'],
    colors: [0x3ac8e8, 0xd8f6ff],
    what: 'floods the field',
  },
  hurricaneCombo: {
    id: 'hurricaneCombo',
    name: 'Hurricane',
    effect: 'pull',
    shape: 'zone',
    elements: ['air', 'air'],
    colors: [0xdff3ff, 0x8fb8e8],
    what: 'a storm of its own',
  },
};

/** Power-up names for the crate tag and the Crate slot (stage 1d; look test). Text, not tuning. */
export const PICKUPS: Readonly<Record<PickupId, { name: string; text: string }>> = {
  gun: { name: 'Gun', text: '30 shots replace your attack' },
  mortar: { name: 'Mortar strike', text: 'click the ground to call it in' },
  steroids: { name: 'Steroids', text: 'restores 40% health' },
  flak: { name: 'Flak vest', text: 'takes far less damage for 8 s' },
  // Stage 3d.
  magnet: { name: 'Magnet', text: 'click a downed teammate, a crate or an enemy to pull it in' },
  turret: { name: 'Sentry turret', text: 'shoots nearby enemies for 15 s' },
  rockets: { name: 'Rocket launcher', text: '3 rockets that blow up what they hit' },
  amphetamines: { name: 'Amphetamines', text: 'run 30% faster for 8 s' },
};

export function isPickupId(x: unknown): x is PickupId {
  return typeof x === 'string' && Object.prototype.hasOwnProperty.call(PICKUPS, x);
}
