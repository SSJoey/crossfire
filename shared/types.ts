/** Types and protocol constants shared by client and server. */

export const ROOM_NAME = 'hold';
/** Test-only load room, registered only with CROSSFIRE_LOAD_ROOM=1. */
export const LOAD_ROOM_NAME = 'hold_load';

/** Letters used in room codes (4 letters, no I or O to avoid confusion with 1 and 0). */
export const ROOM_CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export type HeroStatus = 'standing' | 'downed' | 'dead';
export type Phase = 'lobby' | 'running' | 'ended';
/** 'intermission': the passive pick after every 3rd cleared wave (stage 1d). */
export type WaveState = 'spawning' | 'break' | 'intermission';

/** Ability ids an input can carry: nothing, the Q zone, the E utility, or R (use the Crate slot). */
export const CAST_IDS = ['none', 'q', 'e', 'r'] as const;
export type CastId = (typeof CAST_IDS)[number];

/** The four power-ups a crate can hold (stage 1d). */
export const PICKUP_IDS = ['gun', 'mortar', 'steroids', 'flak'] as const;
export type PickupId = (typeof PICKUP_IDS)[number];
/** What a hero has armed after R: the gun (clicks shoot it) or the mortar (the next click marks). */
export type ArmedId = '' | 'gun' | 'mortar';

/** The eight permanent passives picked at intermissions (stage 1d; names in shared/heroes.ts). */
export const PASSIVE_IDS = ['vigor', 'swift', 'might', 'haste', 'mend', 'rescue', 'reach', 'grit'] as const;
export type PassiveId = (typeof PASSIVE_IDS)[number];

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
  /** F held (revive). */
  revive: boolean;
  /**
   * A one-shot cast: 'q' in the input after Q is released, 'e' or 'r' in the input after E or
   * R is pressed, otherwise 'none'. The server drops a cast it refuses (it is never queued).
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
  /** Host only: add one bot player (lobby only). */
  addBot: 'addBot',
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
  /** Same gate as debugHero (stage 1d.2): `{}` ends the current wave and starts an intermission. */
  debugIntermission: 'debugIntermission',
  /** A player in the run (Esc) or the host page, during a run: freeze everything (stage 1b.3). */
  pause: 'pause',
  /** Host only, while paused. */
  resume: 'resume',
  /** Player only, during an intermission, not paused: `{ index: 0 | 1 | 2 }` of their offers. */
  choosePassive: 'choosePassive',
} as const;

export interface ChoosePassiveMessage {
  index: number;
}

/** Bits of `EnemyState.fx`: status effects the client shows. */
export const ENEMY_FX = {
  slowed: 1,
  stunned: 2,
  burning: 4,
  /** Steam burst (stage 1c). */
  blinded: 8,
  /** Mud (stage 1c). */
  rooted: 16,
} as const;

/** Server → client message types. */
export const SERVER_MSG = {
  ended: 'ended',
} as const;

export interface RunEndedMessage {
  wave: number;
  durationSec: number;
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
} as const;

/** WebSocket close codes the server uses (Colyseus reserves 4000–4010). */
export const CLOSE = {
  flood: 4020,
  kicked: 4021,
} as const;
