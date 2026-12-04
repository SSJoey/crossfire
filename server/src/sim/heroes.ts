import { heroKit, type HeroId } from '@crossfire/shared/heroes';
import type { ShredState } from '@crossfire/shared/rules/abilities';
import type { ReviveHero } from '@crossfire/shared/rules/revive';
import type { Tuning } from '@crossfire/shared/tuning';
import {
  PULL_KINDS,
  type ArmedId,
  type CastId,
  type HeroStatus,
  type InputMessage,
  type PickupId,
  type PullKind,
} from '@crossfire/shared/types';

/** What the hero last did, for the client's animations (synced with a counter). */
export type HeroAct = '' | 'attack' | 'q' | 'e' | 'r' | 'u' | 'gun' | 'mortar' | 'rocket' | 'magnet';

export interface SimHero extends ReviveHero {
  name: string;
  heroId: HeroId;
  facing: number;
  speed: number;
  radius: number;
  /**
   * Time to the next basic attack (s). While the click is held, a negative remainder carries into
   * the next interval, so attacks average their exact interval (stage 1d.3, NOTES.md 2026-11-11).
   */
  attackCd: number;
  /** Q zone and E utility cooldowns (s). */
  qCd: number;
  eCd: number;
  /** A cast from the latest input, applied (or dropped) on the next tick. */
  pendingCast: CastId;
  /** An attack press seen since the last tick (stage 1d.2): a click between two ticks still counts. */
  attackTap: boolean;
  /** Bastion: Stone skin time left (s). */
  stoneSkinT: number;
  /**
   * Gale's Gust dash and Brand's Charge (stage 2c): time left (s), the unit direction and an id per
   * dash (each enemy is hit once per dash).
   */
  dashT: number;
  dashDirX: number;
  dashDirZ: number;
  dashId: number;
  /** Gale (stage H2): Shred's target, stacks and the time left to keep them. */
  shred: ShredState;
  /** Quarry (stage 2c): bolts that hit since the last Heavy bolt. */
  heavyCount: number;
  /** Surge (stage 2c): Tidal guard's shield points left and its time left (s). */
  shield: number;
  shieldT: number;
  /** Debug hero switch cooldown (s). */
  switchCd: number;
  act: HeroAct;
  /** Counts up (wrapping at 256) every time `act` happens. */
  actSeq: number;
  /** The controls currently applied (zeroed when input goes stale). */
  input: InputMessage;
  lastInputMs: number;
  /** Status at the end of the previous tick, to emit events on change. */
  prevStatus: HeroStatus;
  /** Position index around the hold point. */
  slot: number;

  // ---- stage 1d: the Crate slot and power-ups ----
  /** The unused crate in the slot, or ''. */
  crate: PickupId | '';
  /** A gun or mortar armed by R (it holds the slot until used up). */
  armed: ArmedId;
  /** Gun shots left. */
  ammo: number;
  /** Time to the next gun shot (s); a negative remainder carries over while the click is held. */
  gunCd: number;
  /** The click was held when the gun or mortar was armed: it must be released first. */
  armWait: boolean;
  /** Flak vest time left (s). */
  flakT: number;

  // ---- stage 3d: the four new crates ----
  /** Amphetamines time left (s). */
  ampT: number;
  /**
   * What my magnet is pulling (`PULL_KINDS`), and which: a crate's or an enemy's uid
   * (`pullUid`), or a downed teammate's id (`pullHero`). One pull per hero at a time.
   */
  pullKind: PullKind;
  pullUid: number;
  pullHero: string;
  /** Where the pulled target is now (for the client's magnet line). */
  pullX: number;
  pullZ: number;

  // ---- stage 1d.3: auras ----
  /** The ally auras this hero stands in this tick (`AURA_BITS`), worked out at the tick's start. */
  auras: number;

  // ---- stage 1f ----
  /** The player's colour (index into `PLAYER_COLORS`), set by the room; for the end-screen rows. */
  color: number;
  /** Aim assist for this player's basic attacks and gun (the settings panel). Kept across runs. */
  assist: boolean;
  /** Seconds left on the support flare's cooldown (stage 2a; counted down in sim time). */
  flareCd: number;
  /** This run's numbers for the end screen. */
  readonly stats: HeroStats;

  // ---- stage 2d: levels ----
  /** 1 to `TUNING.levels.max`; kept through downs, deaths and a debug hero switch. Reset each run. */
  level: number;
  /** XP earned this run (capped at the top level's threshold). */
  xp: number;

  // ---- stage 2e: the ultimate ----
  /** Seconds left on the ultimate's cooldown (sim time, any status; Mist doesn't speed it up). */
  uCd: number;
  /** Seconds left on an active ultimate that lasts (Inferno, Flurry); 0 otherwise. */
  ultT: number;
  /** Stage H4v: seconds until the next dome hit on me is shown. */
  domeFxT: number;

  // ---- stage H4b: Flurry ----
  /** In a Flurry: untouchable, not targeted, no auras, no pickups. */
  away: boolean;
  /** The cast point (the 8 m is measured from it; the hero returns there). */
  flurryX: number;
  flurryZ: number;
  /** Strike times passed, and the uid of every enemy struck. */
  flurrySlot: number;
  readonly flurryHits: number[];
}

export interface HeroStats {
  kills: number;
  combos: number;
  revives: number;
  downs: number;
}

export function emptyInput(seq = -1): InputMessage {
  return {
    seq,
    moveX: 0,
    moveZ: 0,
    aimX: 0,
    aimZ: 0,
    attack: false,
    revive: false,
    cast: 'none',
    qHeld: false,
  };
}

/** Takes on a hero's stats at its level (HP is set by the caller). */
export function applyKit(h: SimHero, heroId: HeroId, t: Tuning): void {
  const k = heroKit(heroId, h.level, t);
  h.heroId = heroId;
  h.maxHp = k.maxHp;
  h.speed = k.speed;
  h.radius = k.radius;
}

/**
 * Empties the Crate slot and ends every power-up effect (going down, a new run). A running magnet
 * pull is forgotten here; the World lets go of its crate first (stage 3d).
 */
export function clearPickups(h: SimHero): void {
  h.crate = '';
  h.armed = '';
  h.ammo = 0;
  h.gunCd = 0;
  h.armWait = false;
  h.flakT = 0;
  h.ampT = 0;
  h.pullKind = PULL_KINDS.none;
  h.pullUid = 0;
  h.pullHero = '';
}

/** Ends every effect that belongs to one kit (on run start and on a hero switch). */
export function clearKitEffects(h: SimHero): void {
  h.stoneSkinT = 0;
  h.dashT = 0;
  h.shred.uid = 0;
  h.shred.stacks = 0;
  h.shred.t = 0;
  h.heavyCount = 0;
  h.shield = 0;
  h.shieldT = 0;
  // Stage 2e: an active Inferno or Flurry ends (the cooldown stays).
  h.ultT = 0;
  h.domeFxT = 0;
  h.away = false;
  h.pendingCast = 'none';
}

export function createHero(id: string, name: string, slot: number, heroId: HeroId, t: Tuning): SimHero {
  const h: SimHero = {
    id,
    name,
    heroId,
    slot,
    x: 0,
    z: 0,
    facing: 0,
    status: 'standing',
    prevStatus: 'standing',
    hp: 0,
    maxHp: 0,
    speed: 0,
    radius: 0,
    bleedOut: 0,
    reviveProgress: 0,
    holdingRevive: false,
    attackCd: 0,
    qCd: 0,
    eCd: 0,
    pendingCast: 'none',
    attackTap: false,
    stoneSkinT: 0,
    dashT: 0,
    dashDirX: 0,
    dashDirZ: 1,
    dashId: 0,
    shred: { uid: 0, stacks: 0, t: 0 },
    heavyCount: 0,
    shield: 0,
    shieldT: 0,
    switchCd: 0,
    act: '',
    actSeq: 0,
    input: emptyInput(),
    lastInputMs: 0,
    crate: '',
    armed: '',
    ammo: 0,
    gunCd: 0,
    armWait: false,
    flakT: 0,
    ampT: 0,
    pullKind: PULL_KINDS.none,
    pullUid: 0,
    pullHero: '',
    pullX: 0,
    pullZ: 0,
    auras: 0,
    color: 0,
    assist: true,
    flareCd: 0,
    stats: { kills: 0, combos: 0, revives: 0, downs: 0 },
    level: 1,
    xp: 0,
    uCd: 0,
    ultT: 0,
    domeFxT: 0,
    away: false,
    flurryX: 0,
    flurryZ: 0,
    flurrySlot: 0,
    flurryHits: [],
  };
  applyKit(h, heroId, t);
  h.hp = h.maxHp;
  return h;
}

/** Puts a hero back to full health at its place around the hold point. */
export function resetHero(h: SimHero, slotCount: number, nowMs: number, t: Tuning): void {
  const a = (h.slot / Math.max(1, slotCount)) * Math.PI * 2 + Math.PI / 4;
  h.x = Math.cos(a) * t.ring.heroStartRadius;
  h.z = Math.sin(a) * t.ring.heroStartRadius;
  h.facing = Math.atan2(h.x, h.z);
  h.status = 'standing';
  h.prevStatus = 'standing';
  // A new run: an empty slot.
  clearPickups(h);
  h.auras = 0;
  h.flareCd = 0;
  h.stats.kills = 0;
  h.stats.combos = 0;
  h.stats.revives = 0;
  h.stats.downs = 0;
  h.level = 1;
  h.xp = 0;
  h.uCd = 0;
  applyKit(h, h.heroId, t);
  h.hp = h.maxHp;
  h.bleedOut = 0;
  h.reviveProgress = 0;
  h.holdingRevive = false;
  h.attackTap = false;
  h.attackCd = 0;
  h.qCd = 0;
  h.eCd = 0;
  h.switchCd = 0;
  h.act = '';
  clearKitEffects(h);
  const seq = h.input.seq;
  h.input = emptyInput(seq);
  h.input.aimX = h.x * 2;
  h.input.aimZ = h.z * 2;
  h.lastInputMs = nowMs;
}
