/** Types and protocol constants shared by client and server. */

export const ROOM_NAME = 'hold';
/** Test-only load room, registered only with CROSSFIRE_LOAD_ROOM=1. */
export const LOAD_ROOM_NAME = 'hold_load';

/** Letters used in room codes (4 letters, no I or O to avoid confusion with 1 and 0). */
export const ROOM_CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export type HeroStatus = 'standing' | 'downed' | 'dead';
export type Phase = 'lobby' | 'running' | 'ended';
/** `done`: past the last wave of a table without a boss (test tunings only). */
export type WaveState = 'spawning' | 'break' | 'done';

/**
 * Enemy types (stage 1e). `EnemyState.kind` syncs the index into this list. Stage 3h appends the
 * shieldbearer, archer and assassin, stage 3i the revenant and the bone priest (at the end, so the
 * older indices stay put). Stage M1 appends the Mortar Mage (index 9).
 */
export const ENEMY_KINDS = [
  'rusher',
  'brute',
  'ranged',
  'boss',
  'shield',
  'archer',
  'assassin',
  'revenant',
  'priest',
  'mortarMage',
] as const;
export type EnemyKind = (typeof ENEMY_KINDS)[number];
/**
 * What an enemy is doing. `telegraph`: marked on the ground, not yet there (stage 1e);
 * `casting`: a ranged wind-up; `slamming`: the boss's slam wind-up. Stage 3h: `aiming`, an
 * archer's locked aim; `lunging`, an assassin's dash tell; `dashing`, its dash. Stage 3i:
 * `collapsed`, a revenant down on its remains HP.
 */
export type EnemyStateName =
  | 'telegraph'
  | 'spawning'
  | 'moving'
  | 'winding'
  | 'casting'
  | 'slamming'
  | 'aiming'
  | 'lunging'
  | 'dashing'
  | 'collapsed';

/** Stage 3h: how an enemy bolt looks (`EnemyBoltState.look`): a mage's orb or an archer's arrow. */
export const ENEMY_BOLT_LOOKS = { orb: 0, arrow: 1 } as const;
/**
 * How a run ended (stage 1e): the boss died, or nobody was standing; stage 3a: or the citadel
 * fell (Citadel mode). '' while running.
 */
export type RunResult = 'won' | 'wiped' | 'fell';

/**
 * Game modes (stage 2g, JCCJ, NOTES.md 2026-11-18): the 10 waves (default), or endless (the
 * waves go on by formula after wave 10 and only a wipe ends the run). `HoldState.mode` syncs it.
 * Stage 7 (NOTES.md 2026-12-12): Holdout, with no waves: the enemies stream and get harder by the
 * minute. `holdout` is won at its time limit, `holdoutEndless` has no win.
 */
export const GAME_MODES = ['waves', 'endless', 'holdout', 'holdoutEndless'] as const;
export type GameMode = (typeof GAME_MODES)[number];

export function isGameMode(v: unknown): v is GameMode {
  return typeof v === 'string' && (GAME_MODES as readonly string[]).includes(v);
}

/**
 * Maps (stage 3c, NOTES.md 2026-11-21): Open field (today's arena, the default) or Three gates;
 * stage 3k: The Coil (Citadel mode only).
 * `HoldState.map` syncs it; `mapLayout` in `shared/rules/maps.ts` builds each one's solids.
 */
export const MAP_IDS = ['field', 'gates', 'coil', 'plateau', 'spiral'] as const;
export type MapId = (typeof MAP_IDS)[number];

export function isMapId(v: unknown): v is MapId {
  return typeof v === 'string' && (MAP_IDS as readonly string[]).includes(v);
}

/**
 * A checked `setMode` payload (stage 3a): the mode, and the citadel flag when the payload had one
 * (undefined keeps the room's current setting).
 */
export interface ModeChoice {
  mode: GameMode;
  citadel: boolean | undefined;
  /** Stage 3c: the map, when the payload had one (undefined keeps the room's current map). */
  map: MapId | undefined;
}

/**
 * Ability ids an input can carry: nothing, the Q zone, the E utility, R (use the Crate slot), the
 * ultimate (stage 2e: Space, from level 3), or the citadel overcharge (stage 3b: G).
 */
export const CAST_IDS = ['none', 'q', 'e', 'r', 'u', 'g'] as const;
export type CastId = (typeof CAST_IDS)[number];

/**
 * The power-ups a crate can hold: the four of stage 1d, then stage 3d's magnet, sentry turret,
 * rocket launcher and amphetamines. Each at even odds.
 */
export const PICKUP_IDS = [
  'gun',
  'mortar',
  'steroids',
  'flak',
  'magnet',
  'turret',
  'rockets',
  'amphetamines',
] as const;
export type PickupId = (typeof PICKUP_IDS)[number];
/**
 * What a hero has armed after R: the gun or (stage 3d) the rockets (clicks shoot them), the mortar
 * (the next click marks), or (stage 3d) the magnet (the next click that catches something pulls it).
 */
export type ArmedId = '' | 'gun' | 'mortar' | 'magnet' | 'rockets';
export const ARMED_IDS: readonly ArmedId[] = ['', 'gun', 'mortar', 'magnet', 'rockets'];

/** Stage 3d: what a hero's magnet is pulling (synced as `pullKind`). */
export const PULL_KINDS = { none: 0, hero: 1, crate: 2, enemy: 3 } as const;
export type PullKind = (typeof PULL_KINDS)[keyof typeof PULL_KINDS];
/** Stage 3d: a synced bolt's look (`BoltState.look`). */
/** Stage V1a: `citadel` is a Firebolt, so it doesn't get a hero's bold look. */
export const BOLT_LOOKS = { bolt: 0, rocket: 1, turret: 2, citadel: 3 } as const;

/**
 * Bits of `HeroState.auras` (stage 1d.3): the ally auras a hero stands in. Each kind counts once.
 */
export const AURA_BITS = {
  bulwark: 1,
  wellspring: 2,
  gust: 4,
  /** Kindled fury (Brand; stage 2c's Fury until H2). */
  kindledFury: 8,
  mist: 16,
  /** Piercing winds (Zephyr; stage 2c's Farsight until H2). */
  piercing: 32,
  /** Stage H2: Kindling (Ember) and Prospector (Quarry) work on allies now (Heat and Quicksand didn't). */
  kindling: 64,
  prospector: 128,
} as const;

/** The only gameplay message a client sends: its current controls. */
export interface InputMessage {
  /** Increases with every input; older or repeated numbers are ignored. */
  seq: number;
  /** Move vector on the XZ plane, length at most 1. */
  moveX: number;
  moveZ: number;
  /** Aim point on the ground (world coordinates). */
  aimX: number;
  aimZ: number;
  /** Basic attack held. */
  attack: boolean;
  /**
   * A one-shot cast: 'q' in the input after Q is released, 'e', 'r', 'u' or 'g' in the input after
   * E, R, Space or G (stage 3b) is pressed, otherwise 'none'. The server drops a cast it refuses (it is never queued).
   */
  cast: CastId;
  /** Q held (zone preview). */
  qHeld: boolean;
}

/** Graphics tiers a client can run at. */
export const GFX_TIERS = ['high', 'medium', 'low'] as const;
export type GfxTier = (typeof GFX_TIERS)[number];

/** A player's client performance over the last report interval (logged in the match log). */
export interface PerfReport {
  tier: GfxTier;
  /** Average frames per second over the interval. */
  fps: number;
  /** fps over the slowest 1% of the interval's frames. */
  low1: number;
  /** Canvas drawing-buffer size in device pixels. */
  w: number;
  h: number;
  /** Device pixel ratio the renderer uses. */
  dpr: number;
}

/** Client → server message types. */
export const MSG = {
  input: 'input',
  ready: 'ready',
  start: 'start',
  restart: 'restart',
  kick: 'kick',
  /** Host only: add one bot player (lobby only): `{ hero: HeroId | 'random' }` (stage 1e.3). */
  addBot: 'addBot',
  /** Host only, lobby only: `{ sessionId, hero: HeroId }` changes a bot's hero (stage 1e.3). */
  botHero: 'botHero',
  /** Host only: remove every bot player (lobby only). */
  removeBots: 'removeBots',
  /** Player only, during a run: a PerfReport. */
  perf: 'perf',
  /** Player only, lobby only: `{ hero: HeroId }`. */
  pick: 'pick',
  /** Player only, during a run, only on a server with CROSSFIRE_DEBUG=1: `{ hero: HeroId }`. */
  debugHero: 'debugHero',
  /** Same gate as debugHero (stage 1d.2): `{ kind: PickupId }` drops that crate at my feet. */
  debugCrate: 'debugCrate',
  /** Same gate as debugHero (stage 2d), no payload: raises my hero one level (to the top at most). */
  debugLevel: 'debugLevel',
  /** A player in the run (Esc) or the host page, during a run: freeze everything (stage 1b.3). */
  pause: 'pause',
  /** Host only, while paused. */
  resume: 'resume',
  /** Stage 1f: a dead player's support flare (a ping), once per wave: `{ x, z }`. */
  flare: 'flare',
  /** Stage 1f: a player's settings the server needs, any phase: `{ assist: boolean }`. */
  settings: 'settings',
  /**
   * Host only, lobby only (stage 2g): `{ mode: GameMode, citadel?: boolean, map?: MapId }` (the
   * citadel flag, stage 3a; the map, stage 3c); all kept across Back to lobby.
   */
  setMode: 'setMode',
} as const;

/** Bits of `EnemyState.fx`: status effects the client shows. */
export const ENEMY_FX = {
  slowed: 1,
  stunned: 2,
  burning: 4,
  /** Steam burst (stage 1c). */
  blinded: 8,
  /** Mud (stage 1c). */
  rooted: 16,
  /** Rockfall (stage 2c), Freeze, and Landslide (V1c): takes more damage. */
  vulnerable: 32,
  /** Stage 3h: a shieldbearer just stopped a projectile (the spark). */
  blocked: 64,
  /** Stage 3i: a bone priest just pulsed a heal or raised the dead (the ring). */
  channel: 128,
  /** Stage H4v: held or slowed by Freeze (the ice block; on the boss, frost). */
  frozen: 256,
} as const;

/** Server → client message types. */
export const SERVER_MSG = {
  ended: 'ended',
  /** Stage 2h: my own damage numbers, at most one per tick, none when empty (`NumbersMessage`). */
  numbers: 'numbers',
  /** Stage H3: this tick's effects to draw, to everyone (`rules/fx.ts`), none when empty. */
  fx: 'fx',
} as const;

/**
 * Stage 2h: one player's damage numbers from one tick, in whole numbers. Fields are left out
 * when empty. `d`: dealt, flat `[enemyUid, amount, …]`; `t`: taken by me; `h`: healed by me,
 * flat `[heroId, amount, …]` (the hero healed, me included).
 */
export interface NumbersMessage {
  d?: number[];
  t?: number;
  h?: (string | number)[];
}

/** One player's row on the end screen (stage 1f). */
export interface PlayerStats {
  name: string;
  hero: string;
  /** Index into `PLAYER_COLORS`. */
  color: number;
  kills: number;
  combos: number;
  revives: number;
  downs: number;
  /** Stage 2a: the player left the run before it ended (quit, timed out or was removed). */
  left: boolean;
}

export interface RunEndedMessage {
  wave: number;
  durationSec: number;
  /** Stage 1e. */
  result: RunResult;
  /** Stage 2g: the run's mode (an endless run ends only with 'wiped'; `wave` is the wave reached). */
  mode: GameMode;
  /** Stage 3a: Citadel mode was on ('fell' only happens then); absent reads as off. */
  citadel?: boolean;
  /** Stage 3c: the run's map; absent reads as Open field. */
  map?: MapId;
  /** Stage 1f: a row per player, those who left mid-run included. */
  players: PlayerStats[];
}

/** Messages shown to a player whose join is refused. */
export const JOIN_ERRORS = {
  full: 'The game is full: 8 players are already in.',
  inProgress: "Run in progress, you'll get in when it ends.",
  emptyName: 'Please enter a name.',
  notHost: 'The host page only works on the host laptop.',
  tooManyJoins: 'Too many join attempts. Wait a few seconds and try again.',
  notAllowed: 'Not allowed.',
  oneSeat: 'This laptop is already in the game.',
  kickedWait: 'You were removed by the host. Try again in a minute.',
  tooManyHosts: 'The host page is open in too many tabs. Close one and try again.',
} as const;

/** WebSocket close codes the server uses (Colyseus reserves 4000–4010). */
export const CLOSE = {
  flood: 4020,
  kicked: 4021,
} as const;
