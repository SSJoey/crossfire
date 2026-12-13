import { dashKit, elementIndex, HERO_RADIUS, HEROES, type HeroId } from '@crossfire/shared/heroes';
import { clampCast } from '@crossfire/shared/rules/abilities';
import { rampartDetour, type Pillar } from '@crossfire/shared/rules/rampart';
import { canCastUlt } from '@crossfire/shared/rules/ultimates';
import { canOvercharge } from '@crossfire/shared/rules/citadel';
import { gateRoute, mapLayout, rowGapRoute, type MapLayout } from '@crossfire/shared/rules/maps';
import { segmentBlocked, steerAround, type Solid } from '@crossfire/shared/rules/obstacles';
import { atFoot, cliffBetween, hasCliffs, isUp, levelList, rampRoute } from '@crossfire/shared/rules/plateau';
import type { Tuning } from '@crossfire/shared/tuning';
import { isShooter, shieldBlocks } from '@crossfire/shared/rules/enemies3h';
import { keepsDistance } from '@crossfire/shared/rules/enemies3i';
import { ENEMY_KINDS, type EnemyKind, type HeroStatus, type MapId } from '@crossfire/shared/types';

/** What a bot sees of a hero (from the synced state). */
export interface BotUnit {
  id: string;
  x: number;
  z: number;
  status: HeroStatus;
  /** Stage 1e.3: the hero, its HP and its Q/E cooldowns left (s). */
  hero: HeroId;
  hp: number;
  maxHp: number;
  qCd: number;
  eCd: number;
  /** Stage 2e: the hero's level and the ultimate's cooldown left (s). */
  level: number;
  uCd: number;
}

/** What a bot sees of an enemy. */
export interface BotEnemy {
  x: number;
  z: number;
  state: string;
  kind: EnemyKind;
  /** Stage 3h: its facing (a ranged bot strafes round a shieldbearer facing it); absent: unknown. */
  facing?: number;
}

export interface BotView {
  /** Stage 9: where the hold point stands (absent: the map centre). */
  hold?: { x: number; z: number };
  meId: string;
  heroes: BotUnit[];
  enemies: BotEnemy[];
  /** Seconds since the bot started, drives the slow drift around the platform. */
  timeSec: number;
  /** Per-bot number so bots drift to different spots. */
  seed: number;
  /** The last controls' `chasing` (the caller keeps it; the brain itself stays pure). */
  chasing: boolean;
  /**
   * Stage 3b: the citadel, when it is on: standing (`up`), and each element's overcharge cooldown
   * by `elementIndex`. Absent with the citadel off.
   */
  citadel?: { up: boolean; ocCd: readonly number[] };
  /** Stage 3c: the run's map; absent reads as Open field. */
  map?: MapId;
  /** Stage H4b: Rampart's risen pillars. */
  pillars?: readonly Pillar[];
  /** Stage M1: the Mortar Mages' live marks (a 2.5 m disc each, landing soon). */
  lobs?: readonly { x: number; z: number }[];
}

export interface BotControls {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  attack: boolean;
  /** Stage 1e.3: a one-shot Q or E this tick (stage 2e: or the ultimate; stage 3b: or G). */
  cast: 'q' | 'e' | 'u' | 'g' | 'none';
  /** A melee bot is chasing a ranged skeleton out of the ring (pass back in `BotView.chasing`). */
  chasing: boolean;
}

/** Scratch vector for clamping and steering (bots decide every tick). */
const tmp = { x: 0, z: 0 };

/** Stage 3c: the map the bot plays on (Open field when the view names none; stage 3j: ×1.5 with the citadel on). */
function layoutOf(v: BotView, t: Tuning): MapLayout {
  return mapLayout(v.map ?? 'field', t, v.citadel !== undefined);
}

/** Stage 3j: the ring the bot plays in (the layout's: 30 m in Citadel mode). */
function ringOf(v: BotView, t: Tuning): Tuning['ring'] {
  return layoutOf(v, t).ring;
}

/** True when a hero circle moving from (x0, z0) to (x1, z1) would hit an obstacle (stage 2b). */
function pathBlocked(v: BotView, x0: number, z0: number, x1: number, z1: number, t: Tuning): boolean {
  return segmentBlocked(x0, z0, x1, z1, HERO_RADIUS, levelList(solidsOf(v, t), x0, z0, t)) >= 0;
}

/**
 * Stage 6a: a bot above doesn't step off the Plateau by accident: a move that would leave the edge
 * turns along it (or stops).
 */
function guardEdge(v: BotView, me: BotUnit, out: BotControls, t: Tuning): void {
  if (!hasCliffs(layoutOf(v, t).obstacles) || !isUp(me.x, me.z, t)) return;
  const safe = (dx: number, dz: number): boolean => {
    const x = me.x + dx * BOT.edgeLook;
    const z = me.z + dz * BOT.edgeLook;
    return isUp(x, z, t) || atFoot(x, z, t);
  };
  const len = Math.hypot(out.moveX, out.moveZ);
  if (len < 1e-6 || safe(out.moveX / len, out.moveZ / len)) return;
  for (let k = 1; k <= 5; k++) {
    for (const s of [1, -1]) {
      const a = Math.atan2(out.moveZ, out.moveX) + (s * k * Math.PI) / 10;
      if (!safe(Math.cos(a), Math.sin(a))) continue;
      out.moveX = Math.cos(a) * len;
      out.moveZ = Math.sin(a) * len;
      return;
    }
  }
  out.moveX = 0;
  out.moveZ = 0;
}

/** The map's solids and any risen Rampart. */
function solidsOf(v: BotView, t: Tuning): readonly Solid[] {
  const base = layoutOf(v, t).obstacles;
  return v.pillars?.length ? [...base, ...v.pillars] : base;
}

/** Bot behaviour constants. They shape test traffic, not the game, so they live here. */
const BOT = {
  /** Stage 6a: how far ahead a bot above checks for the Plateau's edge (m). */
  edgeLook: 0.8,
  /** Stage 3l: a move is checked against The Coil's rock rows this far ahead (m). */
  rowLookAhead: 10,
  /** Stay within this share of the ring radius. */
  homeShare: 0.7,
  /** Drift circle around the hold point (m) and its angular speed (rad/s). */
  driftRadius: 5.5,
  driftSpeed: 0.25,
  driftPace: 0.6,
  /** Back away from enemies closer than this (m). */
  personalSpace: 2,
  /** Bodies further than this beyond the ring are left alone (m). */
  bodyReach: 4,
  /** Walk until this share of the revive radius (P1a: standing there is the revive). */
  reviveStand: 0.6,
  // Stage 1e.3: kit use.
  /** Melee bots chase no further than this share of the ring radius. */
  meleeLeash: 0.85,
  /**
   * Melee bots chase a ranged skeleton up to `chaseOut` m past the ring: starting above
   * `chaseStartHp` of their HP and going on until `chaseStopHp` (so the edge drain and the ring
   * regen don't hold them at one HP share, on and off every tick).
   */
  chaseStartHp: 0.6,
  chaseStopHp: 0.3,
  chaseOut: 8,
  /**
   * Stage 3h: archers hold 12 m from their target (mages 9), so the chase reaches further; stage
   * 3i: bone priests (10 m) too.
   */
  chaseOutArcher: 12,
  /** Stage M1: a Mortar Mage holds 16 m out (its reach is 18), so the chase goes further still. */
  chaseOutMortar: 18,
  /** Stage M1: a bot steps out of a mark's disc and this far past its edge (m). */
  lobMargin: 1.2,
  /** Melee bots stop this share of their reach short of the enemy. */
  meleeStand: 0.7,
  /** Enemies a Q, Stone skin, Gust dash or Charge needs (the boss counts as `bossWeight`). */
  packSize: 3,
  bossWeight: 3,
  /** Ember: Flame step home below this HP share with an enemy within `personalSpace`. */
  emberStepHp: 0.5,
  /** Tide: Mending wave when it or a standing ally in reach is below this HP share. */
  tideHealHp: 0.6,
  /** Extra metres kept from a winding-up boss slam. */
  slamMargin: 1,
  // Stage 2c.2: the new heroes' E rules (NOTES.md 2026-11-15, 2c planning "Bots").
  /** Surge: Tidal guard below this HP share with an enemy within `surgeGuardRange` m. */
  surgeGuardHp: 0.7,
  surgeGuardRange: 3,
  /** Zephyr: Wind wall toward the nearest skeleton mage within this many metres. */
  zephyrWallRange: 14,
  // Stage 2e: ultimates (NOTES.md 2026-11-17, answer 2), one rule per hero.
  /** Meteor: a pack this big (weighted) within the cast range. */
  meteorPack: 6,
  /** Inferno: enemies (weighted) inside its ring. */
  infernoPack: 3,
  /** Fortress: other standing heroes inside the dome, and an enemy this close. */
  fortressAllies: 2,
  fortressFoe: 4,
  /** Rampart: risen enemies (weighted) within the cast range; it rises this far short of them (m). */
  rampartPack: 8,
  rampartShort: 3,
  /** High tide: standing heroes in range below this HP share (or any downed one). */
  highTideHurt: 2,
  highTideHp: 0.5,
  /** Freeze and Flurry: enemies (weighted) within their radius. */
  freezePack: 5,
  flurryPack: 4,
  /** Jet stream: standing heroes in range (Zephyr too) with both Q and E on cooldown. */
  jetStreamHeroes: 2,
};

/** An enemy a bot can hit (rising enemies and telegraph marks cannot be hit). */
function hittable(e: BotEnemy): boolean {
  return e.state !== 'spawning' && e.state !== 'telegraph';
}

/** How much an enemy counts toward a pack. */
function weight(e: BotEnemy): number {
  return e.kind === 'boss' ? BOT.bossWeight : 1;
}

/** Weighted count of hittable enemies within `r` of (x, z). */
function packAt(v: BotView, x: number, z: number, r: number): number {
  let n = 0;
  for (const e of v.enemies) if (hittable(e) && Math.hypot(e.x - x, e.z - z) <= r) n += weight(e);
  return n;
}

/** The hittable enemy within `range` of the bot with the biggest pack around it (radius `r`). */
function bestPack(v: BotView, me: BotUnit, range: number, r: number): { e: BotEnemy; n: number } | null {
  let best: BotEnemy | null = null;
  let bestN = 0;
  for (const e of v.enemies) {
    if (!hittable(e) || Math.hypot(e.x - me.x, e.z - me.z) > range) continue;
    const n = packAt(v, e.x, e.z, r);
    if (n > bestN) {
      bestN = n;
      best = e;
    }
  }
  return best ? { e: best, n: bestN } : null;
}

/** Melee reach of a hero (0 for a ranged hero). */
function meleeReach(hero: HeroId, t: Tuning): number {
  const k = t.heroes[hero];
  return 'melee' in k ? k.melee.reach : 0;
}

/** Basic attack range of a hero: bolt range, or melee reach plus the swing's slack. */
function attackRange(hero: HeroId, t: Tuning): number {
  const k = t.heroes[hero];
  return 'bolt' in k ? k.bolt.range : k.melee.reach + t.melee.extraReach;
}

/**
 * The synced `EnemyState.kind` (an index into ENEMY_KINDS) as a kind; anything unknown is a rusher.
 * Found in stage 3h: the bot client used the raw index, so no kind rule ever matched.
 */
export function syncedKind(index: unknown): EnemyKind {
  return typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < ENEMY_KINDS.length
    ? ENEMY_KINDS[index]!
    : 'rusher';
}

function isPriest(kind: EnemyKind): boolean {
  return kind === 'priest';
}

/** The nearest hittable enemy within `range` of the bot (only kinds `only` accepts, if given), or null. */
function nearest(
  v: BotView,
  me: BotUnit,
  range: number,
  only?: (kind: EnemyKind) => boolean,
): BotEnemy | null {
  let best: BotEnemy | null = null;
  let bestD = range;
  for (const e of v.enemies) {
    if (!hittable(e) || (only && !only(e.kind))) continue;
    const d = Math.hypot(e.x - me.x, e.z - me.z);
    if (d <= bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/**
 * A dash E (Gale's Gust dash, Brand's Charge): into the best pack within the dash distance, only
 * when the dash ends inside the ring and no obstacle would cut it short. Returns the aim or null.
 */
function dashCast(v: BotView, me: BotUnit, t: Tuning): { cast: 'e'; x: number; z: number } | null {
  const k = dashKit(me.hero, t);
  if (!k) return null;
  const p = bestPack(v, me, k.distance, t.zones.radius);
  if (!p || p.n < BOT.packSize) return null;
  const d = Math.hypot(p.e.x - me.x, p.e.z - me.z);
  if (d <= 1e-6) return null;
  const ex = me.x + ((p.e.x - me.x) / d) * k.distance;
  const ez = me.z + ((p.e.z - me.z) / d) * k.distance;
  if (Math.hypot(ex, ez) >= ringOf(v, t).radius || pathBlocked(v, me.x, me.z, ex, ez, t)) return null;
  // Stage 6a: never a dash off the Plateau.
  if (hasCliffs(layoutOf(v, t).obstacles) && isUp(me.x, me.z, t) && !isUp(ex, ez, t)) return null;
  return { cast: 'e', x: p.e.x, z: p.e.z };
}

/** The ultimate (stage 2e) when its hero's rule says so, with its aim, or null. */
function ultCast(
  v: BotView,
  me: BotUnit,
  foe: BotEnemy | null,
  foeD: number,
  t: Tuning,
): { x: number; z: number } | null {
  if (!canCastUlt(me.status, me.level, me.uCd, t)) return null;
  const u = t.ultimates;
  const here = { x: foe?.x ?? me.x, z: foe?.z ?? me.z + 1 };
  const near = (h: BotUnit, r: number) => Math.hypot(h.x - me.x, h.z - me.z) <= r;
  switch (me.hero) {
    case 'ember': {
      const p = bestPack(v, me, t.zones.castRange, u.meteor.radius);
      return p && p.n >= BOT.meteorPack ? { x: p.e.x, z: p.e.z } : null;
    }
    case 'brand':
      return packAt(v, me.x, me.z, u.inferno.radius) >= BOT.infernoPack ? here : null;
    case 'bastion': {
      let allies = 0;
      for (const h of v.heroes)
        if (h.id !== me.id && h.status === 'standing' && near(h, u.fortress.radius)) allies++;
      return allies >= BOT.fortressAllies && foe && foeD <= BOT.fortressFoe ? here : null;
    }
    case 'quarry': {
      // The middle of the pack within reach; the wall goes up short of it.
      let n = 0;
      let x = 0;
      let z = 0;
      for (const e of v.enemies) {
        if (!hittable(e) || Math.hypot(e.x - me.x, e.z - me.z) > t.zones.castRange) continue;
        n += weight(e);
        x += e.x * weight(e);
        z += e.z * weight(e);
      }
      if (n < BOT.rampartPack) return null;
      const dx = x / n - me.x;
      const dz = z / n - me.z;
      const d = Math.hypot(dx, dz);
      if (d <= BOT.rampartShort) return null;
      const k = (d - BOT.rampartShort) / d;
      return { x: me.x + dx * k, z: me.z + dz * k };
    }
    case 'tide': {
      let hurt = 0;
      for (const h of v.heroes) {
        if (!near(h, u.highTide.radius)) continue;
        if (h.status === 'downed' && h.id !== me.id) return here;
        if (h.status === 'standing' && h.maxHp > 0 && h.hp / h.maxHp < BOT.highTideHp) hurt++;
      }
      return hurt >= BOT.highTideHurt ? here : null;
    }
    case 'surge':
      return packAt(v, me.x, me.z, u.freeze.radius) >= BOT.freezePack ? here : null;
    case 'gale':
      return packAt(v, me.x, me.z, u.flurry.radius) >= BOT.flurryPack ? here : null;
    case 'zephyr': {
      let waiting = 0;
      for (const h of v.heroes)
        if (h.status === 'standing' && near(h, u.jetStream.radius) && h.qCd > 0 && h.eCd > 0) waiting++;
      return waiting >= BOT.jetStreamHeroes ? here : null;
    }
  }
}

/**
 * Picks a cast (with its aim) for this tick, or null. Survival first, then the ultimate (stage 2e),
 * then Q, then the rest.
 */
function chooseCast(
  v: BotView,
  me: BotUnit,
  foe: BotEnemy | null,
  foeD: number,
  t: Tuning,
): { cast: 'q' | 'e' | 'u' | 'g'; x: number; z: number } | null {
  const eReady = me.eCd <= 0;
  const share = me.maxHp > 0 ? me.hp / me.maxHp : 1;
  if (eReady && me.hero === 'ember' && foe && foeD < BOT.personalSpace && share < BOT.emberStepHp) {
    // Home: toward the centre, or straight away from the enemy when already there.
    const hx = v.hold?.x ?? 0;
    const hz = v.hold?.z ?? 0;
    const r = Math.hypot(me.x - hx, me.z - hz);
    const ax = r > 1 ? hx : me.x + (me.x - foe.x) * 3;
    const az = r > 1 ? hz : me.z + (me.z - foe.z) * 3;
    // No step that an obstacle would cut short (stage 2b).
    clampCast(me.x, me.z, ax, az, t.heroes.ember.utility.range, tmp);
    if (!pathBlocked(v, me.x, me.z, tmp.x, tmp.z, t)) return { cast: 'e', x: ax, z: az };
  }
  if (eReady && me.hero === 'tide') {
    const reach = t.heroes.tide.utility.radius;
    for (const h of v.heroes) {
      if (h.status !== 'standing' || h.maxHp <= 0) continue;
      if (h.id !== me.id && Math.hypot(h.x - me.x, h.z - me.z) > reach) continue;
      if (h.hp / h.maxHp < BOT.tideHealHp) return { cast: 'e', x: me.x, z: me.z + 1 };
    }
  }
  if (eReady && me.hero === 'surge' && share < BOT.surgeGuardHp && foe && foeD <= BOT.surgeGuardRange)
    return { cast: 'e', x: foe.x, z: foe.z };
  // Stage 3b: overcharge when already in range and ready (bots never walk there for it).
  const c = v.citadel;
  if (
    c &&
    canOvercharge(me.status, me.x, me.z, c.ocCd[elementIndex(HEROES[me.hero].element)] ?? 1, c.up, t, v.hold)
  )
    return { cast: 'g', x: foe?.x ?? me.x, z: foe?.z ?? me.z + 1 };
  const ult = ultCast(v, me, foe, foeD, t);
  if (ult) return { cast: 'u', x: ult.x, z: ult.z };
  if (me.qCd <= 0) {
    const p = bestPack(v, me, t.zones.castRange, t.zones.radius);
    if (p && p.n >= BOT.packSize) return { cast: 'q', x: p.e.x, z: p.e.z };
  }
  if (eReady && me.hero === 'bastion') {
    const k = t.heroes.bastion;
    const bossReach = k.melee.reach + t.melee.extraReach + t.enemies.boss.radius;
    let n = 0;
    for (const e of v.enemies) {
      if (!hittable(e)) continue;
      const d = Math.hypot(e.x - me.x, e.z - me.z);
      if (e.kind === 'boss' && d <= bossReach) return { cast: 'e', x: e.x, z: e.z };
      if (d <= k.utility.tauntRadius) n += weight(e);
    }
    if (n >= BOT.packSize) return { cast: 'e', x: foe?.x ?? me.x, z: foe?.z ?? me.z + 1 };
  }
  if (eReady && (me.hero === 'gale' || me.hero === 'brand')) {
    const dash = dashCast(v, me, t);
    if (dash) return dash;
  }
  if (eReady && me.hero === 'quarry') {
    // Spike line runs through obstacles, so any enemy within its length is worth it.
    const e = nearest(v, me, t.heroes.quarry.utility.length);
    if (e) return { cast: 'e', x: e.x, z: e.z };
  }
  if (eReady && me.hero === 'zephyr') {
    // The wall goes up across the aim, between Zephyr and the skeleton mage (stage 3h: or archer).
    const e = nearest(v, me, BOT.zephyrWallRange, isShooter);
    if (e) return { cast: 'e', x: e.x, z: e.z };
  }
  return null;
}

/**
 * A simple teammate: step out of a boss slam, revive the nearest body near the ring, otherwise
 * stay inside the ring and fight with the hero's kit: ranged heroes shoot and back off when
 * crowded, melee heroes walk up and swing; Q on packs, E by hero (stage 1e.3). Pure: same view,
 * same controls.
 */
export function decide(v: BotView, t: Tuning): BotControls {
  const out: BotControls = {
    moveX: 0,
    moveZ: 0,
    aimX: 0,
    aimZ: 1,
    attack: false,
    cast: 'none',
    chasing: false,
  };
  const me = v.heroes.find((h) => h.id === v.meId);
  if (!me) return out;
  out.aimX = me.x;
  out.aimZ = me.z + 1;
  const melee = HEROES[me.hero].style === 'melee';

  // Nearest enemy that can be hit.
  let foe: BotEnemy | null = null;
  let foeD = Infinity;
  for (const e of v.enemies) {
    if (!hittable(e)) continue;
    const d = Math.hypot(e.x - me.x, e.z - me.z);
    if (d < foeD) {
      foeD = d;
      foe = e;
    }
  }
  if (foe) {
    out.aimX = foe.x;
    out.aimZ = foe.z;
    out.attack = foeD <= attackRange(me.hero, t);
  }
  // Stage 3i: a ranged bot shoots a bone priest in range ahead of the nearest foe.
  if (!melee) {
    const priest = nearest(v, me, attackRange(me.hero, t), isPriest);
    if (priest) {
      out.aimX = priest.x;
      out.aimZ = priest.z;
      out.attack = true;
    }
  }
  if (me.status !== 'standing') return out;

  const cast = chooseCast(v, me, foe, foeD, t);
  if (cast) {
    out.cast = cast.cast;
    out.aimX = cast.x;
    out.aimZ = cast.z;
  }

  // A winding-up boss slam: walk straight out of it, nothing else.
  const slamR = t.enemies.boss.slam.radius + BOT.slamMargin;
  for (const e of v.enemies) {
    if (e.kind !== 'boss' || e.state !== 'slamming') continue;
    const d = Math.hypot(me.x - e.x, me.z - e.z);
    if (d > slamR) continue;
    out.moveX = d > 1e-6 ? (me.x - e.x) / d : 1;
    out.moveZ = d > 1e-6 ? (me.z - e.z) / d : 0;
    guardEdge(v, me, out, t);
    return out;
  }

  // Stage M1: a Mortar Mage's mark about to land: walk straight out of its disc, nothing else.
  if (v.lobs?.length) {
    const lobR = t.enemies.mortarMage.lob.radius + BOT.lobMargin;
    for (const m of v.lobs) {
      const d = Math.hypot(me.x - m.x, me.z - m.z);
      if (d > lobR) continue;
      out.moveX = d > 1e-6 ? (me.x - m.x) / d : 1;
      out.moveZ = d > 1e-6 ? (me.z - m.z) / d : 0;
      guardEdge(v, me, out, t);
      return out;
    }
  }

  // Nearest downed or dead teammate close enough to the ring.
  let body: BotUnit | null = null;
  let bodyD = Infinity;
  for (const h of v.heroes) {
    if (h.id === me.id || h.status === 'standing') continue;
    if (Math.hypot(h.x, h.z) > ringOf(v, t).radius + BOT.bodyReach) continue;
    const d = Math.hypot(h.x - me.x, h.z - me.z);
    if (d < bodyD) {
      bodyD = d;
      body = h;
    }
  }

  // Melee: the nearest enemy reachable from inside the leash; else, while healthy, a ranged
  // skeleton up to `chaseOut` past the ring. With neither, fall back like a ranged bot: ranged
  // skeletons keep their distance from the nearest hero, so they follow it into the ring.
  let chase: { tgt: BotEnemy; tgtD: number; leash: number; reach: number } | null = null;
  if (melee && foe) {
    const reach = meleeReach(me.hero, t);
    const leash = ringOf(v, t).radius * BOT.meleeLeash;
    let tgt: BotEnemy | null = null;
    let tgtD = Infinity;
    for (const e of v.enemies) {
      if (!hittable(e) || Math.hypot(e.x, e.z) > leash + reach) continue;
      const d = Math.hypot(e.x - me.x, e.z - me.z);
      if (d < tgtD) {
        tgtD = d;
        tgt = e;
      }
    }
    const gate = v.chasing ? BOT.chaseStopHp : BOT.chaseStartHp;
    const healthy = me.maxHp > 0 && me.hp / me.maxHp > gate;
    // Stage 3h: archers too, a little further out; stage 3i: bone priests (10 m) as far as archers.
    const far = foe.kind === 'archer' || foe.kind === 'priest';
    const chaseOut = foe.kind === 'mortarMage' ? BOT.chaseOutMortar : far ? BOT.chaseOutArcher : BOT.chaseOut;
    const chaseLeash = ringOf(v, t).radius + chaseOut;
    if (tgt) chase = { tgt, tgtD, leash, reach };
    // Stage 3i: bone priests hang back like mages, so they are chased like them.
    else if (keepsDistance(foe.kind) && healthy && Math.hypot(foe.x, foe.z) <= chaseLeash) {
      chase = { tgt: foe, tgtD: foeD, leash: chaseLeash, reach };
      out.chasing = true;
    }
  }

  let mx = 0;
  let mz = 0;
  // Stage 9: home is the hold point (the map centre until it moves).
  const hx = v.hold?.x ?? 0;
  const hz = v.hold?.z ?? 0;
  const r = Math.hypot(me.x - hx, me.z - hz);
  const cliffs = hasCliffs(layoutOf(v, t).obstacles);
  /** Stage 6a: where the move is headed, when it has a goal (for the way round by a ramp). */
  let goal: { x: number; z: number } | null = null;
  if (body) {
    goal = body;
    // Stage 6a: a body just across a cliff is not reached yet.
    if (
      bodyD > t.revive.radius * BOT.reviveStand ||
      (cliffs && cliffBetween(me.x, me.z, body.x, body.z, t))
    ) {
      mx = (body.x - me.x) / bodyD;
      mz = (body.z - me.z) / bodyD;
    }
  } else if (chase) {
    // Walk to a spot just inside reach of the target, never past the leash.
    const { tgt, tgtD, leash, reach } = chase;
    if (!cast) {
      out.aimX = tgt.x;
      out.aimZ = tgt.z;
    }
    const stand = reach * BOT.meleeStand;
    let gx = tgt.x;
    let gz = tgt.z;
    if (tgtD > 1e-6) {
      gx = tgt.x - ((tgt.x - me.x) / tgtD) * stand;
      gz = tgt.z - ((tgt.z - me.z) / tgtD) * stand;
    }
    const gr = Math.hypot(gx, gz);
    if (gr > leash) {
      gx *= leash / gr;
      gz *= leash / gr;
    }
    // Stage 6a: across a cliff there is no standing spot yet: walk round to the enemy itself.
    if (cliffs && cliffBetween(me.x, me.z, tgt.x, tgt.z, t)) {
      gx = tgt.x;
      gz = tgt.z;
    }
    goal = { x: gx, z: gz };
    const dx = gx - me.x;
    const dz = gz - me.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.2) {
      mx = dx / d;
      mz = dz / d;
    }
  } else if (r > ringOf(v, t).radius * BOT.homeShare) {
    mx = (hx - me.x) / r;
    mz = (hz - me.z) / r;
    goal = { x: hx, z: hz };
    // Stage 3c: outside the wall, home is through the nearest gate.
    if (gateRoute(layoutOf(v, t), me.x, me.z, HERO_RADIUS, 0, 0, tmp, t)) {
      const dx = tmp.x - me.x;
      const dz = tmp.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-6) {
        mx = dx / d;
        mz = dz / d;
      }
    }
  } else {
    const a = v.seed * 1.7 + v.timeSec * BOT.driftSpeed;
    const dx = hx + Math.cos(a) * BOT.driftRadius - me.x;
    const dz = hz + Math.sin(a) * BOT.driftRadius - me.z;
    const d = Math.hypot(dx, dz);
    if (d > 1e-6) {
      const pace = Math.min(1, d / 2) * BOT.driftPace;
      mx = (dx / d) * pace;
      mz = (dz / d) * pace;
    }
    if (foe && foeD < BOT.personalSpace) {
      if (foeD > 1e-6) {
        mx += (me.x - foe.x) / foeD;
        mz += (me.z - foe.z) / foeD;
      } else {
        mx += 1;
      }
    }
    // Stage 3h: a ranged bot strafes round a shieldbearer whose shield faces it (one way per bot).
    if (
      !melee &&
      foe &&
      foe.kind === 'shield' &&
      foe.facing !== undefined &&
      foeD > 1e-6 &&
      foeD <= attackRange(me.hero, t) &&
      shieldBlocks(foe.facing, (foe.x - me.x) / foeD, (foe.z - me.z) / foeD, t.enemies.shield.arcDeg)
    ) {
      const side = v.seed % 2 === 0 ? 1 : -1;
      mx = (-(foe.z - me.z) / foeD) * side;
      mz = ((foe.x - me.x) / foeD) * side;
    }
  }

  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  // Stage 3l (found in the sim: bots stood against a row for minutes): on The Coil, a move toward
  // a point across a rock row goes through a gap, like the enemies. Round 2 (found in the sim: a
  // bot flip-flopped in a gap for 30 minutes, its look-ahead landing past the row while its
  // target stood 2.6 m away): only as far ahead as its goal, and only when the rocks block it.
  const pace = Math.min(1, len);
  if (pace > 1e-6) {
    const m = layoutOf(v, t);
    const ahead = Math.min(BOT.rowLookAhead, chase ? chase.tgtD : body ? bodyD : BOT.rowLookAhead);
    const gx = me.x + (mx / pace) * ahead;
    const gz = me.z + (mz / pace) * ahead;
    if (
      m.barriers.length > 0 &&
      segmentBlocked(me.x, me.z, gx, gz, HERO_RADIUS, m.barriers) >= 0 &&
      rowGapRoute(m, me.x, me.z, gx, gz, tmp, t)
    ) {
      const wx = tmp.x - me.x;
      const wz = tmp.z - me.z;
      const wd = Math.hypot(wx, wz);
      if (wd > 1e-6) {
        mx = (wx / wd) * pace;
        mz = (wz / wd) * pace;
      }
    }
  }
  // Stage 6a: across a cliff, by a ramp; only a body below is worth jumping down for.
  const drop = cliffs && body !== null && isUp(me.x, me.z, t) && !isUp(body.x, body.z, t);
  if (pace > 1e-6 && cliffs && goal && !drop && rampRoute(me.x, me.z, goal.x, goal.z, tmp, t, HERO_RADIUS)) {
    const wx = tmp.x - me.x;
    const wz = tmp.z - me.z;
    const wd = Math.hypot(wx, wz);
    if (wd > 1e-6) {
      mx = (wx / wd) * pace;
      mz = (wz / wd) * pace;
    }
  }
  // Stage H4b: and a Rampart in the way is walked round, like the enemies do.
  if (pace > 1e-6 && v.pillars?.length) {
    const ahead = Math.min(BOT.rowLookAhead, chase ? chase.tgtD : body ? bodyD : BOT.rowLookAhead);
    const gx = me.x + (mx / pace) * ahead;
    const gz = me.z + (mz / pace) * ahead;
    if (rampartDetour(me.x, me.z, HERO_RADIUS, gx, gz, v.pillars, solidsOf(v, t), tmp)) {
      const wx = tmp.x - me.x;
      const wz = tmp.z - me.z;
      const wd = Math.hypot(wx, wz);
      if (wd > 1e-6) {
        mx = (wx / wd) * pace;
        mz = (wz / wd) * pace;
      }
    }
  }
  // Walk around an obstacle on the way, like the enemies (stage 2b).
  if (pace > 1e-6) {
    const solids = drop ? [] : levelList(solidsOf(v, t), me.x, me.z, t);
    steerAround(me.x, me.z, mx / pace, mz / pace, HERO_RADIUS, t.arena.steerLookAhead, solids, tmp);
    mx = tmp.x * pace;
    mz = tmp.z * pace;
  }
  out.moveX = mx;
  out.moveZ = mz;
  if (!drop) guardEdge(v, me, out, t);
  return out;
}
