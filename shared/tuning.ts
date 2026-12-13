/**
 * Every tunable number in the game. These are starting values for playtesting
 * (look-test values unless NOTES.md says otherwise). Change numbers only here.
 */
import type { EnemyKind } from './types';

/** One row of the wave table: how many of each enemy type (missing = 0). */
export interface WaveRow {
  rusher?: number;
  brute?: number;
  ranged?: number;
  boss?: number;
  /** Stage 3h. */
  shield?: number;
  archer?: number;
  assassin?: number;
  /** Stage 3i. */
  revenant?: number;
  priest?: number;
  /** Stage M1. */
  mortarMage?: number;
}

export const TUNING = {
  /** Server simulation rate. */
  tickHz: 20,
  /** Max simulation steps the server runs to catch up after a stall. */
  maxCatchUpSteps: 5,

  ring: {
    /** Soft-edge radius of the hold area (metres). 14 → 20 (stage 2b, JCCJ 2026-11-13). */
    radius: 20,
    /** HP lost per second outside the ring. */
    drainPerSec: 26,
    /** HP regained per second inside the ring. */
    regenPerSec: 7,
    /** Heroes cannot move further than this from the centre. */
    mapRadius: 40,
    /** Radius of the hold-point platform that heroes and enemies cannot enter. */
    holdRadius: 2.6,
    /** Radius at which heroes are placed around the hold point at run start. */
    heroStartRadius: 3.6,
  },

  /**
   * Stage 9 (NOTES.md 2026-12-13, "Stage 9 planning"): the moving hold point. Open field in Waves
   * and Endless only. After every `everyWaves`-th wave the hold point jumps to another of 4 sites
   * (`siteRadius` m from the map centre, at 45° + k × 90°); the site is announced from the start of
   * the wave `announceWaves - 1` before the move wave (1 = the move wave itself). Starting values.
   */
  movingHold: {
    everyWaves: 3,
    announceWaves: 1,
    /** Distance of each site from the map centre (m); inside the drain ring with the platform. */
    siteRadius: 12,
    /** Extra seconds added to the break after a wave that moves the hold point, to walk there. */
    breakExtraSec: 6,
    /** Where the hold point starts: the map centre. */
    start: { x: 0, z: 0 },
  },

  /**
   * The hero kits (stage 1b; NOTES.md 2026-11-09; four more in stage 2c). Base stats and basic attacks are
   * look-test values; E utilities, passives and auras (1d.3, NOTES.md 2026-11-11) were agreed
   * with JCCJ. An aura kind counts once per target, and only between standing heroes. Read them
   * through `heroKit(id, level)` in shared/heroes.ts. Phase 4, stage H1 (NOTES.md 2026-12-02, "Hero rework"):
   * Health, basic attack, Range and Speed of all 8 follow the 25% bands.
   */
  heroes: {
    ember: {
      maxHp: 380,
      speed: 5.4,
      /** Collision circle radius. */
      radius: 0.5,
      bolt: {
        damage: 22,
        intervalSec: 0.55,
        range: 11,
        /** Not in the look test: starting value. */
        speed: 22,
        /** Extra hit radius of the bolt point against an enemy circle. */
        hitRadius: 0.15,
      },
      /** Flame step: blink toward the aim. */
      /** Flame step: a blink; stage H3: it leaves a burning strip `trailWidth` wide for `trailSec`. */
      utility: { cooldownSec: 8, range: 6, trailWidth: 1.2, trailSec: 2 },
      /** Kindle: bolt hits burn (a new hit refreshes the timer; no stacking). */
      passive: { burnDps: 4, burnSec: 2 },
      /**
       * Kindling (H2): standing allies within `radius` (not Ember) set the enemies their basic hits
       * land on burning, with Kindle's burn at Ember's level. Since 2026-12-04 the aura also does
       * damage again: risen enemies within `radius` take `dps` (on top of a burn; once per enemy).
       */
      aura: { radius: 5, dps: 3 },
    },
    bastion: {
      /** 400 → 480 (rebalance, NOTES.md 2026-11-10). */
      maxHp: 500,
      speed: 4.8,
      radius: 0.5,
      /** Damage 34 → 38 (rebalance, NOTES.md 2026-11-10). */
      melee: { damage: 29, intervalSec: 0.8, reach: 2.5 },
      /** Stone skin: damage reduction and a taunt around him. */
      utility: { cooldownSec: 14, durationSec: 4, damageTakenMul: 0.4, tauntRadius: 6, tauntSec: 4 },
      /**
       * Retribution (H2, replaces Steadfast): this share of what an enemy hit deals to him (before
       * any reduction) is dealt back to the attacker. Reflected damage never reflects.
       */
      passive: { reflectFrac: 0.4 },
      /** Bulwark: standing allies within `radius` (not Bastion) take enemy hits × this (H2: 0.8). */
      aura: { radius: 5, damageTakenMul: 0.8 },
    },
    tide: {
      maxHp: 390,
      /** 5.2 → 5.72 (rebalance, NOTES.md 2026-11-10). */
      speed: 5.4,
      radius: 0.5,
      /** Range 12 → 14.4, interval 0.6 → 0.545 s (rebalance, NOTES.md 2026-11-10). */
      bolt: { damage: 20, intervalSec: 0.6, range: 12.5, speed: 22, hitRadius: 0.15 },
      /** Mending wave: heals self and standing allies around. */
      utility: { cooldownSec: 16, radius: 6, healFrac: 0.3 },
      /**
       * Sapping bolts (H2, replaces Undertow): an enemy a bolt hits deals × `damageDealtMul` for
       * `sec` seconds (a new hit refreshes it; the boss too).
       */
      passive: { damageDealtMul: 0.8, sec: 2 },
      /** Wellspring: standing allies within `radius` (Tide too) gain HP/s, inside the ring or out. */
      aura: { radius: 5, regenPerSec: 5 },
    },
    gale: {
      /** 400 → 380 (rebalance, NOTES.md 2026-11-10). */
      maxHp: 400,
      /** 6.4 → 6.8 (rebalance, NOTES.md 2026-11-10). */
      speed: 6.4,
      radius: 0.5,
      /** Damage 22 → 19 (rebalance, NOTES.md 2026-11-10). */
      melee: { damage: 19, intervalSec: 0.45, reach: 2.2 },
      /**
       * Gust dash: `distance` toward the aim over `durationSec`. Enemies whose circle comes
       * within `pathWidth` of the hero during the dash are knocked `knockback` metres aside.
       */
      utility: { cooldownSec: 7, distance: 7, durationSec: 0.25, knockback: 3, pathWidth: 1 },
      /**
       * Shred (H2, replaces Tailwind): each swing that hits the same enemy within `windowSec` of
       * the last adds `perStack` damage to the next, up to `maxStacks` (one target at a time).
       */
      passive: { perStack: 0.1, maxStacks: 3, windowSec: 3 },
      /** Gust: standing allies within `radius` (Gale too) make basic attacks this much faster. */
      aura: { radius: 5, attackRateMul: 1.15 },
    },
    // ---- Stage 2c: the four new heroes (NOTES.md 2026-11-15, "Stage 2c planning"). ----
    brand: {
      maxHp: 475,
      speed: 5.2,
      radius: 0.5,
      melee: { damage: 31, intervalSec: 0.7, reach: 2.4 },
      /**
       * Charge: `distance` toward the aim over `durationSec`, through enemies. Each enemy whose circle
       * comes within `pathWidth` of the path takes `damage` and a `stunSec` stun, once per charge.
       * Stops at an obstacle (the Gust dash mechanism).
       */
      utility: { cooldownSec: 9, distance: 6, durationSec: 0.3, pathWidth: 1, damage: 25, stunSec: 0.5 },
      /** Bloodfire: a swing that hits a burning enemy (its burn slot running) heals Brand this much. */
      passive: { healPerHit: 6 },
      /**
       * Kindled fury (H2, replaces Fury): standing allies within `radius` (not Brand) deal this much
       * more with basic attacks (not the gun): `burningBonus` to a burning enemy, `otherBonus` to
       * any other. A bonus, so it adds to Rockfall's (rule 3).
       */
      aura: { radius: 5, burningBonus: 0.2, otherBonus: 0.05 },
    },
    quarry: {
      maxHp: 410,
      speed: 5.6,
      radius: 0.5,
      bolt: { damage: 21, intervalSec: 0.6, range: 14.5, speed: 22, hitRadius: 0.15 },
      /**
       * Spike line: instant, `length` × `width` from Quarry along the aim, through obstacles. Each
       * risen enemy in it takes `damage` and a `stunSec` stun.
       */
      utility: { cooldownSec: 10, length: 9, width: 1.2, damage: 30, stunSec: 1 },
      /**
       * Shrapnel (H2, replaces Heavy bolts): every `every`-th bolt that hits splashes `splashFrac` of
       * its damage on the other enemies within `splashRadius` of the one it hit.
       */
      passive: { every: 3, splashFrac: 0.5, splashRadius: 1.5 },
      /**
       * Prospector (H2, replaces Quicksand): a kill by a standing hero within `radius` of a standing
       * Quarry (Quarry too) gives `xpBonus` more XP.
       */
      aura: { radius: 7, xpBonus: 0.25 },
    },
    surge: {
      maxHp: 460,
      speed: 5.0,
      radius: 0.5,
      melee: { damage: 30, intervalSec: 0.8, reach: 2.8 },
      /** Tidal guard: a `shield`-point shield on himself for `durationSec`; it takes enemy hits before HP. */
      utility: { cooldownSec: 14, shield: 120, durationSec: 5 },
      /** Lifetide: each swing that hits heals Surge this much. */
      passive: { healPerHit: 4 },
      /**
       * Mist: standing allies within `radius` (Surge too) run Q and E cooldowns × this fast (H2: 1.2).
       * A Q never goes below its zone's duration (rule 5).
       */
      aura: { radius: 5, cooldownRateMul: 1.2 },
    },
    zephyr: {
      maxHp: 375,
      speed: 5.8,
      radius: 0.5,
      bolt: { damage: 18.5, intervalSec: 0.5, range: 13.5, speed: 22, hitRadius: 0.15 },
      /**
       * Wind wall: a straight wall `length` long across the aim, centred `ahead` metres in front of
       * Zephyr, fixed for `durationSec`. Blocks enemy bolts only. At most `cap` walls at once.
       */
      utility: {
        cooldownSec: 12,
        length: 5,
        ahead: 2.5,
        durationSec: 4,
        cap: 8,
        // Stage H3: allied basic bolts through it deal +`boltBonus`; enemies crossing are slowed.
        boltBonus: 0.25,
        slowFrac: 0.4,
        slowSec: 1.5,
      },
      /**
       * Ricochet: a bolt that hits jumps once, as a new bolt at `damageFrac` of its damage, to the
       * nearest other risen enemy within `radius` of the one it hit.
       */
      passive: { damageFrac: 0.6, radius: 5 },
      /**
       * Piercing winds (H2, replaces Farsight): the basic bolts of standing allies within `radius`
       * (Zephyr too) go on through the first enemy and hit one more for `pierceFrac` of the damage.
       */
      aura: { radius: 5, pierceFrac: 0.5 },
    },
  },

  /** Melee basic attacks (look test). */
  melee: {
    /** A swing hits enemies whose centre is within reach + this. */
    extraReach: 0.4,
    /** Front arc: cos of the angle between facing and the enemy must be at least this. */
    arcCos: 0.35,
    /** Knockback speed given to each enemy hit (m/s); it decays with `knockbackDecayPerSec`. */
    knockbackSpeed: 2.5,
    /** Aim assist looks this much beyond reach to pick the swing's facing. */
    assistExtra: 1.2,
  },

  /** Exponential decay rate of enemy knockback velocity (1/s). Total slide = speed / rate. */
  knockbackDecayPerSec: 4,

  /** Q zones (stage 1b): shared size, duration, range and cooldown; effects per zone id (stage 2c). */
  zones: {
    radius: 3,
    durationSec: 4.2,
    castRange: 11,
    cooldownSec: 5,
    /** Most zones alive at once (8 heroes with a 5 s cooldown keep at most 8). */
    cap: 32,
    /**
     * Zone power (Phase 4, stage H1; NOTES.md 2026-12-02, "Hero rework", rule 2): the pick screen's
     * Area. The Q's damage to one enemy standing in it for the whole cast, plus its effect at
     * these rates: healing per HP (one ally); stun, root or freeze per second; slow (fraction ×
     * seconds) per second; damage-taken bonus (fraction × `vulnerableDps` × seconds); push or pull
     * per metre moved, up to the zone's radius.
     */
    power: { healPerHp: 1, disablePerSec: 10, slowPerSec: 10, vulnerableDps: 40, movePerMetre: 5 },
    /** Fire zone. */
    fire: { dps: 14 },
    /** Quake slam: damage and stun when cast, then a weak burn. */
    earth: { dps: 6, impactDamage: 30, stunSec: 1 },
    /**
     * Tidal pool (stage H3): on the cast `impactDamage` to every enemy inside, each pushed
     * `pushDistance` m away from Tide (not the boss); then a weak pool, no slow.
     */
    water: { dps: 3, impactDamage: 30, pushDistance: 6 },
    /** Cyclone: pulls enemies to the centre. */
    air: { dps: 9, pullSpeed: 2 },
    // ---- Stage 2c (NOTES.md 2026-11-15): the new heroes' zones, by zone id. ----
    /**
     * Flashpoint (Brand, stage H3): `impactDamage` on the cast to enemies inside, which burn
     * `burnDps` for `burnSec`. An enemy that dies inside bursts for `burstDamage` within
     * `burstRadius`; bursts chain at most `maxDepth` deep, at most `burstsPerSec` per cast.
     */
    flashpoint: {
      dps: 6,
      impactDamage: 24,
      burnDps: 6,
      burnSec: 3,
      burstDamage: 15,
      burstRadius: 2,
      maxDepth: 3,
      burstsPerSec: 6,
    },
    /**
     * Rockfall (Quarry): enemies inside take × `damageTakenMul` from every hero source, held
     * `holdSec` after they leave. Two Rockfalls don't stack.
     */
    rockfall: { dps: 6, damageTakenMul: 1.2, holdSec: 0.2 },
    /** Healing rain (Surge): standing heroes inside gain `healPerSec` (anyone's rain); enemies take `dps`. */
    rain: { dps: 4, healPerSec: 8 },
    /**
     * Storm cell (Zephyr, stage H3): every `intervalSec` lightning hits a random enemy inside for
     * `strikeDamage` and arcs to up to `arcs` others within `arcRadius` of it for `arcFrac`.
     */
    storm: { intervalSec: 0.7, strikeDamage: 8.5, arcs: 2, arcRadius: 2, arcFrac: 0.5 },
  },

  /**
   * Combos (stage 1c; look-test values, NOTES.md 2026-11-10). Two different players' zones of
   * different elements fuse when their centres are within `fuseDistance` and the older one is at
   * most `windowSec` old. The element pair picks the combo and its shape (C1); its numbers are C2's.
   */
  combos: {
    windowSec: 1.6,
    /** 1.9 × the zone radius (look test). */
    fuseDistance: 5.7,
    /** Both source zones fade out within this after a fuse. */
    fusedFadeSec: 0.3,
    /** Most combos alive at once (8 zones fuse into at most 4 at a time). */
    cap: 16,
    /** Ranged + ranged: a strip from `backOffset` behind the centre, pointing away from the hold. */
    line: {
      length: 13,
      width: 3.2,
      backOffset: 2,
      /** Extra half-width an enemy centre may stick out. */
      sideSlack: 0.3,
      lifeSec: 3.6,
      /** Closer to the hold point than this, the line follows the second caster's facing. */
      minCentreDist: 1,
      pushAccel: 26,
      pullAccel: 16,
    },
    /** Melee + melee: a ring that grows to `radius`; each enemy is hit once. */
    burst: {
      radius: 6.2,
      growSec: 0.45,
      lifeSec: 0.9,
      /** The ring hits enemies from `bandDepth` behind its front to `bandSlack` in front of it. */
      bandDepth: 1.8,
      bandSlack: 0.3,
      damage: 65,
      blindSec: 4,
      rootSec: 3.2,
      pushSpeed: 16,
      pullSpeed: 9,
    },
    /** Ranged + melee: a big disc. */
    zone: {
      radius: 5.2,
      lifeSec: 5,
      pushAccel: 30,
      pullAccel: 18,
      /** Firestorm drifts toward the nearest enemy within `stormSeek` m. */
      stormSpeed: 2.6,
      stormSeek: 12,
      /** It stops when it is this close (squared distance, m²). */
      stormStopSq: 0.2,
    },
    /**
     * Damage per second inside a line or zone, by combo (stage C2; NOTES.md 2026-12-03, section 2).
     * With each combo's extras these make its value (`comboValue`): cross-element at least 100,
     * a signature 140.
     */
    dps: {
      magma: 24,
      firestorm: 22,
      mud: 12,
      squall: 26,
      dustDevil: 19,
      conflagration: 28,
      landslide: 12,
      deluge: 11,
      hurricaneCombo: 25,
    },
    /** How far a push or pull counts toward a combo's value (m, at `zones.power.movePerMetre`). */
    valueMetres: 3,
    /** Landslide: a stun when an enemy first enters, and its damage-taken bonus (held like Rockfall's). */
    landslide: { stunSec: 2, damageTakenMul: 1.3, holdSec: 0.2 },
    /** Deluge: enemies inside are slowed (held `holdSec`); standing allies inside heal `healPerSec`. */
    deluge: { slowFrac: 0.5, holdSec: 0.2, healPerSec: 12 },
    /** Hurricane: when it ends, every enemy except the boss slides this far out from its centre (m; not in its 140). */
    hurricane: { throwDistance: 4 },
    /** Blind and root inside a line or zone are held this long after each tick. */
    blindHoldSec: 3,
    rootHoldSec: 0.6,
  },

  /**
   * Power-ups in crates (stage 1d; NOTES.md 2026-11-10). Gun, mortar and crate timing are
   * look-test values; steroids and flak vest were agreed with JCCJ. One Crate slot per hero.
   */
  pickups: {
    /** The first crate lands this long into the run (s). */
    firstCrateSec: 4,
    /** Then one every 9–13 s (s), while fewer than `maxCrates` are on the ground. */
    crateIntervalMinSec: 9,
    crateIntervalMaxSec: 13,
    maxCrates: 2,
    /** Crates land this far past the ring edge (m). */
    spawnPastEdgeMin: 1.8,
    spawnPastEdgeMax: 4.2,
    /** A standing hero with an empty slot takes a crate within this distance (centre to centre, m). */
    grabRadius: 1.1,
    /** Gun: replaces the basic attack for `shots` shots (aim-assisted, melee heroes too). */
    gun: { shots: 30, damage: 13, intervalSec: 0.11, range: 16, speed: 46, hitRadius: 0.15 },
    /** Mortar strike: a click marks a point; `shells` land `firstImpactSec` + k × `shellGapSec` later. */
    mortar: {
      shells: 3,
      firstImpactSec: 1.1,
      shellGapSec: 0.32,
      damage: 90,
      /** Enemy centres within this of a shell take the hit (m). */
      radius: 2.9,
      /** Knockback speed away from the shell (m/s), decaying like every knockback. */
      knockback: 9,
      /** Each shell lands up to this far from the mark on each axis (m). */
      scatter: 1.6,
      /** Client only: a shell is seen falling for this long before it lands (s). */
      fallSec: 0.55,
    },
    /** Steroids: heals this share of max HP at once (capped at max). */
    steroids: { healFrac: 0.4 },
    /** Flak vest: enemy hits are multiplied by this while it lasts. */
    flak: { durationSec: 8, damageTakenMul: 0.4 },
    /** Most mortar shells in the air at once (8 heroes × 3). */
    shellCap: 32,
    /**
     * Stage 3d (NOTES.md 2026-11-21): more crates with more heroes, counted at run start (bots
     * count). The cap is `maxCrates` + 1 per `capPerHeroes` extra heroes; the gap between crates
     * is divided by 1 + `gapPerHero` × (heroes − 1).
     */
    capPerHeroes: 2,
    gapPerHero: 0.25,
    /**
     * Magnet: R arms it; the next click that catches something within `range` m of me and
     * `clickRadius` m of the aim pulls it (a downed teammate, else a crate, else an enemy; never
     * the boss) at `pullSpeed` m/s. A pulled enemy is stunned while pulled and `stunSec` after.
     */
    magnet: { range: 15, clickRadius: 1.5, pullSpeed: 14, stunSec: 1 },
    /**
     * Sentry turret: placed at my feet for `durationSec`; shoots the nearest enemy in line of sight
     * within `range` m, `ratePerSec` bolts a second (`damage` each, `boltSpeed` m/s, `boltRange` m).
     * One per player; `cap` in the pool.
     */
    turret: {
      durationSec: 15,
      range: 10,
      ratePerSec: 5,
      damage: 8,
      boltSpeed: 30,
      boltRange: 11,
      hitRadius: 0.15,
      cap: 8,
    },
    /**
     * Rocket launcher: replaces the click for `shots` rockets, `intervalSec` apart. A rocket bursts
     * on the first enemy, obstacle or the citadel's wall, or at `range` m: `damage` to every enemy
     * centre within `radius` m, pushed out at `knockback` m/s (the boss ignores the push).
     */
    rockets: {
      shots: 3,
      intervalSec: 0.5,
      speed: 20,
      range: 18,
      hitRadius: 0.25,
      damage: 60,
      radius: 3,
      knockback: 9,
    },
    /** Amphetamines: my walking speed × `speedMul` for `durationSec` (not dashes or blinks). */
    amphetamines: { durationSec: 8, speedMul: 1.3 },
  },

  /** Debug hero switch (1–4, only with ?debug=1 and CROSSFIRE_DEBUG=1): at most once per this. */
  heroSwitchSec: 1,

  /**
   * Hero levels within a run (stage 2d, NOTES.md 2026-11-16). `statMul[level − 1]` scales the
   * amounts of health, the basic attack, the Q zone, the passive and the aura; multipliers and
   * fractions scale their bonus part (`shared/rules/levels.ts` lists the fields). E and combos stay.
   * `xpToLevel[level − 1]` is the cumulative XP that reaches each level.
   */
  levels: {
    max: 3,
    statMul: [1, 1.15, 1.3] as number[],
    /** Measured with bots on the 2d table: level 2 around wave 4, level 3 around wave 6-7. */
    xpToLevel: [0, 90, 300] as number[],
  },

  /**
   * XP per source (stage 2d). Server-only rules; a dead hero earns nothing. Healing counts HP
   * actually restored to teammates (never self-heals); soak counts HP Bastion loses while Stone
   * skin is up. A combo gives `combo` to each of its two casters.
   */
  xp: {
    /**
     * Stage 3h: the shieldbearer as a brute, the archer and assassin as a ranged. Stage 3i: the
     * revenant (on its final kill) and the bone priest 3 each.
     */
    kill: {
      rusher: 1,
      ranged: 2,
      brute: 3,
      boss: 20,
      shield: 3,
      archer: 2,
      assassin: 2,
      revenant: 3,
      priest: 3,
      mortarMage: 3,
    },
    combo: 5,
    perHealHp: 0.05,
    revive: 10,
    perSoakHp: 0.05,
  },

  /**
   * Ultimates (stage 2e, NOTES.md 2026-11-17): one per hero, unlocked at `unlockLevel`, cast with
   * Space, then `cooldownSec` of sim time in any status (Mist doesn't speed it up). No element, so
   * they never fuse. They don't scale with level. Stage H4a (NOTES.md 2026-12-03, the ladder): each
   * is worth at most 280 to one enemy, above any combo. The boss keeps its immunities, except that
   * an ultimate's freeze works on it for `bossControlMul` of the time, then not again for
   * `bossLockSec` after it ends.
   */
  ultimates: {
    cooldownSec: 105,
    bossControlMul: 0.5,
    bossLockSec: 10,
    unlockLevel: 3,
    /** Most Meteor marks, Fortress domes and Rampart pillars alive at once (8 heroes, 6 pillars each). */
    cap: 64,
    /** Ember: a mark at the aim (clamped to the zone cast range), landing `delaySec` later. */
    meteor: { delaySec: 1.5, radius: 5, damage: 220, knockback: 8, burnDps: 10, burnSec: 4 },
    /** Brand: a ring on him; enemies inside take `dps` and burn until the ultimate ends. */
    inferno: { durationSec: 6, radius: 5, dps: 33, burnDps: 10 },
    /** Bastion: a dome fixed where he stands; standing heroes inside take enemy hits × this. */
    fortress: { durationSec: 5, radius: 5, damageTakenMul: 0.3, hitFxEverySec: 0.2 },
    /**
     * Quarry (stage H4b): `pillars` touching pillars in an arc of `arcRadius` at the aim (cast
     * within the zone cast range), solid like columns. Pillar i is solid `riseSec + i ×
     * riseEverySec` after the cast; all fall `durationSec` after it. No damage.
     */
    rampart: {
      pillars: 6,
      pillarRadius: 1.2,
      arcRadius: 6,
      durationSec: 10,
      riseEverySec: 0.12,
      riseSec: 0.4,
    },
    /** Tide: downed heroes in range stand up (the downed-revive HP share); standing ones heal. */
    highTide: { radius: 8, healFrac: 0.4 },
    /**
     * Surge: enemies in range take `damage`, can't move or attack for `freezeSec`, and take
     * `bonus` more from every hero for `bonusSec` (added to the other team bonuses). The boss, while
     * the freeze doesn't hold it, is slowed by `bossSlowFrac` for `freezeSec`.
     */
    freeze: { radius: 7, damage: 80, freezeSec: 6, bonus: 0.5, bonusSec: 6, bossSlowFrac: 0.5 },
    /**
     * Gale (stage H4b): for `durationSec`, every `strikeEverySec`, a blink to an enemy within
     * `radius` of the cast point and `damage` to it, at most `perEnemy` times each; untouchable
     * meanwhile, then back to the cast point.
     */
    flurry: { durationSec: 5, radius: 8, strikeEverySec: 0.3, damage: 85, perEnemy: 3 },
    /** Zephyr: standing heroes in range (Zephyr too) get their Q and E cooldowns set to 0. */
    jetStream: { radius: 8 },
  },

  /** Enemy types (stage 1e, NOTES.md 2026-11-11). Every type levels with the wave. */
  enemies: {
    /** A new enemy is marked on the ground this long before it starts to rise (s). */
    telegraphSec: 2,
    /** Each enemy's speed × a factor rolled once at spawn (NOTES.md 2026-11-10). */
    speedVarMin: 0.9,
    speedVarMax: 1.1,
    /** Rusher (Skeleton Minion): the 1a minion, unchanged. */
    rusher: {
      /** HP × 1.3 instead of the waves × 1.3 (JCCJ 2026-11-29, rounded). */
      baseHp: 55, // was 42
      /**
       * HP added per level above 1, as a fraction of base HP (look test: +12% per wave; JCCJ 2026-12-08:
       * +6%), and the most HP growth: 1.5 = 150% of base HP (every kind has both).
       */
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      /** 6 → 8.4 (×1.4 for levelled heroes; stage 2d retune, JCCJ 2026-11-16). */
      damage: 8.4,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.75,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.45,
      /** Starts a swing when the target is this close (centre to centre). */
      attackReach: 1.35,
      /** The swing lands only if the target is still this close. */
      hitReach: 2.1,
      swingIntervalSec: 1.6,
      swingWindupSec: 0.42,
      /** Time a newly spawned minion spends rising from the ground (untargetable, harmless). */
      spawnSec: 0.6,
      /** Size at level 1 (the level step multiplies it). */
      scale: 1,
    },
    /** Brute (Skeleton Warrior): slow, tough, hits hard. */
    brute: {
      /** HP × 1.3 instead of the waves × 1.3 (JCCJ 2026-11-29, rounded). */
      baseHp: 195, // was 150
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      /** 14 → 19.6 (×1.4 for levelled heroes; stage 2d retune, JCCJ 2026-11-16). */
      damage: 19.6,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.3,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.6,
      attackReach: 1.35,
      hitReach: 2.1,
      swingIntervalSec: 2.2,
      swingWindupSec: 0.55,
      spawnSec: 0.6,
      scale: 1.25,
    },
    /**
     * Ranged (Skeleton Mage): keeps its distance and casts a slow bolt that hits the first
     * standing hero it touches. `damage` is the bolt's; the swing fields time the casts.
     */
    ranged: {
      /** HP × 1.3 instead of the waves × 1.3 (JCCJ 2026-11-29, rounded). */
      baseHp: 39, // was 30
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      /** 8 → 11.2 (×1.4 for levelled heroes; stage 2d retune, JCCJ 2026-11-16). */
      damage: 11.2,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.75,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.45,
      /** Casts when the target is this close (m). */
      attackReach: 12,
      hitReach: 12,
      swingIntervalSec: 2.4,
      swingWindupSec: 0.5,
      spawnSec: 0.6,
      scale: 1,
      /** Walks in until this close (m), and backs off when closer than `backOffDist`. */
      keepDist: 9,
      backOffDist: 6,
      boltSpeed: 9,
      boltRange: 12,
      boltHitRadius: 0.4,
      /** Enemy bolts in flight at once (pool size). */
      boltCap: 96,
    },
    /** Boss (scaled-up Skeleton Warrior), wave 10. HP × the player factor. */
    boss: {
      /** 2500 → 3500 (1e.3 bot runs: run length at 4 and 8 players). */
      baseHp: 3500,
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      /** 25 → 35 (×1.4 for levelled heroes; stage 2d retune, JCCJ 2026-11-16). */
      damage: 35,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.4,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 1.1,
      attackReach: 1.35,
      hitReach: 2.1,
      swingIntervalSec: 2.4,
      swingWindupSec: 0.6,
      spawnSec: 0.6,
      scale: 2.4,
      /** Every `everySec`, a slam on standing heroes within `radius` after a wind-up. */
      slam: { everySec: 8, windupSec: 1.2, radius: 4, damage: 40, knockback: 4 },
      /** `count` rushers at each HP fraction (once each). */
      summon: { atHpFrac: [0.66, 0.33], count: 6 },
    },
    /**
     * Stage 3h (NOTES.md 2026-11-29, "Stage 3h planning"): the shieldbearer (Skeleton Minion with a
     * large shield). Walks and swings like a brute; projectiles from within `arcDeg` of its facing
     * are stopped (no damage, no passive; a rocket still bursts), and the spark shows `blockFxSec`.
     */
    shield: {
      baseHp: 160,
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      damage: 14,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.45,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.55,
      attackReach: 1.35,
      hitReach: 2.1,
      swingIntervalSec: 1.8,
      swingWindupSec: 0.5,
      spawnSec: 0.6,
      scale: 1.15,
      arcDeg: 60,
      blockFxSec: 0.2,
      /** Its facing (and shield) turns toward its target at most this fast (JCCJ 2026-11-29). */
      turnDegPerSec: 45,
    },
    /**
     * Stage 3h: the archer (Skeleton Rogue with a crossbow). `swingWindupSec` is its aim (the facing
     * locks, the client draws the line), then a straight bolt at `boltSpeed`; `damage` is the
     * bolt's. Keeps its distance like the mage and holds behind anchors.
     */
    archer: {
      baseHp: 36,
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      damage: 14,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.75,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.45,
      attackReach: 15,
      hitReach: 15,
      swingIntervalSec: 3.2,
      swingWindupSec: 0.8,
      spawnSec: 0.6,
      scale: 1,
      keepDist: 12,
      backOffDist: 8,
      boltSpeed: 26,
      boltRange: 16,
      boltHitRadius: 0.25,
    },
    /**
     * Stage 3h: the assassin (Skeleton Rogue, two blades, dark red). Its target: the lowest standing
     * hero below `lowHpFrac` of max HP, else the hero farthest from any teammate, picked again every
     * `repickSec`. Within `dash.range`: a `tellSec` tell, then a dash at `dash.speed` that hits its
     * target once for `dash.damage`; `damage` is its plain swing.
     */
    assassin: {
      baseHp: 70,
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      damage: 10,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 2.6,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.45,
      attackReach: 1.35,
      hitReach: 2.1,
      swingIntervalSec: 1.6,
      swingWindupSec: 0.42,
      spawnSec: 0.6,
      scale: 1,
      lowHpFrac: 0.4,
      repickSec: 3,
      dash: { range: 7, tellSec: 0.4, speed: 18, cooldownSec: 5, damage: 22 },
    },
    /**
     * Stage 3i (NOTES.md 2026-11-30, "Stage 3i planning"): the revenant (Skeleton Warrior, one blade,
     * ghostly green). Fights like a brute. Its first 0 HP is a collapse for `collapseSec`, still
     * targetable on `remainsFrac` of its max HP; unfinished, it rises once on `riseFrac`.
     */
    revenant: {
      baseHp: 110,
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      damage: 14,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.6,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.5,
      attackReach: 1.35,
      hitReach: 2.1,
      swingIntervalSec: 1.8,
      swingWindupSec: 0.5,
      spawnSec: 0.6,
      scale: 1.1,
      collapseSec: 4,
      remainsFrac: 0.25,
      riseFrac: 0.5,
    },
    /**
     * Stage 3i: the bone priest (Skeleton Mage, pale violet). No attack of its own (`damage` 0, the
     * swing fields unused); keeps its distance like a mage and holds behind anchors. Every
     * `heal.everySec` (once someone in reach is hurt) it heals skeletons within `heal.radius` by
     * `heal.frac` of their max HP (never the boss or itself); every `raise.everySec` it raises one
     * skeleton that died within `raise.radius` in the last `raise.windowSec` (never the boss) on
     * `raise.hpFrac`, and a collapsed revenant within `raise.radius` gets up at once. The ring shows
     * `channelSec`. `corpseCap`: corpses remembered at once (the oldest goes).
     */
    priest: {
      baseHp: 60,
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      damage: 0,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.6,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.45,
      attackReach: 0,
      hitReach: 0,
      swingIntervalSec: 1,
      swingWindupSec: 0.5,
      spawnSec: 0.6,
      scale: 1,
      keepDist: 10,
      backOffDist: 7,
      heal: { everySec: 4, frac: 0.15, radius: 6 },
      raise: { everySec: 8, windowSec: 6, radius: 6, hpFrac: 0.5 },
      channelSec: 0.6,
      corpseCap: 64,
    },
    /**
     * Stage M1 (NOTES.md 2026-12-03, "The Mortar Mage"): artillery. The Skeleton Mage file (a tint
     * and glow come in M2). Holds at `keepDist` from the nearest standing hero, backs off inside
     * `backOffDist`, and every `swingIntervalSec` locks the spot covering the most standing heroes
     * (within `attackReach`), casts for `swingWindupSec`, then places a mark that lands `lob.delaySec`
     * later: `damage` (with the usual level step) to every standing hero within `lob.radius`. It
     * moves at `lob.slowMul` of its speed during the cast and for `lob.slowAfterSec` after, never
     * places a mark within `lob.markGap` of a live one, and with `walkIn.aliveMax` or fewer enemies
     * left (the wave all spawned) walks in to `walkIn.dist`. `lob.poolCap` marks at once.
     */
    mortarMage: {
      baseHp: 60,
      levelHpStep: 0.06,
      levelHpCap: 1.5,
      damage: 22,
      levelDamageStep: 0.05,
      levelDamageCap: 2,
      speed: 1.6,
      levelSpeedStep: 0.02,
      levelSpeedCap: 1.4,
      levelScaleStep: 0.015,
      levelScaleCap: 1.3,
      radius: 0.45,
      attackReach: 18,
      hitReach: 18,
      swingIntervalSec: 5,
      swingWindupSec: 0.5,
      spawnSec: 0.6,
      scale: 1,
      keepDist: 16,
      backOffDist: 12,
      lob: { radius: 2.5, delaySec: 1.5, markGap: 2.5, poolCap: 16, slowMul: 0.25, slowAfterSec: 1.5 },
      walkIn: { aliveMax: 3, dist: 8 },
    },
    /** Stage 3g (NOTES.md 2026-11-29, "Stage 3g planning"): how today's enemies behave. */
    behaviour: {
      /**
       * Flanking: each wave comes from `sidesMin`–`sidesMax` sides (even odds), the first at a
       * random angle, the others every 360 / k ± `jitterDeg`; each spawn within `spreadDeg` of its
       * side. On Three gates: that many different gates.
       */
      flank: { sidesMin: 2, sidesMax: 3, jitterDeg: 15, spreadDeg: 20 },
      /** Hunting the downed: a downed hero within `radius` m draws enemies (a reviver first). */
      hunt: { radius: 8 },
      /**
       * Formation: a ranged with a risen brute within `radius` m holds `behind` m beyond that brute
       * (from their target), never nearer than its keep distance; it stops within `arrive` m.
       */
      formation: { radius: 8, behind: 2, arrive: 1 },
    },
  },

  /**
   * Stage 7 (NOTES.md 2026-12-12, "Stage 7 planning"): Holdout mode. A step every `minuteSec`: minute
   * m spawns the wave table's row m (rows 1 to 9, then row 9 growing by `waves.endless.growthPerWave`
   * a minute), at level m, spread over the minute; every count × `minuteScale`. The boss arrives at
   * `bossAtMin` (Endless: and every `bossEveryMin` after, HP × `waves.endless.bossHpMulPerBoss` per
   * earlier boss). The timed run is won at `limitSec`. Starting values; the sims tune `minuteScale`.
   */
  holdout: {
    limitSec: 900,
    minuteSec: 60,
    bossAtMin: 12,
    bossEveryMin: 10,
    minuteScale: 1,
  },

  waves: {
    /**
     * The 10 waves (stage 1e, NOTES.md 2026-11-11): how many of each type at 1 player, × the
     * player factor (rounded up). The boss never scales. Each wave's order is shuffled with the
     * run's seeded generator; the boss comes first. 1e.3, from the bot runs (NOTES.md
     * 2026-11-11): the 1e.1 counts × 1.2, rounded; waves 9 and 10 about × 1.15 again.
     * Stage 2d retune (JCCJ, 2026-11-16): waves 4-10 × 1.2, rounded.
     * JCCJ, 2026-11-19: every wave × 1.3, rounded to the nearest; the boss stays one.
     * JCCJ, 2026-11-29: that × 1.3 undone (these are the rows from before it); enemy HP × 1.3 instead.
     * Stage 3h (JCCJ, 2026-11-29): shieldbearers, archers and assassins swapped in from wave 2, each
     * row keeping its 1-player total.
     * Stage 3i (JCCJ, 2026-11-30): revenants from wave 3 (in rushers' places) and bone priests from
     * wave 5 (in mages' places), each row keeping its 1-player total.
     * Stage M1 (JCCJ, 2026-12-03): one Mortar Mage per player on waves 4 to 10, out of the Mage
     * column, so each row keeps its total.
     */
    table: [
      { rusher: 10 },
      { rusher: 11, brute: 1, shield: 1, assassin: 1 },
      { rusher: 10, ranged: 4, archer: 1, assassin: 1, revenant: 1 },
      { rusher: 14, brute: 4, shield: 1, ranged: 3, mortarMage: 1, archer: 1, assassin: 2, revenant: 1 },
      {
        rusher: 17,
        brute: 5,
        shield: 1,
        ranged: 3,
        mortarMage: 1,
        archer: 1,
        assassin: 2,
        revenant: 1,
        priest: 1,
      },
      {
        rusher: 18,
        brute: 5,
        shield: 2,
        ranged: 3,
        mortarMage: 1,
        archer: 2,
        assassin: 3,
        revenant: 2,
        priest: 1,
      },
      {
        rusher: 21,
        brute: 6,
        shield: 2,
        ranged: 4,
        mortarMage: 1,
        archer: 2,
        assassin: 3,
        revenant: 2,
        priest: 1,
      },
      {
        rusher: 22,
        brute: 7,
        shield: 3,
        ranged: 4,
        mortarMage: 1,
        archer: 3,
        assassin: 4,
        revenant: 3,
        priest: 2,
      },
      {
        rusher: 28,
        brute: 10,
        shield: 4,
        ranged: 7,
        mortarMage: 1,
        archer: 4,
        assassin: 5,
        revenant: 3,
        priest: 2,
      },
      {
        rusher: 14,
        brute: 5,
        shield: 2,
        ranged: 2,
        mortarMage: 1,
        archer: 2,
        assassin: 3,
        revenant: 2,
        priest: 2,
        boss: 1,
      },
    ] as WaveRow[],
    /** Extra share of a wave per player beyond the first. 0.5 → 1.0 (1e.3 bot runs) → 1.1 (2d retune). */
    perExtraPlayer: 1.1,
    maxPlayers: 8,
    /**
     * 5 → 30 s (1e.3 bot runs, JCCJ) → 2 s (stage 2a, JCCJ 2026-11-13). The next wave's first
     * spawn telegraphs show during the break, so they rise as it ends. Crates still drop.
     */
    breakSec: 2,
    enemyCap: 120,
    /**
     * Endless mode (stage 2g, JCCJ, NOTES.md 2026-11-18): past the table, a normal wave is the
     * `baseWave` row and a boss wave (every `bossEvery`th) the `bossWave` row, each × (1 +
     * `growthPerWave` per wave past that row), then × the player factor. One boss per boss wave,
     * its HP × `bossHpMulPerBoss` per earlier boss on top of its level growth. Starting values.
     */
    endless: {
      bossEvery: 10,
      baseWave: 9,
      bossWave: 10,
      growthPerWave: 0.08,
      bossHpMulPerBoss: 1.25,
      /** Stage M1: a quarter of the row's Mage column (Mages and Mortar Mages), rounded up, are Mortar Mages. */
      mortarFrac: 0.25,
    },
    /** Divided by the player factor (`spawnInterval`, slice 1e.3). */
    spawnIntervalSec: 0.3,
    /** 21–26 → 27–32 m with the 20 m ring (stage 2b): still 7–12 m past the edge. */
    spawnRadiusMin: 27,
    spawnRadiusMax: 32,
  },

  /**
   * Map v2 (stage 2b, NOTES.md 2026-11-14): solid round obstacles, hand-placed, shared by the
   * server and the client. Heroes and enemies slide around them; hero bolts, gun shots and enemy
   * bolts are blocked; melee hits, the slam, mortar shells, zones and combos pass. 6 columns at
   * 9.5–11.5 m and 4 rocks at 14.5–16.5 m, gaps of 3.2 m or more, none within 5 m of the hold
   * point. None sits in the +x sector where the server tests place heroes and skeletons.
   */
  arena: {
    obstacles: [
      { x: 2.59, z: -9.66, r: 0.6, kind: 'column' },
      { x: -4.65, z: -9.97, r: 0.6, kind: 'column' },
      { x: -8.81, z: -3.56, r: 0.6, kind: 'column' },
      { x: -10.81, z: 3.93, r: 0.6, kind: 'column' },
      { x: -5, z: 8.66, r: 0.6, kind: 'column' },
      { x: 2.72, z: 10.14, r: 0.6, kind: 'column' },
      { x: 8.21, z: -13.14, r: 1.4, kind: 'rock' },
      { x: -11.31, z: -11.31, r: 1.4, kind: 'rock' },
      { x: -14.01, z: -3.75, r: 1.4, kind: 'rock' },
      { x: -2.87, z: 16.25, r: 1.4, kind: 'rock' },
    ] as { x: number; z: number; r: number; kind: 'column' | 'rock' }[],
    /** Enemies and bots look this far ahead (m) for an obstacle to steer around. */
    steerLookAhead: 3,
    /** A crate spot that touches an obstacle is re-rolled up to this many times, then skipped. */
    crateRerollTries: 8,
  },

  /**
   * Stage 3c (NOTES.md 2026-11-21, "Stage 3c planning"): the second map, "Three gates". Map 1,
   * "Open field", is `arena` and `ring` above, unchanged. Here a wall (a regular polygon of
   * straight pieces, its colliders circles along each piece) closes the field, with 3 gates the
   * skeletons must come in through. Both maps share `ring` (20 / 40 / 2.6 / 3.6) and the crate
   * rule. Angles in degrees, from +x toward +z.
   */
  maps: {
    /**
     * Stage 6a (NOTES.md 2026-12-08, "Plateau planning"): the Plateau, one layout with the citadel
     * on or off. The raised ground is a disc and three ramps; each ramp runs from its foot along
     * the cliff (`footSpanDeg` back from its angle, centreline at `legR`), turns once and climbs in
     * radially to `topR`. Drawn 2 m high in 6b; the physics is flat.
     */
    /**
     * Stage 8 (NOTES.md 2026-12-12, "Stage 8 planning"): The Spiral, one layout with the citadel on
     * or off. One road winds in `turns` full coils from the mouth (`outerR` from the centre, at
     * angle 0) to the hold point, `pitch` m nearer the centre per turn. The walls are a spiral of
     * circles half a pitch either side of the road; they stop enemies only (heroes, shots and
     * zones cross them). The outer wall starts `wallStartDeg` round from the mouth and the inner
     * one stops `wallEndGapDeg` short of the road's end, so the road is open at both ends.
     */
    spiral: {
      /** The road's radius at the mouth, where the first coil starts (m). */
      outerR: 29,
      /** How much nearer the centre each full turn brings the road (m). The clear lane is this less a wall. */
      pitch: 7,
      /** Full coils (the road's length is about 4π × the mean radius × turns / 2: 278 m at 2). */
      turns: 2,
      /** The road's points are this far apart in angle (degrees). */
      stepDeg: 5,
      /** Wall colliders: circles of this radius, this far apart along the spiral (no gap). */
      wallCircleR: 0.5,
      wallSpacing: 0.8,
      /** The outer wall starts this many degrees round from the mouth; the inner stops this short of the end. */
      wallStartDeg: 25,
      wallEndGapDeg: 40,
      /** The drain edge, the map edge and where the road starts (m). */
      ringRadius: 38,
      mapRadius: 50,
      spawnRadius: 44,
      /**
       * A wave ends this long after its last enemy spawned even if some are alive (s); the stragglers
       * carry on into the next wave. Waves and Endless only (Holdout has no wave end).
       */
      waveLimitSec: 90,
    },
    plateau: {
      radius: 16,
      rampAnglesDeg: [270, 30, 150],
      footSpanDeg: 32,
      legR: 20.6,
      topR: 14,
      rampWidth: 3.6,
      /** The foot's first metres have no cliff at the sides; the road reaches it from this far out. */
      footOpen: 1.5,
      footApproach: 2,
      cliffCircleR: 0.5,
      cliffSpacing: 0.5,
      /** The drain edge (past the ramp feet) and the map edge. */
      ringRadius: 24,
      mapRadius: 50,
      /** Each road starts here, at its foot's angle. */
      spawnRadius: 47,
      /** An enemy pushed or pulled off the edge is stunned this long (s). */
      fallStunSec: 3,
      /** Routing: points on the ground ring round the whole plateau. */
      routeRingR: 25,
      routeRingStepDeg: 20,
    },
    gates: {
      /** Centre to the middle of each straight edge (m). */
      apothem: 26,
      /** Straight edges; a gate sits in the middle of an edge, so each gate angle is an edge normal. */
      sides: 24,
      /** The first edge normal; the others follow every 360 / sides. */
      firstEdgeDeg: 90,
      gateAngles: [90, 210, 330],
      /** The gap between the two towers' surfaces (m). */
      gateWidth: 4,
      /** Wall colliders: circles of this radius with centres this far apart along each edge (no gap). */
      wallCircleR: 0.9,
      wallSpacing: 0.9,
      /** A tower each side of each gate. */
      towerR: 1.5,
      /** Routing: the inner mouth is this far inside the wall line, the outer mouth `orbit` outside. */
      mouth: 2.5,
      orbit: 3,
      /** Outside, farther than this from the nearest gate, an enemy walks along the outside first. */
      approachDeg: 20,
      /** Spawns: a random gate, within this of its angle, at these radii, this far clear of solids. */
      spawnArcDeg: 12,
      spawnRadiusMin: 30,
      spawnRadiusMax: 34,
      spawnClearance: 1.5,
      spawnRerollTries: 8,
      /** Hand-placed cover inside the wall: a rock beside each gate's line, a column between gates. */
      obstacles: [
        { x: -1.95, z: 13.86, r: 1.4, kind: 'rock' },
        { x: -11.03, z: -8.62, r: 1.4, kind: 'rock' },
        { x: 12.98, z: -5.24, r: 1.4, kind: 'rock' },
        { x: 8.66, z: 5, r: 0.6, kind: 'column' },
        { x: -8.66, z: 5, r: 0.6, kind: 'column' },
        { x: 0, z: -10, r: 0.6, kind: 'column' },
      ] as { x: number; z: number; r: number; kind: 'column' | 'rock' }[],
    },
    /**
     * Stage 3k (NOTES.md 2026-11-30, "Stage 3k map design, The Coil" and "Stage 3k planning"):
     * The Coil, Citadel mode only: a wall (3c's pieces, towers and gate rules, at `apothem` with
     * `sides` edges). Stage 3l (NOTES.md 2026-12-01, "Stage 3l planning") replaced its spirals:
     * three concentric lanes at `lanesR` (two-way rings, a point every `laneStepDeg`), rock rows at
     * `rows.radii` between them (circles of `circleR`, at most `spacing` apart), each row with a gap
     * every `gapStepDeg` from its `gapStartDeg` (`gapWidth` between rock surfaces), so each row's
     * gaps sit 30° from the next row's. A one-way radial runs through each gap; a spoke runs in
     * from each gate's inner mouth to lane 44; row 19's gaps lead to the citadel. The rows block
     * movement only (JCCJ answer 4). Starting values.
     *
     * Round 2 (NOTES.md 2026-12-01, "The Coil made smaller"): half a lane (0.8 m) clear either side
     * of each lane, so lanes 5 m apart; the inner ground 19 → 13.3 m; 2 gaps in the inner row;
     * the wall on the outer lane (each gate's inner mouth is the outer lane's point: no spoke);
     * the drain at the outer lane's outer edge; normal enemy speed.
     */
    coil: {
      apothem: 28.3,
      /** Divisible by 3, so the gates at 90/210/330° stay edge normals (pieces 6.6 m). */
      sides: 27,
      firstEdgeDeg: 90,
      gateAngles: [90, 210, 330],
      spawnRadiusMin: 32,
      spawnRadiusMax: 37,
      /** The drain edge (the outer lane's outer edge) and the map edge. */
      ringRadius: 26.6,
      mapRadius: 41,
      lanesR: [25.8, 20.8, 15.8],
      laneStepDeg: 10,
      rows: {
        radii: [23.3, 18.3, 13.3],
        gapStartDeg: [0, 30, 0],
        /** Per row: 6, 6 and 2 gaps (at most 2 roads into the citadel). */
        gapStepDeg: [60, 60, 180],
        gapWidth: 4,
        circleR: 0.9,
        spacing: 1.8,
      },
      /** Junctions lean toward the emptier link: weight 1 / (1 + leanK × enemies on it). */
      leanK: 0.5,
      /**
       * A road is inward when the walk along it (to the next choice) brings the citadel nearer by
       * at least this share of the walk's length; otherwise it is the one allowed loopback.
       */
      inwardFrac: 0.5,
      /**
       * Every enemy kind, the boss and summons too, is this much faster on The Coil (JCCJ decision
       * 7: 1.3; 1 since 3l round 2, the walk being about as long as the other maps').
       */
      enemySpeedMul: 1,
      /**
       * Crates anywhere (JCCJ decision 9). Stage 3l: one of four zones at equal odds (split at the
       * rows), then uniform by area; at least `citadelGap` m off the citadel's surface and `wallGap`
       * m inside the wall.
       */
      crate: { citadelGap: 5, wallGap: 1.5 },
      /** Stage 3l: cover in the inner ground, between the inner radials, off every road. */
      obstacles: [
        { x: 0, z: 8.4, r: 0.6, kind: 'column' },
        { x: -7.27, z: -4.2, r: 0.6, kind: 'column' },
        { x: 7.27, z: -4.2, r: 0.6, kind: 'column' },
      ] as { x: number; z: number; r: number; kind: 'column' | 'rock' }[],
    },
  },

  /**
   * Citadel mode (stage 3a, NOTES.md 2026-11-21): the hold platform (radius `ring.holdRadius`)
   * becomes a citadel the skeletons attack; the run is lost when it falls. Starting values.
   */
  citadel: {
    /**
     * Health at 1 player, and added per extra player (bots count); fixed for the run. Stage 3j: it
     * gets `repairFrac` of max back at each wave's end.
     */
    baseHp: 2000,
    hpPerPlayer: 400,
    /** A counted hero hit (not an aura or damage over time) holds an enemy on that hero this long (s). */
    aggroSec: 6,
    /** ... unless the hero is further than this from the enemy (m). 10 → 14 (stage 3j) → 10 (3l). */
    aggroLeash: 10,
    /**
     * Stage 3l (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" 4): more than this long (s) outside
     * the `threatGap` zone of the hero holding its aggro, an enemy goes back to the citadel, even
     * while that hero keeps hitting it. A hit that takes aggro (none held, or another hero) starts
     * the clock afresh; the zone resets it. `aggroSec` no longer binds.
     */
    aggroOutSec: 3,
    /**
     * Stage 3j (NOTES.md 2026-11-30, "Citadel fixes planned"): a skeleton within this edge gap (m)
     * of a standing hero, in any direction, takes aggro on the nearest one (renewed while in
     * range). Replaces 3a's "in the way" (2 m ahead, within 60°). The bone priest is exempt.
     * 5 → 3 (stage 3l). It stops at The Coil's rock rows.
     */
    threatGap: 3,
    /**
     * Stage 3j: at each wave's end the citadel gets back this share of its max health (capped).
     * 0.1 → 0.05 (JCCJ 2026-12-01, 3l round 2).
     */
    repairFrac: 0.05,
    /** Stage 3j: the break between waves with the citadel on (s); `waves.breakSec` with it off. */
    breakSec: 6,
    /**
     * Stage 3j: in Citadel mode both maps are this much bigger: the ring, the map edge, the spawn
     * radii, the props' positions and the Three gates wall (its sides too, so each piece keeps its
     * length). The hold platform, the hero starts, the gates and every body keep their size.
     */
    scale: 1.5,
    /**
     * Stage 3j: the enemy roads, Citadel mode only. One road per side: Open field's `sidesDeg`, or
     * inside each Three gates gate. `template` is the road's bends as polar points (m, degrees
     * from the side's angle), outer first; the road then runs straight to the citadel's surface.
     * On Three gates the road starts at the gate's inner mouth and keeps the bends inside it.
     * Enemies head for their next bend and move on within `advanceDist`; a spawn sits within
     * `mouthJitter` of its road's start. Every road keeps `clearance` from every solid (tested).
     * `rocks` (radius `rockR`) stand outside the outer bends; they are props (solid).
     */
    paths: {
      sidesDeg: [90, 210, 330],
      // NOTES' example (±25/20/10°) wound 2.0× (Open field) and 2.4× (Three gates) and ran into
      // two ×1.5 props; these bends keep every road 1 m clear on both maps: 1.39× (≈59 m) on Open
      // field and 1.61× (≈54 m) on Three gates (stage 3j build notes).
      template: [
        { r: 45, deg: 0 },
        { r: 36, deg: 13 },
        { r: 27, deg: -15 },
        { r: 18, deg: 8 },
        { r: 9, deg: -8 },
      ] as { r: number; deg: number }[],
      rocks: [
        { r: 36, deg: 21 },
        { r: 27, deg: -23 },
      ] as { r: number; deg: number }[],
      rockR: 1.4,
      advanceDist: 1.5,
      mouthJitter: 2,
      clearance: 1,
    },
    /** Client: the under-attack arrow shows for this long after a hit (s). */
    hitMarkerSec: 1.5,
    /** Every hit on the citadel × this (the load room sets 0; stage 3b's Stone ward lowers it). */
    damageTakenMul: 1,
    /**
     * Stage 3b (NOTES.md 2026-11-21, "Stage 3b planning"): one power per element, armed by the
     * standing heroes of that element; `[tier 1, tier 2]` pairs. Distances are from the wall.
     * Powers credit nobody: no kill credit, XP, numbers or aggro.
     */
    powers: {
      /** Firebolts: real bolts at enemies attacking the citadel within `range`, nearest first. */
      fire: {
        range: 10,
        intervalSec: 1,
        targets: [1, 2],
        damage: 20,
        speed: 22,
        hitRadius: 0.15,
        burnDps: 4,
        burnSec: 2,
      },
      /** Stone ward: hits on the citadel × this; an enemy whose hit lands is slowed. */
      earth: { damageTakenMul: [0.8, 0.65], slowFrac: 0.3, slowSec: 1.5 },
      /** Spring: repairs the citadel and heals standing heroes within `radius`. */
      water: { repairPerSec: [4, 8], healPerSec: [4, 8], radius: 4 },
      /** Gale pulse: every `intervalSec`, enemies within `radius` slide `knockback` m outward. */
      air: { intervalSec: [20, 12], radius: 4, knockback: 4 },
    },
    /** Stage 3b: G by a standing hero of that element within `range` of the wall; per-element cooldown. */
    overcharge: {
      range: 3,
      cooldownSec: 45,
      /** A ring of fire from the wall out to `width`, `dps` per tick (never a zone, never fuses). */
      fire: { width: 3, durationSec: 5, dps: 15 },
      earth: { radius: 6, rootSec: 2 },
      /** Repairs `repairFrac` of max health; standing heroes within `radius` healed `healFrac` of theirs. */
      water: { repairFrac: 0.15, healFrac: 0.25, radius: 4 },
      air: { radius: 8, knockback: 6 },
    },
  },

  revive: {
    bleedOutSec: 20,
    downedReviveSec: 3,
    deadReviveSec: 5,
    radius: 2,
    downedReviveHpFrac: 0.5,
    deadReviveHpFrac: 0.5,
  },

  aim: {
    assistOn: true,
    /** Half-angle of the aim-assist cone (radians). */
    assistCone: 0.45,
  },

  net: {
    ratePerSec: 60,
    burst: 120,
    floodKickMs: 3000,
    /** A flood streak ends after this long without a dropped message. */
    floodQuietMs: 1000,
    staleInputMs: 250,
    maxAbsNumber: 1e4,
    /**
     * Hard cap on raw frames per client per second, of any kind (Colyseus maxMessagesPerSecond).
     * Over it the client is cut off at once. A normal client sends about 20 (audit 1, F3/F4).
     */
    maxFramesPerSec: 240,
    /** Largest matchmaking request body (bytes); join and create options are tiny (audit 1, F2). */
    maxMatchmakeBodyBytes: 16 * 1024,
    /** A client with more than this unsent (it stopped reading) is dropped (audit 1, O1). */
    maxSendBacklogBytes: 1024 * 1024,
    /** Open TCP connections one LAN address may hold; the host laptop is exempt (audit 3, A6). */
    maxConnectionsPerIp: 16,
    /** Open TCP connections the server holds in all (audit 3, A6). */
    maxConnections: 512,
    /** A request's headers must arrive within this time (s; Node's default is 60) (audit 3, A6). */
    headersTimeoutSec: 10,
    /** A whole HTTP request must arrive within this time (s; Node's default is 300). */
    requestTimeoutSec: 15,
    /**
     * The Vite dev client's port. Only with CROSSFIRE_DEBUG=1 (`npm run dev`) may a page on this
     * port of the same machine talk to the game server cross-origin (audit 3, A1).
     */
    devClientPort: 5173,
  },

  lobby: {
    maxPlayers: 8,
    maxNameLength: 16,
    /** Extra connections allowed beyond the players (host pages). */
    maxHostConnections: 4,
    /**
     * Colyseus' own client limit for a room (joined + unused seat reservations), kept far above
     * the real caps (players, host pages; checked in onJoin) so unused reservations from a few
     * addresses can't lock the lobby (audit 3, A4).
     */
    roomClientLimit: 64,
    /** A bot added from the host page must join within this time, or its seat is freed (s). */
    botTicketSec: 10,
    /** A seat reserved over HTTP must be taken by its socket within this time (s). */
    seatReservationSec: 5,
    /** Joins one LAN address may start per seat-reservation window (the host laptop is exempt). */
    maxReservationsPerIp: 2,
    /** A client must acknowledge JOIN within this time, or it is dropped and its seat freed (s). */
    joinAckSec: 5,
    /** Player seats one LAN address may hold at once; the host laptop is exempt (audit 1, R2). */
    maxSeatsPerAddress: 1,
    /** A kicked LAN address cannot rejoin for this long (s). */
    kickCooldownSec: 60,
    /** Combining marks kept per character; more are dropped (audit 1, R3). */
    maxMarksPerGrapheme: 4,
    /** Hard cap on a name's length in UTF-16 units, whatever it is made of. */
    maxNameUnits: 64,
    /**
     * A player who drops mid-run keeps their seat and hero this long (s, wall clock: a pause
     * doesn't stop it). Stage 1f.
     */
    reconnectSec: 30,
  },

  /** The support flare, a ping with no gameplay effect. Stage 2a: any state, once per cooldown. */
  flare: {
    durationSec: 6,
    /** Per player, in sim time (JCCJ, 2026-11-13; replaces "dead players only, once per wave"). */
    cooldownSec: 10,
    /** Pool size: one per player is enough. */
    cap: 8,
  },

  pause: {
    /** A player can pause again only this long after the resume of their own last pause (s). */
    cooldownSec: 10,
    /** How long the client shows "Pause available in N s" after an Esc during the cooldown (s). */
    hintSec: 2,
  },

  log: {
    /** A perf line (tick time, memory, bandwidth) is written to the match log this often. */
    perfIntervalSec: 10,
    /** Each client reports its tier and fps this often during a run. */
    clientReportSec: 10,
    /** The server accepts at most one report per player in this time; extras are rejected. */
    clientReportMinGapSec: 5,
    /** A report older than this is left out of the perf line. */
    clientReportMaxAgeSec: 20,
    /** Limits of a valid report. */
    maxReportFps: 1000,
    maxCanvasPx: 16384,
    minDpr: 0.25,
    maxDpr: 8,
    /**
     * A frame longer than this is a sleeping or frozen machine, not a frame (ms). Hidden tabs are
     * caught by the visibility event instead (JCCJ, 2026-11-09).
     */
    maxFrameMs: 10_000,
  },

  /** The test-only load room (CROSSFIRE_LOAD_ROOM=1). Never used in a real game. */
  loadTest: {
    /** Wave size so large that the spawner never runs out: the field stays at the cap (3:1:1 mix). */
    waveBase: 1_000_000,
    /** Stage 7: in Holdout the load room queues about this many enemies a minute (a spawn every few ticks). */
    holdoutMinuteEnemies: 6000,
    /** Budget: sim tick + state patch, 95th percentile over the run (ms). */
    tickBudgetMs: 10,
    /** Samples before this are warm-up and ignored for memory and load (s). */
    warmupSec: 120,
    /** Memory: median of the last `lateSec` vs the median from warm-up to `earlyEndSec`. */
    earlyEndSec: 300,
    lateSec: 180,
    memoryGrowthFactor: 1.1,
    memorySlackMB: 5,
    /** Load held: enemies ≥ this share of the cap ... */
    loadShare: 0.95,
    /** ... in at least this share of the samples. */
    loadSampleShare: 0.9,
  },

  /** Stage 2h: damage numbers (NOTES.md 2026-11-18, "Stage 2h planning"). */
  numbers: {
    /**
     * Per-tick amounts (zones, burn, auras, combo fields, ring drain and regen, Rain, Wellspring)
     * are summed per player per target over this window; single hits go out at once (s).
     */
    windowSec: 0.4,
  },

  client: {
    /**
     * Hero stat bars on the pick screen (JCCJ, NOTES.md 2026-11-19): the weakest of the 8 heroes
     * on a stat gets this share of a full bar; the strongest a full one (starting value).
     */
    statBars: { minFrac: 0.15 },
    /** Stage 2g.2: the endless boss-wave banner ("Wave 20: boss wave!") shows this long (s). */
    bossBannerSec: 3,
    /**
     * Stage 2h.2: floating damage numbers (NOTES.md 2026-11-18 and 2026-11-19). A number stays
     * where the hit happened and rises `riseM` over `lifeSec`, fading out. Font size grows with
     * log10 of the amount, `minPx` (1–9) to `maxPx` (1000+; P1a: 18 to 30 at Medium). Each starts up to ±`jitterM` to
     * the side. At most `cap` on screen (`capLow` on Low); when full, the oldest is reused.
     */
    numbers: {
      riseM: 1,
      lifeSec: 0.8,
      cap: 40,
      capLow: 20,
      minPx: 18,
      maxPx: 30,
      /** P1a: the Small / Medium / Large setting scales the font (Medium is the default). */
      sizeScale: { small: 0.8, medium: 1, large: 1.25 },
      jitterM: 0.4,
      /** The fade starts at this share of the life. */
      fadeFrom: 0.5,
    },
    /** Remote entities render this far behind the newest snapshot (ms). */
    interpDelayMs: 100,
    /** Snapshots kept per entity for interpolation. */
    snapshotBuffer: 8,
    /** Unacknowledged inputs kept for prediction replay. */
    pendingInputCap: 64,
    /** Prediction errors above this snap instead of smoothing (m). */
    snapDistance: 2,
    /** Time constant of the prediction error smoothing (s). */
    smoothingSec: 0.1,
    /** Retry interval on the join screen (run in progress, host unreachable) (ms). */
    joinRetryMs: 5000,
    /** A killed enemy stays visible this long for its death animation (s). */
    deathAnimSec: 3,
    /** Extra enemy views beyond the enemy cap, for enemies still playing their death. */
    deathViewSlack: 40,
    /**
     * The camera (stage 3f, a per-player setting). Close: today's camera, `offset` from the
     * followed hero (look test). Overview: looks at the hold point from `pitchDeg` above the
     * ground, far enough to fit the ring + `ringMargin`, or the farthest drawn hero +
     * `heroMargin` (capped at `maxFitRadius`). The fit eases out over `zoomOutSec` and back in
     * over `zoomInSec`; a switch eases over `switchSec`. In Overview the shadow frustum covers
     * the fit radius + `shadowMargin` (m), and the ring sits in the band above the HUD.
     * `portraitFov` on a screen taller than wide.
     */
    camera: {
      close: { offset: { x: 0, y: 17, z: 12.5 }, fov: 42 },
      portraitFov: 58,
      /** How fast the camera catches up with the followed hero (1/s; was hard-coded 8). */
      followRate: 8,
      /** Close's shadow frustum half-width (m; was hard-coded in the stage). */
      shadowHalf: 24,
      overview: {
        pitchDeg: 62,
        ringMargin: 2,
        /**
         * Stage 3l round 2 (JCCJ 2026-12-01: "doesn't need to zoom out so much"): Overview fits
         * this share of the ring plus its margin, on every map; a farther hero still widens it.
         */
        ringFitShare: 0.75,
        heroMargin: 2,
        maxFitRadius: 42,
        zoomOutSec: 0.25,
        zoomInSec: 1,
        switchSec: 0.3,
        shadowMargin: 4,
        /**
         * The kit bar covers the bottom of the screen: Overview fits the ring in the band above
         * it. The game measures the bar every `hudMeasureMs` and keeps `hudGapPx` above it;
         * `hudReservePx` until the first measurement. At most `maxReserve` of the height.
         */
        hudReservePx: 290,
        hudGapPx: 8,
        hudMeasureMs: 500,
        maxReserve: 0.45,
      },
    },
    /**
     * Stage 3a: the citadel's look (KayKit castle, about 2 × 2.3 × 4 m at scale 1), set on the
     * platform's first tier. Below `damagedFrac` / `heavyFrac` of its health it darkens and
     * throws sparks; a hit throws a short burst on the hit side; after a fall the ruin shows.
     */
    citadel: {
      scale: 1.4,
      baseY: 0.32,
      ruinScale: 2.4,
      damagedFrac: 0.5,
      heavyFrac: 0.25,
      /** Colour multiplier at each damage level. */
      damagedShade: 0.8,
      heavyShade: 0.62,
      /** Sparks per second while damaged and heavily damaged; sparks per hit. */
      sparksPerSec: 6,
      heavySparksPerSec: 16,
      hitSparks: 6,
      /** The under-attack arrow sits this far inside the screen edge (CSS px). */
      arrowMargin: 36,
      /** Stage 3b: particles per overcharge burst and per Gale pulse; ring-of-fire flames per second. */
      overchargeParticles: 70,
      pulseParticles: 36,
      fireRingPerSec: 90,
      /**
       * Stage 3j: the enemy roads, a dusty ribbon on the ground (one quad per road, each running
       * half a width past its ends so the bends join). Art values.
       */
      road: { width: 2.6, color: 0x9a8058, opacity: 0.85, y: 0.025 },
      /** Stage 3j: the repair toast at a wave's end stays this long (s). */
      repairToastSec: 2.5,
      /**
       * Stage 9: the next hold site's marker on the ground (a pulsing ring and disc `radius` m wide, at
       * height `y`), the minimap's ring and the toasts (how long they stay, s). Art values.
       */
      holdMarker: { color: 0xffd23f, radius: 3.4, y: 0.06, pulseSec: 1.2, toastSec: 4 },
      /**
       * Stage V1b (point 10): a red glow on the side that was hit, a curved patch `arc` rad wide at
       * `radius` m from the centre, `height` m tall, fading over `sec`. A hit within `sameSide` rad
       * of a live glow refreshes it; `cap` glows at most. Art values.
       */
      hitPulse: {
        color: 0xff2a1a,
        opacity: 0.75,
        sec: 0.35,
        radius: 2.1,
        height: 3,
        arc: 1.3,
        sameSide: 0.6,
        cap: 4,
      },
    },
    /**
     * Stage 3k: The Coil's roads in shades, so a team can call "the dark road". Stage 3l: lane 34
     * dark (A), lane 24 light (B); lane 44 and the radials keep `citadel.road`'s colour; drawn
     * `width` m wide (the other maps keep 2.6). The rows' rocks: `rock` (height, colour). Art values.
     */
    /**
     * Stage 6b1 (NOTES.md "Plateau look decisions", 2026-12-09): the Plateau drawn `height` m up.
     * The physics is flat. Art values: colours, sizes (m).
     */
    plateau: {
      /** The drawn height of the raised ground (m). */
      height: 2,
      /** A ramp's flat landing runs this far either side of its turn (m). */
      landingHalf: 1.8,
      /** The steepest rise per metre walked (a test limit for the drawn ramps). */
      maxSlope: 0.2,
      /** Overview: the outline round a unit's dot or ring on the raised ground. */
      outlineColor: 0xf3dfb0,
      topColor: 0xc9a46a,
      mottleColor: 0xb8945c,
      tuftColor: 0x9a8450,
      /** Cliff face rows, bottom to top: [height fraction, colour]; the last row is the lighter lip. */
      faceRows: [
        [0, 0x8a4a2c],
        [0.28, 0x6a3620],
        [0.5, 0x8a4a2c],
        [0.8, 0x7a4026],
        [0.9, 0x8a4a2c],
        [0.925, 0xb0683e],
        [1, 0xb0683e],
      ] as readonly (readonly [number, number])[],
      /** The dark band on the low ground at the cliff's foot: width (m) and opacity at the wall. */
      footWidth: 1.2,
      footOpacity: 0.5,
      footColor: 0x2a1c12,
      lipColor: 0xead7a4,
      lipWidth: 0.3,
      /** The lip stops this far (m) either side of a ramp's top. */
      lipGap: 2.4,
      rampColor: 0xb08a58,
      rampRidgeColor: 0x8a6840,
      /** A ridge every `ridgeEvery` m, `ridgeWidth` m wide. */
      ridgeEvery: 0.8,
      ridgeWidth: 0.1,
      wallColor: 0x8a4a2c,
      /** A ramp's low side walls start this far from its foot (m): the first metres are open. */
      wallFrom: 1.5,
      postColor: 0xd8d0c0,
      postHeight: 0.45,
      postSize: 0.3,
      mottles: 14,
      tufts: 40,
      /** Props drawn deterministically from this seed. */
      seed: 0x6b1,
      /**
       * Stage 6b2 (NOTES.md "Stage 6b2 planning"): the two-level edge of a hit area. The path is
       * walked every `step` m (at most `maxSamples` samples); a jump of more than `jump` m between
       * two samples is a step (the steepest ramp rises 0.162 m per m), drawn as a vertical strip
       * `faceOut` m out from the face. Elsewhere a `width` m band at the ground + `lift`. An aura
       * gets a thinner, fainter one (`auraWidth`, `auraOpacity`).
       */
      edge: {
        width: 0.14,
        lift: 0.07,
        faceOut: 0.1,
        step: 0.1,
        jump: 0.05,
        maxSamples: 600,
        maxSteps: 32,
        auraWidth: 0.1,
        auraOpacity: 0.55,
      },
      /**
       * Stage 6b2: a unit whose drawn ground drops more than `minDrop` m in one frame falls: drawn
       * height (drop) × (1 − t²) over `sec` s. A skeleton tips `tipDeg` outward, then lands with a
       * dust ring (`dustR0` to `dustR1` m over `dustSec` s), `pebbles` pebbles, a squash (height ×
       * `squash` for `squashSec` s) and the `plateau.fall` thud. A hero only drops.
       */
      fall: {
        sec: 0.35,
        minDrop: 1,
        tipDeg: 20,
        squash: 0.85,
        squashSec: 0.1,
        dustColor: 0xcbb08a,
        dustR0: 0.4,
        dustR1: 1.5,
        dustSec: 0.45,
        pebbles: 10,
      },
    },
    coil: {
      road: { colorA: 0x6e5a3e, colorB: 0xc4ad84, width: 1.6 },
      rock: { height: 0.7, color: 0x77706a },
    },
    /** Stage 8: The Spiral's sealed walls, drawn as a low run of stone (art values). */
    spiral: {
      wall: { height: 1, color: 0x8a8076 },
    },
    /**
     * Stage 3l (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" 5): in Overview only, the flare
     * ×`flareScale`, hero colour rings ×`ringScale` and glowing (additive, `ringOpacity`), and a
     * red dot under each enemy (`enemyDot`: radius m, height m). Art values.
     */
    overview: {
      flareScale: 3,
      ringScale: 2,
      ringOpacity: 1,
      enemyDot: { radius: 0.75, y: 0.05, color: 0xff3b30, opacity: 0.85 },
    },
    /**
     * Stage 3l: the minimap in the bottom right, above the controls list, in both camera modes:
     * `sizePx` CSS px, redrawn `hz` times a second, the map's wall (or ring) + `marginM` m across.
     * Dots in CSS px. Art values.
     */
    minimap: {
      sizePx: 180,
      hz: 10,
      marginM: 2,
      heroDotPx: 3.5,
      meDotPx: 5,
      enemyDotPx: 1.6,
      flarePx: 6,
      enemyColor: '#ff3b30',
      meEdge: '#f2c14e',
      heroEdge: '#ffffff',
      background: 'rgba(14, 16, 20, 0.72)',
      ground: '#3b4a2f',
      wall: '#a89a86',
      rock: '#8b847c',
      road: '#9a8058',
      citadel: '#4f9d5a',
      /** Stage P1b (point 13): one gold square with a dark outline for every crate kind. */
      crateColor: '#ffd23f',
      crateEdge: '#1a1a1a',
      cratePx: 4,
      /** One ring pings when a crate appears: its life (s) and the radius it grows to (px). */
      pingSec: 1.2,
      pingPx: 12,
      /** Stage P1b (points 10 and 11): the citadel's disc pulses this red while hits continue, and a downed hero is this red cross. */
      hitColor: '#ff3b30',
      crossColor: '#ff3b30',
      crossPx: 4,
      /** Stage 9: the next hold site's ring on the minimap. */
      nextHoldColor: '#ffd23f',
      nextHoldPx: 5,
      pulseSec: 0.6,
      /** Stage 6b2: the Plateau's top, its cliff outline, its ramps and the uphill chevrons. */
      plateauTop: '#c9a46a',
      plateauCliff: '#8a4a2c',
      plateauRamp: '#b08a58',
      plateauChevron: '#ead7a4',
    },
    /**
     * Stage P1b (NOTES.md 2026-12-07, "Stage P1b planning"; JCCJ 2026-12-06 points 10 to 12): the
     * citadel's and downed heroes' alerts. The horn sounds at most every `hornGapSec` while hits
     * continue, with a more urgent one below 50% and a critical one below 25% (a stronger tier
     * sounds at once). The heartbeat runs the last `heartbeatSec` of a bleed-out, from one beat
     * every `beatSlowSec` to one every `beatFastSec`.
     */
    alerts: {
      hornGapSec: 4,
      hornUrgentFrac: 0.5,
      hornCriticalFrac: 0.25,
      heartbeatSec: 5,
      beatSlowSec: 1,
      beatFastSec: 0.35,
      /** How long the citadel bar's red flash and shake last after a hit (s). */
      barFlashSec: 0.45,
    },
    /**
     * Stage V1b (NOTES.md 2026-12-08, "Stage V1b"; JCCJ 2026-12-06 points 2, 11, 12), over a
     * downed or dead hero: a ring of `dots` dots (the revive; the Effects Lab's "Revive by
     * standing") inside a red arc (the bleed-out, redrawn in `arcSteps` steps) with the seconds,
     * on a sprite that keeps one size on screen in both cameras (`screenScale`, about a tenth of
     * the view's height) and is lifted `lift` of itself above the name tag; a circle of the revive
     * radius on the ground; and a pillar of light in the player's colour (in Overview
     * × `overviewScale` wide and × `overviewHeight` tall: seen from above, height shows short). Colours in the sprite
     * are CSS (it is drawn on a canvas of `px` pixels); `ringRadius`, `dotRadius` and the arc's
     * are shares of that canvas. Art values.
     */
    downed: {
      screenScale: 0.08,
      lift: 0.32,
      px: 128,
      dots: 24,
      ringRadius: 0.31,
      dotRadius: 0.032,
      dotActiveRadius: 0.043,
      litColor: '#7dff9c',
      emptyColor: '#8a8a8a',
      emptyAlpha: 0.8,
      pausedAlpha: 0.5,
      arcColor: '#ff3a2a',
      arcRadius: 0.43,
      arcWidth: 0.05,
      arcSteps: 120,
      backColor: 'rgba(0, 0, 0, 0.45)',
      circle: { color: 0x7dff9c, width: 0.12, y: 0.06, faint: 0.22, bright: 0.55 },
      pillar: {
        radius: 0.45,
        height: 14,
        opacity: 0.35,
        deadOpacity: 0.16,
        overviewScale: 3,
        overviewHeight: 4,
      },
    },
    /** Stage 2f.2: the pick screen's hero preview (CSS px, seconds, metres). */
    preview: {
      width: 240,
      height: 280,
      /** One full turn of the model. */
      turnSec: 14,
      /** The attack clip plays this often; idle in between. */
      attackEverySec: 4,
      fov: 30,
      camDistance: 5.2,
      camHeight: 1.5,
      lookHeight: 0.85,
    },
    /** Stage 2d.2: the level-up moment (art pacing, not game rules). */
    levelUp: {
      /** The gold of the ring burst, the pips and the XP bar at level 3. */
      color: 0xf2c14e,
      /** Two ground rings: start and end radii (m), staggered. */
      rings: [
        { r0: 0.4, r1: 2.6, life: 0.7 },
        { r0: 0.2, r1: 1.8, life: 0.9 },
      ],
      /** Gold sparks and their speed (m/s). */
      sparks: 18,
      sparkSpeed: 3.5,
      /** The toast ("Ana reached level 2") stays this long (s). */
      toastSec: 2.5,
    },
    /**
     * Stage 2e.2: ultimate art (pacing, not game rules). `bursts`: the one-shot ground ring
     * (r0 → r1 m over `life` s), sparks and a camera shake on the cast. Rings follow each
     * ultimate's reach in `TUNING.ultimates`.
     */
    /**
     * Stage M2: the Mortar Mage's lob (NOTES.md "2026-12-03: The Mortar Mage", Client). A red mark
     * (red = an enemy attack is coming; not Meteor's orange or the combo gold) closing over the lob's
     * delay, a shell arcing from the caster, a landing puff, and a shake for a hero inside the blast.
     */
    lob: {
      color: 0xff3a2a,
      ringOpacity: 0.8,
      fillOpacity: 0.32,
      /** Ring pulse (rad/s). */
      pulse: 10,
      shellColor: 0xff7a3a,
      shellSize: 0.7,
      /** The shell leaves the caster's staff at this height and peaks `arcHeight` above the straight line (m). */
      shellStartHeight: 1.5,
      arcHeight: 5,
      /** With no caster to find, the shell falls from this height (m). */
      dropHeight: 14,
      /** A caster further than this from the mark did not cast it (m); about `reach` plus a step. */
      casterMax: 22,
      trail: 2,
      /** Landing: a white and a red ring, and sparks (counts × the tier's scale). */
      impact: { ringLife: 0.45, sparks: 14, dust: 8 },
      /** Camera shake for a hero at the centre of the blast, less towards the edge. */
      shake: 0.3,
      /** The caster's red glow while it casts and through the slow window. */
      tellColor: 0xff3a1a,
    },
    ult: {
      /** The "Ana: Meteor" toast stays this long (s), like the level toast. */
      toastSec: 2.5,
      meteorColor: 0xff5a1f,
      /** The Meteor mark's outline and fill opacity. */
      markOpacity: 0.85,
      /** The glow falls from this height (m) over the mark's last `meteorFallSec`. */
      meteorDropHeight: 14,
      meteorFallSec: 0.35,
      domeColor: 0xe0b860,
      domeOpacity: 0.28,
      /** The dome falls over its last moment (stage H4v: 0.4 s). */
      domeFadeSec: 0.4,
      infernoColor: 0xff3b1a,
      /** Rampart (stage H4b): stone, the marker ring before a pillar rises, its height. */
      pillarColor: 0x8a7a66,
      pillarRingColor: 0xd9a35a,
      pillarHeight: 2.6,
      /** Flurry: the ring on the return point. */
      flurryColor: 0xbdf5ff,
    },
    /** Combo visuals (stage 1c.2; look-test values). Art pacing, not game rules. */
    combo: {
      /** The popup: shown this long; in at `popIn`, held to `popHold` (shares of its time). */
      popupSec: 1.7,
      popIn: 0.12,
      popHold: 0.75,
      /** It starts this large and rises this many pixels while fading out. */
      popScale: 1.5,
      popRise: 14,
      /** Camera shake on a fuse (m) and its decay rate (1/s). */
      shake: 0.35,
      shakeDecayPerSec: 6,
      /** The gold cue ring around a zone I can combo with pulses at this rate (rad/s). */
      cuePulse: 14,
      /** Line and zone shapes fade in and out over these (s). */
      meshFadeIn: 0.15,
      meshFadeOut: 0.5,
      /** Combo particles alive at once, per graphics tier. */
      /** Raised from 3000 / 2000 / 800 in 1g.1: zones, hits and the brazier share the pool. */
      particles: { high: 4000, medium: 2500, low: 1000 },
      /** Particles in the fuse flash, in the combo's first and second colour. */
      fuseBurst: [60, 40] as [number, number],
    },
    /** Stage V1c: the ten combo looks (the Effects Lab's Combos group). Art pacing, not game rules. */
    comboLooks: {
      /** Particles a second on High; Medium and Low scale them as the Q looks do. */
      perSec: {
        steam: 170,
        magma: 40,
        firestorm: 90,
        mud: 22,
        squall: 130,
        dustDevil: 100,
        conflagration: 110,
        landslide: 40,
        deluge: 150,
        hurricaneCombo: 120,
      },
      /** The funnels of Firestorm and Dust devil, Hurricane's tower, Conflagration's column (m). */
      funnelHeight: 3.6,
      towerHeight: 7.5,
      columnHeight: 9,
      /** Turns of a funnel (rad/s). */
      spin: 4,
      /** Held light of the fire combos (0 on the others; the lights are off on Low). */
      lights: { magma: 22, firestorm: 24, conflagration: 18 } as Partial<Record<string, number>>,
      /** Landslide: the cracked ring runs out this often (s). */
      pulseSec: 0.8,
      /** Hurricane gone with this little time left (s) has thrown: its ring, burst and shake (m). */
      throwSec: 0.2,
      throwShake: 0.18,
      /** Enemies inside Hurricane turn this fast, for the eye only (rad/s). */
      enemyTurn: 3,
    },
    /** Power-up visuals (stage 1d.2; look-test values). Art pacing, not game rules. */
    pickups: {
      /** Crates bob this high (m) at this rate (rad/s), and spin at this rate (rad/s). */
      bob: 0.12,
      bobRate: 3,
      spin: 1.2,
      /** The pickup banner shows this long (s). */
      bannerSec: 2.4,
      /** A falling shell starts this high (m). */
      shellDropHeight: 24,
      /** Camera shake when a shell lands (m). */
      shellShake: 0.5,
      /** The flash at a shell's impact lasts this long (s). */
      flashSec: 0.09,
      /** The mortar target ring pulses at this rate (rad/s). */
      markPulse: 18,
      /** Particles: pickup burst, steroids burst, and the three bursts of a shell impact. */
      pickupBurst: 30,
      steroidsBurst: 26,
      shellBurst: [50, 30, 24] as [number, number, number],
      /** Gun bolts: core colour, trail colour and core size (look test). */
      gunCore: 0xffe08a,
      gunTrail: 0xffc040,
      gunSize: 0.32,
      /** Steroids pulse and particles (green), flak shell (steel grey). */
      steroidsColor: 0x7fdc5a,
      flakColor: 0x9fb3c8,
      /** The mortar's red target ring and reticle. */
      markColor: 0xff3a2a,
      /**
       * Stage 3d (art, not rules): rockets (core, smoke trail, size; a burst of `rocketBurst`
       * particles, a shake), turret bolts (core, trail, size), the turret (post height, crossbow
       * height above the ground and scale, countdown ring radius), the magnet line's colour.
       */
      rocketCore: 0xfff0d0,
      rocketTrail: 0x9a8f86,
      rocketSize: 0.5,
      rocketBurst: [40, 24, 18] as [number, number, number],
      rocketShake: 0.3,
      turretCore: 0xd8f4ff,
      turretTrail: 0x7fc8ff,
      turretSize: 0.24,
      turretPost: 0.8,
      turretBowY: 0.9,
      turretBowScale: 1.2,
      turretRing: 0.7,
      magnetColor: 0x9fe8ff,
    },
    /** Aura rings (stage 1d.3): placeholders, faint so they read under the fight. Art, not rules. */
    aura: {
      /** Peak opacity of a ring (additive). */
      opacity: 0.32,
      /**
       * Soft pulse over the whole aura (NOTES.md 2026-11-11): brightness breathes from 1 down to
       * `low` and back every `periodSec` (1200 s must be a whole number of periods), and a faint
       * `fill` across the disc, strongest toward the edge, breathes with it.
       */
      pulse: { periodSec: 2.4, low: 0.55, fill: 0.18 },
    },
    /** Enemy visuals (stage 1e.2, NOTES.md 2026-11-11). Art, not rules. */
    enemies: {
      /** Model height at scale 1 (m), per kind; the synced scale multiplies it. */
      height: {
        rusher: 1.6,
        brute: 1.7,
        ranged: 1.7,
        boss: 1.7,
        shield: 1.6,
        archer: 1.7,
        assassin: 1.7,
        revenant: 1.7,
        priest: 1.7,
        mortarMage: 1.7,
      },
      /** Eye glow (the `Glow` material's emissive), per kind; null keeps the model's own. */
      eyes: {
        rusher: null,
        brute: 0xff8a2a,
        ranged: 0xb06cff,
        boss: 0xff2a2a,
        // Stage 3h: steel blue, amber, blood red.
        shield: 0x6cc8ff,
        archer: 0xffc83a,
        assassin: 0xff3048,
        // Stage 3i: ghostly green, violet.
        revenant: 0x6cff9a,
        priest: 0xd08cff,
        // Stage M1: a fiery orange-red; stage M2: with the charcoal tint (`tints`).
        mortarMage: 0xff4a1a,
      } as Record<EnemyKind, number | null>,
      /**
       * Stage 3h: the archer's aim line, a thin ground strip along its locked facing, `boltRange`
       * long, brightening over the aim; the assassin's dash tell, the same strip `dash.range` long.
       */
      aimLine: { color: 0xff3030, width: 0.08, opacity: 0.75 },
      dashTell: { color: 0xff3048, width: 0.22, opacity: 0.6 },
      /**
       * Body tints, per kind (each tinted kind has its own file, so its own materials). Stage 3h:
       * the assassin's dark red; stage 3i: the revenant's ghostly green and the priest's pale violet.
       */
      tints: { assassin: 0x8a2a2a, revenant: 0x8fd8a8, priest: 0xc8b4e8, mortarMage: 0x6b6058 } as Partial<
        Record<EnemyKind, number>
      >,
      /** Stage 3i: the bone priest's ring, growing to its heal radius while `ENEMY_FX.channel` shows. */
      priestRing: { color: 0xc89cff, opacity: 0.55, width: 0.25 },
      /** Stage 3h: the spark on a shieldbearer's shield when it stops a shot (m above the ground). */
      blockSpark: { color: 0xfff1b0, height: 1.0, forward: 0.5, size: 0.9 },
      /** Stage 3h: the archer's arrow in flight (model length, m). */
      arrow: { length: 0.8 },
      /** The spawn telegraph: a violet ground ring, `radiusMul` × the kind's radius, pulsing. */
      telegraph: { color: 0x9b5cff, radiusMul: 1.8, opacity: 0.85, pulse: 9 },
      /** Enemy bolts (violet, unlike every hero element): core, trail and core size. */
      bolt: { core: 0xe2c8ff, trail: 0x8a3cff, size: 0.42 },
      /** The glow at a ranged skeleton's staff while it casts (m above the ground). */
      castGlow: { color: 0xb06cff, height: 1.5, size: 0.8 },
      /** The boss slam: a red disc filling over the wind-up, then a shockwave and a shake (m). */
      slam: { color: 0xff3a2a, opacity: 0.45, shockLife: 0.45, shake: 0.6 },
    },
    /**
     * Stage 3c: the Three gates wall's look (KayKit `wall_straight`, 2 × 0.8 × 1.1 at scale 1;
     * `building_tower_A`, about 1 m across and 2.2 m tall). A straight edge gets the fewest pieces
     * no longer than `maxPieceLen`; each is stretched to the colliders' 1.8 m thickness.
     */
    walls: { maxPieceLen: 2.4, heightScale: 1.8, depthScale: 2.25, towerScale: 2.7 },
    /**
     * Stage 3c: Three gates' props: their own seed; pebbles inside up to `pebbleRMax`; outer rocks
     * and trees from `outerRMin` (past the spawn band); a torch `torchInset` m inside each tower.
     * A prop in the wall band or in front of a gate is re-rolled up to `tries` times, then dropped.
     */
    gatesEnv: { seed: 20261121, pebbleRMax: 22, outerRMin: 36, torchInset: 0.7, tries: 20 },
    /** Stage 1f.2: the player-colour ground ring under every hero, and my gold ring outside it (m). */
    rings: { colorInner: 0.62, colorOuter: 0.78, colorOpacity: 0.9, youInner: 0.8, youOuter: 0.88 },
    /** Stage 1f.2: name tags float this high above a hero's feet (m); a downed hero's sits lower. */
    tags: { height: 2.3, downHeight: 1.1 },
    /** Stage 1f.2: the support flare marker: beam height, ground ring radius (m), pulse rate (Hz). */
    flare: { beamHeight: 7, beamWidth: 0.5, ringRadius: 1.4, pulseHz: 2, tagHeight: 3 },
    /**
     * Stage 1g.1: the arena around the hold point (look-test layout, NOTES.md 2026-11-12).
     * Decoration, except the solid obstacles, which are drawn from `arena.obstacles` (stage 2b.2).
     * A fixed seed, so every laptop shows the same arena. Radii in m from the centre.
     */
    env: {
      seed: 20261112,
      /** Torches just outside the ring edge; the flame flickers around `flameScale`. */
      torches: { count: 12, offset: 0.35, angle: 0.13, flameY: 1.85, flameScale: 0.9 },
      /**
       * Stage 2b.2: how the solid obstacles look (the 1g.1 decorative columns and drums are gone).
       * Height range (m); `foot`: the drawn footprint over the collision radius, so a hero
       * stops at the stone, not in the air or inside it.
       */
      obstacleArt: {
        column: { hMin: 2.2, hMax: 3.2, foot: 1 },
        rock: { hMin: 1.4, hMax: 1.9, foot: 1.05 },
      },
      /**
       * Small rocks (pebbles you walk over) inside the ring, bigger ones outside it. `s`: size
       * range. Stage 2b.2: the pebbles spread to 18 m and keep `clearance` (m) from every solid
       * obstacle; outer rMin 16 → 22 came with the 20 m ring (2b.1).
       */
      rocks: {
        inner: { count: 8, rMin: 6.5, rMax: 18, sMin: 0.25, sMax: 0.55, clearance: 0.3 },
        outer: { count: 38, rMin: 22, rMax: 55, sMin: 0.4, sMax: 1.8 },
      },
      /** Stage 2b.2: the dirt disc around the hold point (m), 9 → 13 with the 20 m ring. */
      dirtRadius: 13,
      trees: { count: 70, rMin: 34, rMax: 66, sMin: 1.2, sMax: 2.4 },
      /** The flag on its pole (m), and its wave: amplitude (m), rate (rad/s), ripples per m. */
      flag: { width: 1.6, height: 1, amp: 0.14, rate: 5, ripple: 3.2 },
      /** The brazier: its light flickers around `light` (±`lightA` ± `lightB`); embers per second. */
      brazier: { light: 20, lightA: 5, lightB: 2, flameScale: 1.1, flameY: 1.35, embersPerSec: 14 },
      /** The ring-edge glow breathes between `mid − amp` and `mid + amp` at `rate` (rad/s). */
      edgeGlow: { mid: 0.33, amp: 0.05, rate: 3 },
      /** Without bloom (Medium, Low) the flames are drawn this much larger, in place of glow. */
      noBloomFlameMul: 1.25,
    },
    /**
     * Stage H3v: the eight Q looks (Effects Lab v7). Radii, durations and damage come from
     * `zones`; these are timings, sizes and counts of the pictures only.
     */
    qLooks: {
      /** The spec's particle factor per tier (minimum 1 per spawn). */
      particles: { high: 1, medium: 0.6, low: 0.25 },
      /** Particles per second from one zone at High. */
      perSec: {
        fire: 70,
        flashpoint: 30,
        earth: 8,
        water: 14,
        air: 90,
        rockfall: 10,
        rain: 150,
        storm: 14,
      },
      /** The tick ring shrinks from this × the radius to the radius, over this long (s). */
      telegraphFrom: 1.4,
      telegraphSec: 0.35,
      fadeOutSec: 0.7,
      /** A zone first seen older than this (s) plays no cast beat. */
      castWindowSec: 0.5,
      crackSec: 0.25,
      /** Rockfall: rocks, when the first lands, the gap, the fall time and height, rest height. */
      rocks: 8,
      rockFirstSec: 0.25,
      rockGapSec: 0.1,
      rockFallSec: 0.25,
      rockFromY: 9,
      rockRestY: 0.3,
      /** Camera shakes (m). */
      quakeShake: 0.4,
      rockShake: 0.08,
      burstShake: 0.1,
      strikeShake: 0.06,
      rippleSec: 0.75,
      rainPulseSec: 1,
      /** Cyclone: the funnel's turn and the display-only turn of enemies inside (rad/s). */
      funnelSpin: 4,
      enemyTurn: 3,
      cloudY: 4.7,
      /** The held light's strength per zone (0: none). */
      lights: {
        fire: 26,
        flashpoint: 18,
        earth: 0,
        rockfall: 0,
        water: 12,
        rain: 10,
        air: 0,
        storm: 0,
      },
      boltSec: 0.28,
      waveSec: 0.65,
    },
    /**
     * Stage H4v: the ultimate looks (NOTES.md "Visual effects direction"; art pacing, not game
     * rules). Reaches come from `TUNING.ultimates`; particles use `qLooks.particles`.
     */
    ultLooks: {
      meteor: {
        /** The shrinking ring starts at this × the radius. */
        ringFrom: 1.6,
        /** JCCJ 2026-12-04: 0.5, not the spec's 0.85. */
        flashPeak: 0.5,
        flashSec: 0.5,
        shake: 0.8,
        /** The cooling crater stays this long (s). */
        craterSec: 3,
        debris: 40,
        sparks: 80,
        /** Trail particles per frame of the fall, at High. */
        trail: 4,
      },
      /** Inferno rises over `riseSec`; flame particles per second on its edge at High. */
      inferno: { riseSec: 0.4, perSec: 300, tongues: 24, height: 2.2 },
      /** Fortress: rise (with a small overshoot), the hit flash's life and its sparks. */
      dome: { riseSec: 0.35, hitSec: 0.3, hitSparks: 10 },
      /** Rampart: dust particles when a pillar starts to rise; it sinks over `sinkSec` once gone. */
      rampart: { sinkSec: 0.8, dust: 16 },
      highTide: { waveSec: 0.9, spray: 140 },
      /** A light column on a revived (or Jet stream's caster), and plus signs on the healed. */
      column: { sec: 1.2, height: 9, plusSec: 1.2, plusPerAlly: 3 },
      freeze: {
        spreadSec: 0.45,
        fadeSec: 0.8,
        flashPeak: 0.4,
        flashSec: 0.4,
        shatterPeak: 0.35,
        shatterSec: 0.3,
        shake: 0.12,
        shatterShake: 0.3,
        shards: 14,
      },
      /** Flurry: the slash flash's life (s) and the halo's size (m). */
      flurry: { slashSec: 0.22, halo: 3.4, sparks: 10 },
      jet: {
        burstSec: 0.7,
        flashPeak: 0.3,
        flashSec: 0.35,
        shake: 0.15,
        swirlSec: 0.8,
        swirl: 24,
        beamHeight: 22,
      },
      /** The Q and E slots pulse this long on a Jet stream reset (s). */
      resetPulseSec: 0.6,
    },
    /**
     * Stage 2c.3: the new E's art. Tidal guard's bubble (opacity from `shieldMin` with almost no
     * shield to `shieldMax` at full); the Wind wall's height (m), base opacity and fade-out over
     * its last `wallFadeSec`; the Spike line's chips per metre of its length.
     */
    heroE: {
      shieldColor: 0x7cc4ff,
      shieldMin: 0.12,
      shieldMax: 0.38,
      wallColor: 0xd8f6ff,
      wallHeight: 2.4,
      wallOpacity: 0.45,
      wallFadeSec: 0.5,
      spikeColor: 0xb08a5a,
      spikePerMetre: 3,
    },
    /**
     * Stage V1a: the ranged heroes' basic bolts (Effects Lab, bold): a glow of `size` in `color`
     * (about 1.45 × the old look), a white core, a pulsing halo and a denser trail. One element
     * each: Ember, Quarry, Tide, Zephyr.
     */
    bolts: {
      fire: { size: 0.87, color: 0xff7a2b },
      earth: { size: 0.75, color: 0xcaa66a },
      water: { size: 0.87, color: 0x49b1ff },
      air: { size: 0.8, color: 0xcdf7ff },
      coreScale: 0.45,
      haloScale: 2.3,
      haloOpacity: 0.32,
      haloPulse: 0.12,
      /** Radians a second. */
      haloRate: 40,
      /** Quarry's stone: its size × the bolt's. */
      stoneScale: 0.4,
      /** Trail particles a second at High: the glow in the bolt's colour, and the element's own. */
      trailGlowPerSec: 54,
      trailPerSec: 60,
    },
    /**
     * Stage V1a: the green rising plus on a heal (Effects Lab). Over a hero gaining health in
     * Healing rain, Deluge or Wellspring (one every `heroGapSec`), `burst` at once for Mending
     * wave, `areaPerSec` scattered over a rain or a Deluge. High tide and the rain zone's own
     * pluses use the colour and size too.
     */
    healPlus: {
      color: 0x4dff6e,
      size: 0.62,
      lifeSec: 1.1,
      rise: 1.1,
      /** Where one starts (m up), and how far from the hero's centre. */
      height: 1.4,
      spread: 0.35,
      heroGapSec: 0.55,
      burst: 2,
      areaPerSec: 5,
      cap: 64,
    },
    /**
     * Stage V1a: Quarry's Spike line (Effects Lab, without its warning lane: the damage is
     * instant). `stations` clusters along the line from `firstFrac` to `lastFrac` of its length,
     * one every `stepSec`, each up in `riseSec` from `depth` below, all sinking from `sinkAt`.
     */
    spikeLine: {
      stations: 10,
      firstFrac: 0.1,
      lastFrac: 0.95,
      stepSec: 0.045,
      riseSec: 0.12,
      sinkAt: 1.2,
      sinkSec: 0.6,
      depth: 2,
      color: 0x9c8866,
      radius: 0.3,
      height: 1.9,
      /** One cluster: along the line, across it, and its scale. */
      cones: [
        [0, 0, 1],
        [0.38, 0.35, 0.65],
        [-0.36, -0.3, 0.6],
      ] as [number, number, number][],
      /** Lines at once (a Quarry per hero slot). */
      pool: 8,
      dust: 8,
      /** My own cast only. */
      shake: 0.15,
    },
    /** Stage 1g.1: hit, death, spawn and hurt bursts. Particle counts, and the most bursts per frame. */
    hitFx: {
      enemyHit: 4,
      death: 12,
      spawn: 10,
      heroHit: 5,
      maxPerFrame: 24,
    },
    /** Stage 1g.1: zone and hit particles are scaled by this per graphics tier (combos are not). */
    fxScale: { high: 1, medium: 1, low: 0.5 },
    /**
     * Stage 1g.1: per-player aura motifs (one per colour slot), `count` of them at `at` × the aura
     * radius, `size` m across-ish, turning once every `turnSec` (1200 s must be a whole number of
     * turns). `opacity` multiplies the ring's own `aura.opacity` (0.8 was too faint on screen).
     */
    auraMotif: { count: 6, at: 0.6, size: 0.5, turnSec: 12, opacity: 1.8 },
    /**
     * Stage 1g.2: placeholder sound, synthesized with Web Audio (NOTES.md 2026-11-12).
     * My own actions and team cues play at full volume; other sounds fade from `near` to `far` (m)
     * from the camera focus and pan over `panWidth` (m). At most `voices` sounds at once.
     */
    sound: {
      defaultVolume: 0.7,
      near: 8,
      far: 30,
      panWidth: 15,
      voices: 24,
      /** Mute / unmute line shown this long (s). */
      bannerSec: 1.2,
      /**
       * One recipe per sound. `src`: an oscillator wave or white noise. `f0` → `f1` (Hz): the
       * pitch sweep (noise: the filter sweep). `dur`, `attack` (s); `gain` (0–1). `filter`: an
       * optional fixed filter on a wave. `notes`: semitone steps from `f0`, played in turn
       * (`chord`: together). `cap`: most of this sound at once; `gap`: least time between two (ms).
       */
      recipes: {
        // JCCJ 2026-11-25 (3e hand check): Ember's bolt and the gun trade sounds; each keeps its cap and gap.
        'attack.fire': {
          src: 'square',
          f0: 900,
          f1: 200,
          dur: 0.07,
          attack: 0.002,
          gain: 0.12,
          cap: 4,
          gap: 60,
        },
        'attack.water': {
          src: 'sine',
          f0: 700,
          f1: 300,
          dur: 0.14,
          attack: 0.005,
          gain: 0.25,
          cap: 4,
          gap: 60,
        },
        'attack.earth': {
          src: 'triangle',
          f0: 160,
          f1: 70,
          dur: 0.16,
          attack: 0.005,
          gain: 0.4,
          cap: 4,
          gap: 60,
        },
        'attack.air': {
          src: 'noise',
          f0: 3000,
          f1: 1500,
          dur: 0.12,
          attack: 0.005,
          gain: 0.2,
          cap: 4,
          gap: 60,
        },
        // Stage 2c.3 (NOTES.md 2026-11-15 answer 8): the new heroes' attacks, by element + style.
        // A fire swing: a low roaring whoosh, longer than the bolt's crackle.
        'attack.fire.melee': {
          src: 'noise',
          f0: 900,
          f1: 300,
          dur: 0.22,
          attack: 0.01,
          gain: 0.3,
          cap: 4,
          gap: 60,
        },
        // An earth bolt: a short thunk, higher and quicker than the stone swing.
        'attack.earth.ranged': {
          src: 'triangle',
          f0: 260,
          f1: 120,
          dur: 0.1,
          attack: 0.003,
          gain: 0.35,
          cap: 4,
          gap: 60,
        },
        // A water swing: a falling splash.
        'attack.water.melee': {
          src: 'noise',
          f0: 2200,
          f1: 500,
          dur: 0.2,
          attack: 0.01,
          gain: 0.22,
          cap: 4,
          gap: 60,
        },
        // An air bolt: a thin rising whistle.
        'attack.air.ranged': {
          src: 'sine',
          f0: 1400,
          f1: 2600,
          dur: 0.1,
          attack: 0.005,
          gain: 0.15,
          cap: 4,
          gap: 60,
        },
        gun: { src: 'noise', f0: 1800, f1: 600, dur: 0.18, attack: 0.005, gain: 0.25, cap: 4, gap: 40 },
        'q.fire': { src: 'noise', f0: 400, f1: 2400, dur: 0.5, attack: 0.08, gain: 0.35, cap: 2, gap: 100 },
        'q.water': { src: 'sine', f0: 200, f1: 600, dur: 0.5, attack: 0.08, gain: 0.3, cap: 2, gap: 100 },
        'q.earth': { src: 'triangle', f0: 90, f1: 40, dur: 0.6, attack: 0.02, gain: 0.5, cap: 2, gap: 100 },
        'q.air': { src: 'noise', f0: 800, f1: 3200, dur: 0.5, attack: 0.08, gain: 0.3, cap: 2, gap: 100 },
        e: { src: 'noise', f0: 1200, f1: 400, dur: 0.25, attack: 0.01, gain: 0.3, cap: 2, gap: 100 },
        enemyHit: { src: 'square', f0: 1400, f1: 900, dur: 0.04, attack: 0.002, gain: 0.07, cap: 6, gap: 40 },
        enemyDeath: {
          src: 'noise',
          f0: 2500,
          f1: 800,
          dur: 0.22,
          attack: 0.005,
          gain: 0.15,
          cap: 4,
          gap: 60,
        },
        spawn: { src: 'noise', f0: 300, f1: 120, dur: 0.4, attack: 0.05, gain: 0.15, cap: 3, gap: 150 },
        bossSlam: { src: 'sine', f0: 70, f1: 30, dur: 0.9, attack: 0.005, gain: 0.8, cap: 1, gap: 300 },
        heroHurt: { src: 'triangle', f0: 220, f1: 110, dur: 0.12, attack: 0.003, gain: 0.3, cap: 3, gap: 80 },
        mortar: { src: 'noise', f0: 900, f1: 80, dur: 0.8, attack: 0.005, gain: 0.6, cap: 3, gap: 80 },
        // Stage 3d: a rocket's launch and burst, a sentry turret's soft tick, the magnet's hum.
        rocket: {
          src: 'noise',
          f0: 300,
          f1: 1400,
          dur: 0.3,
          attack: 0.01,
          gain: 0.25,
          filter: 1600,
          cap: 3,
          gap: 80,
        },
        rocketBlast: { src: 'noise', f0: 700, f1: 60, dur: 0.6, attack: 0.005, gain: 0.45, cap: 3, gap: 80 },
        turret: { src: 'square', f0: 1600, f1: 1100, dur: 0.03, attack: 0.002, gain: 0.035, cap: 2, gap: 90 },
        magnet: { src: 'sine', f0: 160, f1: 420, dur: 0.45, attack: 0.05, gain: 0.2, cap: 1, gap: 200 },
        crate: {
          src: 'square',
          f0: 660,
          f1: 660,
          dur: 0.16,
          attack: 0.005,
          gain: 0.12,
          notes: [0, 7],
          cap: 1,
          gap: 200,
        },
        fuse: {
          src: 'triangle',
          f0: 440,
          f1: 440,
          dur: 0.6,
          attack: 0.01,
          gain: 0.25,
          notes: [0, 4, 7],
          chord: true,
          cap: 2,
          gap: 150,
        },
        downed: { src: 'sine', f0: 520, f1: 260, dur: 0.6, attack: 0.01, gain: 0.3, cap: 2, gap: 200 },
        // Stage P1b (JCCJ 2026-12-06 points 10 to 12), placeholders until JCCJ names sounds.
        'downed.self': { src: 'sine', f0: 420, f1: 110, dur: 0.9, attack: 0.01, gain: 0.5, cap: 1, gap: 400 },
        'citadel.horn': {
          src: 'sawtooth',
          f0: 110,
          f1: 100,
          dur: 0.7,
          attack: 0.05,
          gain: 0.3,
          filter: 600,
          cap: 1,
          gap: 1000,
        },
        'citadel.hornUrgent': {
          src: 'sawtooth',
          f0: 130,
          f1: 120,
          dur: 0.5,
          attack: 0.03,
          gain: 0.38,
          filter: 800,
          notes: [0, 0],
          cap: 1,
          gap: 1000,
        },
        'citadel.hornCritical': {
          src: 'sawtooth',
          f0: 160,
          f1: 150,
          dur: 0.6,
          attack: 0.02,
          gain: 0.45,
          filter: 1000,
          notes: [0, 0, 0],
          cap: 1,
          gap: 1000,
        },
        heartbeat: { src: 'sine', f0: 70, f1: 45, dur: 0.18, attack: 0.01, gain: 0.55, cap: 1, gap: 150 },
        'heartbeat.mate': {
          src: 'sine',
          f0: 70,
          f1: 45,
          dur: 0.18,
          attack: 0.01,
          gain: 0.2,
          cap: 2,
          gap: 150,
        },
        'bleedout.toll': {
          src: 'sine',
          f0: 180,
          f1: 90,
          dur: 1.4,
          attack: 0.01,
          gain: 0.45,
          cap: 1,
          gap: 500,
        },
        revived: {
          src: 'sine',
          f0: 520,
          f1: 520,
          dur: 0.5,
          attack: 0.005,
          gain: 0.25,
          notes: [0, 4, 7, 12],
          cap: 2,
          gap: 200,
        },
        /** Stage 2d.2: a short rising placeholder chime, higher and brighter than `revived`. */
        levelUp: {
          src: 'triangle',
          f0: 660,
          f1: 660,
          dur: 0.6,
          attack: 0.005,
          gain: 0.25,
          notes: [0, 4, 7, 12, 16],
          cap: 2,
          gap: 150,
        },
        // Stage 2e.2: placeholder ultimate sounds, longer and lower than a Q, one per hero.
        /** Ember: a rising whistle as the Meteor comes in. */
        'ult.meteor': {
          src: 'sine',
          f0: 400,
          f1: 1400,
          dur: 0.9,
          attack: 0.05,
          gain: 0.22,
          cap: 2,
          gap: 200,
        },
        /** Stage M2: a Mortar Mage's lob leaves its staff: a short rising whistle. */
        'lob.cast': {
          src: 'sine',
          f0: 500,
          f1: 1400,
          dur: 0.4,
          attack: 0.02,
          gain: 0.14,
          cap: 3,
          gap: 120,
        },
        /** Stage M2: the lob lands: a low thud with a burst of noise. */
        'lob.hit': {
          src: 'noise',
          f0: 500,
          f1: 70,
          dur: 0.45,
          attack: 0.004,
          gain: 0.34,
          filter: 500,
          cap: 4,
          gap: 80,
        },
        /** Stage 6b2: a skeleton lands after falling off the Plateau: a short, low thud. */
        'plateau.fall': {
          src: 'noise',
          f0: 260,
          f1: 60,
          dur: 0.22,
          attack: 0.003,
          gain: 0.26,
          filter: 320,
          cap: 3,
          gap: 60,
        },
        /** The Meteor lands: a deep noise boom. */
        'ult.meteorHit': {
          src: 'noise',
          f0: 900,
          f1: 80,
          dur: 0.9,
          attack: 0.005,
          gain: 0.5,
          filter: 600,
          cap: 3,
          gap: 100,
        },
        /** Brand: a growl of a low saw falling. */
        'ult.inferno': {
          src: 'sawtooth',
          f0: 180,
          f1: 90,
          dur: 0.7,
          attack: 0.02,
          gain: 0.25,
          filter: 900,
          cap: 2,
          gap: 200,
        },
        /** Bastion: a low square chord, like a gate closing. */
        'ult.fortress': {
          src: 'square',
          f0: 110,
          f1: 110,
          dur: 0.8,
          attack: 0.01,
          gain: 0.18,
          filter: 700,
          notes: [0, 7, 12],
          chord: true,
          cap: 2,
          gap: 200,
        },
        /** Quarry: a long rumble. */
        'ult.rampart': {
          src: 'noise',
          f0: 300,
          f1: 40,
          dur: 1.4,
          attack: 0.05,
          gain: 0.5,
          filter: 250,
          cap: 2,
          gap: 300,
        },
        /** Tide: a rising swell of sine notes. */
        'ult.highTide': {
          src: 'sine',
          f0: 330,
          f1: 330,
          dur: 0.9,
          attack: 0.02,
          gain: 0.25,
          notes: [0, 5, 9, 12],
          cap: 2,
          gap: 200,
        },
        /** Surge: a falling, swirling saw. */
        'ult.freeze': {
          src: 'sawtooth',
          f0: 900,
          f1: 120,
          dur: 0.8,
          attack: 0.02,
          gain: 0.2,
          filter: 1200,
          cap: 2,
          gap: 200,
        },
        /** Gale: a whooshing noise sweep. */
        'ult.flurry': {
          src: 'noise',
          f0: 600,
          f1: 2400,
          dur: 1.0,
          attack: 0.1,
          gain: 0.3,
          filter: 2000,
          cap: 2,
          gap: 200,
        },
        /** Zephyr: a bright rising triangle run. */
        'ult.jetStream': {
          src: 'triangle',
          f0: 880,
          f1: 880,
          dur: 0.6,
          attack: 0.005,
          gain: 0.22,
          notes: [0, 7, 12, 19],
          cap: 2,
          gap: 150,
        },
        /** Stage 3b: the overcharges, team cues (a fanfare-like rise in each element's voice). */
        'oc.fire': {
          src: 'sawtooth',
          f0: 330,
          f1: 660,
          dur: 0.7,
          attack: 0.01,
          gain: 0.2,
          filter: 2400,
          notes: [0, 7, 12],
          cap: 1,
          gap: 500,
        },
        'oc.earth': {
          src: 'square',
          f0: 98,
          f1: 82,
          dur: 0.8,
          attack: 0.01,
          gain: 0.22,
          filter: 700,
          notes: [0, 5, 7],
          cap: 1,
          gap: 500,
        },
        'oc.water': {
          src: 'sine',
          f0: 523,
          f1: 523,
          dur: 0.8,
          attack: 0.02,
          gain: 0.22,
          notes: [0, 4, 7, 12],
          cap: 1,
          gap: 500,
        },
        'oc.air': {
          src: 'noise',
          f0: 500,
          f1: 3600,
          dur: 0.8,
          attack: 0.05,
          gain: 0.3,
          filter: 3000,
          cap: 1,
          gap: 500,
        },
        /** Stage 3b: the passive Gale pulse, a soft whoosh at the citadel. */
        galePulse: {
          src: 'noise',
          f0: 400,
          f1: 1600,
          dur: 0.6,
          attack: 0.1,
          gain: 0.16,
          filter: 1600,
          cap: 1,
          gap: 1000,
        },
        waveStart: {
          src: 'sawtooth',
          f0: 220,
          f1: 220,
          dur: 0.7,
          attack: 0.02,
          gain: 0.16,
          filter: 1200,
          notes: [0, 0, 7],
          cap: 1,
          gap: 1000,
        },
        waveClear: {
          src: 'triangle',
          f0: 660,
          f1: 660,
          dur: 0.45,
          attack: 0.005,
          gain: 0.2,
          notes: [0, 4, 7],
          cap: 1,
          gap: 1000,
        },
        boss: {
          src: 'sawtooth',
          f0: 55,
          f1: 50,
          dur: 1.5,
          attack: 0.2,
          gain: 0.3,
          filter: 400,
          cap: 1,
          gap: 2000,
        },
        flare: {
          src: 'sine',
          f0: 1320,
          f1: 1320,
          dur: 0.3,
          attack: 0.005,
          gain: 0.2,
          notes: [0, 5],
          cap: 1,
          gap: 300,
        },
        won: {
          src: 'triangle',
          f0: 523,
          f1: 523,
          dur: 0.9,
          attack: 0.005,
          gain: 0.25,
          notes: [0, 4, 7, 12],
          cap: 1,
          gap: 2000,
        },
        lost: {
          src: 'triangle',
          f0: 392,
          f1: 392,
          dur: 1,
          attack: 0.005,
          gain: 0.25,
          notes: [0, -2, -5, -9],
          cap: 1,
          gap: 2000,
        },
      } as Record<string, SoundRecipe>,
      /**
       * Stage 3e: CC0 sound files (Kenney) that replace a recipe, by sound name. `files` (1–3,
       * under client/public/sounds/) play in turn; `gain` (0–1) is the file's loudness. A sound
       * without a decoded file plays its recipe (NOTES.md 2026-11-22, Stage 3e planning).
       */
      // JCCJ 2026-11-26: synthesis only. Sounds come back from files one at a time, on JCCJ's
      // word; the 3e picks are listed in NOTES.md (2026-11-22, Stage 3e build notes).
      files: {} as Partial<Record<string, SoundFile>>,
      /** All the committed sound files together (bytes). */
      filesBudgetBytes: 3_000_000,
    },
  },
};

/** One synthesized sound (stage 1g.2; see `TUNING.client.sound.recipes`). */
export interface SoundRecipe {
  src: 'sine' | 'square' | 'triangle' | 'sawtooth' | 'noise';
  f0: number;
  f1: number;
  dur: number;
  attack: number;
  gain: number;
  filter?: number;
  notes?: number[];
  chord?: boolean;
  cap: number;
  gap: number;
}

/** Stage 3e: the sound files for one sound (see `TUNING.client.sound.files`). */
export interface SoundFile {
  files: string[];
  gain: number;
}

export type Tuning = typeof TUNING;
