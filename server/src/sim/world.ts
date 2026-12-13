import { flurryStrikes, pickFlurryTarget } from '@crossfire/shared/rules/flurry';
import { pillarRiseSec, rampartDetour, rampartSpots, type Pillar } from '@crossfire/shared/rules/rampart';
import {
  dashKit,
  elementIndex,
  HERO_IDS,
  HERO_RADIUS,
  HEROES,
  heroKit,
  zoneKit,
  type Element,
  type HeroId,
} from '@crossfire/shared/heroes';
import {
  assistRange,
  blinkTarget,
  canCast,
  clampCast,
  dashStep,
  healed,
  inStrip,
  meleeHits,
  shieldAbsorb,
  burnReplaces,
  shredHit,
} from '@crossfire/shared/rules/abilities';
import { FX, pushFx } from '@crossfire/shared/rules/fx';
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
import {
  auraAttackInterval,
  auraBurn,
  auraFuryBonus,
  auraPierceFrac,
  auraXpMul,
  qCooldownRate,
  auraCooldownRate,
  auraMask,
  auraLevel,
  auraRegen,
  heatLevel,
  inAura,
} from '@crossfire/shared/rules/auras';
import { catchUp, levelForXp, xpCap } from '@crossfire/shared/rules/levels';
import { applyDamage } from '@crossfire/shared/rules/health';
import {
  ampSpeed,
  canUseSlot,
  clampMark,
  crateCap,
  coilCrateSpot,
  crateDistance,
  crateKind,
  heroDamageTaken,
  inBlast,
  magnetTarget,
  nextCrateDelay,
  PULL_STEP,
  pullStep,
  resolveGrab,
  shellImpactSec,
  steroidsHp,
  turretTarget,
  type MagnetPick,
} from '@crossfire/shared/rules/pickups';
import { constrainToArena, stepHero, type Pos } from '@crossfire/shared/rules/movement';
import {
  bandSolids,
  pushOutOfObstacles,
  segmentBlocked,
  segmentsCross,
  solidsAround,
  solidsNear,
  steerAround,
  type BandedSolids,
  type Solid,
} from '@crossfire/shared/rules/obstacles';
import {
  CLIFF_STEP,
  cliffBetween,
  cliffStep,
  hasCliffs,
  isUp,
  levelList,
  rampRoute,
  upList,
} from '@crossfire/shared/rules/plateau';
import { spiralWallBetween } from '@crossfire/shared/rules/spiral';
import {
  CITADEL_ID,
  canOvercharge,
  citadelMaxHp,
  citadelObstacle,
  citadelReachDist,
  citadelRepair,
  elementTiers,
  firePick,
  inThreat,
  obstaclesFor,
  powerInterval,
  runOutcome,
  springRates,
  stepPowerTimer,
  surfaceDist,
  tierOf,
  wardMul,
} from '@crossfire/shared/rules/citadel';
import { bossHpMul, playerFactor } from '@crossfire/shared/rules/scaling';
import { canFlare, clampFlare } from '@crossfire/shared/rules/players';
import { downIfDepleted, reviveTargetOf, standUp, stepRevive } from '@crossfire/shared/rules/revive';
import { canCastUlt, inDisc } from '@crossfire/shared/rules/ultimates';
import {
  holdMovesIn,
  holdMoveAfterWave,
  announcesAtWave,
  nextHoldSite,
  type HoldPos,
} from '@crossfire/shared/rules/hold';
import { ringHealth } from '@crossfire/shared/rules/ring';
import {
  gateRoute,
  inGateSpan,
  knockList,
  mapLayout,
  nearestGate,
  outsideWall,
  rowGapRoute,
  rowRadiiOf,
  shotList,
  spawnSpot,
  type MapLayout,
} from '@crossfire/shared/rules/maps';
import {
  choiceCount,
  chooseRoad,
  isEnd,
  nearestRoad,
  pastNode,
  type PathNetwork,
} from '@crossfire/shared/rules/paths';
import { NumberLedger } from './numbers';
import {
  flankAngle,
  formationSpot,
  huntTarget,
  pickFlankGates,
  pickFlankSides,
} from '@crossfire/shared/rules/behaviour';
import {
  alongSegment,
  assassinPick,
  dashDamage,
  isAnchor,
  isShooter,
  shieldBlocks,
  turnToward,
} from '@crossfire/shared/rules/enemies3h';
import {
  keepsDistance,
  lethalOutcome,
  pickCorpse,
  priestHeal,
  priestHeals,
} from '@crossfire/shared/rules/enemies3i';
import { lobDamage, lobSlowMul, lobSpot, walksIn, type LobSpot } from '@crossfire/shared/rules/enemies4m';
import { CorpsePool } from './corpses';
import { acceptSeq, isStale } from '@crossfire/shared/rules/validation';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import {
  AURA_BITS,
  ENEMY_BOLT_LOOKS,
  ENEMY_KINDS,
  type EnemyKind,
  type GameMode,
  type InputMessage,
  type MapId,
  PULL_KINDS,
  type PickupId,
  type PlayerStats,
  type PullKind,
  type RunResult,
  type WaveState,
} from '@crossfire/shared/types';
import type { ComboId } from '@crossfire/shared/heroes';
import { ComboPool, type SimCombo } from './combos';
import { EnemyBoltPool } from './enemyBolts';
import { enemySlow, EnemyPool, type SimEnemy } from './enemies';
import { FlarePool } from './flares';
import {
  applyKit,
  clearKitEffects,
  clearPickups,
  createHero,
  resetHero,
  type HeroAct,
  type SimHero,
} from './heroes';
import { CratePool, ShellPool, TurretPool, type SimShell } from './pickups';
import { ProjectilePool, type SimProjectile } from './projectiles';
import { lootSeed, Rng, type Seed128 } from './rng';
import { SpatialGrid } from './spatial';
import { UltPool, type SimUlt } from './ults';
import { TrailPool } from './trails';
import { WallPool } from './walls';
import { WaveDirector } from './waves';
import { HoldoutDirector } from './holdout';
import { holdoutBossHpMul, holdoutWon, isHoldout } from '@crossfire/shared/rules/holdout';
import { ZonePool, type SimZone } from './zones';

/**
 * Pool room for debug crates beyond the natural cap (stage 1d.2), so the debug keys still work
 * while natural crates lie around. Natural spawns stop at `maxCrates` as before.
 */
export const DEBUG_CRATES_EXTRA = 2;

export type WorldEvent =
  | { type: 'waveStarted'; wave: number }
  /** Stage 9: the next hold site, announced as `wave` starts; the hold point moves after the wave. */
  | { type: 'holdAnnounced'; wave: number; x: number; z: number }
  /** Stage 9: the hold point moved (in the break after `wave`). */
  | { type: 'holdMoved'; wave: number; x: number; z: number }
  /** Stage 3a: `citadelDamage`, the HP the citadel lost this wave (citadel on only). */
  | { type: 'waveCleared'; wave: number; citadelDamage?: number; citadelRepair?: number }
  | { type: 'heroDowned'; id: string }
  | { type: 'heroDied'; id: string }
  | { type: 'heroRevived'; id: string }
  /** Stage 3a: `citadelDamage`, the HP the citadel lost this run (citadel on only). */
  | { type: 'runEnded'; wave: number; durationSec: number; result: RunResult; citadelDamage?: number }
  /** Stage 3a: the citadel fell (the run ends 'fell' in the same step). */
  | { type: 'citadelFell'; wave: number }
  /** Stage 3b: hero `id` overcharged its element's citadel power. */
  | { type: 'overcharge'; id: string; element: Element }
  /** Stage 1e: the wave-10 boss. */
  | { type: 'bossSpawned' }
  | { type: 'bossKilled' }
  /** Stage 1c: two zones fused. `names`: the older zone's owner, then the newer one's. */
  | { type: 'comboFired'; combo: ComboId; shape: ComboShape; names: [string, string] }
  /** Stage 1d: crates and the Crate slot. */
  | { type: 'crateSpawned'; kind: PickupId }
  | { type: 'pickedUp'; id: string; kind: PickupId }
  | { type: 'used'; id: string; kind: PickupId }
  /** Stage 2d: a hero reached `level`, by its own XP, the catch-up rule or the debug key. */
  | { type: 'levelUp'; id: string; level: number; cause: LevelCause }
  /** Stage 2e: a hero cast its ultimate. */
  | { type: 'ultCast'; id: string; hero: HeroId };

/** Why a hero levelled up (stage 2d; the match log's `level` line). */
export type LevelCause = 'xp' | 'catchUp' | 'debug';

export type WorldPhase = 'idle' | 'running' | 'ended';

export interface WorldOptions {
  seed?: number | Seed128;
  tuning?: Tuning;
  /** Test only (the load room, stage 3d): every standing hero always has a sentry turret. */
  loadTurrets?: boolean;
}

const PROJECTILE_CAP = 256;

/**
 * Stage 3k: the reach for a push-out's short list of solids: a push moves a unit at most its
 * radius plus the largest solid's (1.5 m), so 3.5 m past its radius covers every solid it can touch.
 */
const PUSH_SLACK = 3.5;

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
  /** Stage H4b: Rampart's risen pillars, and the lists with them (rebuilt only when they change). */
  pillars: readonly Pillar[] = [];
  private baseObstacles: readonly Solid[] = [];
  private enemySolids: readonly Solid[] = [];
  private pillarGroup = 0;
  readonly enemies: EnemyPool;
  /** Stage 3i: skeletons that died for good, for the bone priest to raise. */
  readonly corpses: CorpsePool;
  readonly projectiles: ProjectilePool;
  readonly zones: ZonePool;
  readonly combos: ComboPool;
  /** Stage 1d: crates on the ground and mortar shells in the air. */
  readonly crates: CratePool;
  readonly shells: ShellPool;
  /** Stage 3d: sentry turrets (one per owner). */
  readonly turrets: TurretPool;
  /** Stage 1e: ranged skeletons' bolts. */
  readonly enemyBolts: EnemyBoltPool;
  /** Stage 1f: support flares from dead players. */
  readonly flares: FlarePool;
  /** Stage 2c: Zephyr's Wind walls. */
  readonly walls: WallPool;
  /** Stage H3: Flame step's burning strips. */
  readonly trails: TrailPool;
  /** Stage H3: this tick's effects for the clients to draw (`shared/rules/fx.ts`). */
  readonly fx: number[] = [];
  /** Stage H3: Storm cell's own random stream, so its strikes don't move the spawns. */
  private readonly zoneRng: Rng;
  /** Stage H3: Flashpoint bursts waiting for the end of the tick, and the depth being run. */
  private readonly bursts: {
    ownerId: string;
    partnerId: string;
    damage: number;
    radius: number;
    x: number;
    z: number;
    depth: number;
  }[] = [];
  private burstDepth = 0;
  /** Stage 2e: Meteor marks and Fortress domes. */
  readonly ults: UltPool;
  /** Stage M1: the Mortar Mages' lob marks (their own pool; ids start at 1 << 20). */
  readonly lobs: UltPool;
  private readonly lobAt: LobSpot = { x: 0, z: 0 };
  /** Stage 1f: end-screen rows of heroes removed during this run (players who left). */
  private readonly departed: PlayerStats[] = [];
  /** How the run ended (stage 1e); null while it runs. */
  result: RunResult | null = null;
  /**
   * Bosses killed this run. In the 10-wave mode one is a win, checked before the wipe, so a
   * same-tick kill is a win. Stage 2g: in endless a boss kill doesn't end the run.
   */
  bossKills = 0;
  /** Stage 2g: this run's mode (set by `start`). */
  mode: GameMode = 'waves';
  /** Stage 3a: Citadel mode is on for this run (set by `start`). */
  citadelOn = false;
  /**
   * Enemies walk the roads and use the citadel's targeting (the 3 m zone, aggro from hits): with
   * the citadel on, and on The Coil with it off too (NOTES.md 2026-12-02, "The Coil with Citadel
   * off": the lanes, then the heroes).
   */
  roadsOn = false;
  /** Stage 3c: this run's map and its layout (set by `start`; Open field until then). */
  map: MapId = 'field';
  layout: MapLayout;
  /**
   * Stage 3k: the enemies walking each link of the network this tick (counted once per tick, read
   * by The Coil's junctions and the tests); empty with no network.
   */
  traffic = new Int32Array(0);
  /** Stage 3k: every enemy's speed × this at spawn (The Coil's +30%; 1 elsewhere). */
  private speedMul = 1;
  /**
   * Stage 3g: this wave's flank sides (read by tests): `flankCount` of them, as angles on Open
   * field (`flankSides`, radians) or gate indices on Three gates (`flankGates`). Spawn i of the
   * wave comes from side i mod `flankCount`. Stage 3j: in Citadel mode on Open field,
   * `flankGates` holds road side indices (the layout's `sides`).
   */
  flankCount = 0;
  readonly flankSides: number[] = [0, 0, 0];
  readonly flankGates: number[] = [0, 0, 0];
  /** Stage 3g: a hero is downed this tick (the hunt is asked only then). */
  private anyDowned = false;
  /** Stage 3g: a ranged's formation spot (reused). */
  private readonly formSpot: Pos = { x: 0, z: 0 };
  citadelHp = 0;
  citadelMaxHp = 0;
  /** Stage 3a: angle (atan2(z, x)) from the centre toward the latest hit, and a hit counter (wraps). */
  citadelHitAngle = 0;
  citadelHits = 0;
  /** Stage 3a: HP the citadel lost this wave and this run. */
  citadelDmgWave = 0;
  citadelDmgTotal = 0;
  /**
   * Stage 3b (NOTES.md 2026-11-21, "Stage 3b planning"): the powers' tiers (`elementTiers`, packed),
   * each element's overcharge cooldown (s) and overcharge count (wraps; the client's effect cue),
   * by `elementIndex`; the ring of fire's time left; Gale pulses so far (wraps).
   */
  citadelTiers = 0;
  readonly ocCd = [0, 0, 0, 0];
  readonly ocCounts = [0, 0, 0, 0];
  fireRingT = 0;
  galePulses = 0;
  /** Stage 3b: time to the next Firebolts volley and the next Gale pulse (Infinity while off). */
  private fireLeft = Number.POSITIVE_INFINITY;
  private galeLeft = Number.POSITIVE_INFINITY;
  private readonly firePicks = new Int32Array(2);
  /**
   * Stage 3a: what blocks shots, aim assist, dashes, blinks and hero movement this run: the map's
   * list (stage 3c), plus the citadel when it is on. Enemies are pushed out of the map's list only
   * (the hold platform clamp keeps them off the citadel).
   */
  obstacles: readonly Solid[];
  /**
   * Stage 3l (JCCJ answer 4): what blocks shots, aim assist and a turret's sight: `obstacles`
   * without The Coil's rock rows (the same list on the other maps).
   */
  private shotObstacles: readonly Solid[];
  /** Stage 3l: The Coil's rows, banded (the threat check), and their radii (rejoining a lane). */
  private rowBands: BandedSolids;
  private rowRadii: readonly number[];
  /** Stage 6a: this run's map has cliffs (the Plateau): touch stops at them, pushes go over. */
  private cliffs = false;
  /** Stage 8: this run's map has sealed walls (The Spiral): enemies can't reach across them. */
  private sealed = false;
  /** Stage 8: a wave ends this long after its last spawn (The Spiral); Infinity elsewhere. */
  waveLimitSec = Number.POSITIVE_INFINITY;
  /** Stage 6a: true when a cliff lies between two points on this map. */
  private readonly across = (a: Pos, b: Pos): boolean =>
    this.cliffs && cliffBetween(a.x, a.z, b.x, b.z, this.t);
  /**
   * Stage 8: a melee enemy can't reach a hero across one of The Spiral's sealed walls (they stop
   * enemies only: heroes' own swings, revives and shots cross them, and so do ranged kinds' shots).
   */
  private readonly wallBlocks = (e: SimEnemy, h: Pos): boolean =>
    this.sealed && !keepsDistance(e.kind) && spiralWallBetween(e, h, this.t);
  /** Stage 8: `across` for the hunt, plus the walls, for the kind being asked about. */
  private huntKind: EnemyKind = 'rusher';
  private readonly huntAcross = (a: Pos, b: Pos): boolean =>
    this.across(a, b) || (this.sealed && !keepsDistance(this.huntKind) && spiralWallBetween(a, b, this.t));
  private readonly cliffGrab = (x: number, z: number, h: object): boolean => {
    const o = h as Pos;
    return this.cliffs && cliffBetween(x, z, o.x, o.z, this.t);
  };
  /** Stage 3l: what stops a slam's knockback: the wall, and The Coil's rows. */
  private knockStops: readonly Solid[];
  private citadelObs: Solid;
  private citadelOnly: readonly Solid[];
  /** Stage 9: where the hold point stands now (the map centre until it moves), and the announced next site. */
  hold: HoldPos = { x: 0, z: 0 };
  nextHold: HoldPos | null = null;
  /** Stage 9: this run's hold point moves (Open field, Waves or Endless). */
  private holdMoves = false;
  /** Stage 9: whether this run's hold point moves (synced, so the client can show the marker). */
  get holdMovesNow(): boolean {
    return this.holdMoves;
  }
  /** The largest enemy radius at the level cap (grid query reach). */
  private readonly maxEnemyRadius: number;
  private crateTimer = 0;
  private readonly loadTurrets: boolean;
  /** Stage 3d: this run's crate cap and team size (counted at run start; bots count). */
  private crateCapRun = 2;
  private crateHeroes = 1;
  /** The most heroes this run has had at once: a mid-run join past it scales the run up. */
  private peakHeroes = 1;
  /** Stage 3d: scratch for a magnet click and a pull step (no per-tick allocation). */
  private readonly magnetPick: MagnetPick = { kind: PULL_KINDS.none, index: -1 };
  private readonly pullPos: Pos = { x: 0, z: 0 };
  /** Sim time since the run started (s): steps by dt, so it freezes with the pause. */
  private simSec = 0;

  /** Sim time since the run started (s; frozen while paused). */
  get simTimeSec(): number {
    return this.simSec;
  }
  private grid: SpatialGrid;
  private readonly waves: WaveDirector;
  /** Stage 7: Holdout's spawner, used instead of `waves` while the mode is a Holdout one. */
  private readonly holdout: HoldoutDirector;
  private readonly rng: Rng;
  /**
   * Crates and mortar scatter draw from their own generator, so enemy spawns
   * stay exactly as they were before stage 1d for the same seed.
   */
  private readonly lootRng: Rng;
  phase: WorldPhase = 'idle';
  /** Events produced by the last step(). */
  readonly events: WorldEvent[] = [];
  /** Stage 2h: each player's own damage numbers; `numbers.out` holds the last step's. */
  readonly numbers: NumberLedger;
  private startMs = 0;
  private nowMs = 0;
  kills = 0;
  /** Scratch space for the hot loops (nothing is allocated per tick). */
  private readonly tmp: Pos = { x: 0, z: 0 };
  /** Stage 3c: a gate route's waypoint, and a spawn spot. */
  private readonly way: Pos = { x: 0, z: 0 };
  private readonly spot: Pos = { x: 0, z: 0 };
  private readonly rngNext = (): number => this.rng.next();
  private readonly hitBuf: Int32Array;
  /** Per-tick knockback decay factor. */
  private readonly kvDecay: number;
  /** Bolt-vs-enemy search radius for the grid (largest bolt hit radius + largest enemy). */
  private readonly boltReach: number;
  private dashCounter = 0;
  /** Stage 2d scratch: the heroes' levels for the catch-up rule. */
  private readonly levelBuf: number[] = [];
  /** Scratch: which hero's aura is damaging an enemy. */
  private readonly heatOut = { index: -1 };

  constructor(opts: WorldOptions = {}) {
    this.t = opts.tuning ?? TUNING;
    this.dt = 1 / this.t.tickHz;
    this.rng = new Rng(opts.seed ?? 1);
    this.loadTurrets = opts.loadTurrets === true;
    this.lootRng = new Rng(lootSeed(opts.seed ?? 1));
    this.zoneRng = new Rng(lootSeed(lootSeed(opts.seed ?? 1)));
    // Stage 3d: room for the biggest team's cap (the cap itself is set at run start).
    this.crates = new CratePool(crateCap(this.t.lobby.maxPlayers, this.t) + DEBUG_CRATES_EXTRA);
    this.turrets = new TurretPool(this.t.pickups.turret.cap);
    this.shells = new ShellPool(this.t.pickups.shellCap);
    this.enemies = new EnemyPool(this.t.waves.enemyCap);
    this.corpses = new CorpsePool(this.t.enemies.priest.corpseCap);
    this.enemyBolts = new EnemyBoltPool(this.t.enemies.ranged.boltCap);
    this.flares = new FlarePool(this.t.flare.cap);
    this.walls = new WallPool(this.t.heroes.zephyr.utility.cap);
    this.trails = new TrailPool(this.t.lobby.maxPlayers * 2);
    this.ults = new UltPool(this.t.ultimates.cap);
    this.lobs = new UltPool(this.t.enemies.mortarMage.lob.poolCap, 1 << 20);
    this.projectiles = new ProjectilePool(PROJECTILE_CAP);
    this.zones = new ZonePool(this.t.zones.cap);
    this.combos = new ComboPool(this.t.combos.cap, this.t.waves.enemyCap);
    this.hitBuf = new Int32Array(this.t.waves.enemyCap);
    this.kvDecay = Math.exp(-this.t.knockbackDecayPerSec * this.dt);
    const h = this.t.heroes;
    this.maxEnemyRadius = Math.max(
      ...ENEMY_KINDS.map((k) => this.t.enemies[k].radius * this.t.enemies[k].levelScaleCap),
    );
    let hit = Math.max(
      this.t.pickups.gun.hitRadius,
      this.t.pickups.rockets.hitRadius,
      this.t.pickups.turret.hitRadius,
    );
    for (const id of HERO_IDS) {
      const k = h[id];
      if ('bolt' in k) hit = Math.max(hit, k.bolt.hitRadius);
    }
    this.boltReach = hit + this.maxEnemyRadius;
    this.grid = new SpatialGrid(this.t.ring.mapRadius + 4, 2, this.t.waves.enemyCap);
    this.waves = new WaveDirector(this.t, () => this.rng.next(), this.planFlank);
    this.holdout = new HoldoutDirector(this.t, () => this.rng.next(), this.planFlank);
    this.numbers = new NumberLedger(this.t);
    this.layout = mapLayout('field', this.t);
    this.obstacles = this.layout.obstacles;
    this.baseObstacles = this.obstacles;
    this.enemySolids = this.obstacles;
    this.shotObstacles = this.obstacles;
    this.rowBands = bandSolids(this.layout.barriers);
    this.rowRadii = rowRadiiOf(this.layout);
    this.knockStops = this.layout.walls;
    this.citadelObs = citadelObstacle(this.t);
    this.citadelOnly = [this.citadelObs];
  }

  /** Stage 7: the director this run uses (Holdout's, or the waves'). */
  private get director(): WaveDirector | HoldoutDirector {
    return isHoldout(this.mode) ? this.holdout : this.waves;
  }

  /** The wave (Holdout: the minute). */
  get wave(): number {
    return this.director.wave;
  }

  get waveState(): WaveState {
    return this.director.state;
  }

  get spawnedThisWave(): number {
    return this.director.spawned;
  }

  get waveTotal(): number {
    return this.director.total;
  }

  /** Seconds left in the current break (0 outside a break, and always 0 in Holdout). */
  get breakLeftSec(): number {
    return this.waves.state === 'break' && !isHoldout(this.mode) ? Math.max(0, this.waves.breakTimer) : 0;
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

  /**
   * A player joins a run in progress (NOTES.md 2026-12-05): the hero appears at once at its start
   * spot, at the team's lowest level with that level's XP. A new highest hero count raises the
   * citadel's health (max and current) and the crate cap; the waves follow the count by themselves.
   * Null outside a running run.
   */
  joinRun(id: string, name: string, heroId: HeroId): SimHero | null {
    if (this.phase !== 'running' || this.heroes.has(id)) return null;
    let level = 0;
    for (const o of this.heroList) level = level === 0 ? o.level : Math.min(level, o.level);
    const h = this.addHero(id, name, heroId);
    resetHero(h, Math.max(this.t.lobby.maxPlayers, this.heroes.size), this.nowMs, this.t);
    if (level > 1) {
      h.level = level;
      h.xp = this.t.levels.xpToLevel[level - 1]!;
      applyKit(h, heroId, this.t);
      h.hp = h.maxHp;
    }
    if (this.heroes.size > this.peakHeroes) {
      if (this.citadelOn) {
        const more = citadelMaxHp(this.heroes.size, this.t) - citadelMaxHp(this.peakHeroes, this.t);
        this.citadelMaxHp += more;
        this.citadelHp += more;
      }
      this.peakHeroes = this.heroes.size;
      this.setCrateHeroes(this.peakHeroes);
    }
    return h;
  }

  private setCrateHeroes(n: number): void {
    this.crateHeroes = n;
    this.crateCapRun = Math.min(crateCap(n, this.t), this.crates.capacity - DEBUG_CRATES_EXTRA);
  }

  removeHero(id: string): void {
    const h = this.heroes.get(id);
    if (h && this.phase !== 'idle') this.departed.push(statsRow(h, true));
    // Stage 3d: a leaver's turret goes, and a crate their magnet was pulling drops where it is.
    this.turrets.removeOwner(id);
    if (h) this.endPull(h);
    this.heroes.delete(id);
    this.heroList = [...this.heroes.values()];
    this.numbers.drop(id);
  }

  /** Stage 1f: a row per player for the end screen, those who left this run included. */
  playerStats(): PlayerStats[] {
    return [...this.heroList.map((h) => statsRow(h)), ...this.departed.map((r) => ({ ...r }))];
  }

  /** Stage 1f: aim assist on or off for one player (kept across runs). False if unknown. */
  setAssist(id: string, on: boolean): boolean {
    const h = this.heroes.get(id);
    if (!h) return false;
    h.assist = on;
    return true;
  }

  /**
   * The support flare (a ping, no effect on the game). Stage 2a: any state, one per cooldown.
   * The point is clamped to the map. False when refused.
   */
  flare(id: string, x: number, z: number, paused = false): boolean {
    const h = this.heroes.get(id);
    if (!h) return false;
    const ok = canFlare({
      running: this.phase === 'running',
      paused,
      cooldownLeft: h.flareCd,
    });
    if (!ok) return false;
    const p = clampFlare(x, z, this.tmp, this.layout.ring);
    if (!this.flares.spawn(h.id, h.name, h.color, p.x, p.z, this.t.flare.durationSec)) return false;
    h.flareCd = this.t.flare.cooldownSec;
    return true;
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
   * standing hero's feet while the crate cap has room. Shares the
   * hero switch's once-per-second limit.
   */
  debugCrate(id: string, kind: PickupId): boolean {
    this.events.length = 0;
    const h = this.heroes.get(id);
    if (!h || this.phase !== 'running') return false;
    if (h.status !== 'standing' || h.switchCd > 1e-9) return false;
    if (this.crates.count >= this.crateCapRun + DEBUG_CRATES_EXTRA) return false;
    if (!this.crates.spawn(kind, h.x, h.z)) return false;
    this.events.push({ type: 'crateSpawned', kind });
    h.switchCd = this.t.heroSwitchSec;
    return true;
  }

  /**
   * Debug only (stage 2d; the room checks CROSSFIRE_DEBUG): raises a hero one level, with that
   * level's threshold XP. Refused at the top level, outside a run, or within the debug limit it
   * shares with the hero switch and the debug crate.
   */
  debugLevel(id: string): boolean {
    this.events.length = 0;
    const h = this.heroes.get(id);
    if (!h || this.phase !== 'running' || h.switchCd > 1e-9) return false;
    if (h.level >= this.t.levels.max) return false;
    this.levelUp(h, 'debug');
    h.xp = Math.max(h.xp, this.t.levels.xpToLevel[h.level - 1]!);
    h.switchCd = this.t.heroSwitchSec;
    return true;
  }

  /** Starts a fresh run with the current heroes. */
  start(nowMs: number, mode: GameMode = 'waves', citadel = false, map: MapId = 'field'): void {
    this.mode = mode;
    // Stage 3c: the map's solids (Open field: the arena list itself).
    this.map = map;
    // Stage 3j: in Citadel mode the layout is ×1.5, with roads; normal mode keeps the same objects.
    // Stage 3k made The Coil Citadel-only; since 2026-12-02 it runs with the citadel on or off,
    // and its skeletons walk the lanes either way.
    this.layout = mapLayout(map, this.t, citadel);
    // Stage 6a: the Plateau's roads are walked with the citadel off too, as The Coil's.
    this.roadsOn = citadel || map === 'coil' || map === 'plateau' || map === 'spiral';
    // Stage 3k: the traffic per link (The Coil's junctions), and every enemy's speed there.
    const links = this.layout.network?.linkCount ?? 0;
    if (this.traffic.length !== links) this.traffic = new Int32Array(links);
    this.speedMul = map === 'coil' ? this.t.maps.coil.enemySpeedMul : 1;
    // The enemy grid covers this map (rebuilt only when the size changes, at a run's start).
    if (this.grid.halfExtent !== this.layout.ring.mapRadius + 4)
      this.grid = new SpatialGrid(this.layout.ring.mapRadius + 4, 2, this.t.waves.enemyCap);
    // Stage 3a: the citadel's health is set once from the team size (stage 3j: repaired at wave ends).
    this.citadelOn = citadel;
    this.hold = { x: this.t.movingHold.start.x, z: this.t.movingHold.start.z };
    this.nextHold = null;
    this.holdMoves = holdMovesIn(map, mode);
    this.citadelObs = citadelObstacle(this.t, this.hold);
    this.citadelOnly = [this.citadelObs];
    this.obstacles = obstaclesFor(citadel, this.t, this.layout, this.hold);
    this.cliffs = hasCliffs(this.layout.obstacles);
    this.sealed = map === 'spiral';
    this.waveLimitSec = this.sealed ? this.t.maps.spiral.waveLimitSec : Number.POSITIVE_INFINITY;
    this.baseObstacles = this.obstacles;
    this.enemySolids = this.layout.enemySolids ?? this.layout.obstacles;
    this.pillars = [];
    this.shotObstacles = shotList(this.obstacles);
    this.rowBands = bandSolids(this.layout.barriers);
    this.rowRadii = rowRadiiOf(this.layout);
    this.knockStops = knockList(this.layout);
    this.citadelMaxHp = citadel ? citadelMaxHp(this.heroes.size, this.t) : 0;
    this.citadelHp = this.citadelMaxHp;
    this.citadelHitAngle = 0;
    this.citadelHits = 0;
    this.citadelDmgWave = 0;
    this.citadelDmgTotal = 0;
    this.citadelTiers = 0;
    this.ocCd.fill(0);
    this.ocCounts.fill(0);
    this.fireRingT = 0;
    this.galePulses = 0;
    this.fireLeft = Number.POSITIVE_INFINITY;
    this.galeLeft = Number.POSITIVE_INFINITY;
    this.enemies.clear();
    this.enemyBolts.clear();
    this.result = null;
    this.bossKills = 0;
    this.projectiles.clear();
    this.zones.clear();
    this.combos.clear();
    this.crates.clear();
    this.shells.clear();
    this.flares.clear();
    this.walls.clear();
    this.trails.clear();
    this.bursts.length = 0;
    this.fx.length = 0;
    this.ults.clear();
    this.lobs.clear();
    this.departed.length = 0;
    this.crateTimer = this.t.pickups.firstCrateSec;
    this.peakHeroes = Math.max(1, this.heroes.size);
    this.setCrateHeroes(this.peakHeroes);
    this.turrets.clear();
    this.corpses.clear();
    this.kills = 0;
    this.simSec = 0;
    this.startMs = nowMs;
    this.nowMs = nowMs;
    const slots = Math.max(this.t.lobby.maxPlayers, this.heroes.size);
    for (const h of this.heroList) resetHero(h, slots, nowMs, this.t);
    if (isHoldout(mode)) this.holdout.start(this.heroes.size, mode);
    else
      this.waves.start(
        this.heroes.size,
        mode,
        citadel ? this.t.citadel.breakSec : this.t.waves.breakSec,
        this.waveLimitSec,
      );
    this.phase = 'running';
    this.events.length = 0;
    this.numbers.clear();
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
    this.numbers.clear();
    this.turrets.clear();
    this.enemies.clear();
    this.enemyBolts.clear();
    this.projectiles.clear();
    this.zones.clear();
    this.combos.clear();
    this.crates.clear();
    this.shells.clear();
    this.flares.clear();
    this.walls.clear();
    this.trails.clear();
    this.bursts.length = 0;
    this.fx.length = 0;
    this.ults.clear();
    this.lobs.clear();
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
    this.fx.length = 0;
    if (this.phase !== 'running') return;
    this.nowMs = nowMs;
    const dt = this.dt;
    this.simSec += dt;

    this.downDepletedHeroes();
    // Shells before heroes: a shell marked this tick starts falling on the next one.
    this.stepShells(dt);
    this.stepHeroes(dt);
    // Heroes drained to 0 this tick go down before crates, zones or heals see them (audit 2, F2).
    this.downDepletedHeroes();
    this.stepCrates(dt);
    this.rebuildGrid();
    this.stepUlts(dt);
    this.stepLobs(dt);
    this.stepZones(dt);
    this.stepCombos(dt);
    this.stepCitadelPowers(dt);
    this.stepEnemies(dt);
    this.stepTrails(dt);
    this.stepBurns(dt);
    if (this.loadTurrets) this.keepLoadTurrets();
    this.stepTurrets(dt);
    this.stepProjectiles(dt);
    this.stepEnemyBolts(dt);
    this.stepWalls(dt);
    this.drainBursts();
    this.removeDeadEnemies();
    this.downDepletedHeroes();
    stepRevive(this.heroList, dt, this.t.revive, this.across);
    // Stage 3d: magnet pulls after the revives, so a stand-up or a bleed-out ends one this tick.
    this.stepPulls(dt);
    // Stage 3b: the tiers as they stand at the end of the tick (a down or a stand-up shows at once).
    if (this.citadelOn) this.citadelTiers = elementTiers(this.heroList);
    this.emitStatusChanges();
    this.stepCatchUp();
    this.stepFlares(dt);
    this.stepWaves(dt);
    this.checkRunEnd();
    this.numbers.flush(this.simSec);
  }

  /** Crates: the spawn timer, then grabs (nearest standing hero with a free slot). */
  private stepCrates(dt: number): void {
    const p = this.t.pickups;
    this.crateTimer -= dt;
    if (this.crateTimer <= 1e-9 && this.crates.count < this.crateCapRun) {
      let a = 0;
      let r = 0;
      let clear = false;
      // A spot that touches an obstacle is re-rolled; after the last try this crate is skipped (stage 2b).
      const coil = this.map === 'coil';
      for (let k = 0; k < this.t.arena.crateRerollTries && !clear; k++) {
        if (coil) {
          // Stage 3k: anywhere across The Coil's three rings.
          coilCrateSpot(this.lootRng.next(), this.lootRng.next(), this.lootRng.next(), this.spot, this.t);
          a = Math.atan2(this.spot.z, this.spot.x);
          r = Math.hypot(this.spot.x, this.spot.z);
        } else {
          a = this.lootRng.next() * Math.PI * 2;
          r = crateDistance(this.lootRng.next(), this.t, this.layout.ring);
        }
        clear = this.crateSpotClear(Math.cos(a) * r, Math.sin(a) * r);
      }
      const kind = crateKind(this.lootRng.next());
      if (clear && this.crates.spawn(kind, Math.cos(a) * r, Math.sin(a) * r))
        this.events.push({ type: 'crateSpawned', kind });
      this.crateTimer = nextCrateDelay(this.lootRng.next(), this.t, this.crateHeroes);
    }
    for (let i = this.crates.count - 1; i >= 0; i--) {
      const c = this.crates.items[i]!;
      // Stage 3d: a crate on its way to a magnet is nobody else's.
      if (c.flying !== '') continue;
      const k = resolveGrab(c.x, c.z, this.heroList, p.grabRadius, this.cliffGrab);
      if (k < 0) continue;
      const h = this.heroList[k]!;
      h.crate = c.kind;
      this.events.push({ type: 'pickedUp', id: h.id, kind: c.kind });
      this.crates.release(i);
    }
  }

  /** R: uses the crate in the slot. Steroids and flak act at once; gun and mortar arm. */
  /** A crate spot at least the grab radius clear of every obstacle (stage 2b). */
  private crateSpotClear(x: number, z: number): boolean {
    const g = this.t.pickups.grabRadius;
    for (const o of this.enemySolids) if (Math.hypot(x - o.x, z - o.z) < o.r + g) return false;
    return true;
  }

  private useSlot(h: SimHero): void {
    const kind = h.crate;
    if (kind === '') return;
    const p = this.t.pickups;
    h.crate = '';
    switch (kind) {
      case 'steroids': {
        const before = h.hp;
        h.hp = steroidsHp(h.hp, h.maxHp, this.t);
        this.healNumber(h, h, h.hp - before, true);
        break;
      }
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
      // Stage 3d.
      case 'magnet':
        h.armed = 'magnet';
        h.armWait = h.input.attack;
        break;
      case 'rockets':
        h.armed = 'rockets';
        h.ammo = p.rockets.shots;
        h.gunCd = 0;
        h.armWait = h.input.attack;
        break;
      case 'turret':
        this.turrets.place(h.id, h.x, h.z, h.facing, p.turret.durationSec);
        break;
      case 'amphetamines':
        h.ampT = p.amphetamines.durationSec;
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
    if (this.t.aim.assistOn && h.assist) {
      const i = assistTarget(
        h.x,
        h.z,
        inp.aimX,
        inp.aimZ,
        g.range,
        this.t.aim.assistCone,
        this.enemies.items,
        this.enemies.count,
        this.shotObstacles,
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
    clampMark(h.input.aimX, h.input.aimZ, p, this.layout.ring);
    for (let k = 0; k < m.shells; k++) {
      const ox = this.lootRng.range(-m.scatter, m.scatter);
      const oz = this.lootRng.range(-m.scatter, m.scatter);
      this.shells.spawn(h.id, p.x + ox, p.z + oz, shellImpactSec(k, this.t));
    }
    h.armed = '';
    this.setAct(h, 'mortar');
  }

  // ---- stage 3d: rockets, magnet, sentry turrets (NOTES.md 2026-11-21) ----

  /** The armed rocket launcher while the click is held: one rocket per interval, as the gun. */
  private stepRockets(h: SimHero, dt: number, attack: boolean): void {
    const r = this.t.pickups.rockets;
    if (attack && !h.armWait) {
      while (h.gunCd <= 1e-9 && h.ammo > 0) {
        this.fireRocket(h);
        h.gunCd += r.intervalSec;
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

  private fireRocket(h: SimHero): void {
    const r = this.t.pickups.rockets;
    const inp = h.input;
    let tx = inp.aimX;
    let tz = inp.aimZ;
    if (this.t.aim.assistOn && h.assist) {
      const i = assistTarget(
        h.x,
        h.z,
        inp.aimX,
        inp.aimZ,
        r.range,
        this.t.aim.assistCone,
        this.enemies.items,
        this.enemies.count,
        this.shotObstacles,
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
    const p = this.projectiles.spawn(
      h.id,
      h.heroId,
      h.x,
      h.z,
      dirX,
      dirZ,
      r.speed,
      r.range,
      0,
      r.hitRadius,
      true,
    );
    if (p) p.rocket = true;
    h.ammo--;
    this.setAct(h, 'rocket');
  }

  /** A rocket bursts at (x, z): its damage and an outward push to every enemy centre in range. */
  private rocketBurst(x: number, z: number, ownerId: string): void {
    const r = this.t.pickups.rockets;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0 || !inBlast(e.x, e.z, x, z, this.t)) continue;
      this.damageEnemy(e, r.damage, ownerId);
      // The boss clears its knockback in its own step.
      const dx = e.x - x;
      const dz = e.z - z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-6) {
        e.kvx += (dx / d) * r.knockback;
        e.kvz += (dz / d) * r.knockback;
      }
    }
  }

  /** Is a hero or enemy at `index` (of its list) already being pulled by someone's magnet? */
  private readonly pullBusy = (kind: PullKind, index: number): boolean => {
    if (kind === PULL_KINDS.hero) {
      const id = this.heroList[index]?.id;
      for (const o of this.heroList) if (o.pullKind === PULL_KINDS.hero && o.pullHero === id) return true;
    } else if (kind === PULL_KINDS.enemy) {
      const uid = this.enemies.items[index]?.uid;
      for (const o of this.heroList) if (o.pullKind === PULL_KINDS.enemy && o.pullUid === uid) return true;
    }
    return false;
  };

  /** The armed magnet's click: catches a downed teammate, else a crate, else an enemy (never the boss). */
  private magnetClick(h: SimHero): void {
    const pick = magnetTarget(
      h.x,
      h.z,
      h.input.aimX,
      h.input.aimZ,
      this.heroList.indexOf(h),
      this.heroList,
      this.crates.items,
      this.crates.count,
      this.enemies.items,
      this.enemies.count,
      this.pullBusy,
      this.magnetPick,
      this.t,
    );
    if (pick.kind === PULL_KINDS.none) return;
    if (pick.kind === PULL_KINDS.hero) {
      h.pullHero = this.heroList[pick.index]!.id;
    } else if (pick.kind === PULL_KINDS.crate) {
      const c = this.crates.items[pick.index]!;
      c.flying = h.id;
      h.pullUid = c.uid;
    } else {
      const e = this.enemies.items[pick.index]!;
      e.stunT = Math.max(e.stunT, this.t.pickups.magnet.stunSec);
      h.pullUid = e.uid;
    }
    h.pullKind = pick.kind;
    h.armed = '';
    this.setAct(h, 'magnet');
  }

  /** Ends a hero's magnet pull; a crate on its way in drops where it is. */
  private endPull(h: SimHero): void {
    if (h.pullKind === PULL_KINDS.crate) {
      for (let i = 0; i < this.crates.count; i++) {
        const c = this.crates.items[i]!;
        if (c.uid === h.pullUid) c.flying = '';
      }
    }
    h.pullKind = PULL_KINDS.none;
    h.pullUid = 0;
    h.pullHero = '';
  }

  /**
   * Magnet pulls: each target slides toward its puller at the pull speed and stops touching them
   * or at a solid. The pull ends (nothing refunded) when the target is gone, dies, stands up or
   * bleeds out, or the puller is down.
   */
  private stepPulls(dt: number): void {
    const m = this.t.pickups.magnet;
    const q = this.pullPos;
    for (const h of this.heroList) {
      if (h.pullKind === PULL_KINDS.none) continue;
      if (h.status !== 'standing') {
        this.endPull(h);
        continue;
      }
      if (h.pullKind === PULL_KINDS.hero) {
        const o = this.heroes.get(h.pullHero);
        if (!o || o.status !== 'downed') {
          this.endPull(h);
          continue;
        }
        q.x = o.x;
        q.z = o.z;
        const solids = levelList(this.obstacles, q.x, q.z, this.t);
        const r = pullStep(q, h.x, h.z, h.radius + o.radius, o.radius, m.pullSpeed, dt, solids);
        // Stage 6a: dragged down a cliff, never up it.
        if (this.cliffs) cliffStep(q, o.x, o.z, true, this.t);
        o.x = q.x;
        o.z = q.z;
        h.pullX = q.x;
        h.pullZ = q.z;
        if (r !== PULL_STEP.moving) this.endPull(h);
      } else if (h.pullKind === PULL_KINDS.crate) {
        let ci = -1;
        for (let i = 0; i < this.crates.count; i++) if (this.crates.items[i]!.uid === h.pullUid) ci = i;
        if (ci < 0) {
          this.endPull(h);
          continue;
        }
        const c = this.crates.items[ci]!;
        q.x = c.x;
        q.z = c.z;
        // Stage 6a: a crate flies across a cliff.
        const r = pullStep(q, h.x, h.z, h.radius, 0, m.pullSpeed, dt, upList(this.obstacles));
        c.x = q.x;
        c.z = q.z;
        h.pullX = q.x;
        h.pullZ = q.z;
        if (r === PULL_STEP.arrived) {
          // The slot was kept for it.
          h.crate = c.kind;
          this.events.push({ type: 'pickedUp', id: h.id, kind: c.kind });
          this.crates.release(ci);
          h.pullKind = PULL_KINDS.none;
          h.pullUid = 0;
        } else if (r === PULL_STEP.blocked) this.endPull(h);
      } else {
        let e: SimEnemy | null = null;
        for (let i = 0; i < this.enemies.count; i++) {
          const o = this.enemies.items[i]!;
          if (o.uid === h.pullUid) e = o;
        }
        if (!e || e.hp <= 0 || !e.targetable) {
          this.endPull(h);
          continue;
        }
        // Stunned while pulled and `stunSec` after.
        e.stunT = Math.max(e.stunT, m.stunSec);
        e.kvx = 0;
        e.kvz = 0;
        q.x = e.x;
        q.z = e.z;
        const solids = levelList(this.obstacles, q.x, q.z, this.t);
        const r = pullStep(q, h.x, h.z, h.radius + e.radius, e.radius, m.pullSpeed, dt, solids);
        if (this.cliffs && cliffStep(q, e.x, e.z, e.kind !== 'boss', this.t) === CLIFF_STEP.fell)
          this.fall(e);
        e.x = q.x;
        e.z = q.z;
        h.pullX = q.x;
        h.pullZ = q.z;
        if (r !== PULL_STEP.moving) this.endPull(h);
      }
    }
  }

  /**
   * Sentry turrets: each shoots the nearest enemy in line of sight within range at its rate (no
   * banked shots while nothing is in range), credited to its owner, until its time runs out.
   */
  private stepTurrets(dt: number): void {
    const tt = this.t.pickups.turret;
    const items = this.enemies.items;
    for (let i = this.turrets.count - 1; i >= 0; i--) {
      const tu = this.turrets.items[i]!;
      tu.t -= dt;
      if (tu.t <= 1e-9) {
        this.turrets.release(i);
        continue;
      }
      while (tu.cd <= 1e-9) {
        const k = turretTarget(tu.x, tu.z, items, this.enemies.count, this.shotObstacles, this.t);
        if (k < 0) {
          tu.cd = 0;
          break;
        }
        const e = items[k]!;
        const dx = e.x - tu.x;
        const dz = e.z - tu.z;
        const len = Math.hypot(dx, dz);
        const dirX = len > 1e-6 ? dx / len : Math.sin(tu.facing);
        const dirZ = len > 1e-6 ? dz / len : Math.cos(tu.facing);
        tu.facing = Math.atan2(dirX, dirZ);
        const kit = this.heroes.get(tu.ownerId)?.heroId ?? 'ember';
        const p = this.projectiles.spawn(
          tu.ownerId,
          kit,
          tu.x,
          tu.z,
          dirX,
          dirZ,
          tt.boltSpeed,
          tt.boltRange,
          tt.damage,
          tt.hitRadius,
          true,
        );
        if (p) p.turret = true;
        tu.cd += 1 / tt.ratePerSec;
      }
      tu.cd -= dt;
    }
  }

  /** Test only (the load room): a turret for every standing hero who has none. */
  private keepLoadTurrets(): void {
    for (const h of this.heroList) {
      if (h.status !== 'standing') continue;
      let has = false;
      for (let i = 0; i < this.turrets.count; i++) if (this.turrets.items[i]!.ownerId === h.id) has = true;
      if (!has) this.turrets.place(h.id, h.x, h.z, h.facing, this.t.pickups.turret.durationSec);
    }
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
      this.damageEnemy(e, m.damage, sh.ownerId);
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

  /**
   * Damages an enemy; a kill makes it untargetable and counts. `by` is the hero whose damage
   * this is: the last one gets the kill (stage 1f). `bonus` is a team bonus on this hit (Kindled
   * fury, stage H2); it adds to Rockfall's (rule 3: bonuses add, they do not multiply).
   */
  private damageEnemy(e: SimEnemy, amount: number, by: string, over = false, partner = '', bonus = 0): void {
    if (e.hp <= 0) return;
    // Rockfall (stage 2c): more from every hero source while it holds (at its caster's level, 2d).
    if (by !== '' && e.vulnT > 1e-9) bonus += e.vulnMul - 1;
    // Stage H4a: Freeze's bonus has its own slot, so the two add.
    if (by !== '' && e.freezeVulnT > 1e-9) bonus += e.freezeBonus;
    // Stage C2: Landslide's bonus, its own slot too (all team bonuses add, with no cap).
    if (by !== '' && e.comboVulnT > 1e-9) bonus += e.comboVulnMul - 1;
    if (bonus !== 0) amount *= 1 + bonus;
    // Stage 2h: the full hit (overkill too) to the hero who dealt it, and a combo's partner.
    if (by !== '' && this.heroes.has(by)) this.numbers.dealt(by, e.uid, amount, !over);
    if (partner !== '' && partner !== by && this.heroes.has(partner))
      this.numbers.dealt(partner, e.uid, amount, !over);
    e.hp = applyDamage(e.hp, amount);
    if (by !== '') e.lastHitBy = by;
    // Stage 3a: a counted hit (never per-tick damage: zones, burns, auras) takes the enemy's
    // aggro; a combo's goes to the nearer of its two casters.
    if (this.roadsOn && !over) this.takeAggro(e, by, partner);
    const fate = lethalOutcome(e.kind, e.hp, e.rose, e.state === 'collapsed');
    // Stage 3i: a revenant's first 0 is a collapse (the rest of the hit is used up), not a kill.
    if (fate === 'collapse') this.collapse(e);
    else if (fate === 'final') {
      e.targetable = false;
      this.kills++;
      this.queueBurst(e);
      const killer = this.heroes.get(e.lastHitBy);
      if (killer) {
        killer.stats.kills++;
        // Prospector (stage H2): the killer's aura mask this tick (Quarry's 7 m; Quarry too).
        this.grantXp(killer, this.t.xp.kill[e.kind] * auraXpMul(killer.auras, this.t));
      }
    }
  }

  /**
   * Stage 3i: a revenant goes down on its remains, still targetable, for `collapseSec`; a taunt,
   * aggro, knockback or dash from before is dropped.
   */
  private collapse(e: SimEnemy): void {
    const R = this.t.enemies.revenant;
    e.state = 'collapsed';
    e.timer = R.collapseSec;
    e.hp = e.maxHp * R.remainsFrac;
    e.tauntId = null;
    e.tauntT = 0;
    e.aggroId = null;
    e.aggroT = 0;
    e.outT = 0;
    e.kvx = 0;
    e.kvz = 0;
    e.dashLeft = 0;
  }

  /** Stage 3i: a collapsed revenant gets up on `riseFrac` of its max HP; its next 0 is final. */
  private rise(e: SimEnemy): void {
    e.state = 'moving';
    e.timer = 0;
    e.hp = e.maxHp * this.t.enemies.revenant.riseFrac;
    e.rose = true;
    e.kvx = 0;
    e.kvz = 0;
    e.swingCd = 0;
  }

  /**
   * Stage 3a: `by` (or a combo partner, if nearer) holds this enemy for `aggroSec`. Stage 3l: a
   * hit that takes aggro (none held, or from another hero) starts the out-of-zone clock afresh; a
   * hit from the holder doesn't (JCCJ answer 3).
   */
  private takeAggro(e: SimEnemy, by: string, partner: string): void {
    let h = by !== '' ? this.heroes.get(by) : undefined;
    const p = partner !== '' && partner !== by ? this.heroes.get(partner) : undefined;
    if (p && (!h || (p.x - e.x) ** 2 + (p.z - e.z) ** 2 < (h.x - e.x) ** 2 + (h.z - e.z) ** 2)) h = p;
    if (!h || h.away) return;
    if (e.aggroId !== h.id) e.outT = 0;
    e.aggroId = h.id;
    e.aggroT = this.t.citadel.aggroSec;
  }

  // ---- stage 2d: XP and levels (NOTES.md 2026-11-16) ----

  /** Adds XP (nothing while dead; capped at the top level's threshold) and levels up on a threshold. */
  private grantXp(h: SimHero, amount: number): void {
    if (h.status === 'dead' || !(amount > 0)) return;
    const cap = xpCap(this.t);
    if (h.xp >= cap) return;
    h.xp = Math.min(cap, h.xp + amount);
    const target = levelForXp(h.xp, this.t);
    while (h.level < target) this.levelUp(h, 'xp');
  }

  /** XP for HP `healer` restored to another hero (never for a self-heal). */
  private grantHealXp(healer: SimHero | undefined, target: SimHero, restored: number): void {
    if (healer && healer !== target && restored > 0) this.grantXp(healer, restored * this.t.xp.perHealHp);
  }

  /** Stage 2h: HP `healer` restored to `target` (itself included), as a number to the healer. */
  private healNumber(healer: SimHero, target: SimHero, restored: number, instant: boolean): void {
    if (restored > 0) this.numbers.healed(healer.id, target.id, restored, instant);
  }

  /** One level up: the kit at the new level; current HP rises by the max-HP gain when standing. */
  private levelUp(h: SimHero, cause: LevelCause): void {
    if (h.level >= this.t.levels.max) return;
    const before = h.maxHp;
    h.level++;
    applyKit(h, h.heroId, this.t);
    if (h.status === 'standing') h.hp = Math.min(h.maxHp, h.hp + (h.maxHp - before));
    this.events.push({ type: 'levelUp', id: h.id, level: h.level, cause });
  }

  /**
   * The catch-up rule, once per tick after every XP grant: the last hero alone below the
   * second-to-last is lifted to its level, with that level's threshold XP. Any status counts.
   */
  private stepCatchUp(): void {
    const buf = this.levelBuf;
    buf.length = 0;
    for (const h of this.heroList) buf.push(h.level);
    const c = catchUp(buf);
    if (!c) return;
    const h = this.heroList[c.index]!;
    while (h.level < c.level) this.levelUp(h, 'catchUp');
    h.xp = Math.max(h.xp, this.t.levels.xpToLevel[h.level - 1]!);
  }

  /** The Tide whose Wellspring heals `h` (the strongest standing one in range, not `h`), if any. */
  private wellspringSource(h: SimHero): SimHero | undefined {
    const level = auraLevel(h.auras, AURA_BITS.wellspring);
    if (level === 0) return undefined;
    const r = this.t.heroes.tide.aura.radius;
    for (const o of this.heroList) {
      if (o === h || o.heroId !== 'tide' || o.status !== 'standing' || o.away || o.level < level) continue;
      if (inAura(o.x - h.x, o.z - h.z, r)) return o;
    }
    return undefined;
  }

  /** Stage 1f: flares count down, then go. */
  private stepFlares(dt: number): void {
    for (let i = this.flares.count - 1; i >= 0; i--) {
      const f = this.flares.items[i]!;
      f.remaining -= dt;
      if (f.remaining <= 1e-9) this.flares.release(i);
    }
  }

  private setAct(h: SimHero, act: HeroAct): void {
    h.act = act;
    h.actSeq = (h.actSeq + 1) & 0xff;
  }

  private stepHeroes(dt: number): void {
    // Auras from tick-start positions (stage 1d.3): each hero's bits hold for the whole tick.
    for (const h of this.heroList) h.auras = auraMask(h, this.heroList, this.t);
    for (const h of this.heroList) {
      const inp = h.input;
      if (isStale(h.lastInputMs, this.nowMs, this.t.net.staleInputMs)) {
        inp.moveX = 0;
        inp.moveZ = 0;
        inp.attack = false;
        inp.qHeld = false;
        h.pendingCast = 'none';
        h.attackTap = false;
      }
      const attack = inp.attack || h.attackTap;
      h.attackTap = false;
      // A cooldown that runs out this tick may go below 0: the remainder carries into the next
      // attack while the click is held (stage 1d.3). An idle cooldown stays at 0.
      h.attackCd = h.attackCd > 0 ? h.attackCd - dt : 0;
      // Mist (stage 2c) runs the Q and E cooldowns faster; nothing else. Stage H2 (rule 5): a Q
      // never runs below its zone's duration.
      const mist = auraCooldownRate(h.auras, this.t);
      const qStep = dt * qCooldownRate(mist, this.t.zones.cooldownSec, this.t.zones.durationSec);
      h.qCd = Math.max(0, h.qCd - qStep);
      h.flareCd = Math.max(0, h.flareCd - dt);
      h.eCd = Math.max(0, h.eCd - dt * mist);
      if (h.shred.t > 0) h.shred.t -= dt;
      h.switchCd = Math.max(0, h.switchCd - dt);
      // The ultimate's cooldown runs in plain sim time in any status (stage 2e; not Mist).
      h.uCd = Math.max(0, h.uCd - dt);
      h.domeFxT = Math.max(0, h.domeFxT - dt);
      if (h.status !== 'standing') {
        // Going down loses the slot and every power-up effect (stage 1d); a flying crate drops (3d).
        this.endPull(h);
        clearPickups(h);
        // A refused cast is dropped, never saved for after a revive.
        h.pendingCast = 'none';
        h.canRevive = false;
        h.dashT = 0;
        h.stoneSkinT = Math.max(0, h.stoneSkinT - dt);
        // Going down ends Tidal guard (stage 2c) and an Inferno or Flurry (stage 2e).
        h.shield = 0;
        h.shieldT = 0;
        h.ultT = 0;
        h.away = false;
        if (h.attackCd < 0) h.attackCd = 0;
        continue;
      }
      const ax = inp.aimX - h.x;
      const az = inp.aimZ - h.z;
      if (ax * ax + az * az > 1e-6) h.facing = Math.atan2(ax, az);
      h.canRevive = true;

      const cast = h.pendingCast;
      h.pendingCast = 'none';
      if (h.away) {
        // Every cast is dropped until the Flurry ends.
      } else if (cast === 'q' && canCast(h.status, h.qCd)) this.castZone(h);
      else if (cast === 'e' && canCast(h.status, h.eCd)) this.castUtility(h);
      else if (cast === 'r' && canUseSlot(h.status, h.crate, h.armed)) this.useSlot(h);
      else if (cast === 'u' && canCastUlt(h.status, h.level, h.uCd, this.t)) this.castUltimate(h);
      else if (cast === 'g') this.tryOvercharge(h);

      // Stage H4b: a Flurry is a cutscene: nothing else this tick, only the timers run.
      if (h.away) {
        h.canRevive = false;
        h.attackCd = 0;
        this.flurryTick(h, dt);
        this.stepHeroTimers(h, dt);
        continue;
      }

      if (h.dashT > 1e-9) this.stepDash(h, dt);
      // Stage 3d: amphetamines speed up walking only (not the dash above).
      else
        stepHero(
          h,
          inp.moveX,
          inp.moveZ,
          ampSpeed(h.speed, h.ampT, this.t),
          dt,
          this.layout.ring,
          h.radius,
          this.obstacles,
          this.hold,
        );

      // An armed gun or mortar takes the click instead of the basic attack (stage 1d). A click
      // held while arming must be released first.
      if (h.armWait && !attack) h.armWait = false;
      if (h.armed === 'gun') this.stepGun(h, dt, attack);
      else if (h.armed === 'rockets') this.stepRockets(h, dt, attack);
      else if (h.armed === 'mortar') {
        if (attack && !h.armWait) this.markMortar(h);
      } else if (h.armed === 'magnet') {
        // Stage 3d: a click that catches nothing leaves it armed; one pull at a time.
        if (attack && !h.armWait && h.pullKind === PULL_KINDS.none) this.magnetClick(h);
      } else if (attack && h.attackCd <= 1e-9) this.basicAttack(h);
      // No attack this tick: no remainder to carry.
      if (h.attackCd < 0) h.attackCd = 0;
      if (h.ultT > 1e-9) {
        if (h.heroId === 'brand') this.infernoTick(h, dt);
        h.ultT = h.ultT - dt > 1e-9 ? h.ultT - dt : 0;
      }

      const regen = auraRegen(h.auras, this.t);
      const hp0 = h.hp;
      h.hp = ringHealth(hp0, h.maxHp, h.x, h.z, dt, h.status, this.layout.ring, regen);
      // Stage 2h: ring drain as taken, summed.
      if (h.hp < hp0) this.numbers.taken(h.id, hp0 - h.hp, false);
      // Healing XP for the Tide (stage 2d): only what Wellspring added on top of the ring.
      let well = 0;
      if (regen > 0 && h.hp > hp0) {
        const without = ringHealth(hp0, h.maxHp, h.x, h.z, dt, h.status, this.layout.ring, 0);
        well = h.hp - Math.max(hp0, without);
        const src = this.wellspringSource(h);
        this.grantHealXp(src, h, well);
        // Stage 2h: Wellspring's share to the Tide giving it (to me without one), summed.
        this.healNumber(src ?? h, h, well, false);
      }
      // Stage 2h: the ring's own regen to me, summed.
      if (h.hp > hp0) this.healNumber(h, h, h.hp - hp0 - well, false);
      this.stepHeroTimers(h, dt);
    }
  }

  /** A standing hero's effect timers (they run during a Flurry too). */
  private stepHeroTimers(h: SimHero, dt: number): void {
    h.stoneSkinT = Math.max(0, h.stoneSkinT - dt);
    h.flakT = h.flakT - dt > 1e-9 ? h.flakT - dt : 0;
    h.ampT = h.ampT - dt > 1e-9 ? h.ampT - dt : 0;
    h.shieldT = h.shieldT - dt > 1e-9 ? h.shieldT - dt : 0;
    if (h.shieldT === 0) h.shield = 0;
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
    const level = h.level;
    const def = HEROES[h.heroId];
    const element = def.element;
    const zn = this.zones.spawn({
      ownerId: h.id,
      ownerName: h.name,
      element,
      zone: def.zoneId,
      x: p.x,
      z: p.z,
      durationSec: zt.durationSec,
      castAtSec: this.simSec,
      level,
    });
    if (!zn) return; // pool full: refused, no cooldown
    // Impacts on cast: Quake slam, Flashpoint (stage 2c's Scorch) and Tidal pool (stage H3).
    if (zn.zone === 'earth' || zn.zone === 'flashpoint' || zn.zone === 'water') this.zoneImpact(h, zn);
    h.qCd = zt.cooldownSec;
    this.setAct(h, 'q');
    this.tryFuse(this.zones.count - 1, h.facing);
  }

  private zoneImpact(h: SimHero, zn: SimZone): void {
    const r2 = this.t.zones.radius * this.t.zones.radius;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0) continue;
      if ((e.x - zn.x) ** 2 + (e.z - zn.z) ** 2 > r2) continue;
      if (zn.zone === 'earth') {
        const k = zoneKit('earth', zn.level, this.t);
        this.damageEnemy(e, k.impactDamage, h.id);
        e.stunT = Math.max(e.stunT, k.stunSec);
      } else if (zn.zone === 'flashpoint') {
        const k = zoneKit('flashpoint', zn.level, this.t);
        this.damageEnemy(e, k.impactDamage, h.id);
        if (e.hp <= 0) continue;
        // The one burn slot, as a Kindle hit uses it.
        this.ignite(e, k.burnDps, k.burnSec, h.id);
      } else {
        const k = zoneKit('water', zn.level, this.t);
        this.damageEnemy(e, k.impactDamage, h.id);
        if (e.kind === 'boss' || e.hp <= 0) continue;
        // Pushed straight away from Tide: the knockback that slides exactly `pushDistance`.
        let dx = e.x - h.x;
        let dz = e.z - h.z;
        const d = Math.hypot(dx, dz);
        if (d > 1e-6) {
          dx /= d;
          dz /= d;
        } else {
          dx = Math.sin(h.facing);
          dz = Math.cos(h.facing);
        }
        const v0 = (k.pushDistance * (1 - this.kvDecay)) / this.dt;
        e.kvx = dx * v0;
        e.kvz = dz * v0;
      }
    }
    if (zn.zone === 'water') pushFx(this.fx, FX.push, zn.x, zn.z, h.x, h.z);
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
    const shape = comboShape(kind);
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
      creditId: newer.ownerId,
      partnerId: older.ownerId,
    });
    for (const z of [older, newer]) {
      const owner = this.heroes.get(z.ownerId);
      if (owner) {
        owner.stats.combos++;
        this.grantXp(owner, this.t.xp.combo);
      }
    }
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
        const u = heroKit('ember', h.level, this.t).utility;
        blinkTarget(
          h.x,
          h.z,
          h.input.aimX,
          h.input.aimZ,
          u.range,
          this.tmp,
          this.layout.ring,
          h.radius,
          this.obstacles,
          this.hold,
        );
        const x0 = h.x;
        const z0 = h.z;
        h.x = this.tmp.x;
        h.z = this.tmp.z;
        h.eCd = u.cooldownSec;
        this.leaveTrail(h, x0, z0);
        break;
      }
      case 'bastion': {
        const u = heroKit('bastion', h.level, this.t).utility;
        h.stoneSkinT = u.durationSec;
        const r2 = u.tauntRadius * u.tauntRadius;
        for (let i = 0; i < this.enemies.count; i++) {
          const e = items[i]!;
          if (!e.targetable || e.hp <= 0) continue;
          if ((e.x - h.x) ** 2 + (e.z - h.z) ** 2 > r2) continue;
          e.tauntId = h.id;
          e.tauntT = u.tauntSec;
        }
        h.eCd = u.cooldownSec;
        break;
      }
      case 'tide': {
        const u = heroKit('tide', h.level, this.t).utility;
        const r2 = u.radius * u.radius;
        for (const o of this.heroList) {
          // HP 0: drained earlier in this hero loop, going down after it (audit 2, F2).
          if (o.status !== 'standing' || o.hp <= 0) continue;
          if ((o.x - h.x) ** 2 + (o.z - h.z) ** 2 > r2) continue;
          const before = o.hp;
          o.hp = healed(o.hp, o.maxHp, u.healFrac);
          this.grantHealXp(h, o, o.hp - before);
          this.healNumber(h, o, o.hp - before, true);
        }
        h.eCd = u.cooldownSec;
        break;
      }
      case 'gale':
      case 'brand': {
        // Gust dash and Charge share the dash (stage 2c); `stepDash` applies the hits.
        const u = heroKit(h.heroId, h.level, this.t).utility;
        const d = dashKit(h.heroId, this.t)!;
        this.aimDir(h, this.tmp);
        h.dashDirX = this.tmp.x;
        h.dashDirZ = this.tmp.z;
        h.dashT = d.durationSec;
        h.dashId = ++this.dashCounter;
        h.eCd = u.cooldownSec;
        break;
      }
      case 'quarry': {
        // Spike line: instant, along the aim from Quarry, through obstacles (a ground effect).
        const u = heroKit('quarry', h.level, this.t).utility;
        this.aimDir(h, this.tmp);
        const dx = this.tmp.x;
        const dz = this.tmp.z;
        for (let i = 0; i < this.enemies.count; i++) {
          const e = items[i]!;
          if (!e.targetable || e.hp <= 0) continue;
          if (!inStrip(e.x - h.x, e.z - h.z, dx, dz, u.length, u.width / 2, e.radius)) continue;
          this.damageEnemy(e, u.damage, h.id);
          // The boss's stun immunity clears this in its own step.
          e.stunT = Math.max(e.stunT, u.stunSec);
        }
        h.eCd = u.cooldownSec;
        break;
      }
      case 'surge': {
        const u = heroKit('surge', h.level, this.t).utility;
        h.shield = u.shield;
        h.shieldT = u.durationSec;
        h.eCd = u.cooldownSec;
        break;
      }
      case 'zephyr': {
        // Wind wall: across the aim, centred `ahead` in front, fixed in place. Pool full: refused.
        const u = heroKit('zephyr', h.level, this.t).utility;
        this.aimDir(h, this.tmp);
        const dx = this.tmp.x;
        const dz = this.tmp.z;
        const cx = h.x + dx * u.ahead;
        const cz = h.z + dz * u.ahead;
        const hl = u.length / 2;
        if (!this.walls.spawn(cx - dz * hl, cz + dx * hl, cx + dz * hl, cz - dx * hl, u.durationSec)) return;
        h.eCd = u.cooldownSec;
        break;
      }
    }
    this.setAct(h, 'e');
  }

  // ---- stage 2e: ultimates (NOTES.md 2026-11-17) ----

  /** Casts `h`'s ultimate (already checked by `canCastUlt`). A full pool refuses a placed one. */
  private castUltimate(h: SimHero): void {
    const u = this.t.ultimates;
    const items = this.enemies.items;
    switch (h.heroId) {
      case 'ember': {
        const p = this.tmp;
        clampCast(h.x, h.z, h.input.aimX, h.input.aimZ, this.t.zones.castRange, p);
        if (!this.ults.spawn('meteor', p.x, p.z, u.meteor.delaySec, h.id)) return;
        break;
      }
      case 'brand':
        h.ultT = u.inferno.durationSec;
        break;
      case 'bastion':
        if (!this.ults.spawn('fortress', h.x, h.z, u.fortress.durationSec, h.id)) return;
        break;
      case 'quarry': {
        if (!this.castRampart(h)) return;
        break;
      }
      case 'tide': {
        const r = u.highTide.radius;
        // Heal the standing first, so a hero stood up here gets exactly the revive share.
        for (const o of this.heroList) {
          // HP 0: drained earlier in this hero loop, going down after it (audit 2, F2).
          if (o.status !== 'standing' || o.hp <= 0 || !inDisc(o.x - h.x, o.z - h.z, r)) continue;
          const before = o.hp;
          o.hp = healed(o.hp, o.maxHp, u.highTide.healFrac);
          this.grantHealXp(h, o, o.hp - before);
          this.healNumber(h, o, o.hp - before, true);
          if (o.hp > before) pushFx(this.fx, FX.healed, o.x, o.z, h.x, h.z);
        }
        // Downed only: the full-death rule stands. A stand-up counts as a revive (answer 4).
        for (const o of this.heroList) {
          if (o.status !== 'downed' || !inDisc(o.x - h.x, o.z - h.z, r)) continue;
          standUp(o, this.t.revive.downedReviveHpFrac);
          h.stats.revives++;
          this.grantXp(h, this.t.xp.revive);
          pushFx(this.fx, FX.revived, o.x, o.z, h.x, h.z);
        }
        break;
      }
      case 'surge': {
        for (let i = 0; i < this.enemies.count; i++) {
          const e = items[i]!;
          if (!e.targetable || e.hp <= 0 || !inDisc(e.x - h.x, e.z - h.z, u.freeze.radius)) continue;
          // The cast's damage goes first: the bonus is for what follows.
          this.damageEnemy(e, u.freeze.damage, h.id);
          if (e.hp > 0) this.freeze(e);
        }
        break;
      }
      case 'gale':
        this.startFlurry(h);
        break;
      case 'zephyr': {
        // Q and E only, never an ultimate (2026-11-13).
        for (const o of this.heroList) {
          if (o.status !== 'standing' || !inDisc(o.x - h.x, o.z - h.z, u.jetStream.radius)) continue;
          o.qCd = 0;
          o.eCd = 0;
          pushFx(this.fx, FX.reset, o.x, o.z, h.x, h.z);
        }
        break;
      }
    }
    h.uCd = u.cooldownSec;
    this.setAct(h, 'u');
    this.events.push({ type: 'ultCast', id: h.id, hero: h.heroId });
  }

  /**
   * Freeze (stage H4a) on one enemy. The boss is held for `bossControlMul` of the time and then not
   * again until `bossLockSec` after it ends; it is slowed for the whole time either way.
   */
  private freeze(e: SimEnemy): void {
    const u = this.t.ultimates;
    const f = u.freeze;
    e.freezeVulnT = f.bonusSec;
    e.freezeBonus = f.bonus;
    if (e.kind !== 'boss') {
      e.freezeT = Math.max(e.freezeT, f.freezeSec);
      return;
    }
    e.freezeSlowT = f.freezeSec;
    e.freezeSlowFrac = f.bossSlowFrac;
    if (e.ultLockT > 1e-9) return;
    e.freezeT = f.freezeSec * u.bossControlMul;
    e.ultLockT = e.freezeT + u.bossLockSec;
  }

  /** The enemy's one burn slot (stage H4a: the strongest burn wins). */
  private ignite(e: SimEnemy, dps: number, sec: number, by: string): void {
    if (!burnReplaces(e.burnT, e.burnDps, dps)) return;
    // An equal burn never shortens the running one.
    e.burnT = dps === e.burnDps ? Math.max(e.burnT, sec) : sec;
    e.burnDps = dps;
    e.burnBy = by;
  }

  /**
   * One tick of Inferno (stage H4a): damage to every enemy inside the ring on Brand, and a burn that
   * lasts until the ultimate ends. Neither takes aggro.
   */
  private infernoTick(h: SimHero, dt: number): void {
    const k = this.t.ultimates.inferno;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0 || !inDisc(e.x - h.x, e.z - h.z, k.radius)) continue;
      this.damageEnemy(e, k.dps * dt, h.id, true);
      if (e.hp > 0) this.ignite(e, k.burnDps, h.ultT, h.id);
    }
  }

  // ---- stage H4b: Rampart and Flurry (NOTES.md 2026-12-04, "Stage H4b planning") ----

  /** Six pillars on an arc at the aim, each solid after its own rise. Not enough pool: refused. */
  private castRampart(h: SimHero): boolean {
    const R = this.t.ultimates.rampart;
    if (this.ults.capacity - this.ults.count < R.pillars) return false;
    clampCast(h.x, h.z, h.input.aimX, h.input.aimZ, this.t.zones.castRange, this.tmp);
    const spots = rampartSpots(h.x, h.z, this.tmp.x, this.tmp.z, h.facing, this.t);
    const group = ++this.pillarGroup;
    spots.forEach((p, i) => {
      const u = this.ults.spawn('pillar', p.x, p.z, R.durationSec, h.id)!;
      u.riseT = pillarRiseSec(i, this.t);
      u.group = group;
      u.seq = i;
    });
    return true;
  }

  /** Puts the risen pillars into every list of solids (a new list each change; caches key on it). */
  private rebuildPillars(): void {
    const list: Pillar[] = [];
    for (let i = 0; i < this.ults.count; i++) {
      const u = this.ults.items[i]!;
      if (u.kind !== 'pillar' || u.riseT > 1e-9) continue;
      const r = this.t.ultimates.rampart.pillarRadius;
      list.push({ x: u.x, z: u.z, r, kind: 'pillar', group: u.group, seq: u.seq });
    }
    this.pillars = list;
    const on = list.length > 0;
    this.obstacles = on ? Object.freeze([...this.baseObstacles, ...list]) : this.baseObstacles;
    const own = this.layout.enemySolids ?? this.layout.obstacles;
    this.enemySolids = on ? Object.freeze([...own, ...list]) : own;
    this.shotObstacles = shotList(this.obstacles);
  }

  /** A pillar just rose: whoever stands there is pushed out (the downed and the collapsed too). */
  private clearPillarSpots(): void {
    for (const h of this.heroList) this.shoveOut(h, h.radius);
    for (let i = 0; i < this.enemies.count; i++) {
      const e = this.enemies.items[i]!;
      if (e.state !== 'telegraph') this.shoveOut(e, e.radius);
    }
  }

  /**
   * Out of the solids, never to the other side of an outer wall: if the plain push would cross it
   * (or leaves the unit inside something), the nearest clear spot on its own side.
   */
  private shoveOut(p: Pos, radius: number): void {
    if (!this.overlaps(p.x, p.z, radius, this.pillars)) return;
    const x0 = p.x;
    const z0 = p.z;
    const out = this.layout.wall !== null && outsideWall(this.layout, x0, z0);
    const good = () =>
      !this.overlaps(p.x, p.z, radius, levelList(this.enemySolids, p.x, p.z, this.t)) &&
      !this.overlaps(p.x, p.z, radius, levelList(this.baseObstacles, p.x, p.z, this.t)) &&
      Math.hypot(p.x - this.hold.x, p.z - this.hold.z) >= this.t.ring.holdRadius + radius - 1e-6 &&
      (this.layout.wall === null || outsideWall(this.layout, p.x, p.z) === out);
    pushOutOfObstacles(p, radius, levelList(this.obstacles, x0, z0, this.t));
    if (good()) return;
    for (let d = 0.2; d <= 8; d += 0.2) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        p.x = x0 + Math.cos(a) * d;
        p.z = z0 + Math.sin(a) * d;
        if (good()) return;
      }
    }
    p.x = x0;
    p.z = z0;
  }

  private overlaps(x: number, z: number, radius: number, solids: readonly Solid[]): boolean {
    for (let i = 0; i < solids.length; i++) {
      const o = solids[i]!;
      const min = o.r + radius - 0.01;
      if ((x - o.x) ** 2 + (z - o.z) ** 2 < min * min) return true;
    }
    return false;
  }

  /** The cast: the return point is here; a dash or a magnet pull ends; enemies let go. */
  private startFlurry(h: SimHero): void {
    h.ultT = this.t.ultimates.flurry.durationSec;
    h.away = true;
    h.flurryX = h.x;
    h.flurryZ = h.z;
    h.flurrySlot = 0;
    h.flurryHits.length = 0;
    h.dashT = 0;
    h.auras = 0;
    this.endPull(h);
  }

  /**
   * One tick of Flurry: at each strike time a blink beside the next target (none: the time passes)
   * and the damage; when it ends, back to the cast point. Strikes are ultimate damage only.
   */
  private flurryTick(h: SimHero, dt: number): void {
    const f = this.t.ultimates.flurry;
    const elapsed = f.durationSec - h.ultT + dt;
    const strikes = flurryStrikes(this.t);
    while (h.flurrySlot < strikes && elapsed + 1e-6 >= (h.flurrySlot + 1) * f.strikeEverySec) {
      h.flurrySlot++;
      this.flurryStrike(h);
    }
    h.ultT = h.ultT - dt > 1e-9 ? h.ultT - dt : 0;
    if (h.ultT > 0) return;
    pushFx(this.fx, FX.flurry, h.x, h.z, h.flurryX, h.flurryZ);
    h.x = h.flurryX;
    h.z = h.flurryZ;
    h.away = false;
    // A Rampart may have risen on the cast point meanwhile.
    constrainToArena(h, this.layout.ring, h.radius, this.obstacles, this.hold);
  }

  private flurryStrike(h: SimHero): void {
    const items = this.enemies.items;
    const i = pickFlurryTarget(
      h.flurryX,
      h.flurryZ,
      h.x,
      h.z,
      items,
      this.enemies.count,
      h.flurryHits,
      this.layout.walls,
      this.t,
    );
    if (i < 0) return;
    const e = items[i]!;
    const dx = e.x - h.x;
    const dz = e.z - h.z;
    const d = Math.hypot(dx, dz);
    const gap = e.radius + h.radius + 0.1;
    const x0 = h.x;
    const z0 = h.z;
    // Beside it, on the near side; blinkTarget keeps it out of solids and inside outer walls.
    const ax = d > 1e-6 ? e.x - (dx / d) * gap : e.x + gap;
    const az = d > 1e-6 ? e.z - (dz / d) * gap : e.z;
    if (this.cliffs) {
      // Stage 6a: Flurry strikes on either level (it returns to the cast point).
      this.tmp.x = ax;
      this.tmp.z = az;
      constrainToArena(this.tmp, this.layout.ring, h.radius, this.obstacles, this.hold);
    } else
      blinkTarget(
        h.x,
        h.z,
        ax,
        az,
        Infinity,
        this.tmp,
        this.layout.ring,
        h.radius,
        this.obstacles,
        this.hold,
      );
    h.x = this.tmp.x;
    h.z = this.tmp.z;
    h.facing = Math.atan2(e.x - h.x, e.z - h.z);
    pushFx(this.fx, FX.flurry, x0, z0, h.x, h.z);
    h.flurryHits.push(e.uid);
    this.damageEnemy(e, this.t.ultimates.flurry.damage, h.id);
  }

  /** Meteor marks count down and land; Fortress domes count down and go. */
  private stepUlts(dt: number): void {
    let rose = false;
    let fell = false;
    for (let i = this.ults.count - 1; i >= 0; i--) {
      const u = this.ults.items[i]!;
      if (u.kind === 'pillar' && u.riseT > 1e-9) {
        u.riseT -= dt;
        if (u.riseT <= 1e-9) rose = true;
      }
      u.remaining -= dt;
      if (u.remaining > 1e-9) continue;
      if (u.kind === 'meteor') this.meteorImpact(u.x, u.z, u.ownerId);
      else if (u.kind === 'pillar') fell = true;
      this.ults.release(i);
    }
    if (rose || fell) this.rebuildPillars();
    if (rose) this.clearPillarSpots();
  }

  /** Stage M1: lob marks count down and land (a mark placed lands whatever happens to its caster). */
  private stepLobs(dt: number): void {
    for (let i = this.lobs.count - 1; i >= 0; i--) {
      const u = this.lobs.items[i]!;
      u.remaining -= dt;
      if (u.remaining > 1e-9) continue;
      this.lobImpact(u);
      this.lobs.release(i);
    }
  }

  /**
   * A lob lands: every standing hero within its radius takes the hit through `hitHero` (so the
   * dome, Bulwark, flak and the shield apply). Downed and away heroes and enemies are untouched.
   */
  private lobImpact(u: SimUlt): void {
    const L = this.t.enemies.mortarMage.lob;
    const dmg = lobDamage(u.seq, this.t);
    for (const h of this.heroList) {
      if (h.status !== 'standing' || h.away) continue;
      if (!inDisc(h.x - u.x, h.z - u.z, L.radius)) continue;
      this.hitHero(h, dmg);
    }
  }

  /**
   * A Mortar Mage starts a cast if its cooldown is up (the caller checks), the pool has room and a
   * standing hero is in reach: the spot is locked now. False starts nothing (no cooldown).
   */
  private startLob(e: SimEnemy): boolean {
    const M = this.t.enemies.mortarMage;
    if (this.lobs.count >= M.lob.poolCap) return false;
    if (
      !lobSpot(
        this.lobAt,
        e.x,
        e.z,
        this.heroList,
        this.heroList.length,
        this.lobs.items,
        this.lobs.count,
        this.t,
      )
    )
      return false;
    e.lobX = this.lobAt.x;
    e.lobZ = this.lobAt.z;
    e.state = 'casting';
    e.timer = M.swingWindupSec;
    e.swingCd = M.swingIntervalSec;
    e.lobSlowT = M.swingWindupSec + M.lob.slowAfterSec;
    return true;
  }

  /** Meteor lands: damage and an outward knockback in its radius, through obstacles. */
  private meteorImpact(x: number, z: number, ownerId: string): void {
    const m = this.t.ultimates.meteor;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      if (!inDisc(dx, dz, m.radius)) continue;
      this.damageEnemy(e, m.damage, ownerId);
      if (e.hp > 0) this.ignite(e, m.burnDps, m.burnSec, ownerId);
      const d = Math.hypot(dx, dz);
      if (d > 1e-6) {
        e.kvx += (dx / d) * m.knockback;
        e.kvz += (dz / d) * m.knockback;
      }
    }
  }

  /** The live Fortress dome `h` stands in, if any (domes don't stack). */
  private domeOver(h: SimHero): SimUlt | null {
    const f = this.t.ultimates.fortress;
    for (let i = 0; i < this.ults.count; i++) {
      const u = this.ults.items[i]!;
      if (u.kind === 'fortress' && inDisc(h.x - u.x, h.z - u.z, f.radius)) return u;
    }
    return null;
  }

  /**
   * One tick of a dash: move, then hit every enemy the swept path touches, once per dash. Gust dash
   * knocks it aside; Charge (stage 2c) damages and stuns it.
   */
  private stepDash(h: SimHero, dt: number): void {
    const u = dashKit(h.heroId, this.t);
    if (!u) {
      // A debug switch mid-dash already ends it (clearKitEffects); never dash without a kit.
      h.dashT = 0;
      return;
    }
    const px = h.x;
    const pz = h.z;
    const speed = u.distance / u.durationSec;
    const stopped = dashStep(
      h,
      h.dashDirX,
      h.dashDirZ,
      speed,
      dt,
      this.layout.ring,
      h.radius,
      this.obstacles,
      this.hold,
    );
    h.dashT = Math.max(0, h.dashT - dt);
    // An obstacle ends the dash (stage 2b).
    if (h.dashT <= 1e-9 || stopped) h.dashT = 0;
    const dx = h.dashDirX;
    const dz = h.dashDirZ;
    const stepLen = Math.hypot(h.x - px, h.z - pz);
    const charge = h.heroId === 'brand' ? heroKit('brand', h.level, this.t).utility : null;
    // Gust: initial knockback speed that slides exactly `knockback` metres with the per-tick decay.
    const v0 = charge
      ? 0
      : (heroKit('gale', h.level, this.t).utility.knockback * (1 - this.kvDecay)) / this.dt;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0 || e.dashHitId === h.dashId) continue;
      const rx = e.x - px;
      const rz = e.z - pz;
      if (!inStrip(rx, rz, dx, dz, stepLen, u.pathWidth, e.radius) || this.across(h, e)) continue;
      e.dashHitId = h.dashId;
      if (charge) {
        this.damageEnemy(e, charge.damage, h.id);
        e.stunT = Math.max(e.stunT, charge.stunSec);
        continue;
      }
      const s = rx * dz - rz * dx >= 0 ? 1 : -1;
      e.kvx += s * dz * v0;
      e.kvz += -s * dx * v0;
    }
  }

  private basicAttack(h: SimHero): void {
    const kit = heroKit(h.heroId, h.level, this.t);
    const inp = h.input;
    // Stage H2: Kindled fury, Kindling and Piercing winds apply to basic attacks only, never the
    // gun or mortar (their numbers ride the bolt; a swing reads them per enemy hit).
    const kindle = auraBurn(h.auras, this.t);
    if ('bolt' in kit) {
      const bolt = kit.bolt;
      let tx = inp.aimX;
      let tz = inp.aimZ;
      if (this.t.aim.assistOn && h.assist) {
        const i = assistTarget(
          h.x,
          h.z,
          inp.aimX,
          inp.aimZ,
          assistRange(h.heroId, this.t),
          this.t.aim.assistCone,
          this.enemies.items,
          this.enemies.count,
          this.shotObstacles,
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
      const shot = this.projectiles.spawn(
        h.id,
        h.heroId,
        h.x,
        h.z,
        dirX,
        dirZ,
        bolt.speed,
        bolt.range,
        bolt.damage,
        bolt.hitRadius,
      );
      if (shot) {
        shot.level = h.level;
        shot.furyBurn = auraFuryBonus(h.auras, true, this.t);
        shot.furyOther = auraFuryBonus(h.auras, false, this.t);
        if (kindle) {
          shot.kindleDps = kindle.burnDps;
          shot.kindleSec = kindle.burnSec;
        }
        shot.pierce = auraPierceFrac(h.auras, this.t);
      }
      h.attackCd += auraAttackInterval(bolt.intervalSec, h.auras, this.t);
    } else {
      const melee = kit.melee;
      const m = this.t.melee;
      if (this.t.aim.assistOn && h.assist) {
        const i = assistTarget(
          h.x,
          h.z,
          inp.aimX,
          inp.aimZ,
          assistRange(h.heroId, this.t),
          this.t.aim.assistCone,
          this.enemies.items,
          this.enemies.count,
          this.shotObstacles,
        );
        if (i >= 0 && !this.across(h, this.enemies.items[i]!)) {
          const e = this.enemies.items[i]!;
          const dx = e.x - h.x;
          const dz = e.z - h.z;
          if (dx * dx + dz * dz > 1e-6) h.facing = Math.atan2(dx, dz);
        }
      }
      const fx = Math.sin(h.facing);
      const fz = Math.cos(h.facing);
      const items = this.enemies.items;
      let n = meleeHits(h.x, h.z, fx, fz, melee.reach, items, this.enemies.count, this.hitBuf, m);
      // Stage 6a: a swing doesn't reach across a cliff.
      if (this.cliffs) {
        let kept = 0;
        for (let k = 0; k < n; k++)
          if (!this.across(h, items[this.hitBuf[k]!]!)) this.hitBuf[kept++] = this.hitBuf[k]!;
        n = kept;
      }
      // Shred (stage H2): the swing's nearest enemy is its target; the stacks add to its damage
      // (the other enemies hit take the plain damage). It multiplies, outside the team bonuses.
      let shredIdx = -1;
      let shredBonus = 0;
      if (n > 0 && h.heroId === 'gale') {
        let bd = Infinity;
        for (let k = 0; k < n; k++) {
          const o = items[this.hitBuf[k]!]!;
          const d2 = (o.x - h.x) ** 2 + (o.z - h.z) ** 2;
          if (d2 < bd) {
            bd = d2;
            shredIdx = k;
          }
        }
        const sp = heroKit('gale', h.level, this.t).passive;
        shredBonus = shredHit(
          h.shred,
          items[this.hitBuf[shredIdx]!]!.uid,
          sp.perStack,
          sp.maxStacks,
          sp.windowSec,
        );
      }
      // Stage 2c: Bloodfire (Brand) needs a burning enemy among the hits, seen before this swing.
      let burning = false;
      for (let k = 0; k < n && !burning; k++) burning = items[this.hitBuf[k]!]!.burnT > 0;
      // Stage 2h: Bloodfire or Lifetide make one number over me.
      const hpSwing = h.hp;
      if (n > 0 && h.heroId === 'brand' && burning)
        h.hp = Math.min(h.maxHp, h.hp + heroKit('brand', h.level, this.t).passive.healPerHit);
      // Lifetide (Surge): each swing that hits.
      else if (n > 0 && h.heroId === 'surge')
        h.hp = Math.min(h.maxHp, h.hp + heroKit('surge', h.level, this.t).passive.healPerHit);
      this.healNumber(h, h, h.hp - hpSwing, true);
      for (let k = 0; k < n; k++) {
        const e = items[this.hitBuf[k]!]!;
        // Kindled fury is read before this hit's Kindling burn (a burning enemy: the higher bonus).
        const fury = auraFuryBonus(h.auras, e.burnT > 0, this.t);
        this.damageEnemy(e, melee.damage * (k === shredIdx ? 1 + shredBonus : 1), h.id, false, '', fury);
        if (kindle && e.hp > 0) this.ignite(e, kindle.burnDps, kindle.burnSec, h.id);
        const dx = e.x - h.x;
        const dz = e.z - h.z;
        const d = Math.hypot(dx, dz);
        const kx = d > 1e-6 ? dx / d : fx;
        const kz = d > 1e-6 ? dz / d : fz;
        e.kvx += kx * m.knockbackSpeed;
        e.kvz += kz * m.knockbackSpeed;
      }
      const interval = auraAttackInterval(melee.intervalSec, h.auras, this.t);
      h.attackCd += interval;
    }
    this.setAct(h, 'attack');
  }

  private rebuildGrid(): void {
    this.grid.clear();
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) this.grid.insert(i, items[i]!.x, items[i]!.z);
  }

  /**
   * Q zones: damage, then each zone id's effect (stage 2c): slow, pull, push out, the Rockfall
   * hold; Healing rain also heals heroes. Then they age out.
   */
  private stepZones(dt: number): void {
    const zt = this.t.zones;
    const items = this.enemies.items;
    const r2 = zt.radius * zt.radius;
    for (let zi = this.zones.count - 1; zi >= 0; zi--) {
      const zn = this.zones.items[zi]!;
      const id = zn.zone;
      // The caster's level at the cast (stage 2d).
      const kit = zoneKit(id, zn.level, this.t);
      // Storm cell has no steady damage: only its strikes.
      const dps = 'dps' in kit ? kit.dps : 0;
      for (let i = 0; i < this.enemies.count; i++) {
        const e = items[i]!;
        if (!e.targetable || e.hp <= 0) continue;
        const dx = zn.x - e.x;
        const dz = zn.z - e.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        if (dps > 0) this.damageEnemy(e, dps * dt, zn.ownerId, true);
        switch (id) {
          case 'air': {
            // Cyclone pulls to the centre (the boss rule; the push-out after the enemy step
            // keeps it clear of obstacles).
            const d = Math.sqrt(d2);
            if (d > 1e-6) {
              const step = Math.min(d, zt.air.pullSpeed * dt);
              const x0 = e.x;
              const z0 = e.z;
              e.x += (dx / d) * step;
              e.z += (dz / d) * step;
              if (this.cliffs && cliffStep(e, x0, z0, e.kind !== 'boss', this.t) === CLIFF_STEP.fell)
                this.fall(e);
            }
            break;
          }
          case 'rockfall': {
            // The strongest Rockfall while the hold runs (two still don't stack, stage 2d).
            const m = zoneKit('rockfall', zn.level, this.t).damageTakenMul;
            e.vulnMul = e.vulnT > 1e-9 ? Math.max(e.vulnMul, m) : m;
            e.vulnT = Math.max(e.vulnT, zt.rockfall.holdSec);
            break;
          }
          default:
            break;
        }
      }
      if (id === 'storm') this.stepStorm(zn, dt);
      if (id === 'rain') {
        const heal = zoneKit('rain', zn.level, this.t).healPerSec * dt;
        const caster = this.heroes.get(zn.ownerId);
        for (const o of this.heroList) {
          // HP 0: drained this tick, going down (audit 2, F2).
          if (o.status !== 'standing' || o.hp <= 0) continue;
          if ((o.x - zn.x) ** 2 + (o.z - zn.z) ** 2 > r2) continue;
          const before = o.hp;
          o.hp = Math.min(o.maxHp, o.hp + heal);
          this.grantHealXp(caster, o, o.hp - before);
          if (caster) this.healNumber(caster, o, o.hp - before, false);
        }
      }
      zn.remaining -= dt;
      if (zn.remaining <= 1e-9) this.zones.release(zi);
    }
  }

  /**
   * Stage H3, Storm cell: every `intervalSec` a random enemy inside is struck (not the last one
   * while another is inside), and the lightning arcs to the nearest others for less.
   */
  private stepStorm(zn: SimZone, dt: number): void {
    const k = zoneKit('storm', zn.level, this.t);
    zn.strikeT += dt;
    if (zn.strikeT < k.intervalSec - 1e-9) return;
    zn.strikeT -= k.intervalSec;
    const r2 = this.t.zones.radius ** 2;
    const items = this.enemies.items;
    const buf = this.hitBuf;
    let n = 0;
    let last = -1;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0 || (e.x - zn.x) ** 2 + (e.z - zn.z) ** 2 > r2) continue;
      if (e.uid === zn.lastStruck) last = i;
      else buf[n++] = i;
    }
    const pick = n > 0 ? buf[Math.floor(this.zoneRng.next() * n)]! : last;
    if (pick < 0) return;
    const e = items[pick]!;
    zn.lastStruck = e.uid;
    this.damageEnemy(e, k.strikeDamage, zn.ownerId);
    pushFx(this.fx, FX.strike, e.x, e.z);
    // The arcs: the nearest others within reach of the struck one (inside the zone or not).
    let first: SimEnemy | null = null;
    for (let arc = 0; arc < k.arcs; arc++) {
      let best: SimEnemy | null = null;
      let bd = k.arcRadius * k.arcRadius;
      for (let i = 0; i < this.enemies.count; i++) {
        const o = items[i]!;
        if (o === e || o === first || !o.targetable || o.hp <= 0) continue;
        const d2 = (o.x - e.x) ** 2 + (o.z - e.z) ** 2;
        if (d2 <= bd) {
          bd = d2;
          best = o;
        }
      }
      if (!best) break;
      first = best;
      this.damageEnemy(best, k.strikeDamage * k.arcFrac, zn.ownerId);
      pushFx(this.fx, FX.arc, e.x, e.z, best.x, best.z);
    }
  }

  /**
   * Stage H3: an enemy died; if it was inside a Flashpoint, that cast owes a burst. Stage C2: a
   * Conflagration owes one too, by the same rule (15 damage within 2 m, 3 deep, 6 a second per source).
   */
  private queueBurst(e: SimEnemy): void {
    const depth = this.burstDepth + 1;
    const r2 = this.t.zones.radius ** 2;
    for (let i = 0; i < this.zones.count; i++) {
      const zn = this.zones.items[i]!;
      if (zn.zone !== 'flashpoint' || (e.x - zn.x) ** 2 + (e.z - zn.z) ** 2 > r2) continue;
      const k = zoneKit('flashpoint', zn.level, this.t);
      if (depth > k.maxDepth) return;
      if (!this.rateOk(zn.burstAt, k.burstsPerSec)) continue;
      this.bursts.push({
        ownerId: zn.ownerId,
        partnerId: '',
        damage: k.burstDamage,
        radius: k.burstRadius,
        x: e.x,
        z: e.z,
        depth,
      });
      return; // one burst per death, however many Flashpoints cover it
    }
    const k = this.t.zones.flashpoint;
    for (let i = 0; i < this.combos.count; i++) {
      const c = this.combos.items[i]!;
      if (c.effect !== 'conflagration' || !inComboDisc(Math.hypot(e.x - c.x, e.z - c.z), this.t.combos))
        continue;
      if (depth > k.maxDepth) return;
      if (!this.rateOk(c.burstAt, k.burstsPerSec)) continue;
      this.bursts.push({
        ownerId: c.creditId,
        partnerId: c.partnerId,
        damage: k.burstDamage,
        radius: k.burstRadius,
        x: e.x,
        z: e.z,
        depth,
      });
      return;
    }
  }

  /** True (and records it) if a burst source has used fewer than `perSec` bursts in the last second. */
  private rateOk(burstAt: number[], perSec: number): boolean {
    while (burstAt.length > 0 && burstAt[0]! <= this.simSec - 1 + 1e-9) burstAt.shift();
    if (burstAt.length >= perSec) return false;
    burstAt.push(this.simSec);
    return true;
  }

  /**
   * Stage H3: the tick's bursts, in order; a burst's own kills add to the end of the list, one
   * deeper. Done here, never inside `damageEnemy`, so nothing recurses.
   */
  private drainBursts(): void {
    const items = this.enemies.items;
    for (let b = 0; b < this.bursts.length; b++) {
      const { ownerId, partnerId, damage, radius, x, z, depth } = this.bursts[b]!;
      this.burstDepth = depth;
      pushFx(this.fx, FX.burst, x, z);
      for (let i = 0; i < this.enemies.count; i++) {
        const e = items[i]!;
        if (!e.targetable || e.hp <= 0) continue;
        if ((e.x - x) ** 2 + (e.z - z) ** 2 > radius * radius) continue;
        this.damageEnemy(e, damage, ownerId, false, partnerId);
      }
    }
    this.burstDepth = 0;
    this.bursts.length = 0;
  }

  /** Stage H3: Flame step's strips set whoever touches them burning, then run out. */
  private stepTrails(dt: number): void {
    const items = this.enemies.items;
    for (let ti = this.trails.count - 1; ti >= 0; ti--) {
      const tr = this.trails.items[ti]!;
      for (let i = 0; i < this.enemies.count; i++) {
        const e = items[i]!;
        if (!e.targetable || e.hp <= 0) continue;
        if (!inStrip(e.x - tr.x, e.z - tr.z, tr.dirX, tr.dirZ, tr.length, tr.halfWidth, e.radius)) continue;
        this.ignite(e, tr.burnDps, tr.burnSec, tr.ownerId);
      }
      tr.remaining -= dt;
      if (tr.remaining <= 1e-9) this.trails.release(ti);
    }
  }

  /** Stage H3: Ember's strip from (x0, z0) to where she stands now. */
  private leaveTrail(h: SimHero, x0: number, z0: number): void {
    const length = Math.hypot(h.x - x0, h.z - z0);
    if (length < 1e-6) return;
    const tr = this.trails.spawn();
    if (!tr) return;
    const u = heroKit('ember', h.level, this.t).utility;
    const burn = heroKit('ember', h.level, this.t).passive;
    tr.x = x0;
    tr.z = z0;
    tr.dirX = (h.x - x0) / length;
    tr.dirZ = (h.z - z0) / length;
    tr.length = length;
    tr.halfWidth = u.trailWidth / 2;
    tr.remaining = u.trailSec;
    tr.burnDps = burn.burnDps;
    tr.burnSec = burn.burnSec;
    tr.ownerId = h.id;
    pushFx(this.fx, FX.trail, x0, z0, h.x, h.z);
  }

  /** Stage 1c: combo effects on the enemies they cover; then they age out. */
  private stepCombos(dt: number): void {
    const ct = this.t.combos;
    const items = this.enemies.items;
    for (let ci = this.combos.count - 1; ci >= 0; ci--) {
      const c = this.combos.items[ci]!;
      c.age += dt;
      if (c.effect === 'storm' && c.shape === 'zone') this.driftStorm(c, dt);
      if (c.effect === 'deluge') this.delugeHeal(c, dt);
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
        let selfBonus = 0;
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
          case 'landslide': {
            // A stun when it first enters (the boss resets it each tick), then +30% damage taken
            // while inside, held like Rockfall's; its own damage is not raised by its own bonus.
            const lt = ct.landslide;
            if (!this.combos.hitOnce(c, e.uid)) e.stunT = Math.max(e.stunT, lt.stunSec);
            e.comboVulnMul =
              e.comboVulnT > 1e-9 ? Math.max(e.comboVulnMul, lt.damageTakenMul) : lt.damageTakenMul;
            e.comboVulnT = Math.max(e.comboVulnT, lt.holdSec);
            selfBonus = -(e.comboVulnMul - 1);
            break;
          }
          case 'deluge': {
            const dt2 = ct.deluge;
            e.comboSlowFrac = e.comboSlowT > 1e-9 ? Math.max(e.comboSlowFrac, dt2.slowFrac) : dt2.slowFrac;
            e.comboSlowT = Math.max(e.comboSlowT, dt2.holdSec);
            break;
          }
          default:
            break;
        }
        this.damageEnemy(
          e,
          ct.dps[c.kind as keyof typeof ct.dps] * dt,
          c.creditId,
          true,
          c.partnerId,
          selfBonus,
        );
      }
      if (c.age >= c.life - 1e-9) {
        if (c.kind === 'hurricaneCombo') this.throwOut(c);
        this.combos.release(ci);
      }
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
    this.damageEnemy(e, b.damage, c.creditId, false, c.partnerId);
  }

  /** Stage C2, Deluge: standing heroes inside heal `healPerSec` (credited to the combo's newer caster). */
  private delugeHeal(c: SimCombo, dt: number): void {
    const heal = this.t.combos.deluge.healPerSec * dt;
    const caster = this.heroes.get(c.creditId);
    for (const o of this.heroList) {
      // HP 0: drained this tick, going down (audit 2, F2).
      if (o.status !== 'standing' || o.hp <= 0 || o.away) continue;
      if (!inComboDisc(Math.hypot(o.x - c.x, o.z - c.z), this.t.combos)) continue;
      const before = o.hp;
      o.hp = Math.min(o.maxHp, o.hp + heal);
      this.grantHealXp(caster, o, o.hp - before);
      if (caster) this.healNumber(caster, o, o.hp - before, false);
    }
  }

  /**
   * Stage C2, Hurricane: when it ends every enemy inside (not the boss) slides `throwDistance`
   * straight out from its centre, the knockback that travels exactly that far.
   */
  private throwOut(c: SimCombo): void {
    const v0 = (this.t.combos.hurricane.throwDistance * (1 - this.kvDecay)) / this.dt;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      if (!e.targetable || e.hp <= 0 || e.kind === 'boss') continue;
      let dx = e.x - c.x;
      let dz = e.z - c.z;
      const d = Math.hypot(dx, dz);
      if (!inComboDisc(d, this.t.combos)) continue;
      if (d > 1e-6) {
        dx /= d;
        dz /= d;
      } else {
        // Dead centre: a fixed spread by uid (the golden angle), so a pile doesn't fly one way.
        dx = Math.cos(e.uid * 2.399963);
        dz = Math.sin(e.uid * 2.399963);
      }
      e.kvx = dx * v0;
      e.kvz = dz * v0;
    }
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
      if (h.status !== 'standing' || h.away) continue;
      const d = (h.x - x) ** 2 + (h.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    return best;
  }

  /**
   * A taunted enemy follows its taunter while that hero stands; otherwise the nearest hero.
   * Stage 3a, citadel on: the taunter, else the hero holding its aggro (standing, within the
   * leash, timer running), else the nearest standing hero in its way; null means the citadel.
   * Stage 3g: right after the taunt, a hunted reviver or downed body (`huntTarget`).
   * Stage 3j: "in the way" became the threat radius: with no aggro, the nearest standing hero
   * within `threatGap` (any direction) takes it; the holder's aggro is renewed while it is within
   * it. The bone priest is exempt (it still takes aggro from hits).
   * Stage 3l (NOTES.md 2026-12-01): a 3 m zone and a 10 m leash; more than `aggroOutSec` outside
   * the holder's zone ends the aggro, hits or not. The zone stops at The Coil's rock rows.
   */
  private targetFor(e: SimEnemy): SimHero | null {
    if (e.tauntT > 0 && e.tauntId !== null) {
      const h = this.heroes.get(e.tauntId);
      if (h && h.status === 'standing' && !h.away) return h;
      e.tauntId = null;
      e.tauntT = 0;
    }
    // Stage 3h: the assassin keeps its own pick (the weakest, else the loneliest), in both modes.
    if (e.kind === 'assassin') return this.assassinTarget(e);
    // Stage 3g: hunting the downed (a reviver first, else the body), in both modes.
    if (this.anyDowned) {
      this.huntKind = e.kind;
      const i = huntTarget(e.x, e.z, e.kind, this.heroList, this.t, this.huntAcross);
      if (i >= 0) return this.heroList[i]!;
    }
    // The Coil with the citadel off: the citadel's targeting while on a road (null: walk it), the
    // nearest standing hero once off it.
    if (!this.citadelOn && !(this.roadsOn && e.node >= 0)) return this.nearestStanding(e.x, e.z);
    const C = this.t.citadel;
    const threatened = e.kind !== 'priest';
    const rows = solidsNear(this.rowBands, e.x, e.z, C.threatGap + e.radius + HERO_RADIUS + 0.5);
    if (e.aggroId !== null) {
      const h = this.heroes.get(e.aggroId);
      if (
        h &&
        h.status === 'standing' &&
        !h.away &&
        e.aggroT > 1e-9 &&
        (h.x - e.x) ** 2 + (h.z - e.z) ** 2 <= C.aggroLeash * C.aggroLeash
      ) {
        // The zone renews the aggro and stops the clock (the priest's too: only taking is exempt).
        if (
          inThreat(e.x, e.z, e.radius, h.x, h.z, h.radius, this.t, rows) &&
          !this.across(e, h) &&
          !this.wallBlocks(e, h)
        ) {
          if (threatened) e.aggroT = C.aggroSec;
          e.outT = 0;
        }
        if (e.outT <= C.aggroOutSec + 1e-9) return h;
      }
      e.aggroId = null;
      e.aggroT = 0;
      e.outT = 0;
    }
    if (!threatened) return null;
    let best: SimHero | null = null;
    let bd = Infinity;
    for (const h of this.heroList) {
      if (
        h.status !== 'standing' ||
        h.away ||
        !inThreat(e.x, e.z, e.radius, h.x, h.z, h.radius, this.t, rows) ||
        this.across(e, h) ||
        this.wallBlocks(e, h)
      )
        continue;
      const d = (h.x - e.x) ** 2 + (h.z - e.z) ** 2;
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    if (best) {
      e.aggroId = best.id;
      e.aggroT = C.aggroSec;
      e.outT = 0;
    }
    return best;
  }

  /** Stage 3h: the assassin's pick, kept for `repickSec` while that hero stands. */
  private assassinTarget(e: SimEnemy): SimHero | null {
    if (e.pickId !== null && e.pickT > 1e-9) {
      const h = this.heroes.get(e.pickId);
      if (h && h.status === 'standing' && !h.away) return h;
    }
    const i = assassinPick(this.heroList, this.t);
    e.pickT = this.t.enemies.assassin.repickSec;
    const h = i >= 0 ? this.heroList[i]! : null;
    e.pickId = h ? h.id : null;
    return h;
  }

  // ---- stage 3b: the citadel powers (NOTES.md 2026-11-21, "Stage 3b planning") ----

  /** The live enemy with this uid (a bolt's shooter), or undefined. Only asked when a bolt lands. */
  private shooterOf(uid: number): SimEnemy | undefined {
    if (uid === 0) return undefined;
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) if (items[i]!.uid === uid) return items[i];
    return undefined;
  }

  /** G: the hero's element's overcharge, if `canOvercharge` allows it; otherwise dropped. */
  private tryOvercharge(h: SimHero): void {
    const el = HEROES[h.heroId].element;
    const i = elementIndex(el);
    if (
      !canOvercharge(
        h.status,
        h.x,
        h.z,
        this.ocCd[i]!,
        this.citadelOn && this.citadelHp > 0,
        this.t,
        this.hold,
      )
    )
      return;
    const O = this.t.citadel.overcharge;
    const items = this.enemies.items;
    switch (el) {
      case 'fire':
        this.fireRingT = O.fire.durationSec;
        break;
      case 'earth':
        // The boss clears the root in its own step (its immunities).
        for (let k = 0; k < this.enemies.count; k++) {
          const e = items[k]!;
          if (!e.targetable || e.hp <= 0 || surfaceDist(e.x, e.z, this.t, this.hold) > O.earth.radius + 1e-9)
            continue;
          e.rootT = Math.max(e.rootT, O.earth.rootSec);
        }
        break;
      case 'water': {
        this.citadelHp = Math.min(this.citadelMaxHp, this.citadelHp + O.water.repairFrac * this.citadelMaxHp);
        for (const o of this.heroList) {
          if (
            o.status !== 'standing' ||
            o.hp <= 0 ||
            surfaceDist(o.x, o.z, this.t, this.hold) > O.water.radius + 1e-9
          )
            continue;
          o.hp = healed(o.hp, o.maxHp, O.water.healFrac);
        }
        break;
      }
      case 'air':
        this.galePush(O.air.radius, O.air.knockback);
        break;
    }
    this.ocCd[i] = O.cooldownSec;
    this.ocCounts[i] = (this.ocCounts[i]! + 1) & 0xffff;
    this.events.push({ type: 'overcharge', id: h.id, element: el });
  }

  /** Every enemy within `radius` of the wall slides `knockback` m outward (the boss ignores it). */
  private galePush(radius: number, knockback: number): void {
    const v = (knockback * (1 - this.kvDecay)) / this.dt;
    const items = this.enemies.items;
    for (let k = 0; k < this.enemies.count; k++) {
      const e = items[k]!;
      if (!e.targetable || e.hp <= 0) continue;
      if (surfaceDist(e.x, e.z, this.t, this.hold) > radius + 1e-9) continue;
      const gx = e.x - this.hold.x;
      const gz = e.z - this.hold.z;
      const d = Math.hypot(gx, gz);
      if (d < 1e-6) continue;
      e.kvx += (gx / d) * v;
      e.kvz += (gz / d) * v;
    }
  }

  /**
   * The passive powers and the ring of fire, before the enemies move (so a fall this tick is final:
   * Spring never lifts a fallen citadel). Tiers are counted afresh; nothing runs with the citadel
   * off or fallen. Everything here credits nobody (`by` ''), so it never aggroes.
   */
  private stepCitadelPowers(dt: number): void {
    for (let i = 0; i < 4; i++) this.ocCd[i] = Math.max(0, this.ocCd[i]! - dt);
    if (!this.citadelOn) return;
    if (this.citadelHp <= 0) {
      this.fireRingT = 0;
      return;
    }
    const tiers = elementTiers(this.heroList);
    this.citadelTiers = tiers;
    const items = this.enemies.items;

    // Spring: repair, and heal standing heroes near the wall.
    const spring = springRates(tierOf(tiers, 'water'), this.t);
    if (spring.repair > 0) this.citadelHp = Math.min(this.citadelMaxHp, this.citadelHp + spring.repair * dt);
    if (spring.heal > 0) {
      const r = this.t.citadel.powers.water.radius;
      for (const h of this.heroList) {
        if (h.status !== 'standing' || h.hp <= 0 || surfaceDist(h.x, h.z, this.t, this.hold) > r + 1e-9)
          continue;
        h.hp = Math.min(h.maxHp, h.hp + spring.heal * dt);
      }
    }

    // Firebolts: a volley when ready and someone is attacking; it holds ready until then.
    const fireTier = tierOf(tiers, 'fire');
    this.fireLeft = stepPowerTimer(this.fireLeft, dt, powerInterval('fire', fireTier, this.t));
    if (this.fireLeft <= 1e-9) {
      const n = firePick(items, this.enemies.count, fireTier, this.firePicks, this.t);
      if (n > 0) {
        this.fireLeft = powerInterval('fire', fireTier, this.t);
        for (let k = 0; k < n; k++) this.fireBolt(items[this.firePicks[k]!]!);
      }
    }

    // Gale pulse: a fixed schedule while air is armed, even on empty ground.
    const airTier = tierOf(tiers, 'air');
    const galeEvery = powerInterval('air', airTier, this.t);
    this.galeLeft = stepPowerTimer(this.galeLeft, dt, galeEvery);
    if (this.galeLeft <= 1e-9) {
      this.galeLeft = galeEvery;
      const a = this.t.citadel.powers.air;
      this.galePush(a.radius, a.knockback);
      this.galePulses = (this.galePulses + 1) & 0xffff;
    }

    // The fire overcharge: per-tick damage from the wall out to its width.
    if (this.fireRingT > 1e-9) {
      const f = this.t.citadel.overcharge.fire;
      const step = Math.min(dt, this.fireRingT);
      for (let k = 0; k < this.enemies.count; k++) {
        const e = items[k]!;
        if (!e.targetable || e.hp <= 0 || surfaceDist(e.x, e.z, this.t, this.hold) > f.width + 1e-9) continue;
        this.damageEnemy(e, f.dps * step, '', true);
      }
      this.fireRingT = this.fireRingT - dt > 1e-9 ? this.fireRingT - dt : 0;
    }
  }

  /** One Firebolt from the wall toward an enemy (a full pool fires nothing). */
  private fireBolt(e: SimEnemy): void {
    const fx0 = e.x - this.hold.x;
    const fz0 = e.z - this.hold.z;
    const d = Math.hypot(fx0, fz0);
    if (d < 1e-6) return;
    const ux = fx0 / d;
    const uz = fz0 / d;
    const f = this.t.citadel.powers.fire;
    // Just outside the wall, so the citadel itself never stops it.
    const start = this.t.ring.holdRadius + 0.05;
    const p = this.projectiles.spawn(
      '',
      'ember',
      this.hold.x + ux * start,
      this.hold.z + uz * start,
      ux,
      uz,
      f.speed,
      f.range + 1,
      f.damage,
      f.hitRadius,
    );
    if (p) p.citadel = true;
  }

  /**
   * Stage 3a: an enemy hit on the citadel from (fromX, fromZ): × `damageTakenMul`, never below 0.
   * Counts the HP actually lost, the hit's direction and the hit counter the client watches.
   */
  private hitCitadel(amount: number, fromX: number, fromZ: number, by?: SimEnemy): void {
    if (!this.citadelOn || this.citadelHp <= 0) return;
    // Stage 3b: Stone ward lowers the hit and slows the enemy whose hit landed.
    const ward = tierOf(this.citadelTiers, 'earth');
    const dmg = amount * this.t.citadel.damageTakenMul * wardMul(ward, this.t);
    if (ward > 0 && by && by.hp > 0) {
      const w = this.t.citadel.powers.earth;
      by.wardSlowFrac = w.slowFrac;
      by.wardSlowT = w.slowSec;
    }
    const before = this.citadelHp;
    this.citadelHp = applyDamage(this.citadelHp, dmg);
    const lost = before - this.citadelHp;
    this.citadelDmgWave += lost;
    this.citadelDmgTotal += lost;
    this.citadelHitAngle = Math.atan2(fromZ - this.hold.z, fromX - this.hold.x);
    this.citadelHits = (this.citadelHits + 1) & 0xffff;
  }

  /**
   * Stage 3k: an enemy risen mid-map on The Coil (a boss summon, a priest's raise) gets The
   * Coil's speed and joins the nearest inward road; on the other maps it walks straight in, as
   * before 3k.
   */
  private coilSpawn(m: SimEnemy): void {
    if (this.map !== 'coil') return;
    m.speed *= this.speedMul;
    const net = this.layout.network!;
    const r = nearestRoad(net, m.x, m.z, this.rowRadii);
    m.prev = r < 0 ? -1 : net.from[r]!;
    m.node = r < 0 || isEnd(net, net.to[r]!) ? -1 : net.to[r]!;
  }

  /** Stage 3k: counts the enemies walking each link (from `prev` to `node`) into `traffic`. */
  private countTraffic(net: PathNetwork): void {
    const tr = this.traffic;
    tr.fill(0);
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      // On its road: heading for a point, not chasing a hero (its target is set later this tick).
      if (e.hp <= 0 || e.node < 0 || e.prev < 0 || (e.targetId !== null && e.targetId !== CITADEL_ID))
        continue;
      const out = net.roadsOut[e.prev]!;
      for (let k = 0; k < out.length; k++) {
        const r = out[k]!;
        if (net.to[r] === e.node) {
          tr[net.link[r]!]!++;
          break;
        }
      }
    }
  }

  /**
   * Stage 3j: the next road point once an enemy reaches `e.node` (−1: a road's end, walk straight
   * in). Stage 3k: no U-turn; at a real choice it leans toward the emptier link, and an outward
   * link uses up its one loopback. 3j's chains never draw a random number.
   */
  private nextRoadNode(net: PathNetwork, e: SimEnemy): number {
    const choice = choiceCount(net, e.prev, e.node) >= 2;
    const r = chooseRoad(net, e.prev, e.node, e.loopback, this.traffic, this.t.maps.coil.leanK, this.rngNext);
    if (r < 0) return -1;
    if (choice && net.linkOut[r]) e.loopback = true;
    e.prev = e.node;
    const n = net.to[r]!;
    return isEnd(net, n) ? -1 : n;
  }

  /**
   * Stage 3j: how close to the citadel (its reach distance) an enemy leaves its road and goes
   * straight in: within its attack reach, or for a ranged kind, where it would stop or shoot.
   */
  private roadEnd(e: SimEnemy): number {
    const E = this.t.enemies;
    if (keepsDistance(e.kind)) {
      const r = standoffOf(E, e.kind);
      return Math.max(r.keepDist, isShooter(e.kind) || e.kind === 'mortarMage' ? r.attackReach : 0);
    }
    return E[e.kind].attackReach * e.scale;
  }

  private stepEnemies(dt: number): void {
    const E = this.t.enemies;
    const items = this.enemies.items;
    const hold = this.t.ring.holdRadius;
    const decay = this.kvDecay;
    // Stage 3k: away from the wall's band of radii, the same solids without the wall circles.
    const bandL = bandSolids(this.enemySolids);
    const bandA = bandSolids(this.obstacles);
    // Stage 6a: above, the cliffs don't count.
    const upL = bandSolids(upList(this.enemySolids));
    const upA = bandSolids(upList(this.obstacles));
    // Stage 3c: a walled map routes enemies through its gates and keeps them on their side.
    const walled = this.layout.wall !== null;
    // Stage 3j: the roads (Citadel mode only). Stage 9: they still lead to the map centre; once the
    // hold point has moved, an enemy walks a road to its end and then straight in to the new spot.
    const net = this.roadsOn ? this.layout.network : null;
    const Pth = this.t.citadel.paths;
    // Summons spawned below join after this loop.
    const count = this.enemies.count;
    // Stage 3g: the behaviour rules.
    const Bh = E.behaviour;
    this.anyDowned = false;
    for (const h of this.heroList) if (h.status === 'downed') this.anyDowned = true;
    // Stage 3k: the enemies walking each link, counted once at the tick's start.
    if (net && net.linkCount > 0) this.countTraffic(net);
    for (let i = 0; i < count; i++) {
      const e = items[i]!;
      if (e.hp <= 0) continue;
      const k = E[e.kind];
      // Telegraph (stage 1e): only marked on the ground; nothing else happens to it.
      if (e.state === 'telegraph') {
        e.timer -= dt;
        if (e.timer <= 1e-9) {
          e.state = 'spawning';
          e.timer = k.spawnSec;
        }
        continue;
      }
      e.swingCd = Math.max(0, e.swingCd - dt);
      // Stage H4a: Freeze's timers run in any state (a collapsed revenant too).
      e.freezeT = Math.max(0, e.freezeT - dt);
      e.freezeVulnT = Math.max(0, e.freezeVulnT - dt);
      e.freezeSlowT = Math.max(0, e.freezeSlowT - dt);
      e.ultLockT = Math.max(0, e.ultLockT - dt);
      if (e.state === 'spawning') {
        e.timer -= dt;
        if (e.timer > 1e-9) continue;
        e.state = 'moving';
        e.targetable = true;
      }
      // Stage 3i: a collapsed revenant lies still (no walking, no swings, no push) until it rises.
      if (e.state === 'collapsed') {
        e.timer -= dt;
        if (e.timer <= 1e-9) this.rise(e);
        continue;
      }
      if (e.kind === 'boss') {
        // Immune to stun, blind, root and knockback (NOTES.md 2026-11-11). An ultimate's freeze
        // is the exception (stage H4a): it has its own timer.
        e.stunT = 0;
        e.blindT = 0;
        e.rootT = 0;
        e.kvx = 0;
        e.kvz = 0;
        e.slamCd = Math.max(0, e.slamCd - dt);
        this.checkSummons(e);
      }
      e.stunT = Math.max(0, e.stunT - dt);
      e.blindT = Math.max(0, e.blindT - dt);
      e.rootT = Math.max(0, e.rootT - dt);
      e.wallSlowT = Math.max(0, e.wallSlowT - dt);
      e.sapT = Math.max(0, e.sapT - dt);
      e.wardSlowT = Math.max(0, e.wardSlowT - dt);
      e.vulnT = Math.max(0, e.vulnT - dt);
      e.comboVulnT = Math.max(0, e.comboVulnT - dt);
      e.comboSlowT = Math.max(0, e.comboSlowT - dt);
      // Stage 3h: the block spark, the assassin's pick and its dash cooldown.
      e.blockT = Math.max(0, e.blockT - dt);
      e.pickT = Math.max(0, e.pickT - dt);
      e.dashCd = Math.max(0, e.dashCd - dt);
      e.lobSlowT = Math.max(0, e.lobSlowT - dt);
      e.tauntT = Math.max(0, e.tauntT - dt);
      if (e.tauntT <= 0) e.tauntId = null;
      e.aggroT = Math.max(0, e.aggroT - dt);
      // Stage 3l: the out-of-zone clock runs while it holds aggro (the zone zeroes it).
      if (e.aggroId !== null) e.outT += dt;
      // Blind (Steam burst) works like a stun: no walking, no swings, a wind-up is cancelled.
      const stunned = e.stunT > 1e-9 || e.blindT > 1e-9 || e.freezeT > 1e-9;
      const rooted = e.rootT > 1e-9;
      // The facing holds through a slam, and (stage 3h) an archer's aim and an assassin's tell and
      // dash, so the drawn line is where the shot or the dash goes.
      const locked =
        e.state === 'slamming' || e.state === 'aiming' || e.state === 'lunging' || e.state === 'dashing';

      const wasOnHero = e.targetId !== null && e.targetId !== CITADEL_ID;
      const target = this.targetFor(e);
      // Stage 3a: no hero target with the citadel on means the citadel.
      // 2026-12-02: on The Coil with the citadel off, no target on a road means walk it.
      const onCitadel =
        target === null && (this.citadelOn ? this.citadelHp > 0 : this.roadsOn && e.node >= 0);
      e.targetId = target ? target.id : onCitadel && this.citadelOn ? CITADEL_ID : null;
      // Stage 3j: back from a hero to the citadel, it rejoins the nearest road (JCCJ answer 5);
      // stage 3k: the nearest inward road, coming from its start (no U-turn back along it).
      // Stage 3l: on The Coil, a road in its own lane (never across a rock row).
      if (onCitadel && wasOnHero && net) {
        const r = nearestRoad(net, e.x, e.z, this.rowRadii, this.cliffs);
        e.prev = r < 0 ? -1 : net.from[r]!;
        e.node = r < 0 || isEnd(net, net.to[r]!) ? -1 : net.to[r]!;
      }
      let vx = 0;
      let vz = 0;
      let dist = Infinity;
      let dirX = 0;
      let dirZ = 0;
      // The facing it wants this tick (NaN: keep it), applied once below.
      let want = Number.NaN;
      if (target) {
        const dx = target.x - e.x;
        const dz = target.z - e.z;
        dist = Math.hypot(dx, dz);
        if (dist > 1e-6) {
          dirX = dx / dist;
          dirZ = dz / dist;
          if (!stunned && !locked) want = Math.atan2(dirX, dirZ);
        }
      } else if (onCitadel) {
        // Reach is measured to its surface, as if a hero stood there (NOTES.md 2026-11-21).
        const cx = e.x - this.hold.x;
        const cz = e.z - this.hold.z;
        const c = Math.hypot(cx, cz);
        dist = citadelReachDist(c, this.t);
        if (c > 1e-6) {
          dirX = -cx / c;
          dirZ = -cz / c;
          if (!stunned && !locked) want = Math.atan2(dirX, dirZ);
        }
        // With the citadel off (The Coil), there is nothing to reach: it walks its road to the end.
        if (!this.citadelOn) dist = Infinity;
        // Stage 3j: out of its reach of the citadel, it walks its road: on to the next point
        // within `advanceDist`, and straight in after the last bend (node −1).
        if (net && e.node >= 0 && dist > this.roadEnd(e)) {
          let wx = net.x[e.node]! - e.x;
          let wz = net.z[e.node]! - e.z;
          // Stage 3l: or already on the stretch after it (pushed past the bend in a crowd).
          if (
            wx * wx + wz * wz <= Pth.advanceDist * Pth.advanceDist ||
            pastNode(net, e.prev, e.node, e.x, e.z) ||
            this.overlaps(net.x[e.node]!, net.z[e.node]!, e.radius, this.pillars)
          ) {
            e.node = this.nextRoadNode(net, e);
            wx = e.node >= 0 ? net.x[e.node]! - e.x : -e.x;
            wz = e.node >= 0 ? net.z[e.node]! - e.z : -e.z;
          }
          const wd = Math.hypot(wx, wz);
          if (wd > 1e-6) {
            dirX = wx / wd;
            dirZ = wz / wd;
            if (!stunned && !locked) want = Math.atan2(dirX, dirZ);
          }
        }
      }
      // Stage 3c: on the other side of the wall from its target, an enemy walks the gate route and
      // never attacks (nothing reaches through the wall).
      let gated = false;
      if (walled && (target || onCitadel)) {
        const tx = target ? target.x : 0;
        const tz = target ? target.z : 0;
        if (gateRoute(this.layout, e.x, e.z, e.radius, tx, tz, this.way, this.t)) {
          gated = true;
          const wx = this.way.x - e.x;
          const wz = this.way.z - e.z;
          const wd = Math.hypot(wx, wz);
          if (wd > 1e-6) {
            dirX = wx / wd;
            dirZ = wz / wd;
            if (!stunned && !locked) want = Math.atan2(dirX, dirZ);
          }
          dist = Infinity;
        }
      }
      // Stage 3l: on The Coil, a hero across a rock row and out of its reach: through a gap. It
      // keeps `dist`, so a ranged kind still shoots over the row (and attacks the citadel when in
      // reach of it).
      // Walking straight at the citadel (no road: a rejoin onto a road's last stretch, a summon, a
      // hand-placed enemy) goes through the gaps too. Round 2 (found in the sim): so does one
      // whose next road point is across a row (knocked or pushed back out through a gap).
      const gx = target ? target.x : onCitadel && net && e.node >= 0 ? net.x[e.node]! : 0;
      const gz = target ? target.z : onCitadel && net && e.node >= 0 ? net.z[e.node]! : 0;
      if (
        !gated &&
        (target ? dist > this.roadEnd(e) : onCitadel) &&
        rowGapRoute(this.layout, e.x, e.z, gx, gz, this.way, this.t)
      ) {
        const wx = this.way.x - e.x;
        const wz = this.way.z - e.z;
        const wd = Math.hypot(wx, wz);
        if (wd > 1e-6) {
          dirX = wx / wd;
          dirZ = wz / wd;
          if (!stunned && !locked) want = Math.atan2(dirX, dirZ);
        }
      }
      // Stage 6a: across a cliff, by a ramp. A melee kind can't reach across; a kind that keeps
      // its distance shoots over the edge when in reach.
      if (this.cliffs && (target || onCitadel)) {
        const ranged = keepsDistance(e.kind);
        if (!ranged && target && this.across(e, target)) dist = Infinity;
        // Still on its road only while out of the citadel's reach (as above); else straight in.
        const onRoad = !target && net !== null && e.node >= 0 && dist > this.roadEnd(e);
        const cx = target ? target.x : onRoad ? net.x[e.node]! : 0;
        const cz = target ? target.z : onRoad ? net.z[e.node]! : 0;
        // A ranged that is about to shoot, or close enough to stand, keeps facing its target;
        // one that wants to get nearer takes the ramp.
        const stand = ranged ? standoffOf(E, e.kind) : null;
        // The last Mortar Mages walk in (stage M1), so their standoff is the shorter one.
        const keepAt =
          e.kind === 'mortarMage' && walksIn(this.enemies.count, this.allSpawned(), this.t)
            ? E.mortarMage.walkIn.dist
            : (stand?.keepDist ?? 0);
        const walks =
          !stand || (dist > keepAt && !(isShooter(e.kind) && dist <= stand.attackReach && e.swingCd <= 1e-9));
        if (e.state === 'moving' && walks && rampRoute(e.x, e.z, cx, cz, this.way, this.t, e.radius)) {
          const wx = this.way.x - e.x;
          const wz = this.way.z - e.z;
          const wd = Math.hypot(wx, wz);
          if (wd > 1e-6) {
            dirX = wx / wd;
            dirZ = wz / wd;
            if (!stunned && !locked) want = Math.atan2(dirX, dirZ);
          }
        }
      }
      // Stage H4b: a Rampart in the way is walked round (heroes, road points and the citadel
      // alike); with both ends closed it keeps walking into it.
      if (
        !gated &&
        this.pillars.length > 0 &&
        (target ? dist > this.roadEnd(e) : onCitadel && dist > this.roadEnd(e))
      ) {
        const onRoad = !target && net !== null && e.node >= 0;
        const px = target ? target.x : onRoad ? net.x[e.node]! : 0;
        const pz = target ? target.z : onRoad ? net.z[e.node]! : 0;
        if (rampartDetour(e.x, e.z, e.radius, px, pz, this.pillars, this.enemySolids, this.way)) {
          const wx = this.way.x - e.x;
          const wz = this.way.z - e.z;
          const wd = Math.hypot(wx, wz);
          if (wd > 1e-6) {
            dirX = wx / wd;
            dirZ = wz / wd;
            if (!stunned && !locked) want = Math.atan2(dirX, dirZ);
          }
        }
      }
      // Stage 3h: the shieldbearer turns at `turnDegPerSec`; every other kind at once.
      if (!Number.isNaN(want))
        e.facing =
          e.kind === 'shield'
            ? turnToward(e.facing, want, ((E.shield.turnDegPerSec * Math.PI) / 180) * dt)
            : want;
      const speed = e.speed * (1 - enemySlow(e)) * lobSlowMul(e.lobSlowT, this.t);

      if (stunned) {
        // A stun cancels a swing or a cast in progress (stage 3h: an aim, a tell or a dash too).
        if (
          e.state === 'winding' ||
          e.state === 'casting' ||
          e.state === 'aiming' ||
          e.state === 'lunging' ||
          e.state === 'dashing' ||
          // Stage H4a: only Freeze can stop the boss's slam (it is immune to stuns).
          e.state === 'slamming'
        ) {
          e.state = 'moving';
          e.dashLeft = 0;
        }
      } else if (e.state === 'winding') {
        e.timer -= dt;
        if (e.timer <= 1e-9) {
          if (target && target.status === 'standing' && dist <= k.hitReach * e.scale)
            this.hitHero(target, e.damage * this.sapOf(e), e);
          else if (onCitadel && dist <= k.hitReach * e.scale)
            this.hitCitadel(e.damage * this.sapOf(e), e.x, e.z, e);
          e.state = 'moving';
        }
      } else if (e.state === 'casting') {
        e.timer -= dt;
        if (e.timer <= 1e-9) {
          if (e.kind === 'mortarMage') {
            // Stage M1: the mark goes down where the cast locked; it lands whatever happens next.
            const u = this.lobs.spawn(
              'lob',
              e.lobX,
              e.lobZ,
              this.t.enemies.mortarMage.lob.delaySec,
              String(e.uid),
            );
            if (u) u.seq = e.level;
          } else if ((target || onCitadel) && dist > 1e-6) {
            const r = E.ranged;
            this.enemyBolts.spawn(
              e.x,
              e.z,
              dirX,
              dirZ,
              r.boltSpeed,
              r.boltRange,
              e.damage * this.sapOf(e),
              r.boltHitRadius,
              e.uid,
            );
          }
          e.state = 'moving';
        }
      } else if (e.state === 'aiming') {
        // Stage 3h: the archer's shot goes along its locked facing, whatever the target did.
        e.timer -= dt;
        if (e.timer <= 1e-9) {
          const a = E.archer;
          this.enemyBolts.spawn(
            e.x,
            e.z,
            Math.sin(e.facing),
            Math.cos(e.facing),
            a.boltSpeed,
            a.boltRange,
            e.damage * this.sapOf(e),
            a.boltHitRadius,
            e.uid,
            ENEMY_BOLT_LOOKS.arrow,
          );
          e.state = 'moving';
        }
      } else if (e.state === 'lunging') {
        e.timer -= dt;
        if (e.timer <= 1e-9) {
          e.state = 'dashing';
          e.dashLeft = E.assassin.dash.range;
          e.dashHit = false;
        }
      } else if (e.state === 'dashing') {
        // Stage 3h: along the locked line; a root, an obstacle, the end of its range or its
        // target (hit once) ends it.
        const D = E.assassin.dash;
        let step = rooted ? 0 : Math.min(D.speed * dt, e.dashLeft);
        const dx = e.dashDirX;
        const dz = e.dashDirZ;
        const tb =
          step > 0
            ? segmentBlocked(
                e.x,
                e.z,
                e.x + dx * step,
                e.z + dz * step,
                e.radius,
                solidsAround(bandL, e.x, e.z, step + e.radius + 0.5),
              )
            : -1;
        if (tb >= 0) {
          step *= tb;
          e.dashLeft = 0;
        }
        if (target && target.status === 'standing' && !target.away && !e.dashHit) {
          const s = alongSegment(e.x, e.z, dx, dz, step, target.x, target.z);
          const reach = k.attackReach * e.scale;
          if ((e.x + dx * s - target.x) ** 2 + (e.z + dz * s - target.z) ** 2 <= reach * reach) {
            this.hitHero(target, dashDamage(e.level, this.t) * this.sapOf(e), e);
            e.dashHit = true;
            step = s;
            e.dashLeft = 0;
          }
        }
        e.dashLeft = rooted ? 0 : Math.max(0, e.dashLeft - step);
        vx = (dx * step) / dt;
        vz = (dz * step) / dt;
        if (e.dashLeft <= 1e-9) e.state = 'moving';
      } else if (e.state === 'slamming') {
        e.timer -= dt;
        if (e.timer <= 1e-9) {
          this.slam(e);
          e.state = 'moving';
        }
      } else if (target || onCitadel) {
        if (keepsDistance(e.kind)) {
          // Stage 3h: the archer aims (a locked line) where the mage casts. Stage 3i: the bone
          // priest moves like them but never attacks.
          const r = standoffOf(E, e.kind);
          const mortar = e.kind === 'mortarMage';
          // Stage M1: the Mortar Mage's own cast (the spot covering the most heroes within reach);
          // with few enemies left it drops its standoff and walks in.
          const walkIn = mortar && walksIn(this.enemies.count, this.allSpawned(), this.t);
          const keep = walkIn ? E.mortarMage.walkIn.dist : r.keepDist;
          const back = walkIn ? 0 : r.backOffDist;
          if (mortar && e.swingCd <= 1e-9 && this.startLob(e)) {
            // The cast has begun.
          } else if (isShooter(e.kind) && dist <= r.attackReach && e.swingCd <= 1e-9) {
            e.state = e.kind === 'archer' ? 'aiming' : 'casting';
            e.timer = r.swingWindupSec;
            e.swingCd = r.swingIntervalSec;
          } else if (!rooted && dist < Infinity && !mortar && this.formationFor(e, target, r.keepDist)) {
            // Stage 3g: holds beyond the nearest brute (from its target); stops when there.
            const fx = this.formSpot.x - e.x;
            const fz = this.formSpot.z - e.z;
            const fd = Math.hypot(fx, fz);
            if (fd > Bh.formation.arrive) {
              vx = (fx / fd) * speed;
              vz = (fz / fd) * speed;
            }
          } else if (!rooted) {
            // Keeps its distance: in to `keepDist`, back off inside `backOffDist`.
            const s = dist > keep ? speed : dist < back ? -speed : 0;
            vx = dirX * s;
            vz = dirZ * s;
          }
        } else if (
          e.kind === 'assassin' &&
          e.dashCd <= 1e-9 &&
          target &&
          target.status === 'standing' &&
          dist <= E.assassin.dash.range
        ) {
          // Stage 3h: the tell; the dash line is locked now.
          e.state = 'lunging';
          e.timer = E.assassin.dash.tellSec;
          e.dashCd = E.assassin.dash.cooldownSec;
          e.dashDirX = dirX;
          e.dashDirZ = dirZ;
        } else if (e.kind === 'boss' && e.slamCd <= 1e-9 && dist <= E.boss.slam.radius) {
          e.state = 'slamming';
          e.timer = E.boss.slam.windupSec;
          e.slamCd = E.boss.slam.everySec;
        } else if (dist <= k.attackReach * e.scale) {
          // Stage 3g: over a hunted body it stands guard and never swings.
          if (e.swingCd <= 1e-9 && (!target || target.status === 'standing')) {
            e.state = 'winding';
            e.timer = k.swingWindupSec;
            e.swingCd = k.swingIntervalSec;
          }
        } else if (!rooted) {
          // Rooted (Mud): no walking, but swings above still start.
          vx = dirX * speed;
          vz = dirZ * speed;
        }
      }

      // Walk around an obstacle on the way (stage 2b); never around the citadel it attacks (3a).
      const walk = Math.hypot(vx, vz);
      if (walk > 1e-6 && e.state !== 'dashing') {
        steerAround(
          e.x,
          e.z,
          vx / walk,
          vz / walk,
          e.radius,
          this.t.arena.steerLookAhead,
          solidsAround(
            this.cliffs && isUp(e.x, e.z, this.t) ? upA : bandA,
            e.x,
            e.z,
            e.radius + this.t.arena.steerLookAhead + 0.5,
          ),
          this.tmp,
          onCitadel ? this.citadelObs : undefined,
        );
        vx = this.tmp.x * walk;
        vz = this.tmp.z * walk;
      }
      // Separation from other enemies (not from telegraph marks).
      const n = this.grid.query(e.x, e.z, e.radius + this.maxEnemyRadius);
      for (let q = 0; q < n; q++) {
        const j = this.grid.result[q]!;
        if (j === i) continue;
        const o = items[j]!;
        if (o.hp <= 0 || o.state === 'telegraph') continue;
        const dx = e.x - o.x;
        const dz = e.z - o.z;
        const min = e.radius + o.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-8 && !this.across(e, o)) {
          const d = Math.sqrt(d2);
          const f = (min - d) * 5;
          vx += (dx / d) * f;
          vz += (dz / d) * f;
        }
      }
      // Heroes are solid to enemies (a dashing Gale passes through).
      for (const h of this.heroList) {
        if (h.status === 'dead' || h.away || h.dashT > 0) continue;
        const dx = e.x - h.x;
        const dz = e.z - h.z;
        const min = e.radius + h.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-8 && !this.across(e, h)) {
          const d = Math.sqrt(d2);
          const f = (min - d) * 8;
          vx += (dx / d) * f;
          vz += (dz / d) * f;
        }
      }
      const x0 = e.x;
      const z0 = e.z;
      const wasOut = walled && outsideWall(this.layout, x0, z0);
      const kx = e.kvx * dt;
      const kz = e.kvz * dt;
      e.x += (vx + e.kvx) * dt;
      e.z += (vz + e.kvz) * dt;
      e.kvx *= decay;
      e.kvz *= decay;
      if (Math.abs(e.kvx) < 1e-4) e.kvx = 0;
      if (Math.abs(e.kvz) < 1e-4) e.kvz = 0;
      // Never left inside an obstacle: covers walking, the air pull and every knockback (stage 2b).
      // Tick budget stage (2026-12-07): the cell's solids, and no second pass after a pass that moved nothing.
      // Stage 6a: only a push carries it over the edge (never its own walk or the crowd's, and
      // never the boss); nothing climbs. An assassin's dash ends at the edge.
      let solidsL = bandL;
      let wasDown = false;
      if (this.cliffs) {
        wasDown = !isUp(x0, z0, this.t);
        const shoved = e.kind !== 'boss' && (kx !== 0 || kz !== 0) && !isUp(x0 + kx, z0 + kz, this.t);
        const step = cliffStep(e, x0, z0, shoved, this.t);
        if (step === CLIFF_STEP.fell) this.fall(e);
        else if (step === CLIFF_STEP.held && e.state === 'dashing') e.dashLeft = 0;
        if (isUp(e.x, e.z, this.t)) solidsL = upL;
      }
      const pushed = pushOutOfObstacles(e, e.radius, solidsAround(solidsL, e.x, e.z, e.radius + PUSH_SLACK));
      if (wasDown) cliffStep(e, x0, z0, false, this.t);
      if (walled) {
        // Stage 3c: overlapping wall circles take a second pass; a step that changed sides outside
        // a gate (a hard knockback, a crowd's push) is undone, with its knockback.
        if (pushed) pushOutOfObstacles(e, e.radius, solidsAround(bandL, e.x, e.z, e.radius + PUSH_SLACK));
        if (outsideWall(this.layout, e.x, e.z) !== wasOut && !inGateSpan(this.layout, e.x, e.z, 0, this.t)) {
          e.x = x0;
          e.z = z0;
          e.kvx = 0;
          e.kvz = 0;
        }
      }
      // Enemies stay off the hold platform and inside the map.
      const ring = this.layout.ring;
      const minR = hold + e.radius;
      const hx = e.x - this.hold.x;
      const hz = e.z - this.hold.z;
      const hd = Math.hypot(hx, hz);
      if (hd < minR && hd > 1e-6) {
        e.x = this.hold.x + hx * (minR / hd);
        e.z = this.hold.z + hz * (minR / hd);
      }
      const d = Math.hypot(e.x, e.z);
      if (d > ring.mapRadius + 4) {
        e.x *= (ring.mapRadius + 4) / d;
        e.z *= (ring.mapRadius + 4) / d;
      }
      // Stage H3: a step through a Wind wall slows (the boss too).
      for (let k = 0; k < this.walls.count; k++) {
        const w = this.walls.items[k]!;
        if (segmentsCross(x0, z0, e.x, e.z, w.x1, w.z1, w.x2, w.z2) < 0) continue;
        const u = this.t.heroes.zephyr.utility;
        e.wallSlowFrac = u.slowFrac;
        e.wallSlowT = u.slowSec;
      }
    }
    for (let i = 0; i < count; i++) {
      const e = items[i]!;
      if (e.summonsPending > 0) this.summon(e);
    }
    this.stepPriests(dt, count);
  }

  /**
   * Stage 3i: each risen bone priest (of the first `count`; the newly raised join next tick).
   * A collapsed revenant within `raise.radius` gets up at once; the pulse heals the hurt within
   * `heal.radius` (never the boss or itself) and waits for someone hurt; the raise takes the
   * youngest corpse in reach and waits for one (and for room under the cap). A stun or blind
   * holds the pulse and the raise; the cooldowns still run.
   */
  private stepPriests(dt: number, count: number): void {
    const P = this.t.enemies.priest;
    const items = this.enemies.items;
    const h2 = P.heal.radius * P.heal.radius + 1e-9;
    const r2 = P.raise.radius * P.raise.radius + 1e-9;
    for (let i = 0; i < count; i++) {
      const p = items[i]!;
      if (p.kind !== 'priest' || p.hp <= 0 || !p.targetable) continue;
      p.healCd = Math.max(0, p.healCd - dt);
      p.raiseCd = Math.max(0, p.raiseCd - dt);
      p.channelT = Math.max(0, p.channelT - dt);
      if (p.stunT > 1e-9 || p.blindT > 1e-9 || p.freezeT > 1e-9) continue;
      const heal = p.healCd <= 1e-9;
      let healed = false;
      for (let j = 0; j < count; j++) {
        const o = items[j]!;
        if (o === p || o.hp <= 0 || !o.targetable) continue;
        const d2 = (o.x - p.x) ** 2 + (o.z - p.z) ** 2;
        if (o.state === 'collapsed') {
          if (d2 <= r2) {
            this.rise(o);
            p.channelT = P.channelSec;
          }
          continue;
        }
        if (!heal || !priestHeals(o.kind) || o.hp >= o.maxHp || d2 > h2) continue;
        o.hp = priestHeal(o.hp, o.maxHp, this.t);
        healed = true;
      }
      if (healed) {
        p.healCd = P.heal.everySec;
        p.channelT = P.channelSec;
      }
      if (p.raiseCd > 1e-9) continue;
      const k = pickCorpse(this.corpses.items, this.corpses.count, p.x, p.z, this.simSec, this.t);
      if (k < 0) continue;
      const c = this.corpses.items[k]!;
      const E = this.t.enemies;
      const v = this.rng.range(E.speedVarMin, E.speedVarMax);
      const m = this.enemies.spawn(c.x, c.z, c.level, this.t, c.kind, v);
      if (!m) continue;
      this.coilSpawn(m);
      m.hp = m.maxHp * P.raise.hpFrac;
      this.corpses.release(k);
      p.raiseCd = P.raise.everySec;
      p.channelT = P.channelSec;
    }
  }

  /**
   * Stage 3g: a ranged's formation spot into `formSpot`, if a risen brute stands within
   * `formation.radius` of it (the nearest). The spot is beyond the brute from the target (a hero,
   * or the citadel: `keepDist` then measured to its surface).
   */
  private formationFor(e: SimEnemy, target: SimHero | null, keepDist: number): boolean {
    const F = this.t.enemies.behaviour.formation;
    const items = this.enemies.items;
    // Stage 3j (found in the sim): in a gate's passage a ranged walks on, and a brute on the other
    // side of the wall is no anchor; holding "beyond" it jammed the gate for good.
    const walled = this.layout.wall !== null;
    if (walled && inGateSpan(this.layout, e.x, e.z, 0, this.t)) return false;
    const eOut = walled && outsideWall(this.layout, e.x, e.z);
    // Stage 3k (found in the sim): on The Coil a ranged walking its road holds no formation.
    // "Beyond the brute, from the citadel's centre" means nothing on a winding road: a brute on
    // the loop's other way dragged rangeds past their own point, and a brute behind them at a
    // gate held them at the gate's edge for good. On the last straight (off the road) it holds.
    if (this.map === 'coil' && !target && e.node >= 0) return false;
    // Stage 6a: on a ramp a ranged walks on (holding there would jam it).
    const top = this.t.maps.plateau.radius;
    if (this.cliffs && isUp(e.x, e.z, this.t) && e.x * e.x + e.z * e.z > top * top) return false;
    const n = this.grid.query(e.x, e.z, F.radius);
    let best: SimEnemy | null = null;
    let bd = F.radius * F.radius;
    for (let q = 0; q < n; q++) {
      const o = items[this.grid.result[q]!]!;
      if (!isAnchor(o.kind) || o.hp <= 0 || !o.targetable) continue;
      if (walled && outsideWall(this.layout, o.x, o.z) !== eOut) continue;
      if (this.across(e, o)) continue;
      const d2 = (o.x - e.x) ** 2 + (o.z - e.z) ** 2;
      if (d2 <= bd) {
        bd = d2;
        best = o;
      }
    }
    if (!best) return false;
    return target
      ? formationSpot(target.x, target.z, best.x, best.z, keepDist, this.formSpot, this.t)
      : formationSpot(0, 0, best.x, best.z, keepDist - citadelReachDist(0, this.t), this.formSpot, this.t);
  }

  /** Stage 6a: an enemy that went off the Plateau's edge lands stunned. */
  private fall(e: SimEnemy): void {
    e.stunT = Math.max(e.stunT, this.t.maps.plateau.fallStunSec);
  }

  /** An enemy's damage factor under Sapping bolts (stage H2): 1 unless it was hit by a bolt lately. */
  private sapOf(e: SimEnemy): number {
    return e.sapT > 0 ? e.sapMul : 1;
  }

  /**
   * An enemy hit on a hero (swing, slam or bolt): Stone skin, flak and Bulwark apply. Stage H2:
   * when `attacker` is known and the hero is Bastion, Retribution deals a share of `amount` (the hit
   * before every reduction) back to it. Reflected damage goes through `damageEnemy`, which never reflects.
   */
  private hitHero(h: SimHero, amount: number, attacker?: SimEnemy): void {
    // Fortress: enemy hits × its factor for a hero inside a live dome.
    const dome = this.domeOver(h);
    const dmg =
      heroDamageTaken(amount, h.heroId, h.stoneSkinT > 0, h.flakT, h.auras, this.t) *
      (dome ? this.t.ultimates.fortress.damageTakenMul : 1);
    // Stage H4v: the dome flashes where the hit came from, a few times a second at most.
    if (dome && h.domeFxT <= 1e-9) {
      h.domeFxT = this.t.ultimates.fortress.hitFxEverySec;
      pushFx(this.fx, FX.domeHit, dome.x, dome.z, attacker?.x ?? h.x, attacker?.z ?? h.z);
    }
    if (attacker && h.heroId === 'bastion' && attacker.hp > 0)
      this.damageEnemy(
        attacker,
        amount * heroKit('bastion', h.level, this.t).passive.reflectFrac,
        h.id,
        true,
      );
    // Tidal guard (stage 2c) takes the hit after the multipliers, before HP.
    const absorbed = shieldAbsorb(dmg, h.shield);
    h.shield -= absorbed;
    const before = h.hp;
    h.hp = applyDamage(h.hp, dmg - absorbed);
    // Stage 2h: the full hit after the multipliers, minus what the shield took.
    this.numbers.taken(h.id, dmg - absorbed, true);
    // Soak XP (stage 2d): HP Bastion loses while Stone skin (his taunt) is up.
    if (h.heroId === 'bastion' && h.stoneSkinT > 0) this.grantXp(h, (before - h.hp) * this.t.xp.perSoakHp);
  }

  /** The boss's slam lands: every standing hero within the radius is hit and knocked back. */
  private slam(e: SimEnemy): void {
    const s = this.t.enemies.boss.slam;
    // Stage 3a: the citadel takes the slam when its surface is within the radius.
    if (
      this.citadelOn &&
      Math.hypot(e.x - this.hold.x, e.z - this.hold.z) - this.t.ring.holdRadius <= s.radius
    )
      this.hitCitadel(s.damage * this.sapOf(e), e.x, e.z, e);
    for (const h of this.heroList) {
      if (h.status !== 'standing' || h.away) continue;
      const dx = h.x - e.x;
      const dz = h.z - e.z;
      const d = Math.hypot(dx, dz);
      // Stage 6a: the slam stays on the boss's level.
      if (d > s.radius || this.across(e, h)) continue;
      this.hitHero(h, s.damage * this.sapOf(e), e);
      const ux = d > 1e-6 ? dx / d : Math.sin(e.facing);
      const uz = d > 1e-6 ? dz / d : Math.cos(e.facing);
      let k = s.knockback;
      if (this.layout.wall) {
        // Stage 3c: the knockback stops at the wall (a 4 m jump would carry a hero through it);
        // stage 3l: and at The Coil's rock rows.
        const f = segmentBlocked(h.x, h.z, h.x + ux * k, h.z + uz * k, h.radius, this.knockStops);
        if (f >= 0) k *= f;
      }
      // Stage 6a: below, the knockback stops at the cliff; above, it throws a hero off.
      if (this.cliffs && !isUp(h.x, h.z, this.t)) {
        const f = segmentBlocked(h.x, h.z, h.x + ux * k, h.z + uz * k, h.radius, this.obstacles);
        if (f >= 0) k *= f;
      }
      const x0 = h.x;
      const z0 = h.z;
      h.x += ux * k;
      h.z += uz * k;
      if (this.cliffs) cliffStep(h, x0, z0, true, this.t);
      // Out of obstacles, off the hold platform, inside the map (stage 2b).
      constrainToArena(h, this.layout.ring, h.radius, this.obstacles, this.hold);
    }
  }

  /** Each HP threshold the boss has crossed queues one burst of rushers (once each). */
  private checkSummons(e: SimEnemy): void {
    const s = this.t.enemies.boss.summon;
    while (e.summonsFired < s.atHpFrac.length && e.hp <= e.maxHp * s.atHpFrac[e.summonsFired]!) {
      e.summonsFired++;
      e.summonsPending += s.count;
    }
  }

  /** Summoned rushers rise around the boss (no telegraph), within the enemy cap. */
  private summon(e: SimEnemy): void {
    const E = this.t.enemies;
    const r = e.radius + 1.5;
    for (let i = 0; i < e.summonsPending; i++) {
      const a = this.rng.next() * Math.PI * 2;
      const v = this.rng.range(E.speedVarMin, E.speedVarMax);
      const m = this.enemies.spawn(
        e.x + Math.cos(a) * r,
        e.z + Math.sin(a) * r,
        e.level,
        this.t,
        'rusher',
        v,
      );
      if (!m) break;
      this.coilSpawn(m);
      pushOutOfObstacles(m, m.radius, levelList(this.enemySolids, e.x, e.z, this.t));
      // Stage 6a: nor on the other side of a cliff.
      if (this.across(e, m)) {
        m.x = e.x;
        m.z = e.z;
      }
      // Stage 3c: a summon never rises on the other side of the wall from the boss.
      if (this.layout.wall && outsideWall(this.layout, m.x, m.z) !== outsideWall(this.layout, e.x, e.z)) {
        m.x = e.x;
        m.z = e.z;
      }
    }
    e.summonsPending = 0;
  }

  /** Enemy bolts fly straight and hit the first standing hero they touch. */
  private stepEnemyBolts(dt: number): void {
    const items = this.enemyBolts.items;
    for (let i = this.enemyBolts.count - 1; i >= 0; i--) {
      const b = items[i]!;
      const step = b.speed * dt;
      const ox = b.x;
      const oz = b.z;
      b.x += b.dirX * step;
      b.z += b.dirZ * step;
      b.travelled += step;
      // Blocked by an obstacle (stage 2b): it stops at the hit point and can still hit there.
      let tb = segmentBlocked(ox, oz, b.x, b.z, 0, this.shotObstacles);
      // Or by a Wind wall (stage 2c), whichever comes first. A wall stops it dead: it hits nobody,
      // even a hero standing just behind the wall.
      let walled = false;
      for (let k = 0; k < this.walls.count; k++) {
        const w = this.walls.items[k]!;
        const tw = segmentsCross(ox, oz, b.x, b.z, w.x1, w.z1, w.x2, w.z2);
        if (tw >= 0 && (tb < 0 || tw < tb)) {
          tb = tw;
          walled = true;
        }
      }
      if (walled) {
        this.enemyBolts.release(i);
        continue;
      }
      // Stage 3a: is the citadel what stopped it (the first thing on the path)?
      const tc = this.citadelOn && tb >= 0 ? segmentBlocked(ox, oz, b.x, b.z, 0, this.citadelOnly) : -1;
      const atCitadel = tc >= 0 && tc <= tb + 1e-9;
      if (tb >= 0) {
        b.x = ox + (b.x - ox) * tb;
        b.z = oz + (b.z - oz) * tb;
      }
      let hit = false;
      for (const h of this.heroList) {
        if (h.status !== 'standing' || h.away) continue;
        const r = h.radius + b.hitRadius;
        if ((h.x - b.x) ** 2 + (h.z - b.z) ** 2 <= r * r) {
          this.hitHero(h, b.damage, this.shooterOf(b.shooterUid));
          hit = true;
          break;
        }
      }
      // A hero at the stop point takes it first.
      if (!hit && atCitadel) this.hitCitadel(b.damage, b.x, b.z, this.shooterOf(b.shooterUid));
      if (hit || tb >= 0 || b.travelled >= b.range) this.enemyBolts.release(i);
    }
  }

  /** Stage 2c: Wind walls count down, then go. */
  private stepWalls(dt: number): void {
    for (let i = this.walls.count - 1; i >= 0; i--) {
      const w = this.walls.items[i]!;
      w.remaining -= dt;
      if (w.remaining <= 1e-9) this.walls.release(i);
    }
  }

  /**
   * Burns (Kindle, Kindling, Flashpoint, Flame step's trail: the one burn slot ticks down), and the
   * damage in Ember's aura (2026-12-04): once per enemy, on top of a burn.
   */
  private stepBurns(dt: number): void {
    const items = this.enemies.items;
    for (let i = 0; i < this.enemies.count; i++) {
      const e = items[i]!;
      e.heated = false;
      if (e.hp <= 0 || !e.targetable) continue;
      // The strongest Ember around gives the damage and gets its kills.
      const lvl = heatLevel(e.x, e.z, this.heroList, this.t, this.heatOut);
      if (lvl > 0) {
        e.heated = true;
        const dps = heroKit('ember', lvl, this.t).aura.dps;
        this.damageEnemy(e, dps * dt, this.heroList[this.heatOut.index]!.id, true);
      }
      if (e.burnT <= 0 || e.hp <= 0) continue;
      this.damageEnemy(e, e.burnDps * Math.min(dt, e.burnT), e.burnBy, true);
      e.burnT -= dt;
      if (e.burnT <= 1e-9) e.burnT = 0;
    }
  }

  /**
   * A hero bolt's passive on the enemy it hit, by the kit that fired it: Kindle, Sapping bolts, and
   * (stage 2c) Shrapnel and Ricochet. Never for gun shots.
   */
  private boltPassive(p: SimProjectile, e: SimEnemy): void {
    if (p.citadel) {
      // Stage 3b: a Firebolt burns, credited to nobody.
      if (e.hp <= 0) return;
      const f = this.t.citadel.powers.fire;
      this.ignite(e, f.burnDps, f.burnSec, '');
      return;
    }
    switch (p.kit) {
      case 'ember': {
        if (e.hp <= 0) return;
        const k = heroKit('ember', p.level, this.t).passive;
        this.ignite(e, k.burnDps, k.burnSec, p.ownerId);
        return;
      }
      case 'tide': {
        if (e.hp <= 0) return;
        // Sapping bolts (stage H2): the enemy deals less for a while (the boss too).
        const u = heroKit('tide', p.level, this.t).passive;
        e.sapMul = u.damageDealtMul;
        e.sapT = u.sec;
        return;
      }
      case 'quarry': {
        // The firing hero counts its hits (a bolt still in flight after a switch or a leave: none).
        const h = this.heroes.get(p.ownerId);
        if (!h || h.heroId !== 'quarry') return;
        const hp = heroKit('quarry', p.level, this.t).passive;
        h.heavyCount++;
        if (h.heavyCount < hp.every) return;
        h.heavyCount = 0;
        // Shrapnel (stage H2): the other risen enemies near the one hit take a share (credited to Quarry).
        const items = this.enemies.items;
        const r2 = hp.splashRadius * hp.splashRadius;
        for (let i = 0; i < this.enemies.count; i++) {
          const o = items[i]!;
          if (o === e || !o.targetable || o.hp <= 0) continue;
          if ((o.x - e.x) ** 2 + (o.z - e.z) ** 2 <= r2)
            this.damageEnemy(o, p.damage * hp.splashFrac, p.ownerId, true);
        }
        return;
      }
      case 'zephyr': {
        if (p.bounced) return;
        const r = heroKit('zephyr', p.level, this.t).passive;
        // The nearest other risen enemy within `radius` of the one hit.
        const items = this.enemies.items;
        let best: SimEnemy | null = null;
        let bd = r.radius * r.radius;
        for (let i = 0; i < this.enemies.count; i++) {
          const o = items[i]!;
          if (o === e || !o.targetable || o.hp <= 0) continue;
          const d2 = (o.x - e.x) ** 2 + (o.z - e.z) ** 2;
          if (d2 <= bd) {
            bd = d2;
            best = o;
          }
        }
        if (!best) return;
        const dx = best.x - p.x;
        const dz = best.z - p.z;
        const len = Math.hypot(dx, dz);
        if (len < 1e-6) return;
        const b = this.projectiles.spawn(
          p.ownerId,
          p.kit,
          p.x,
          p.z,
          dx / len,
          dz / len,
          p.speed,
          r.radius + best.radius,
          p.damage * r.damageFrac,
          p.hitRadius,
        );
        if (b) {
          b.bounced = true;
          b.ignoreUid = e.uid;
          b.level = p.level;
          // Stage H3: a bolt that crossed a Wind wall keeps its bonus on the jump.
          b.windBonus = p.windBonus;
        }
        return;
      }
      default:
        return;
    }
  }

  private stepProjectiles(dt: number): void {
    const items = this.projectiles.items;
    const enemies = this.enemies.items;
    for (let i = this.projectiles.count - 1; i >= 0; i--) {
      const p = items[i]!;
      const step = p.speed * dt;
      const ox = p.x;
      const oz = p.z;
      p.x += p.dirX * step;
      p.z += p.dirZ * step;
      p.travelled += step;
      // Hero bolts and gun shots are blocked (stage 2b): stopped at the hit point, which may still hit.
      const tb = segmentBlocked(ox, oz, p.x, p.z, 0, this.shotObstacles);
      if (tb >= 0) {
        p.x = ox + (p.x - ox) * tb;
        p.z = oz + (p.z - oz) * tb;
      }
      if (p.windBonus === 0 && !p.gun && !p.rocket && !p.turret && !p.citadel) this.windCross(p, ox, oz);
      let hit = false;
      const n = this.grid.query(p.x, p.z, this.boltReach);
      for (let k = 0; k < n; k++) {
        const e = enemies[this.grid.result[k]!]!;
        if (!e.targetable || e.hp <= 0 || e.uid === p.ignoreUid) continue;
        const r = e.radius + p.hitRadius;
        if ((e.x - p.x) ** 2 + (e.z - p.z) ** 2 <= r * r) {
          hit = true;
          // Stage 3h: a shieldbearer stops it from the front: no damage, no passive (a rocket
          // still bursts below).
          if (e.kind === 'shield' && shieldBlocks(e.facing, p.dirX, p.dirZ, this.t.enemies.shield.arcDeg)) {
            e.blockT = this.t.enemies.shield.blockFxSec;
            break;
          }
          // Stage 3d: a rocket's damage is all in its burst. Stage H2: Kindled fury's bonus (a
          // burning enemy, seen before this hit's Kindling) adds to Rockfall's.
          const fury = e.burnT > 0 ? p.furyBurn : p.furyOther;
          if (!p.rocket) this.damageEnemy(e, p.damage, p.ownerId, false, '', fury + p.windBonus);
          // The passives run on a bolt's first hit only (stage H2); Kindling burns first.
          if (!p.gun && !p.pierced) {
            if (p.kindleSec > 0 && e.hp > 0) this.ignite(e, p.kindleDps, p.kindleSec, p.ownerId);
            this.boltPassive(p, e);
          }
          // Piercing winds (stage H2): on through the first enemy, once, at a share of the damage.
          if (p.pierce > 0 && !p.pierced && tb < 0 && p.travelled < p.range) {
            p.pierced = true;
            p.damage *= p.pierce;
            p.ignoreUid = e.uid;
            hit = false;
          }
          break;
        }
      }
      if (hit || tb >= 0 || p.travelled >= p.range) {
        if (p.rocket) this.rocketBurst(p.x, p.z, p.ownerId);
        this.projectiles.release(i);
      }
    }
  }

  /** Stage H3: an allied basic bolt through a Wind wall hits harder, once. */
  private windCross(p: SimProjectile, ox: number, oz: number): void {
    for (let k = 0; k < this.walls.count; k++) {
      const w = this.walls.items[k]!;
      if (segmentsCross(ox, oz, p.x, p.z, w.x1, w.z1, w.x2, w.z2) < 0) continue;
      p.windBonus = this.t.heroes.zephyr.utility.boltBonus;
      return;
    }
  }

  private removeDeadEnemies(): void {
    const items = this.enemies.items;
    for (let i = this.enemies.count - 1; i >= 0; i--) {
      const e = items[i]!;
      if (e.hp > 0) continue;
      if (e.kind === 'boss') {
        this.bossKills++;
        this.events.push({ type: 'bossKilled' });
      } else if (e.state !== 'telegraph') {
        // Stage 3i: a corpse for the bone priest (a mark that never rose leaves none).
        this.corpses.add(e.x, e.z, e.kind, e.level, this.simSec);
      }
      this.enemies.release(i);
    }
  }

  /** Events for status changes since the last tick; downs and revives count (stage 1f). */
  private emitStatusChanges(): void {
    const list = this.heroList;
    for (let j = 0; j < list.length; j++) {
      const h = list[j]!;
      if (h.status === h.prevStatus) continue;
      if (h.status === 'downed') {
        this.events.push({ type: 'heroDowned', id: h.id });
        h.stats.downs++;
      } else if (h.status === 'dead') this.events.push({ type: 'heroDied', id: h.id });
      else {
        this.events.push({ type: 'heroRevived', id: h.id });
        // Every hero who worked on this body in the revive step that stood it up.
        for (let i = 0; i < list.length; i++) {
          if (reviveTargetOf(i) !== j) continue;
          list[i]!.stats.revives++;
          this.grantXp(list[i]!, this.t.xp.revive);
        }
      }
      h.prevStatus = h.status;
    }
  }

  /** Stage 3g: the wave's flank sides, picked when its queue is ready (`WaveDirector.onPrepare`). */
  private readonly planFlank = (): void => {
    // Stage 3j: Citadel mode on Open field picks 2 or 3 of its 3 road sides, like the gates.
    const fixed = this.layout.wall ? this.layout.gates.length : this.layout.sides.length;
    this.flankCount =
      fixed > 0
        ? pickFlankGates(this.rngNext, fixed, this.flankGates, this.t)
        : pickFlankSides(this.rngNext, this.flankSides, this.t);
  };

  private readonly spawnOne = (level: number, kind: EnemyKind, index: number): boolean => {
    const E = this.t.enemies;
    let x: number;
    let z: number;
    // Stage 3j: the road it walks (Citadel mode); −1 for none.
    let node = -1;
    const net = this.roadsOn ? this.layout.network : null;
    // Stage 3g: spawn i of the wave comes from flank side i mod k.
    const side = this.flankCount > 0 ? index % this.flankCount : -1;
    if (this.layout.wall) {
      // Stage 3c: outside the wall, at a gate (stage 3g: the side's gate).
      spawnSpot(this.layout, this.rngNext, this.spot, this.t, side >= 0 ? this.flankGates[side]! : -1);
      x = this.spot.x;
      z = this.spot.z;
      if (net) node = net.entries[nearestGate(this.layout, x, z)] ?? -1;
    } else if (net) {
      // Stage 3j: at its side's road mouth, within `mouthJitter`.
      const road =
        net.entries[side >= 0 ? this.flankGates[side]! : Math.floor(this.rngNext() * net.entries.length)]!;
      const a = this.rngNext() * Math.PI * 2;
      const j = this.t.citadel.paths.mouthJitter * Math.sqrt(this.rngNext());
      x = net.x[road]! + Math.cos(a) * j;
      z = net.z[road]! + Math.sin(a) * j;
      node = road;
    } else {
      const a =
        side >= 0 ? flankAngle(this.flankSides[side]!, this.rngNext, this.t) : this.rng.next() * Math.PI * 2;
      const r = this.rng.range(this.t.waves.spawnRadiusMin, this.t.waves.spawnRadiusMax);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }
    const v = this.rng.range(E.speedVarMin, E.speedVarMax);
    // Stage 2g: a later boss (endless) also gets × bossHpMulPerBoss per earlier boss; 1 on wave 10.
    // Stage 7: in Holdout it is × 1.25 per earlier boss minute (level = the minute).
    const bossMul = isHoldout(this.mode) ? holdoutBossHpMul(level, this.t) : bossHpMul(level, this.t.waves);
    const hpMul = kind === 'boss' ? playerFactor(this.heroes.size, this.t.waves) * bossMul : 1;
    const e = this.enemies.spawn(x, z, level, this.t, kind, v, hpMul, true);
    if (e) {
      e.node = node;
      // Stage 3k: × The Coil's speed (1 elsewhere).
      e.speed *= this.speedMul;
    }
    if (e && kind === 'boss') this.events.push({ type: 'bossSpawned' });
    return e !== null;
  };

  /** The wave is all spawned (the Mortar Mage walks in); never in Holdout, which has no wave end. */
  private allSpawned(): boolean {
    return !isHoldout(this.mode) && this.waves.spawned >= this.waves.total;
  }

  private stepWaves(dt: number): void {
    let standing = 0;
    for (const h of this.heroList) if (h.status === 'standing') standing++;
    if (isHoldout(this.mode)) {
      const m = this.holdout.step(
        dt,
        this.simSec,
        this.enemies.count,
        this.heroes.size,
        standing,
        this.spawnOne,
      );
      if (m === 'minute') {
        // Stage 7: the citadel's repair comes at each minute step instead of each wave's end.
        if (this.citadelOn) this.citadelHp += citadelRepair(this.citadelHp, this.citadelMaxHp, this.t);
        this.events.push({ type: 'waveStarted', wave: this.holdout.wave });
      }
      return;
    }
    const r = this.waves.step(dt, this.enemies.count, this.heroes.size, standing, this.spawnOne);
    if (r === 'cleared') {
      // Stage 3j: the citadel gets `repairFrac` of its max back (capped) at each wave's end.
      const repair = this.citadelOn ? citadelRepair(this.citadelHp, this.citadelMaxHp, this.t) : 0;
      this.citadelHp += repair;
      this.events.push({
        type: 'waveCleared',
        wave: this.waves.wave,
        citadelDamage: this.citadelOn ? Math.round(this.citadelDmgWave) : undefined,
        citadelRepair: this.citadelOn ? Math.round(repair) : undefined,
      });
      this.citadelDmgWave = 0;
      // Stage 9: the hold point jumps to the announced site; the break is longer to walk there.
      if (this.holdMoves && this.nextHold && holdMoveAfterWave(this.waves.wave, this.t)) {
        this.moveHold(this.nextHold);
        this.nextHold = null;
        this.waves.breakTimer += this.t.movingHold.breakExtraSec;
        this.events.push({ type: 'holdMoved', wave: this.waves.wave, x: this.hold.x, z: this.hold.z });
      }
    } else if (r === 'started') {
      this.events.push({ type: 'waveStarted', wave: this.waves.wave });
      if (this.holdMoves && announcesAtWave(this.waves.wave, this.t)) {
        this.nextHold = nextHoldSite(this.hold, this.rng.next(), this.t);
        this.events.push({
          type: 'holdAnnounced',
          wave: this.waves.wave,
          x: this.nextHold.x,
          z: this.nextHold.z,
        });
      }
    }
  }

  /** Stage 9: puts the hold platform (and the citadel's solid) at `p`; rebuilds every list that holds it. */
  private moveHold(p: HoldPos): void {
    this.hold = { x: p.x, z: p.z };
    this.citadelObs = citadelObstacle(this.t, this.hold);
    this.citadelOnly = [this.citadelObs];
    this.baseObstacles = obstaclesFor(this.citadelOn, this.t, this.layout, this.hold);
    this.rebuildPillars();
  }

  private checkRunEnd(): void {
    if (this.heroList.length === 0) return;
    // The boss first: a boss kill in the same tick as the wipe is a team win (BRIEF.md 1e), and
    // in the tick the citadel falls too (stage 3a); then the fall; then nobody standing.
    const won = (this.mode === 'waves' && this.bossKills > 0) || holdoutWon(this.simSec, this.mode, this.t);
    const fell = this.citadelOn && this.citadelHp <= 0;
    let standing = false;
    for (const h of this.heroList) if (h.status === 'standing') standing = true;
    const result = runOutcome(won, fell, standing);
    if (result === null) return;
    this.result = result;
    if (result === 'fell') this.events.push({ type: 'citadelFell', wave: this.wave });
    this.phase = 'ended';
    this.enemyBolts.clear();
    this.projectiles.clear();
    this.zones.clear();
    this.combos.clear();
    this.shells.clear();
    this.walls.clear();
    this.events.push({
      type: 'runEnded',
      wave: this.wave,
      durationSec: Math.round((this.nowMs - this.startMs) / 1000),
      result: this.result,
      citadelDamage: this.citadelOn ? Math.round(this.citadelDmgTotal) : undefined,
    });
  }
}

/** The tuning block of a kind that keeps its distance (mage, archer, priest, Mortar Mage). */
function standoffOf(E: Tuning['enemies'], kind: EnemyKind) {
  return kind === 'archer'
    ? E.archer
    : kind === 'priest'
      ? E.priest
      : kind === 'mortarMage'
        ? E.mortarMage
        : E.ranged;
}

function statsRow(h: SimHero, left = false): PlayerStats {
  const st = h.stats;
  return {
    name: h.name,
    hero: h.heroId,
    color: h.color,
    kills: st.kills,
    combos: st.combos,
    revives: st.revives,
    downs: st.downs,
    left,
  };
}
