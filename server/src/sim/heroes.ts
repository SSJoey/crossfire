import { heroKit, type HeroId } from '@crossfire/shared/heroes';
import {
  emptyPassives,
  passiveStats,
  type PassiveCounts,
  type PassiveStats,
} from '@crossfire/shared/rules/passives';
import type { ReviveHero } from '@crossfire/shared/rules/revive';
import type { Tuning } from '@crossfire/shared/tuning';
import type { ArmedId, CastId, HeroStatus, InputMessage, PassiveId, PickupId } from '@crossfire/shared/types';

/** What the hero last did, for the client's animations (synced with a counter). */
export type HeroAct = '' | 'attack' | 'q' | 'e' | 'r' | 'gun' | 'mortar';

export interface SimHero extends ReviveHero {
  name: string;
  heroId: HeroId;
  facing: number;
  speed: number;
  radius: number;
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
  /** Gale: Gust dash time left (s), its unit direction and an id per dash (for its knockback). */
  dashT: number;
  dashDirX: number;
  dashDirZ: number;
  dashId: number;
  /** Gale: swings that hit since the last Tailwind. */
  tailwindCount: number;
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

  // ---- stage 1d: passives ----
  /** How many times each passive was taken this run. */
  passives: PassiveCounts;
  /** What those add up to (kept in step by `applyKit`). */
  stats: PassiveStats;
  /** This intermission's three offers, and whether this player has picked. */
  offers: PassiveId[];
  picked: boolean;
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

/** Takes on a hero's base stats with its passives on top (HP is set by the caller). */
export function applyKit(h: SimHero, heroId: HeroId, t: Tuning): void {
  const k = heroKit(heroId, 1, t);
  h.stats = passiveStats(h.passives, t);
  h.heroId = heroId;
  h.maxHp = k.maxHp * h.stats.maxHpMul;
  h.speed = k.speed * h.stats.speedMul;
  h.radius = k.radius;
  h.reviveRate = h.stats.reviveRate;
}

/** Empties the Crate slot and ends every power-up effect (going down, a new run). */
export function clearPickups(h: SimHero): void {
  h.crate = '';
  h.armed = '';
  h.ammo = 0;
  h.gunCd = 0;
  h.armWait = false;
  h.flakT = 0;
}

/** Ends every effect that belongs to one kit (on run start and on a hero switch). */
export function clearKitEffects(h: SimHero): void {
  h.stoneSkinT = 0;
  h.dashT = 0;
  h.tailwindCount = 0;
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
    tailwindCount: 0,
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
    passives: emptyPassives(),
    stats: passiveStats(emptyPassives(), t),
    offers: [],
    picked: false,
    reviveRate: 1,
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
  // A new run: no passives, an empty slot.
  h.passives = emptyPassives();
  h.offers = [];
  h.picked = false;
  clearPickups(h);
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
