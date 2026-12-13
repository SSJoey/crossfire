import type { HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { GameMode, InputMessage, MapId } from '@crossfire/shared/types';
import { decide, type BotEnemy, type BotUnit, type BotView } from '../../server/src/bots/brain';
import { World } from '../../server/src/sim/world';
import type { RunStats } from './summary';

export interface SimOptions {
  players: number;
  seed: number;
  heroes: HeroId[];
  tuning?: Tuning;
  /** Stop after this many sim minutes. */
  maxMinutes?: number;
  /** Stage 2g: the game mode (default the 10 waves). */
  mode?: GameMode;
  /** Stage 2g: an endless run stops ('capped') when the wave after this one starts. Default 40. */
  maxWave?: number;
  /** Stage 3a: Citadel mode. */
  citadel?: boolean;
  /** Stage 3c: the map (default Open field). */
  map?: MapId;
  /** Tests only: called after every step. */
  onTick?: (w: World) => void;
}

/** A down within this many seconds of a slam landing, outside the ring, counts as a slam drain. */
const SLAM_DRAIN_WINDOW_SEC = 6;

/**
 * Plays one run headlessly (stage 1e.3): the real World, stepped at its fixed tick as fast as
 * the CPU allows, with every hero driven by the same bot brain the network bots use. No
 * networking, so a 15-minute run takes seconds.
 */
export function simulateRun(o: SimOptions): RunStats {
  const t = o.tuning ?? TUNING;
  const w = new World({ seed: o.seed, tuning: t });
  const ids: string[] = [];
  for (let i = 0; i < o.players; i++) {
    const id = `b${i + 1}`;
    ids.push(id);
    w.addHero(id, `Bot ${i + 1}`, o.heroes[i % o.heroes.length]!);
  }
  const tickMs = 1000 / t.tickHz;
  const maxTicks = Math.ceil(((o.maxMinutes ?? 30) * 60 * 1000) / tickMs);
  let now = 0;
  w.start(now, o.mode ?? 'waves', o.citadel ?? false, o.map ?? 'field');
  const maxWave = o.maxWave ?? 40;

  const stats: RunStats = {
    seed: o.seed,
    players: o.players,
    heroes: o.heroes.slice(0, o.players),
    result: 'timeout',
    wave: 0,
    minutes: 0,
    downs: 0,
    deaths: 0,
    revives: 0,
    kills: 0,
    combos: 0,
    casts: { q: 0, e: 0, u: 0 },
    slamDrainDowns: 0,
    waveSec: [],
    levelWaves: {},
    catchUps: 0,
    level3Min: [],
    ultsByHero: {},
    bosses: 0,
    citadel: o.citadel ? { maxHp: w.citadelMaxHp, minHp: w.citadelMaxHp, overcharges: 0 } : undefined,
  };
  const views = new Map<string, BotView>();
  for (const id of ids)
    views.set(id, {
      meId: id,
      heroes: [],
      enemies: [],
      timeSec: 0,
      seed: ids.indexOf(id) + 1,
      chasing: false,
      map: o.map ?? 'field',
    });
  const units: BotUnit[] = [];
  const foes: BotEnemy[] = [];
  let seq = 0;
  let waveStartSec = 0;
  let slamming = false;
  let slamLandSec = -Infinity;

  for (let tick = 0; tick < maxTicks && w.phase === 'running'; tick++) {
    const simSec = (tick * tickMs) / 1000;
    fillUnits(w, units);
    fillEnemies(w, foes);
    seq++;
    now += tickMs;
    const before = new Map<string, [number, number]>();
    for (const id of ids) {
      const v = views.get(id)!;
      v.heroes = units;
      v.enemies = foes;
      v.timeSec = simSec;
      // Stage 3b: bots overcharge from the World's cooldowns (the bot client reads the synced ones).
      v.citadel = w.citadelOn ? { up: w.citadelHp > 0, ocCd: w.ocCd } : undefined;
      v.pillars = w.pillars;
      // Stage 9: the hold point (it moves on Open field), as the bot client reads it.
      v.hold = w.hold;
      const { chasing, ...c } = decide(v, t);
      v.chasing = chasing;
      const h = w.heroes.get(id)!;
      before.set(id, [h.qCd, h.eCd]);
      const input: InputMessage = { seq, ...c, qHeld: false };
      w.setInput(id, input, now);
    }
    w.step(now);
    o.onTick?.(w);
    const after = ((tick + 1) * tickMs) / 1000;
    if (stats.citadel) stats.citadel.minHp = Math.min(stats.citadel.minHp, w.citadelHp);

    for (const id of ids) {
      const h = w.heroes.get(id)!;
      const [q, e] = before.get(id)!;
      if (h.qCd > q) stats.casts.q++;
      if (h.eCd > e) stats.casts.e++;
    }
    let bossSlamming = false;
    for (let i = 0; i < w.enemies.count; i++) {
      const e = w.enemies.items[i]!;
      if (e.kind === 'boss' && e.state === 'slamming') bossSlamming = true;
    }
    if (slamming && !bossSlamming) slamLandSec = after;
    slamming = bossSlamming;

    for (const ev of w.events) {
      if (ev.type === 'waveStarted') waveStartSec = after;
      else if (ev.type === 'waveCleared') stats.waveSec.push(Math.round((after - waveStartSec) * 10) / 10);
      else if (ev.type === 'heroRevived') stats.revives++;
      else if (ev.type === 'comboFired') stats.combos++;
      else if (ev.type === 'ultCast') {
        stats.casts.u++;
        stats.ultsByHero[ev.hero] = (stats.ultsByHero[ev.hero] ?? 0) + 1;
      } else if (ev.type === 'bossKilled') stats.bosses++;
      else if (ev.type === 'overcharge' && stats.citadel) stats.citadel.overcharges!++;
      else if (ev.type === 'levelUp') {
        (stats.levelWaves[ev.level] ??= []).push(w.wave);
        if (ev.level === 3) stats.level3Min.push(after / 60);
        if (ev.cause === 'catchUp') stats.catchUps++;
      } else if (ev.type === 'heroDowned' || ev.type === 'heroDied') {
        if (ev.type === 'heroDowned') stats.downs++;
        else stats.deaths++;
        const h = w.heroes.get(ev.id);
        if (h && Math.hypot(h.x, h.z) > t.ring.radius && after - slamLandSec <= SLAM_DRAIN_WINDOW_SEC)
          stats.slamDrainDowns++;
      }
    }
    stats.minutes = after / 60;
    stats.peakEnemies = Math.max(stats.peakEnemies ?? 0, w.enemies.count);
    if (w.waveState === 'done') {
      stats.result = 'cleared';
      break;
    }
    if (w.mode === 'endless' && w.wave > maxWave && w.phase === 'running') {
      stats.result = 'capped';
      break;
    }
  }
  if (w.result) stats.result = w.result;
  stats.wave = w.wave;
  stats.kills = w.kills;
  stats.minutes = Math.round(stats.minutes * 100) / 100;
  return stats;
}

function fillUnits(w: World, out: BotUnit[]): void {
  out.length = 0;
  for (const h of w.heroes.values())
    out.push({
      id: h.id,
      x: h.x,
      z: h.z,
      status: h.status,
      hero: h.heroId,
      hp: h.hp,
      maxHp: h.maxHp,
      qCd: h.qCd,
      eCd: h.eCd,
      level: h.level,
      uCd: h.uCd,
    });
}

function fillEnemies(w: World, out: BotEnemy[]): void {
  out.length = 0;
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i]!;
    out.push({ x: e.x, z: e.z, state: e.state, kind: e.kind, facing: e.facing });
  }
}
