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
    /** Move speed multiplier from passives, for own-hero prediction (stage 1d.2). */
    speedMul: t.float32().default(1),
    /** Passive id → times taken this run. */
    passives: t.map('uint8'),
    /** This intermission's three offers (passive ids), and whether a pick was made. */
    offers: t.array('string'),
    picked: t.boolean().default(false),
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
    fx: t.uint8().default(0),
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
    /** Seconds left. */
    remaining: t.float32().default(0),
    /** Effect radius (the caster's Reach passive grows it, stage 1d). */
    radius: t.float32().default(3),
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

export const HoldState = schema(
  {
    phase: t.string().default('lobby'),
    playerCount: t.uint8().default(0),
    wave: t.uint16().default(0),
    waveState: t.string().default('spawning'),
    /** The run is paused (stage 1b.3): the simulation does not step. */
    paused: t.boolean().default(false),
    /** Who paused: a player's name, or '' for the host page. */
    pausedBy: t.string().default(''),
    /** Pick time left in an intermission (s), else 0 (stage 1d). */
    intermissionT: t.float32().default(0),
    players: t.map(PlayerState),
    heroes: t.map(HeroState),
    enemies: t.map(EnemyState),
    bolts: t.map(BoltState),
    zones: t.map(ZoneState),
    combos: t.map(ComboState),
    crates: t.map(CrateState),
    shells: t.map(ShellState),
  },
  'HoldState',
);
export type HoldState = SchemaType<typeof HoldState>;
