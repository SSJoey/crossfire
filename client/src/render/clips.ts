import { HERO_IDS, HEROES, type HeroId } from '@crossfire/shared/heroes';
import type { EnemyKind } from '@crossfire/shared/types';

/** Model files written by tools/assets.mjs into client/public/models/. */
export const MODEL_FILES = {
  /** One file per hero (stage 2c.2); render/assets.ts loads the playable ones until 2c.3. */
  heroes: Object.fromEntries(HERO_IDS.map((id) => [id, HEROES[id].file])) as Record<HeroId, string>,
  heroAnims: 'hero-anims.glb',
  /** One skeleton per enemy kind, with its weapons (stage 1e.2). */
  enemies: {
    rusher: 'Skeleton_Minion.glb',
    brute: 'Skeleton_Warrior.glb',
    ranged: 'Skeleton_Mage.glb',
    boss: 'Skeleton_Boss.glb',
  } satisfies Record<EnemyKind, string>,
  skeletonAnims: 'skeleton-anims.glb',
} as const;

/** Hero clips the client plays (KayKit Adventurers names; every hero model shares them). */
export const HERO_CLIP = {
  idle: 'Idle',
  run: 'Running_A',
  shoot: 'Spellcast_Shoot',
  hit: 'Hit_A',
  lieDown: 'Lie_Down',
  lieIdle: 'Lie_Idle',
  standUp: 'Lie_StandUp',
  death: 'Death_A',
  chop: '1H_Melee_Attack_Chop',
  dualChop: 'Dualwield_Melee_Attack_Chop',
  crossbow: '1H_Ranged_Shoot',
  raise: 'Spellcast_Raise',
  block: 'Block',
  dodge: 'Dodge_Forward',
  /** Both casters of a combo (stage 1c.2). */
  cheer: 'Cheer',
  /** Calling in a mortar strike (stage 1d.2). */
  throw: 'Throw',
  // Stage 2c.2 (JCCJ, 2026-11-15): the new heroes' swings, shots and casts; 2c.3 maps them in
  // HERO_ANIM (Brand slice, Quarry 2H shot and long cast, Surge 2H slice and chop, Zephyr long cast).
  slice: '1H_Melee_Attack_Slice_Diagonal',
  crossbow2h: '2H_Ranged_Shoot',
  slice2h: '2H_Melee_Attack_Slice',
  chop2h: '2H_Melee_Attack_Chop',
  castLong: 'Spellcast_Long',
} as const;

export interface HeroAnims {
  attack: string;
  q: string;
  /** null: the E has no clip (Flame step is instant). */
  e: string | null;
}

/** Per-hero clips for the basic attack, Q and E (NOTES.md 2026-11-09, 1b.2 answer 2). */
export const HERO_ANIM: Readonly<Record<HeroId, HeroAnims>> = {
  ember: { attack: HERO_CLIP.shoot, q: HERO_CLIP.raise, e: null },
  bastion: { attack: HERO_CLIP.chop, q: HERO_CLIP.chop, e: HERO_CLIP.block },
  tide: { attack: HERO_CLIP.crossbow, q: HERO_CLIP.raise, e: HERO_CLIP.raise },
  gale: { attack: HERO_CLIP.dualChop, q: HERO_CLIP.chop, e: HERO_CLIP.dodge },
  // Stand-ins (stage 2c.1, NOTES.md 2026-11-15): the element partner's clips, so the table covers
  // every id. These heroes can't be picked yet; 2c.3 replaces these rows.
  brand: { attack: HERO_CLIP.chop, q: HERO_CLIP.chop, e: HERO_CLIP.dodge },
  quarry: { attack: HERO_CLIP.crossbow, q: HERO_CLIP.raise, e: HERO_CLIP.raise },
  surge: { attack: HERO_CLIP.chop, q: HERO_CLIP.chop, e: HERO_CLIP.block },
  zephyr: { attack: HERO_CLIP.shoot, q: HERO_CLIP.raise, e: null },
};

/**
 * Stage 2c.1 stand-in: the playable hero whose model and art a not-yet-playable hero borrows on
 * the client, so nothing can crash if one ever shows up. 2c.3 removes it.
 */
export const STAND_IN: Readonly<Record<HeroId, HeroId>> = {
  ember: 'ember',
  bastion: 'bastion',
  tide: 'tide',
  gale: 'gale',
  brand: 'ember',
  quarry: 'bastion',
  surge: 'tide',
  zephyr: 'gale',
};

/** Power-up clips, the same for every hero (look test): the gun shot and the mortar call. */
export const CRATE_ANIM = {
  gun: HERO_CLIP.crossbow,
  mortar: HERO_CLIP.throw,
  gunSpeed: 2.2,
  mortarSpeed: 1.5,
} as const;

/** Skeleton clips the client plays (KayKit Skeletons names). */
export const SKELETON_CLIP = {
  spawn: 'Spawn_Ground_Skeletons',
  walk: 'Walking_D_Skeletons',
  idle: 'Idle_Combat',
  attack: '1H_Melee_Attack_Chop',
  hit: 'Hit_A',
  death: 'Death_A',
  /** Stage 1e.2: the ranged wind-up, the boss slam, its heavy swing and its summon. */
  cast: 'Spellcast_Shoot',
  slam: '1H_Melee_Attack_Jump_Chop',
  heavy: '2H_Melee_Attack_Chop',
  summon: 'Spellcast_Summon',
} as const;

export const HERO_CLIPS: readonly string[] = Object.values(HERO_CLIP);
export const SKELETON_CLIPS: readonly string[] = Object.values(SKELETON_CLIP);
