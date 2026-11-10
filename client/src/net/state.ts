import type { Element, HeroId } from '@crossfire/shared/heroes';
import type { HeroStatus, Phase, WaveState } from '@crossfire/shared/types';

/**
 * The synced room state as the client sees it (decoded by the SDK, see
 * server/src/rooms/state.ts). Structural types only: the client does not import server code.
 */
export interface SyncMap<T> {
  get(key: string): T | undefined;
  forEach(cb: (value: T, key: string) => void): void;
  readonly size: number;
}

export interface PlayerView {
  name: string;
  ready: boolean;
  /** Added from the host page. */
  bot: boolean;
  /** Picked hero (stage 1b). */
  hero: HeroId;
}

export interface HeroView {
  name: string;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  status: HeroStatus;
  bleedOut: number;
  reviveProgress: number;
  lastSeq: number;
  hero: HeroId;
  /** Q and E cooldowns left (s). */
  qCd: number;
  eCd: number;
  stoneSkin: boolean;
  dashing: boolean;
  /** What the hero last did ('attack', 'q', 'e' or ''), with a counter that changes each time. */
  act: string;
  actSeq: number;
  /** Stage 1d: the crate in the slot ('' = none), what is armed, gun shots left, flak time left. */
  crate: string;
  armed: string;
  ammo: number;
  flakT: number;
  /** Move speed multiplier from passives (own-hero prediction). */
  speedMul: number;
  /** Passive id → times taken this run. */
  passives: SyncMap<number>;
  /** This intermission's offers (passive ids), and whether a pick was made. */
  offers: SyncArray<string>;
  picked: boolean;
}

/** A synced array (ArraySchema), read-only. */
export interface SyncArray<T> {
  readonly length: number;
  at(index: number): T | undefined;
  forEach(cb: (value: T, index: number) => void): void;
}

export type EnemyStateName = 'spawning' | 'moving' | 'winding';

export interface EnemyView {
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  level: number;
  scale: number;
  state: EnemyStateName;
  /** ENEMY_FX bits. */
  fx: number;
}

export interface BoltView {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  /** `elementIndex` of the firing hero's element. */
  element: number;
  /** A gun shot (stage 1d). */
  gun: boolean;
}

export interface ZoneView {
  x: number;
  z: number;
  element: Element;
  /** Seconds left. */
  remaining: number;
  /** The caster's session id (stage 1c). */
  owner: string;
  /** Fused into a combo: fading out (stage 1c). */
  fused: boolean;
  /** Effect radius (the Reach passive grows it, stage 1d). */
  radius: number;
}

/** A fused combo (stage 1c). */
export interface ComboView {
  /** A ComboId; checked with `isComboId` before use. */
  kind: string;
  /** line, burst or zone. */
  shape: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  /** Seconds left. */
  remaining: number;
  /** The older zone's owner, then the newer one's (names at cast time). */
  nameA: string;
  nameB: string;
}

/** A crate on the ground (stage 1d). */
export interface CrateView {
  /** A PickupId; checked with `isPickupId` before use. */
  kind: string;
  x: number;
  z: number;
}

/** A mortar shell on its way down (stage 1d). */
export interface ShellView {
  x: number;
  z: number;
  /** Seconds until it lands. */
  remaining: number;
}

export interface RoomState {
  phase: Phase;
  playerCount: number;
  wave: number;
  waveState: WaveState;
  /** The run is paused (stage 1b.3). */
  paused: boolean;
  /** Who paused: a player's name, or '' for the host page. */
  pausedBy: string;
  players: SyncMap<PlayerView>;
  heroes: SyncMap<HeroView>;
  enemies: SyncMap<EnemyView>;
  bolts: SyncMap<BoltView>;
  zones: SyncMap<ZoneView>;
  combos: SyncMap<ComboView>;
  /** Stage 1d. */
  crates: SyncMap<CrateView>;
  shells: SyncMap<ShellView>;
  /** Pick time left in an intermission (s), else 0. */
  intermissionT: number;
}
