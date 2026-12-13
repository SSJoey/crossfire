import { schema, t, type SchemaType } from '@colyseus/schema';

/** A person in the lobby (not the host page). */
export const PlayerState = schema(
  {
    name: t.string().default(''),
    ready: t.boolean().default(false),
    /** Added from the host page (marked by the server, never by the client). */
    bot: t.boolean().default(false),
    /** Picked hero id (stage 1b). */
    hero: t.string().default('ember'),
    /** Stage 1f: index into PLAYER_COLORS (ground ring, name tag), given at join. */
    color: t.uint8().default(0),
    /** Stage 1f: false while the player's connection is down and their seat waits. */
    connected: t.boolean().default(true),
  },
  'PlayerState',
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const HeroState = schema(
  {
    name: t.string().default(''),
    x: t.float32().default(0),
    z: t.float32().default(0),
    facing: t.angle(),
    hp: t.float32().default(0),
    maxHp: t.float32().default(0),
    status: t.string().default('standing'),
    bleedOut: t.float32().default(0),
    reviveProgress: t.float32().default(0),
    /** Last input applied, for the owner's prediction reconciliation. */
    lastSeq: t.uint32().default(0),
    /** Hero id (stage 1b). */
    hero: t.string().default('ember'),
    /** Q and E cooldowns left (s), for the HUD. */
    qCd: t.float32().default(0),
    eCd: t.float32().default(0),
    /** Bastion's Stone skin is up. */
    stoneSkin: t.boolean().default(false),
    /** Gale is dashing. */
    dashing: t.boolean().default(false),
    /** What the hero last did ('attack', 'q', 'e', 'r', 'gun', 'mortar'), with a counter. */
    act: t.string().default(''),
    actSeq: t.uint8().default(0),
    /** Stage 1d: the unused crate in the slot ('' = empty), and an armed gun or mortar. */
    crate: t.string().default(''),
    armed: t.string().default(''),
    /** Gun shots left. */
    ammo: t.uint8().default(0),
    /** Flak vest time left (s). */
    flakT: t.float32().default(0),
    /**
     * Stage 1d.3: the ally auras this hero stands in (`AURA_BITS` in the low byte). Stage 2d: uint8
     * → uint32, with each kind's level packed above it (`auraLevel` in shared/rules/auras.ts).
     */
    auras: t.uint32().default(0),
    /** Stage 2c: Surge's Tidal guard shield points left (0 = none). */
    shield: t.float32().default(0),
    /** Stage 2d: the hero's level (1 to 3) and this run's XP (computed by the server only). */
    level: t.uint8().default(1),
    xp: t.float32().default(0),
    /** Stage 2e: the ultimate's cooldown left (s), and an active Inferno or Flurry's time left. */
    uCd: t.float32().default(0),
    ultT: t.float32().default(0),
    /** Stage H4b: Flurry's return point (meaningful while a Gale's `ultT` runs). */
    flurryX: t.float32().default(0),
    flurryZ: t.float32().default(0),
    /** Stage 3d: amphetamines time left (s), and what my magnet is pulling (`PULL_KINDS`). */
    ampT: t.float32().default(0),
    pullKind: t.uint8().default(0),
    /** Stage 3d: where the pulled target is (the client's magnet line), while `pullKind` is set. */
    pullX: t.float32().default(0),
    pullZ: t.float32().default(0),
  },
  'HeroState',
);
export type HeroState = SchemaType<typeof HeroState>;

export const EnemyState = schema(
  {
    x: t.float32().default(0),
    z: t.float32().default(0),
    facing: t.angle(),
    hp: t.float32().default(0),
    maxHp: t.float32().default(0),
    level: t.uint16().default(1),
    scale: t.float32().default(1),
    state: t.string().default('spawning'),
    /** Status effects for visuals: ENEMY_FX bits (slowed, stunned, burning). */
    fx: t.uint16().default(0),
    /** Stage 1e: index into ENEMY_KINDS (rusher, brute, ranged, boss; stage 3h: shield, archer, assassin). */
    kind: t.uint8().default(0),
  },
  'EnemyState',
);
export type EnemyState = SchemaType<typeof EnemyState>;

export const BoltState = schema(
  {
    x: t.float32().default(0),
    z: t.float32().default(0),
    dirX: t.float32().default(0),
    dirZ: t.float32().default(0),
    /** The firing hero's element, as `elementIndex` (stage 1b.2: bolt colour). */
    element: t.uint8().default(0),
    /** A gun shot (stage 1d). */
    gun: t.boolean().default(false),
    /** Stage 3d: the look: 0 a bolt or gun shot, 1 a rocket, 2 a sentry turret's bolt, 3 a Firebolt (`BOLT_LOOKS`). */
    look: t.uint8().default(0),
  },
  'BoltState',
);
export type BoltState = SchemaType<typeof BoltState>;

/** A Q zone on the ground (stage 1b). */
export const ZoneState = schema(
  {
    x: t.float32().default(0),
    z: t.float32().default(0),
    element: t.string().default('fire'),
    /** Stage 2c: the zone id (`ZONE_IDS`), so the client can tell the zones apart. */
    zone: t.string().default('fire'),
    /** Seconds left. */
    remaining: t.float32().default(0),
    /** The caster's session id (stage 1c: the client's combo-ready cue skips my own zones). */
    owner: t.string().default(''),
    /** Fused into a combo: fading out, cannot fuse again. */
    fused: t.boolean().default(false),
  },
  'ZoneState',
);
export type ZoneState = SchemaType<typeof ZoneState>;

/** A fused combo (stage 1c). */
export const ComboState = schema(
  {
    /** A ComboId from shared/heroes.ts. */
    kind: t.string().default('steam'),
    /** line, burst or zone. */
    shape: t.string().default('zone'),
    x: t.float32().default(0),
    z: t.float32().default(0),
    /** Unit direction of a line. */
    dirX: t.float32().default(0),
    dirZ: t.float32().default(1),
    /** Seconds left. */
    remaining: t.float32().default(0),
    /** The older zone's owner, then the newer one's (names at cast time). */
    nameA: t.string().default(''),
    nameB: t.string().default(''),
  },
  'ComboState',
);
export type ComboState = SchemaType<typeof ComboState>;

/** A crate on the ground (stage 1d). */
export const CrateState = schema(
  {
    /** A PickupId. */
    kind: t.string().default('gun'),
    x: t.float32().default(0),
    z: t.float32().default(0),
  },
  'CrateState',
);
export type CrateState = SchemaType<typeof CrateState>;

/** Stage 3d: a sentry turret: its owner (a player id, for the ring colour), place, aim and time left. */
export const TurretState = schema(
  {
    owner: t.string().default(''),
    x: t.float32().default(0),
    z: t.float32().default(0),
    facing: t.angle(),
    remaining: t.float32().default(0),
  },
  'TurretState',
);
export type TurretState = SchemaType<typeof TurretState>;

/** A mortar shell on its way down (stage 1d). */
export const ShellState = schema(
  {
    x: t.float32().default(0),
    z: t.float32().default(0),
    /** Seconds until it lands. */
    remaining: t.float32().default(0),
  },
  'ShellState',
);
export type ShellState = SchemaType<typeof ShellState>;

/** A dead player's support flare (stage 1f): a ping, no gameplay effect. */
export const FlareState = schema(
  {
    x: t.float32().default(0),
    z: t.float32().default(0),
    /** Seconds left. */
    remaining: t.float32().default(0),
    name: t.string().default(''),
    /** The flarer's colour (index into PLAYER_COLORS). */
    color: t.uint8().default(0),
  },
  'FlareState',
);
export type FlareState = SchemaType<typeof FlareState>;

/** A ranged skeleton's bolt (stage 1e). */
export const EnemyBoltState = schema(
  {
    x: t.float32().default(0),
    z: t.float32().default(0),
    dirX: t.float32().default(0),
    dirZ: t.float32().default(0),
    /** Stage 3h: `ENEMY_BOLT_LOOKS` (0 a mage's orb, 1 an archer's arrow). */
    look: t.uint8().default(0),
  },
  'EnemyBoltState',
);
export type EnemyBoltState = SchemaType<typeof EnemyBoltState>;

/** Zephyr's Wind wall (stage 2c): a segment fixed in place that stops enemy bolts. */
export const WallState = schema(
  {
    x1: t.float32().default(0),
    z1: t.float32().default(0),
    x2: t.float32().default(0),
    z2: t.float32().default(0),
    /** Seconds left. */
    remaining: t.float32().default(0),
  },
  'WallState',
);
export type WallState = SchemaType<typeof WallState>;

/** A placed ultimate (stage 2e): a Meteor mark, a Fortress dome or (H4b) a Rampart pillar. */
export const UltState = schema(
  {
    /** 'meteor', 'fortress' or 'pillar'. */
    kind: t.string().default('meteor'),
    x: t.float32().default(0),
    z: t.float32().default(0),
    /** Seconds left (until a Meteor lands, or a dome or pillar goes). */
    remaining: t.float32().default(0),
    /** Stage H4b: a pillar that has risen and blocks (its place along the arc rises in turn). */
    solid: t.boolean().default(false),
    /** Stage H4b: a pillar's cast (the bots walk round one wall at a time). */
    group: t.uint16().default(0),
  },
  'UltState',
);
export type UltState = SchemaType<typeof UltState>;

export const HoldState = schema(
  {
    phase: t.string().default('lobby'),
    playerCount: t.uint8().default(0),
    wave: t.uint16().default(0),
    /** Stage 7: whole seconds since the run started (Holdout's clock; `wave` is its minute). */
    runSec: t.uint16().default(0),
    waveState: t.string().default('spawning'),
    /** How the run ended (stage 1e): 'won', 'wiped', 'fell' (stage 3a), or '' while it runs. */
    result: t.string().default(''),
    /** Stage 2g: the game mode ('waves', 'endless', or stage 7's 'holdout' and 'holdoutEndless'), set by the host page in the lobby. */
    mode: t.string().default('waves'),
    /** Stage 3a: Citadel mode, set by the host page in the lobby (with the mode). */
    citadel: t.boolean().default(false),
    /** Stage 3c: the map ('field', 'gates' or, stage 3k, 'coil'), set by the host page in the lobby (with the mode). */
    map: t.string().default('field'),
    /** Stage 3a: the citadel's health this run (0 with the citadel off). */
    citadelHp: t.float32().default(0),
    citadelMaxHp: t.float32().default(0),
    /**
     * Stage 9: the moving hold point. `holdMoves` is true on Open field in Waves and Endless;
     * `holdX`/`holdZ` is the hold point now, `nextHoldOn` says a next site is announced at
     * `nextHoldX`/`nextHoldZ`.
     */
    holdMoves: t.boolean().default(false),
    holdX: t.float32().default(0),
    holdZ: t.float32().default(0),
    nextHoldOn: t.boolean().default(false),
    nextHoldX: t.float32().default(0),
    nextHoldZ: t.float32().default(0),
    /** Stage 3a: the angle (atan2(z, x)) toward the latest hit, and a hit counter (wraps at 65536). */
    citadelHitAngle: t.float32().default(0),
    citadelHits: t.uint16().default(0),
    /**
     * Stage 3b: the powers' tiers (`elementTiers`, 2 bits per element), each element's overcharge
     * cooldown (s) and overcharge count (wraps; the client's effect cue), the ring of fire's time
     * left and the Gale pulses so far (wraps). All 0 with the citadel off.
     */
    citadelTiers: t.uint8().default(0),
    ocCdFire: t.float32().default(0),
    ocCdEarth: t.float32().default(0),
    ocCdWater: t.float32().default(0),
    ocCdAir: t.float32().default(0),
    ocCountFire: t.uint16().default(0),
    ocCountEarth: t.uint16().default(0),
    ocCountWater: t.uint16().default(0),
    ocCountAir: t.uint16().default(0),
    fireRingT: t.float32().default(0),
    galePulses: t.uint16().default(0),
    /** The run is paused (stage 1b.3): the simulation does not step. */
    paused: t.boolean().default(false),
    /** Who paused: a player's name, or '' for the host page. */
    pausedBy: t.string().default(''),
    players: t.map(PlayerState),
    heroes: t.map(HeroState),
    enemies: t.map(EnemyState),
    bolts: t.map(BoltState),
    zones: t.map(ZoneState),
    combos: t.map(ComboState),
    crates: t.map(CrateState),
    shells: t.map(ShellState),
    enemyBolts: t.map(EnemyBoltState),
    /** Stage 1f. */
    flares: t.map(FlareState),
    /** Stage 2c. */
    walls: t.map(WallState),
    /** Stage 2e. */
    ults: t.map(UltState),
    /** Stage 3d. */
    turrets: t.map(TurretState),
  },
  'HoldState',
);
export type HoldState = SchemaType<typeof HoldState>;
