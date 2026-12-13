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
  /** Stage 1f: index into PLAYER_COLORS (ground ring, name tag). */
  color: number;
  /** Stage 1f: false while the connection is down and the seat waits. */
  connected: boolean;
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
  /** Stage 1d.3: the ally auras this hero stands in (`AURA_BITS`). */
  auras: number;
  /** Stage 2c: Tidal guard's shield points left (0 = none). */
  shield: number;
  /** Stage 2d: the hero's level (1..3) and its total XP (server-computed). */
  level: number;
  xp: number;
  /** Stage 2e: the ultimate's cooldown left (s), and Inferno or Flurry time left (s). */
  uCd: number;
  ultT: number;
  /** Stage H4b: Flurry's return point. */
  flurryX: number;
  flurryZ: number;
  /** Stage 3d: amphetamines time left (s); what my magnet pulls (`PULL_KINDS`) and where it is. */
  ampT: number;
  pullKind: number;
  pullX: number;
  pullZ: number;
}

/** Synced enemy states (stage 1e adds telegraph, casting and slamming). */
export type { EnemyStateName } from '@crossfire/shared/types';
import type { EnemyStateName } from '@crossfire/shared/types';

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
  /** Index into ENEMY_KINDS (stage 1e); checked with `kindAt` before use. */
  kind: number;
}

/** A ranged skeleton's bolt (stage 1e). */
export interface EnemyBoltView {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  /** Stage 3h: `ENEMY_BOLT_LOOKS`; checked with `boltLookAt` before use. */
  look: number;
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
  /** Stage 3d: 0 a bolt or gun shot, 1 a rocket, 2 a sentry turret's bolt (`BOLT_LOOKS`). */
  look: number;
}

/** Stage 3d: a sentry turret: its owner (a player id), place, aim and time left (s). */
export interface TurretView {
  owner: string;
  x: number;
  z: number;
  facing: number;
  remaining: number;
}

export interface ZoneView {
  x: number;
  z: number;
  element: Element;
  /** Stage 2c: the zone id (`ZONE_IDS`), which sets the zone's art. */
  zone: string;
  /** Seconds left. */
  remaining: number;
  /** The caster's session id (stage 1c). */
  owner: string;
  /** Fused into a combo: fading out (stage 1c). */
  fused: boolean;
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

/** A dead player's support flare (stage 1f): a ping, no gameplay effect. */
export interface FlareView {
  x: number;
  z: number;
  /** Seconds left. */
  remaining: number;
  name: string;
  /** Index into PLAYER_COLORS. */
  color: number;
}

/** Zephyr's Wind wall (stage 2c): fixed ends, and its time left. */
export interface WallView {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  /** Seconds left. */
  remaining: number;
}

/** A placed ultimate (stage 2e): a Meteor mark or a Fortress dome, fixed in place. */
export interface UltView {
  /** 'meteor', 'fortress' or 'pillar'. */
  kind: string;
  x: number;
  z: number;
  /** Seconds left (until a Meteor lands, or a dome goes). */
  remaining: number;
  /** Stage H4b: a risen pillar. */
  solid: boolean;
  /** Stage H4b: a pillar's cast (one Rampart). */
  group: number;
}

export interface RoomState {
  phase: Phase;
  playerCount: number;
  wave: number;
  /** Stage 7: whole seconds since the run started (Holdout shows it; `wave` is the minute). */
  runSec: number;
  waveState: WaveState;
  /** Stage 2g: 'waves' or 'endless' (read with `asMode` from hud/mode). */
  mode: string;
  /** Stage 3c: the map id ('field', 'gates' or, stage 3k, 'coil'; read with `asMap` from hud/mode). */
  map: string;
  /** Stage 3a: Citadel mode, its health, and the latest hit's angle and a hit counter. */
  citadel: boolean;
  citadelHp: number;
  /** Stage 9: the moving hold point: this run's rule, where it stands, and the announced next site. */
  holdMoves: boolean;
  holdX: number;
  holdZ: number;
  nextHoldOn: boolean;
  nextHoldX: number;
  nextHoldZ: number;
  citadelMaxHp: number;
  citadelHitAngle: number;
  citadelHits: number;
  /** Stage 3b: the powers' tiers (packed), the overcharge cooldowns and counts, the ring of fire, the Gale pulses. */
  citadelTiers: number;
  ocCdFire: number;
  ocCdEarth: number;
  ocCdWater: number;
  ocCdAir: number;
  ocCountFire: number;
  ocCountEarth: number;
  ocCountWater: number;
  ocCountAir: number;
  fireRingT: number;
  galePulses: number;
  /** How the run ended (stage 1e): 'won', 'wiped', or '' while it runs. */
  result: string;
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
  /** Stage 1e. */
  enemyBolts: SyncMap<EnemyBoltView>;
  /** Stage 1f. */
  flares: SyncMap<FlareView>;
  /** Stage 2c. */
  walls: SyncMap<WallView>;
  /** Stage 2e. */
  ults: SyncMap<UltView>;
  /** Stage 3d. */
  turrets: SyncMap<TurretView>;
}
