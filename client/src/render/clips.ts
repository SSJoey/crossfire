import { HERO_IDS, HEROES, type HeroId } from '@crossfire/shared/heroes';
import type { EnemyKind } from '@crossfire/shared/types';

/** Model files written by tools/assets.mjs into client/public/models/. */
export const MODEL_FILES = {
  /** One file per hero (stage 2c.2); render/assets.ts loads all eight (2c.3). */
  heroes: Object.fromEntries(HERO_IDS.map((id) => [id, HEROES[id].file])) as Record<HeroId, string>,
  heroAnims: 'hero-anims.glb',
  /** One skeleton per enemy kind, with its weapons (stage 1e.2). */
  enemies: {
    rusher: 'Skeleton_Minion.glb',
    brute: 'Skeleton_Warrior.glb',
    ranged: 'Skeleton_Mage.glb',
    boss: 'Skeleton_Boss.glb',
    // Stage 3h: the shieldbearer (Minion + large shield), archer and assassin (both Rogues).
    shield: 'Skeleton_Shield.glb',
    archer: 'Skeleton_Archer.glb',
    assassin: 'Skeleton_Assassin.glb',
    // Stage 3i: the revenant (Warrior, one blade, tinted) and the bone priest (Mage, tinted).
    revenant: 'Skeleton_Revenant.glb',
    priest: 'Skeleton_Priest.glb',
    // Stage M1: the plain Mage's file until M2 gives the Mortar Mage its own (tinted) one.
    mortarMage: 'Skeleton_Mage.glb',
  } satisfies Record<EnemyKind, string>,
  /** Stage 3h: the archer's arrow in flight (static). */
  enemyArrow: 'Skeleton_Arrow.glb',
  skeletonAnims: 'skeleton-anims.glb',
  /** Stage 3a: the citadel (KayKit Medieval Hexagon castle, green) and its ruin after a fall. */
  citadel: 'Citadel.glb',
  citadelRuin: 'Citadel_Ruin.glb',
  /** Stage 3c: the Three gates wall (KayKit Medieval Hexagon): a straight piece and a gate tower. */
  wall: 'Wall.glb',
  tower: 'Wall_Tower.glb',
  /** Stage 3d: the sentry turret's crossbow (KayKit Adventurers' prop), on a post drawn in code. */
  sentry: 'Sentry_Crossbow.glb',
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
  // Stage 2c.2 (JCCJ, 2026-11-15): the new heroes' swings, shots and casts (HERO_ANIM, 2c.3).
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
  /** Stage 2e.2: the ultimate's cast (kept clips only, no asset change). */
  u: string;
}

/** Per-hero clips for the basic attack, Q, E (NOTES.md 2026-11-09, 1b.2 answer 2) and the ultimate (2e.2). */
export const HERO_ANIM: Readonly<Record<HeroId, HeroAnims>> = {
  ember: { attack: HERO_CLIP.shoot, q: HERO_CLIP.raise, e: null, u: HERO_CLIP.raise },
  bastion: { attack: HERO_CLIP.chop, q: HERO_CLIP.chop, e: HERO_CLIP.block, u: HERO_CLIP.block },
  tide: { attack: HERO_CLIP.crossbow, q: HERO_CLIP.raise, e: HERO_CLIP.raise, u: HERO_CLIP.raise },
  gale: { attack: HERO_CLIP.dualChop, q: HERO_CLIP.chop, e: HERO_CLIP.dodge, u: HERO_CLIP.dualChop },
  // Stage 2c.3: the mapping from the 2c.2 notes (NOTES.md 2026-11-15, answer 3).
  brand: { attack: HERO_CLIP.slice, q: HERO_CLIP.chop, e: HERO_CLIP.dodge, u: HERO_CLIP.cheer },
  quarry: { attack: HERO_CLIP.crossbow2h, q: HERO_CLIP.raise, e: HERO_CLIP.castLong, u: HERO_CLIP.chop2h },
  surge: { attack: HERO_CLIP.slice2h, q: HERO_CLIP.chop2h, e: HERO_CLIP.block, u: HERO_CLIP.chop2h },
  zephyr: { attack: HERO_CLIP.shoot, q: HERO_CLIP.castLong, e: HERO_CLIP.raise, u: HERO_CLIP.castLong },
};

/** Target heights in metres (look test; the new four from stage 2c.3). */
export const HERO_HEIGHT: Readonly<Record<HeroId, number>> = {
  ember: 1.85,
  bastion: 1.85,
  tide: 1.8,
  gale: 1.8,
  brand: 1.9,
  quarry: 1.8,
  surge: 1.85,
  zephyr: 1.85,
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
  /** Stage 3h: the archer's aim and shot, the assassin's tell and dash, the shield's block. */
  aim: '1H_Ranged_Aiming',
  shoot: '1H_Ranged_Shoot',
  lunge: 'Block',
  dash: 'Dodge_Forward',
  blockHit: 'Block_Hit',
  /** Stage 3i: the revenant's collapse and its rise; the bone priest's pulse and raise. */
  collapse: 'Death_C_Skeletons',
  resurrect: 'Death_C_Skeletons_Resurrect',
  raise: 'Spellcast_Raise',
} as const;

export const HERO_CLIPS: readonly string[] = Object.values(HERO_CLIP);
export const SKELETON_CLIPS: readonly string[] = Object.values(SKELETON_CLIP);
