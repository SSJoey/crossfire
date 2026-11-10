import { HEROES, heroKit, type HeroId } from '@crossfire/shared/heroes';
import {
  assistRange,
  blinkTarget,
  canCast,
  clampCast,
  dashStep,
  healed,
  meleeHits,
  strongestSlow,
  tailwindHit,
} from '@crossfire/shared/rules/abilities';
import { assistTarget } from '@crossfire/shared/rules/aim';
import {
  comboFor,
  comboShape,
  inBurstBand,
  inComboDisc,
  inLine,
  lineDir,
  pickPartner,
  type ComboShape,
} from '@crossfire/shared/rules/combos';
import { applyDamage } from '@crossfire/shared/rules/health';
import { rollOffers, timeoutPick } from '@crossfire/shared/rules/passives';
import {
  canUseSlot,
  clampMark,
  crateDistance,
  crateKind,
  heroDamageTaken,
  nextCrateDelay,
  resolveGrab,
  shellImpactSec,
  steroidsHp,
} from '@crossfire/shared/rules/pickups';
import { stepHero, type Pos } from '@crossfire/shared/rules/movement';
import { downIfDepleted, stepRevive } from '@crossfire/shared/rules/revive';
import { ringHealth } from '@crossfire/shared/rules/ring';
import { acceptSeq, isStale } from '@crossfire/shared/rules/validation';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { InputMessage, PassiveId, PickupId, WaveState } from '@crossfire/shared/types';
import type { ComboId } from '@crossfire/shared/heroes';
import { ComboPool, type SimCombo } from './combos';
import { EnemyPool, type SimEnemy } from './enemies';
import {
  applyKit,
  clearKitEffects,
  clearPickups,
  createHero,
  resetHero,
  type HeroAct,
  type SimHero,
} from './heroes';
import { CratePool, ShellPool, type SimShell } from './pickups';
import { ProjectilePool } from './projectiles';
import { Rng } from './rng';
import { SpatialGrid } from './spatial';
import { WaveDirector } from './waves';
import { ZonePool } from './zones';

/**
 * Pool room for debug crates beyond the natural cap (stage 1d.2), so the debug keys still work
 * while natural crates lie around. Natural spawns stop at `maxCrates` as before.
 */
export const DEBUG_CRATES_EXTRA = 2;

export type WorldEvent =
  | { type: 'waveStarted'; wave: number }
  | { type: 'waveCleared'; wave: number }
  | { type: 'heroDowned'; id: string }
  | { type: 'heroDied'; id: string }
  | { type: 'heroRevived'; id: string }
  | { type: 'runEnded'; wave: number; durationSec: number }
  /** Stage 1c: two zones fused. `names`: the older zone's owner, then the newer one's. */
  | { type: 'comboFired'; combo: ComboId; shape: ComboShape; names: [string, string] }
  /** Stage 1d: crates and the Crate slot. */
  | { type: 'crateSpawned'; kind: PickupId }
  | { type: 'pickedUp'; id: string; kind: PickupId }
  | { type: 'used'; id: string; kind: PickupId }
  /** Stage 1d: the intermission after every 3rd wave and its passive picks. */
  | { type: 'intermissionStarted'; wave: number }
  | { type: 'passiveChosen'; id: string; passive: PassiveId; random: boolean }
  | { type: 'intermissionEnded'; reason: 'allPicked' | 'timeout' };

export type WorldPhase = 'idle' | 'running' | 'ended';

export interface WorldOptions {
  seed?: number;
  tuning?: Tuning;
}

const PROJECTILE_CAP = 256;

/**
 * The authoritative game simulation, in plain data (no networking).
 * The room feeds it inputs and calls step() at a fixed rate; it mirrors the result into state.
 */
export class World {
  readonly t: Tuning;
  readonly dt: number;
  readonly heroes = new Map<string, SimHero>();
  /** Same heroes as an array, for the revive rules (rebuilt on add/remove only). */
  private heroList: SimHero[] = [];
  readonly enemies: EnemyPool;
  readonly projectiles: ProjectilePool;
  readonly zones: ZonePool;
  readonly combos: ComboPool;
  /** Stage 1d: crates on the ground and mortar shells in the air. */
  readonly crates: CratePool;
  readonly shells: ShellPool;
  private crateTimer = 0;
  /** Sim time since the run started (s): steps by dt, so it freezes with the pause. */
  private simSec = 0;
  private readonly grid: SpatialGrid;
  private readonly waves: WaveDirector;
  private readonly rng: Rng;
  /**
   * Crates, mortar scatter and passive offers draw from their own generator, so enemy spawns
   * stay exactly as they were before stage 1d for the same seed.
   */
  private readonly lootRng: Rng;
  phase: WorldPhase = 'idle';
  /** Events produced by the last step(). */
  readonly events: WorldEvent[] = [];
  private startMs = 0;
  private nowMs = 0;
  kills = 0;
  /** Scratch space for the hot loops (nothing is allocated per tick). */
  private readonly tmp: Pos = { x: 0, z: 0 };
  private readonly hitBuf: Int32Array;
  private readonly tw = { count: 0, mult: 1 };
  /** Per-tick knockback decay factor. */
  private readonly kvDecay: number;
  /** Bolt-vs-enemy search radius for the grid (largest bolt hit radius + largest enemy). */
  private readonly boltReach: number;
  private dashCounter = 0;

  constructor(opts: WorldOptions = {}) {
    this.t = opts.tuning ?? TUNING;
    this.dt = 1 / this.t.tickHz;
    this.rng = new Rng(opts.seed ?? 1);
    this.lootRng = new Rng(((opts.seed ?? 1) ^ 0x9e3779b9) >>> 0);
    this.crates = new CratePool(this.t.pickups.maxCrates + DEBUG_CRATES_EXTRA);
    this.shells = new ShellPool(this.t.pickups.shellCap);
    this.enemies = new EnemyPool(this.t.waves.enemyCap);
    this.projectiles = new ProjectilePool(PROJECTILE_CAP);
    this.zones = new ZonePool(this.t.zones.cap);
    this.combos = new ComboPool(this.t.combos.cap, this.t.waves.enemyCap);
    this.hitBuf = new Int32Array(this.t.waves.enemyCap);
    this.kvDecay = Math.exp(-this.t.knockbackDecayPerSec * this.dt);
    const h = this.t.heroes;
    this.boltReach =
      Math.max(h.ember.bolt.hitRadius, h.tide.bolt.hitRadius, this.t.pickups.gun.hitRadius) +
      this.t.minion.radius * this.t.minion.levelScaleCap;
    this.grid = new SpatialGrid(this.t.ring.mapRadius + 4, 2, this.t.waves.enemyCap);
    this.waves = new WaveDirector(this.t);
  }

  get wave(): number {
    return this.waves.wave;
  }

  get waveState(): WaveState {
    return this.waves.state;
  }

  get spawnedThisWave(): number {
    return this.waves.spawned;
  }

  get waveTotal(): number {
    return this.waves.total;
  }

  /** Pick time left in an intermission (s), else 0. */
  get intermissionLeft(): number {
    return this.waves.state === 'intermission' ? this.waves.intermissionLeft : 0;
  }

  /**
   * A player's passive pick in an intermission: `index` into their three offers. Refused outside
   * an intermission, for an unknown player, a bad index, or a second pick (it applies once).
   */
  choosePassive(id: string, index: number): boolean {
    const h = this.heroes.get(id);
    if (!h || this.phase !== 'running' || this.waves.state !== 'intermission' || h.picked) return false;
    if (!Number.isInteger(index) || index < 0 || index >= h.offers.length) return false;
    const passive = h.offers[index]!;
    this.grantPassive(id, passive);
    h.picked = true;
    this.events.push({ type: 'passiveChosen', id, passive, random: false });
    return true;
  }

  /**
   * Adds one step of a passive and re-derives the hero's stats. Vigor's extra max HP is also
   * added to a standing hero's HP; a downed or dead hero gets it on revive.
   */
  grantPassive(id: string, passive: PassiveId): void {
    const h = this.heroes.get(id);
    if (!h) return;
    const oldMax = h.maxHp;
    h.passives[passive]++;
    applyKit(h, h.heroId, this.t);
    if (h.status === 'standing' && h.maxHp > oldMax) h.hp = Math.min(h.maxHp, h.hp + (h.maxHp - oldMax));
  }

  addHero(id: string, name: string, heroId: HeroId = 'ember'): SimHero {
    const used = new Set([...this.heroes.values()].map((h) => h.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const h = createHero(id, name, slot, heroId, this.t);
    this.heroes.set(id, h);
    this.heroList = [...this.heroes.values()];
    return h;
  }

  removeHero(id: string): void {
    this.heroes.delete(id);
    this.heroList = [...this.heroes.values()];
  }

  /**
   * Debug hero switch during a run. Keeps the HP fraction and the remaining Q/E cooldowns (so it
   * never bypasses one); ends kit-only effects. Refused unless standing, at most once per
   * `heroSwitchSec`, and never to the same hero.
   */
  switchHero(id: string, heroId: HeroId): boolean {
    const h = this.heroes.get(id);
    if (!h || this.phase !== 'running' || h.status !== 'standing') return false;
    if (h.switchCd > 1e-9 || h.heroId === heroId) return false;
    const frac = h.maxHp > 0 ? h.hp / h.maxHp : 1;
    applyKit(h, heroId, this.t);
    h.hp = frac * h.maxHp;
    clearKitEffects(h);
    h.switchCd = this.t.heroSwitchSec;
    return true;
  }

  /**
   * Debug only (stage 1d.2; the room checks CROSSFIRE_DEBUG): drops a crate of `kind` at a
   * standing hero's feet, outside an intermission, while the crate cap has room. Shares the
   * hero switch's once-per-second limit.
   */
  debugCrate(id: string, kind: PickupId): boolean {
    this.events.length = 0;
    const h = this.heroes.get(id);
    if (!h || this.phase !== 'running' || this.waves.state === 'intermission') return false;
    if (h.status !== 'standing' || h.switchCd > 1e-9) return false;
    if (this.crates.count >= this.t.pickups.maxCrates + DEBUG_CRATES_EXTRA) return false;
    if (!this.crates.spawn(kind, h.x, h.z)) return false;
    this.events.push({ type: 'crateSpawned', kind });
    h.switchCd = this.t.heroSwitchSec;
    return true;
  }

  /**
   * Debug only (stage 1d.2): ends the current wave (its enemies vanish, not counted as kills)
   * and starts an intermission, as if the wave had been cleared. Any player may ask, whatever
   * their status; once per second, like the hero switch.
   */
  debugIntermission(id: string): boolean {
    this.events.length = 0;
    const h = this.heroes.get(id);
    if (!h || this.phase !== 'running' || this.waves.state === 'intermission' || h.switchCd > 1e-9)
      return false;
    this.enemies.clear();
    const wasSpawning = this.waves.state === 'spawning';
    this.waves.forceIntermission();
    if (wasSpawning) this.events.push({ type: 'waveCleared', wave: this.waves.wave });
    this.startIntermission();
    h.switchCd = this.t.heroSwitchSec;
    return true;
  }

  /** Starts a fresh run with the current heroes. */
  start(nowMs: number): void {
    this.enemies.clear();
    this.projectiles.clear();
    this.zones.clear();
    this.combos.clear();
    this.crates.clear();
    this.shells.clear();
    this.crateTimer = this.t.pickups.firstCrateSec;
    this.kills = 0;
    this.simSec = 0;
    this.startMs = nowMs;
    this.nowMs = nowMs;
    const slots = Math.max(this.t.lobby.maxPlayers, this.heroes.size);
    for (const h of this.heroList) resetHero(h, slots, nowMs, this.t);
    this.waves.start(this.heroes.size);
    this.phase = 'running';
    this.events.length = 0;
  }

  /**
   * Time the run spent paused (stage 1b.3), left out of the run's duration. Every other timer
   * steps by the fixed dt, so it freezes simply because step() is not called while paused.
   */
  addPausedTime(ms: number): void {
    if (ms > 0) this.startMs += ms;
  }

  stop(): void {
    this.phase = 'idle';
    this.enemies.clear();
    this.projectiles.clear();
    this.zones.clear();
    this.combos.clear();
    this.crates.clear();
    this.shells.clear();
  }

  /** Applies a validated input. Returns false if it is out of order or the hero is unknown. */
  setInput(id: string, input: InputMessage, nowMs: number): boolean {
    const h = this.heroes.get(id);
    if (!h || !acceptSeq(h.input.seq, input.seq)) return false;
    const cur = h.input;
    cur.seq = input.seq;
    cur.moveX = input.moveX;
    cur.moveZ = input.moveZ;
    cur.aimX = input.aimX;
    cur.aimZ = input.aimZ;
    cur.attack = input.attack;
    cur.revive = input.revive;
    cur.qHeld = input.qHeld;
    cur.cast = input.cast;
    // A cast is latched until the next tick, so one arriving between ticks is not lost.
    if (input.cast !== 'none' && h.pendingCast === 'none') h.pendingCast = input.cast;
    // So is an attack press: a click whose release arrives in the same tick still counts once.
    if (input.attack) h.attackTap = true;
    h.lastInputMs = nowMs;
    return true;
  }

  /** One fixed simulation step. */
  step(nowMs: number): void {
    this.events.length = 0;
    if (this.phase !== 'running') return;
    this.nowMs = nowMs;
    const dt = this.dt;
    this.simSec += dt;

    if (this.waves.state === 'intermission') {
      this.stepFrozen(dt);
      return;
    }

    this.downDepletedHeroes();
    // Shells before heroes: a shell marked this tick starts falling on the next one.
    this.stepShells(dt);
    this.stepHeroes(dt);
    this.stepCrates(dt);
    this.rebuildGrid();
    this.stepZones(dt);
    this.stepCombos(dt);
    this.stepEnemies(dt);
    this.stepBurns(dt);
    this.stepProjectiles(dt);
    this.removeDeadEnemies();
    this.downDepletedHeroes();
    stepRevive(this.heroList, dt, this.t.revive);
    this.emitStatusChanges();
    this.stepWaves(dt);
    this.checkRunEnd();
  }

  /**
   * An intermission tick (stage 1d): heroes are frozen (no input, no timers, no ring), and so is
   * the crate timer. Zones, combos, bolts and shells already out still run out. Only the pick
   * timer moves.
   */
  private stepFrozen(dt: number): void {
    for (const h of this.heroList) {
      h.pendingCast = 'none';
      h.attackTap = false;
      h.holdingRevive = false;
    }
    this.stepShells(dt);
    this.rebuildGrid();
    this.stepZones(dt);
    this.stepCombos(dt);
    this.stepProjectiles(dt);
    this.removeDeadEnemies();
    this.stepIntermission(dt);
  }

  private startIntermission(): void {
    const rand = (): number => this.lootRng.next();
    for (const h of this.heroList) {
      h.offers = rollOffers(rand, this.t.intermission.offers);
      h.picked = false;
    }
    this.events.push({ type: 'intermissionStarted', wave: this.waves.wave });
  }

  /** Ends the intermission when everyone has picked, or at the timeout with random picks. */
  private stepIntermission(dt: number): void {
    let all = this.heroList.length > 0;
    for (const h of this.heroList) if (!h.picked) all = false;
    let reason: 'allPicked' | 'timeout' | null = null;
    if (all) reason = 'allPicked';
    else {
      this.waves.intermissionLeft -= dt;
      if (this.waves.intermissionLeft <= 1e-9) reason = 'timeout';
    }
    if (reason === null) return;
    for (const h of this.heroList) {
      if (h.picked || h.offers.length === 0) continue;
      const passive = timeoutPick(h.offers, this.lootRng.next());
      this.grantPassive(h.id, passive);
      h.picked = true;
      this.events.push({ type: 'passiveChosen', id: h.id, passive, random: true });
    }
    this.events.push({ type: 'intermissionEnded', reason });
    this.waves.next(this.heroes.size);
    this.events.push({ type: 'waveStarted', wave: this.waves.wave });
  }

  /** Crates: the spawn timer, then grabs (nearest standing hero with a free slot). */
  private stepCrates(dt: number): void {
    const p = this.t.pickups;
    this.crateTimer -= dt;
    if (this.crateTimer <= 1e-9 && this.crates.count < p.maxCrates) {
      const a = this.lootRng.next() * Math.PI * 2;
      const r = crateDistance(this.lootRng.next(), this.t);
      const kind = crateKind(this.lootRng.next());
      if (this.crates.spawn(kind, Math.cos(a) * r, Math.sin(a) * r))
        this.events.push({ type: 'crateSpawned', kind });
      this.crateTimer = nextCrateDelay(this.lootRng.next(), this.t);
    }
    for (let i = this.crates.count - 1; i >= 0; i--) {
      const c = this.crates.items[i]!;
      const k = resolveGrab(c.x, c.z, this.heroList, p.grabRadius);
      if (k < 0) continue;
      const h = this.heroList[k]!;
      h.crate = c.kind;
      this.events.push({ type: 'pickedUp', id: h.id, kind: c.kind });
      this.crates.release(i);
    }
  }

  /** R: uses the crate in the slot. Steroids and flak act at once; gun and mortar arm. */
  private useSlot(h: SimHero): void {
    const kind = h.crate;
    if (kind === '') return;
    const p = this.t.pickups;
    h.crate = '';
    switch (kind) {
      case 'steroids':
        h.hp = steroidsHp(h.hp, h.maxHp, this.t);
        break;
      case 'flak':
        h.flakT = p.flak.durationSec;
        break;
      case 'gun':
        h.armed = 'gun';
        h.ammo = p.gun.shots;
        h.gunCd = 0;
        h.armWait = h.input.attack;
        break;
      case 'mortar':
        h.armed = 'mortar';
        h.armWait = h.input.attack;
        break;
    }
    this.setAct(h, 'r');
    this.events.push({ type: 'used', id: h.id, kind });
  }

  /** The armed gun while the click is held: one shot per interval, the remainder carried. */
  private stepGun(h: SimHero, dt: number, attack: boolean): void {
    const g = this.t.pickups.gun;
    if (attack && !h.armWait) {
      while (h.gunCd <= 1e-9 && h.ammo > 0) {
        this.fireGun(h);
        h.gunCd += g.intervalSec;
      }
      h.gunCd -= dt;
      if (h.ammo <= 0) {
        h.armed = '';
        h.ammo = 0;
        h.gunCd = 0;
      }
    } else {
      h.gunCd = Math.max(0, h.gunCd - dt);
    }
  }

  private fireGun(h: SimHero): void {
    const g = this.t.pickups.gun;
    const inp = h.input;
    let tx = inp.aimX;
    let tz = inp.aimZ;
    if (this.t.aim.assistOn) {
      const i = assistTarget(
        h.x,
        h.z,
        inp.aimX,
        inp.aimZ,
        g.range,
        this.t.aim.assistCone,
        this.enemies.items,
        this.enemies.count,
      );
      if (i >= 0) {
        tx = this.enemies.items[i]!.x;
        tz = this.enemies.items[i]!.z;
      }
    }
    const dx = tx - h.x;
    const dz = tz - h.z;
    const len = Math.hypot(dx, dz);
    const dirX = len > 1e-6 ? dx / len : Math.sin(h.facing);
    const dirZ = len > 1e-6 ? dz / len : Math.cos(h.facing);
    h.facing = Math.atan2(dirX, dirZ);
    this.projectiles.spawn(
      h.id,
      h.heroId,
      h.x,
      h.z,
      dirX,
      dirZ,
      g.speed,
      g.range,
      g.damage,
      g.hitRadius,
      true,
    );
    h.ammo--;
    this.setAct(h, 'gun');
  }

  /** The armed mortar's click: three shells scattered around the mark (clamped to the map). */
  private markMortar(h: SimHero): void {
    const m = this.t.pickups.mortar;
    const p = this.tmp;
    clampMark(h.input.aimX, h.input.aimZ, p, this.t.ring);
    for (let k = 0; k < m.shells; k++) {
      const ox = this.lootRng.range(-m.scatter, m.scatter);
      const oz = this.lootRng.range(-m.scatter, m.scatter);
      this.shells.spawn(h.id, p.x + ox, p.z + oz, shellImpactSec(k, this.t));
    }
    h.armed = '';
    this.setAct(h, 'mortar');
  }

  private stepShells(dt: number): void {
    for (let i = this.shells.count - 1; i >= 0; i--) {
      const sh = this.shells.items[i]!;
      sh.t -= dt;
      if (sh.t > 1e-9) continue;
      this.shellImpact(sh);
      this.shells.release(i);
    }
  }

  /** A shell lands: damage and knockback to enemies whose centre is within the radius. Never heroes. */
  private shellImpact(sh: SimShell): void {
    const m = this.t.pickups.mortar;
    const r2 = m.radius * m.radius;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0) continue;
      const dx = e.x - sh.x;
      const dz = e.z - sh.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2 + 1e-9) continue;
      this.damageEnemy(e, m.damage);
      const d = Math.sqrt(d2);
      if (d > 1e-6) {
        e.kvx += (dx / d) * m.knockback;
        e.kvz += (dz / d) * m.knockback;
      }
    }
  }

  private downDepletedHeroes(): void {
    for (const h of this.heroList) downIfDepleted(h, this.t.revive);
  }

  /** Damages an enemy; a kill makes it untargetable and counts. */
  private damageEnemy(e: SimEnemy, amount: number): void {
    if (e.hp <= 0) return;
    e.hp = applyDamage(e.hp, amount);
    if (e.hp <= 0) {
      e.targetable = false;
      this.kills++;
    }
  }

  private setAct(h: SimHero, act: HeroAct): void {
    h.act = act;
    h.actSeq = (h.actSeq + 1) & 0xff;
  }

  private stepHeroes(dt: number): void {
    for (const h of this.heroList) {
      const inp = h.input;
      if (isStale(h.lastInputMs, this.nowMs, this.t.net.staleInputMs)) {
        inp.moveX = 0;
        inp.moveZ = 0;
        inp.attack = false;
        inp.revive = false;
        inp.qHeld = false;
        h.pendingCast = 'none';
        h.attackTap = false;
      }
      const attack = inp.attack || h.attackTap;
      h.attackTap = false;
      h.attackCd = Math.max(0, h.attackCd - dt);
      h.qCd = Math.max(0, h.qCd - dt);
      h.eCd = Math.max(0, h.eCd - dt);
      h.switchCd = Math.max(0, h.switchCd - dt);
      if (h.status !== 'standing') {
        // Going down loses the slot and every power-up effect (stage 1d).
        clearPickups(h);
        // A refused cast is dropped, never saved for after a revive.
        h.pendingCast = 'none';
        h.holdingRevive = false;
        h.dashT = 0;
        h.stoneSkinT = Math.max(0, h.stoneSkinT - dt);
        continue;
      }
      const ax = inp.aimX - h.x;
      const az = inp.aimZ - h.z;
      if (ax * ax + az * az > 1e-6) h.facing = Math.atan2(ax, az);
      h.holdingRevive = inp.revive;

      const cast = h.pendingCast;
      h.pendingCast = 'none';
      if (cast === 'q' && canCast(h.status, h.qCd)) this.castZone(h);
      else if (cast === 'e' && canCast(h.status, h.eCd)) this.castUtility(h);
      else if (cast === 'r' && canUseSlot(h.status, h.crate, h.armed, false)) this.useSlot(h);

      if (h.dashT > 1e-9) this.stepDash(h, dt);
      else stepHero(h, inp.moveX, inp.moveZ, h.speed, dt, this.t.ring);

      // An armed gun or mortar takes the click instead of the basic attack (stage 1d). A click
      // held while arming must be released first.
      if (h.armWait && !attack) h.armWait = false;
      if (h.armed === 'gun') this.stepGun(h, dt, attack);
      else if (h.armed === 'mortar') {
        if (attack && !h.armWait) this.markMortar(h);
      } else if (attack && h.attackCd <= 1e-9) this.basicAttack(h);

      h.hp = ringHealth(
        h.hp,
        h.maxHp,
        h.x,
        h.z,
        dt,
        h.status,
        this.t.ring,
        h.stats.drainMul,
        h.stats.regenAdd,
      );
      h.stoneSkinT = Math.max(0, h.stoneSkinT - dt);
      h.flakT = h.flakT - dt > 1e-9 ? h.flakT - dt : 0;
    }
  }

  /** The hero's aim direction as a unit vector (its facing if aiming at itself). */
  private aimDir(h: SimHero, out: Pos): void {
    const dx = h.input.aimX - h.x;
    const dz = h.input.aimZ - h.z;
    const len = Math.hypot(dx, dz);
    if (len > 1e-6) {
      out.x = dx / len;
      out.z = dz / len;
    } else {
      out.x = Math.sin(h.facing);
      out.z = Math.cos(h.facing);
    }
  }

  private castZone(h: SimHero): void {
    const zt = this.t.zones;
    const p = this.tmp;
    clampCast(h.x, h.z, h.input.aimX, h.input.aimZ, zt.castRange, p);
    const def = HEROES[h.heroId];
    const element = def.element;
    const zn = this.zones.spawn({
      ownerId: h.id,
      ownerName: h.name,
      element,
      style: def.style,
      x: p.x,
      z: p.z,
      radius: zt.radius * h.stats.zoneRadiusMul,
      durationSec: zt.durationSec,
      castAtSec: this.simSec,
    });
    if (!zn) return; // pool full: refused, no cooldown
    if (element === 'earth') {
      const r2 = zn.radius * zn.radius;
      const items = this.enemies.items;
      for (let i = 0; i < this.enemies.count; i++) {
        const e = items[i]!;
        if (!e.targetable || e.hp <= 0) continue;
        if ((e.x - zn.x) ** 2 + (e.z - zn.z) ** 2 > r2) continue;
        this.damageEnemy(e, zt.earth.impactDamage);
        e.stunT = Math.max(e.stunT, zt.earth.stunSec);
      }
    }
    h.qCd = zt.cooldownSec * h.stats.cooldownMul;
    this.setAct(h, 'q');
    this.tryFuse(this.zones.count - 1, h.facing);
  }

  /**
   * Stage 1c: fuses the zone at index `ni` (just cast) with the oldest eligible zone. Casts in
   * one tick run one by one in hero order, so three zones in one tick make one combo.
   */
  private tryFuse(ni: number, facing: number): void {
    const zs = this.zones.items;
    const newer = zs[ni]!;
    if (this.combos.full) return; // can't happen in normal play: the zones stay normal
    const pi = pickPartner(zs, this.zones.count, newer, this.simSec, this.t.combos);
    if (pi < 0) return;
    const older = zs[pi]!;
    const kind = comboFor(older.element, newer.element);
    if (kind === null) return;
    const ct = this.t.combos;
    const shape = comboShape(older.style, newer.style);
    const cx = (older.x + newer.x) / 2;
    const cz = (older.z + newer.z) / 2;
    const dir = this.tmp;
    lineDir(cx, cz, facing, dir, ct);
    const life = shape === 'line' ? ct.line.lifeSec : shape === 'burst' ? ct.burst.lifeSec : ct.zone.lifeSec;
    this.combos.spawn({
      kind,
      shape,
      x: cx,
      z: cz,
      dirX: dir.x,
      dirZ: dir.z,
      life,
      nameA: older.ownerName,
      nameB: newer.ownerName,
    });
    for (const z of [older, newer]) {
      z.fused = true;
      z.remaining = Math.min(z.remaining, ct.fusedFadeSec);
    }
    this.events.push({ type: 'comboFired', combo: kind, shape, names: [older.ownerName, newer.ownerName] });
  }

  private castUtility(h: SimHero): void {
    const items = this.enemies.items;
    switch (h.heroId) {
      case 'ember': {
        const u = heroKit('ember', 1, this.t).utility;
        blinkTarget(h.x, h.z, h.input.aimX, h.input.aimZ, u.range, this.tmp, this.t.ring);
        h.x = this.tmp.x;
        h.z = this.tmp.z;
        h.eCd = u.cooldownSec * h.stats.cooldownMul;
        break;
      }
      case 'bastion': {
        const u = heroKit('bastion', 1, this.t).utility;
        h.stoneSkinT = u.durationSec;
        const r2 = u.tauntRadius * u.tauntRadius;
        for (let i = 0; i < this.enemies.count; i++) {
          const e = items[i]!;
          if (!e.targetable || e.hp <= 0) continue;
          if ((e.x - h.x) ** 2 + (e.z - h.z) ** 2 > r2) continue;
          e.tauntId = h.id;
          e.tauntT = u.tauntSec;
        }
        h.eCd = u.cooldownSec * h.stats.cooldownMul;
        break;
      }
      case 'tide': {
        const u = heroKit('tide', 1, this.t).utility;
        const r2 = u.radius * u.radius;
        for (const o of this.heroList) {
          if (o.status !== 'standing') continue;
          if ((o.x - h.x) ** 2 + (o.z - h.z) ** 2 > r2) continue;
          o.hp = healed(o.hp, o.maxHp, u.healFrac);
        }
        h.eCd = u.cooldownSec * h.stats.cooldownMul;
        break;
      }
      case 'gale': {
        const u = heroKit('gale', 1, this.t).utility;
        this.aimDir(h, this.tmp);
        h.dashDirX = this.tmp.x;
        h.dashDirZ = this.tmp.z;
        h.dashT = u.durationSec;
        h.dashId = ++this.dashCounter;
        h.eCd = u.cooldownSec * h.stats.cooldownMul;
        break;
      }
    }
    this.setAct(h, 'e');
  }

  /** One tick of Gust dash: move, and knock aside every enemy the swept path touches (once per dash). */
  private stepDash(h: SimHero, dt: number): void {
    const u = heroKit('gale', 1, this.t).utility;
    const px = h.x;
    const pz = h.z;
    dashStep(h, h.dashDirX, h.dashDirZ, u.distance / u.durationSec, dt, this.t.ring);
    h.dashT = Math.max(0, h.dashT - dt);
    if (h.dashT <= 1e-9) h.dashT = 0;
    const dx = h.dashDirX;
    const dz = h.dashDirZ;
    const stepLen = Math.hypot(h.x - px, h.z - pz);
    // Initial knockback speed that slides exactly `knockback` metres with the per-tick decay.
    const v0 = (u.knockback * (1 - this.kvDecay)) / this.dt;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0 || e.dashHitId === h.dashId) continue;
      const rx = e.x - px;
      const rz = e.z - pz;
      const along = rx * dx + rz * dz;
      const side = rx * dz - rz * dx;
      if (along < -e.radius || along > stepLen + e.radius) continue;
      if (Math.abs(side) > u.pathWidth + e.radius) continue;
      const s = side >= 0 ? 1 : -1;
      e.kvx += s * dz * v0;
      e.kvz += -s * dx * v0;
      e.dashHitId = h.dashId;
    }
  }

  private basicAttack(h: SimHero): void {
    const kit = heroKit(h.heroId, 1, this.t);
    const inp = h.input;
    if ('bolt' in kit) {
      const bolt = kit.bolt;
      let tx = inp.aimX;
      let tz = inp.aimZ;
      if (this.t.aim.assistOn) {
        const i = assistTarget(
          h.x,
          h.z,
          inp.aimX,
          inp.aimZ,
          assistRange(h.heroId, this.t),
          this.t.aim.assistCone,
          this.enemies.items,
          this.enemies.count,
        );
        if (i >= 0) {
          const e = this.enemies.items[i]!;
          tx = e.x;
          tz = e.z;
        }
      }
      const dx = tx - h.x;
      const dz = tz - h.z;
      const len = Math.hypot(dx, dz);
      const dirX = len > 1e-6 ? dx / len : Math.sin(h.facing);
      const dirZ = len > 1e-6 ? dz / len : Math.cos(h.facing);
      h.facing = Math.atan2(dirX, dirZ);
      this.projectiles.spawn(
        h.id,
        h.heroId,
        h.x,
        h.z,
        dirX,
        dirZ,
        bolt.speed,
        bolt.range,
        bolt.damage * h.stats.damageMul,
        bolt.hitRadius,
      );
      h.attackCd = bolt.intervalSec;
    } else {
      const melee = kit.melee;
      const m = this.t.melee;
      if (this.t.aim.assistOn) {
        const i = assistTarget(
          h.x,
          h.z,
          inp.aimX,
          inp.aimZ,
          assistRange(h.heroId, this.t),
          this.t.aim.assistCone,
          this.enemies.items,
          this.enemies.count,
        );
        if (i >= 0) {
          const e = this.enemies.items[i]!;
          const dx = e.x - h.x;
          const dz = e.z - h.z;
          if (dx * dx + dz * dz > 1e-6) h.facing = Math.atan2(dx, dz);
        }
      }
      const fx = Math.sin(h.facing);
      const fz = Math.cos(h.facing);
      const items = this.enemies.items;
      const n = meleeHits(h.x, h.z, fx, fz, melee.reach, items, this.enemies.count, this.hitBuf, m);
      let mult = 1;
      if (n > 0 && h.heroId === 'gale') {
        const p = heroKit('gale', 1, this.t).passive;
        tailwindHit(h.tailwindCount, p.every, p.mult, this.tw);
        h.tailwindCount = this.tw.count;
        mult = this.tw.mult;
      }
      for (let k = 0; k < n; k++) {
        const e = items[this.hitBuf[k]!]!;
        this.damageEnemy(e, melee.damage * mult * h.stats.damageMul);
        const dx = e.x - h.x;
        const dz = e.z - h.z;
        const d = Math.hypot(dx, dz);
        const kx = d > 1e-6 ? dx / d : fx;
        const kz = d > 1e-6 ? dz / d : fz;
        e.kvx += kx * m.knockbackSpeed;
        e.kvz += kz * m.knockbackSpeed;
      }
      h.attackCd = melee.intervalSec;
    }
    this.setAct(h, 'attack');
  }

  private rebuildGrid(): void {
    this.grid.clear();
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) this.grid.insert(i, items[i]!.x, items[i]!.z);
  }

  /** Q zones: damage, slow, pull; then they age out. */
  private stepZones(dt: number): void {
    const zt = this.t.zones;
    const items = this.enemies.items;
    for (let zi = this.zones.count - 1; zi >= 0; zi--) {
      const zn = this.zones.items[zi]!;
      const r2 = zn.radius * zn.radius;
      const el = zn.element;
      const dps =
        el === 'fire'
          ? zt.fire.dps
          : el === 'earth'
            ? zt.earth.dps
            : el === 'water'
              ? zt.water.dps
              : zt.air.dps;
      for (let i = 0; i < this.enemies.count; i++) {
        const e = items[i]!;
        if (!e.targetable || e.hp <= 0) continue;
        const dx = zn.x - e.x;
        const dz = zn.z - e.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        this.damageEnemy(e, dps * dt);
        if (el === 'water') {
          e.zoneSlowFrac = e.zoneSlowT > 0 ? Math.max(e.zoneSlowFrac, zt.water.slowFrac) : zt.water.slowFrac;
          e.zoneSlowT = zt.water.slowHoldSec;
        } else if (el === 'air') {
          const d = Math.sqrt(d2);
          if (d > 1e-6) {
            const step = Math.min(d, zt.air.pullSpeed * dt);
            e.x += (dx / d) * step;
            e.z += (dz / d) * step;
          }
        }
      }
      zn.remaining -= dt;
      if (zn.remaining <= 1e-9) this.zones.release(zi);
    }
  }

  /** Stage 1c: combo effects on the enemies they cover; then they age out. */
  private stepCombos(dt: number): void {
    const ct = this.t.combos;
    const items = this.enemies.items;
    for (let ci = this.combos.count - 1; ci >= 0; ci--) {
      const c = this.combos.items[ci]!;
      c.age += dt;
      if (c.effect === 'storm' && c.shape === 'zone') this.driftStorm(c, dt);
      for (let i = 0; i < this.enemies.count; i++) {
        const e = items[i]!;
        if (!e.targetable || e.hp <= 0) continue;
        const dx = e.x - c.x;
        const dz = e.z - c.z;
        const d = Math.hypot(dx, dz);
        const rx = d > 1e-6 ? dx / d : 0;
        const rz = d > 1e-6 ? dz / d : 0;
        if (c.shape === 'burst') {
          if (!inBurstBand(d, c.age, ct)) continue;
          if (this.combos.hitOnce(c, e.uid)) continue;
          this.burstHit(c, e, rx, rz);
          continue;
        }
        const line = c.shape === 'line';
        if (line ? !inLine(e.x, e.z, c.x, c.z, c.dirX, c.dirZ, ct) : !inComboDisc(d, ct)) continue;
        switch (c.effect) {
          case 'blind':
            e.blindT = Math.max(e.blindT, ct.blindHoldSec);
            break;
          case 'root':
            e.rootT = Math.max(e.rootT, ct.rootHoldSec);
            break;
          case 'push':
            if (line) {
              e.kvx += c.dirX * ct.line.pushAccel * dt;
              e.kvz += c.dirZ * ct.line.pushAccel * dt;
            } else {
              e.kvx += rx * ct.zone.pushAccel * dt;
              e.kvz += rz * ct.zone.pushAccel * dt;
            }
            break;
          case 'pull':
            if (line) {
              // Toward the line's axis.
              const side = Math.sign(dx * c.dirZ - dz * c.dirX);
              e.kvx -= c.dirZ * side * ct.line.pullAccel * dt;
              e.kvz += c.dirX * side * ct.line.pullAccel * dt;
            } else {
              e.kvx -= rx * ct.zone.pullAccel * dt;
              e.kvz -= rz * ct.zone.pullAccel * dt;
            }
            break;
          default:
            break;
        }
        const dps = c.effect === 'burn' ? ct.dps.burn : c.effect === 'storm' ? ct.dps.storm : ct.dps.other;
        this.damageEnemy(e, dps * dt);
      }
      if (c.age >= c.life - 1e-9) this.combos.release(ci);
    }
  }

  /** A burst's one hit on an enemy. */
  private burstHit(c: SimCombo, e: SimEnemy, rx: number, rz: number): void {
    const b = this.t.combos.burst;
    switch (c.effect) {
      case 'blind':
        e.blindT = Math.max(e.blindT, b.blindSec);
        break;
      case 'root':
        e.rootT = Math.max(e.rootT, b.rootSec);
        break;
      case 'push':
        e.kvx += rx * b.pushSpeed;
        e.kvz += rz * b.pushSpeed;
        break;
      case 'pull':
        e.kvx -= rx * b.pullSpeed;
        e.kvz -= rz * b.pullSpeed;
        break;
      default:
        break;
    }
    this.damageEnemy(e, c.effect === 'burn' || c.effect === 'storm' ? b.burnDamage : b.damage);
  }

  /** Firestorm's zone drifts toward the nearest risen enemy within reach. */
  private driftStorm(c: SimCombo, dt: number): void {
    const zt = this.t.combos.zone;
    const items = this.enemies.items;
    let best = -1;
    let bd = zt.stormSeek * zt.stormSeek;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0) continue;
      const d2 = (e.x - c.x) ** 2 + (e.z - c.z) ** 2;
      if (d2 < bd) {
        bd = d2;
        best = i;
      }
    }
    if (best < 0 || bd <= zt.stormStopSq) return;
    const e = items[best]!;
    const d = Math.sqrt(bd);
    const step = Math.min(d, zt.stormSpeed * dt);
    c.x += ((e.x - c.x) / d) * step;
    c.z += ((e.z - c.z) / d) * step;
  }

  private nearestStanding(x: number, z: number): SimHero | null {
    let best: SimHero | null = null;
    let bd = Infinity;
    for (const h of this.heroList) {
      if (h.status !== 'standing') continue;
      const d = (h.x - x) ** 2 + (h.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    return best;
  }

  /** A taunted enemy follows its taunter while that hero stands; otherwise the nearest hero. */
  private targetFor(e: SimEnemy): SimHero | null {
    if (e.tauntT > 0 && e.tauntId !== null) {
      const h = this.heroes.get(e.tauntId);
      if (h && h.status === 'standing') return h;
      e.tauntId = null;
      e.tauntT = 0;
    }
    return this.nearestStanding(e.x, e.z);
  }

  private stepEnemies(dt: number): void {
    const m = this.t.minion;
    const items = this.enemies.items;
    const hold = this.t.ring.holdRadius;
    const decay = this.kvDecay;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (e.hp <= 0) continue;
      e.swingCd = Math.max(0, e.swingCd - dt);
      if (e.state === 'spawning') {
        e.timer -= dt;
        if (e.timer > 1e-9) continue;
        e.state = 'moving';
        e.targetable = true;
      }
      e.stunT = Math.max(0, e.stunT - dt);
      e.blindT = Math.max(0, e.blindT - dt);
      e.rootT = Math.max(0, e.rootT - dt);
      e.zoneSlowT = Math.max(0, e.zoneSlowT - dt);
      e.boltSlowT = Math.max(0, e.boltSlowT - dt);
      e.tauntT = Math.max(0, e.tauntT - dt);
      if (e.tauntT <= 0) e.tauntId = null;
      // Blind (Steam burst) works like a stun: no walking, no swings, a wind-up is cancelled.
      const stunned = e.stunT > 1e-9 || e.blindT > 1e-9;
      const rooted = e.rootT > 1e-9;

      const target = this.targetFor(e);
      e.targetId = target ? target.id : null;
      let vx = 0;
      let vz = 0;
      let dist = Infinity;
      let dirX = 0;
      let dirZ = 0;
      if (target) {
        const dx = target.x - e.x;
        const dz = target.z - e.z;
        dist = Math.hypot(dx, dz);
        if (dist > 1e-6) {
          dirX = dx / dist;
          dirZ = dz / dist;
          if (!stunned) e.facing = Math.atan2(dirX, dirZ);
        }
      }

      if (stunned) {
        // A stun cancels a swing in progress.
        if (e.state === 'winding') e.state = 'moving';
      } else if (e.state === 'winding') {
        e.timer -= dt;
        if (e.timer <= 1e-9) {
          if (target && target.status === 'standing' && dist <= m.hitReach * e.scale) {
            const dmg = heroDamageTaken(e.damage, target.heroId, target.stoneSkinT > 0, target.flakT, this.t);
            target.hp = applyDamage(target.hp, dmg);
          }
          e.state = 'moving';
        }
      } else if (target) {
        if (dist <= m.attackReach * e.scale) {
          if (e.swingCd <= 1e-9) {
            e.state = 'winding';
            e.timer = m.swingWindupSec;
            e.swingCd = m.swingIntervalSec;
          }
        } else {
          const speed =
            e.speed * (1 - strongestSlow(e.zoneSlowFrac, e.zoneSlowT, e.boltSlowFrac, e.boltSlowT));
          // Rooted (Mud): no walking, but swings above still start.
          if (!rooted) {
            vx = dirX * speed;
            vz = dirZ * speed;
          }
        }
      }

      // Separation from other enemies.
      const n = this.grid.query(e.x, e.z, e.radius * 2.2);
      for (let k = 0; k < n; k++) {
        const j = this.grid.result[k]!;
        if (j === i) continue;
        const o = items[j]!;
        if (o.hp <= 0) continue;
        const dx = e.x - o.x;
        const dz = e.z - o.z;
        const min = e.radius + o.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const f = (min - d) * 5;
          vx += (dx / d) * f;
          vz += (dz / d) * f;
        }
      }
      // Heroes are solid to enemies (a dashing Gale passes through).
      for (const h of this.heroList) {
        if (h.status === 'dead' || h.dashT > 0) continue;
        const dx = e.x - h.x;
        const dz = e.z - h.z;
        const min = e.radius + h.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const f = (min - d) * 8;
          vx += (dx / d) * f;
          vz += (dz / d) * f;
        }
      }
      e.x += (vx + e.kvx) * dt;
      e.z += (vz + e.kvz) * dt;
      e.kvx *= decay;
      e.kvz *= decay;
      if (Math.abs(e.kvx) < 1e-4) e.kvx = 0;
      if (Math.abs(e.kvz) < 1e-4) e.kvz = 0;
      // Enemies stay off the hold platform and inside the map.
      const ring = this.t.ring;
      const minR = hold + e.radius;
      const d = Math.hypot(e.x, e.z);
      if (d < minR && d > 1e-6) {
        e.x *= minR / d;
        e.z *= minR / d;
      } else if (d > ring.mapRadius + 4) {
        e.x *= (ring.mapRadius + 4) / d;
        e.z *= (ring.mapRadius + 4) / d;
      }
    }
  }

  /** Kindle burns. */
  private stepBurns(dt: number): void {
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (e.burnT <= 0 || e.hp <= 0 || !e.targetable) continue;
      this.damageEnemy(e, e.burnDps * Math.min(dt, e.burnT));
      e.burnT -= dt;
      if (e.burnT <= 1e-9) e.burnT = 0;
    }
  }

  private stepProjectiles(dt: number): void {
    const items = this.projectiles.items;
    const enemies = this.enemies.items;
    const kindle = heroKit('ember', 1, this.t).passive;
    const undertow = heroKit('tide', 1, this.t).passive;
    for (let i = this.projectiles.count - 1; i >= 0; i--) {
      const p = items[i]!;
      const step = p.speed * dt;
      p.x += p.dirX * step;
      p.z += p.dirZ * step;
      p.travelled += step;
      let hit = false;
      const n = this.grid.query(p.x, p.z, this.boltReach);
      for (let k = 0; k < n; k++) {
        const e = enemies[this.grid.result[k]!]!;
        if (!e.targetable || e.hp <= 0) continue;
        const r = e.radius + p.hitRadius;
        if ((e.x - p.x) ** 2 + (e.z - p.z) ** 2 <= r * r) {
          this.damageEnemy(e, p.damage);
          if (e.hp > 0 && !p.gun) {
            if (p.kit === 'ember') {
              e.burnT = kindle.burnSec;
              e.burnDps = kindle.burnDps;
            } else if (p.kit === 'tide') {
              e.boltSlowFrac = undertow.slowFrac;
              e.boltSlowT = undertow.slowSec;
            }
          }
          hit = true;
          break;
        }
      }
      if (hit || p.travelled >= p.range) this.projectiles.release(i);
    }
  }

  private removeDeadEnemies(): void {
    const items = this.enemies.items;
    for (let i = this.enemies.count - 1; i >= 0; i--) if (items[i]!.hp <= 0) this.enemies.release(i);
  }

  private emitStatusChanges(): void {
    for (const h of this.heroList) {
      if (h.status === h.prevStatus) continue;
      if (h.status === 'downed') this.events.push({ type: 'heroDowned', id: h.id });
      else if (h.status === 'dead') this.events.push({ type: 'heroDied', id: h.id });
      else this.events.push({ type: 'heroRevived', id: h.id });
      h.prevStatus = h.status;
    }
  }

  private readonly spawnOne = (level: number): boolean => {
    const a = this.rng.next() * Math.PI * 2;
    const r = this.rng.range(this.t.waves.spawnRadiusMin, this.t.waves.spawnRadiusMax);
    return this.enemies.spawn(Math.cos(a) * r, Math.sin(a) * r, level, this.t) !== null;
  };

  private stepWaves(dt: number): void {
    const r = this.waves.step(dt, this.enemies.count, this.heroes.size, this.spawnOne);
    if (r === 'cleared') {
      this.events.push({ type: 'waveCleared', wave: this.waves.wave });
      if (this.waves.state === 'intermission') this.startIntermission();
    } else if (r === 'started') this.events.push({ type: 'waveStarted', wave: this.waves.wave });
  }

  private checkRunEnd(): void {
    if (this.heroList.length === 0) return;
    for (const h of this.heroList) if (h.status === 'standing') return;
    this.phase = 'ended';
    this.projectiles.clear();
    this.zones.clear();
    this.combos.clear();
    this.shells.clear();
    this.events.push({
      type: 'runEnded',
      wave: this.waves.wave,
      durationSec: Math.round((this.nowMs - this.startMs) / 1000),
    });
  }
}
