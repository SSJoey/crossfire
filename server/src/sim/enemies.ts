import type { Tuning } from '@crossfire/shared/tuning';
import { enemyStats } from '@crossfire/shared/rules/scaling';
import { strongestSlow } from '@crossfire/shared/rules/abilities';
import { ENEMY_FX, type EnemyKind, type EnemyStateName } from '@crossfire/shared/types';

export type EnemyState = EnemyStateName;

export interface SimEnemy {
  /** Stable id for the client (indices change when the pool compacts). */
  uid: number;
  /** Stage 1e: rusher, brute, ranged or boss; stage 3h: shield, archer or assassin; 3i: revenant or priest. */
  kind: EnemyKind;
  /** Speed factor rolled at spawn, fixed for life (NOTES.md 2026-11-10). */
  speedVar: number;
  /** Boss: time until the next slam may start (s). */
  slamCd: number;
  /** Boss: how many summon thresholds have fired. */
  summonsFired: number;
  /** Boss: rushers waiting to be summoned this tick. */
  summonsPending: number;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  level: number;
  damage: number;
  speed: number;
  scale: number;
  radius: number;
  state: EnemyState;
  /** Seconds left in the current spawning or wind-up state. */
  timer: number;
  swingCd: number;
  targetId: string | null;
  /** Read by aim assist: false while spawning or dead. */
  targetable: boolean;
  /** Stun time left: no walking, no swings (s). */
  stunT: number;
  /** Blind (Steam burst) time left: no walking, no swings (s). */
  blindT: number;
  /** Root (Mud) time left: no walking, swings allowed (s). */
  rootT: number;
  /** Burn (Kindle): time left and damage per second. */
  burnT: number;
  burnDps: number;
  /** Inside the damage of Ember's aura this tick (the burning glow, not a burn). */
  heated: boolean;
  /** Stage 1f: the hero (id) whose damage last touched it (gets the kill), and Kindle's owner. */
  lastHitBy: string;
  burnBy: string;
  /** Slow from a zone (refreshed while inside); stage H2: no bolt or aura slows are left. */
  wallSlowFrac: number;
  wallSlowT: number;
  /** Stage H2: Sapping bolts: damage dealt × `sapMul` while `sapT` (s) > 0 (no `ENEMY_FX` bit: all are used). */
  sapT: number;
  sapMul: number;
  /** Stage 3b: Stone ward's slow on an enemy whose hit landed on the citadel (a fourth slot). */
  wardSlowFrac: number;
  wardSlowT: number;
  /** Taunt (Stone skin): the hero this enemy must target, and for how long. */
  tauntId: string | null;
  tauntT: number;
  /**
   * Stage 3a (citadel on): the hero whose counted hit (not an aura or damage over time) holds
   * this enemy, and for how long (s).
   */
  aggroId: string | null;
  aggroT: number;
  /**
   * Stage 3l (NOTES.md 2026-12-01): how long (s) it has been outside the threat zone of the hero
   * holding its aggro; past `aggroOutSec` it goes back to the citadel. Zeroed by the zone and by a
   * hit that takes aggro (none held, or another hero).
   */
  outT: number;
  /**
   * Stage 3j (Citadel mode): the road point it heads for while it attacks the citadel; −1 for
   * none (it walks straight in). Set at spawn to its side's road; reset after aggro to the
   * nearest road (`nearestOnNetwork`; stage 3k: `nearestRoad`, inward roads only).
   */
  node: number;
  /** Stage 3k: the road point it came from (no U-turns; the link it walks for the traffic); −1 for none. */
  prev: number;
  /** Stage 3k: it has taken its one outward link (the loopback). */
  loopback: boolean;
  /** Knockback velocity, decaying (m/s). */
  kvx: number;
  kvz: number;
  /** The last Gust dash or Charge that hit this enemy (each dash hits it once). */
  dashHitId: number;
  /** Stage 2c: Rockfall's hold (s): while > 0, hero damage × `vulnMul`. */
  vulnT: number;
  /** Stage 2d: Rockfall's factor at its caster's level (the strongest while the hold runs). */
  vulnMul: number;
  /** Stage C2, Landslide: its own damage-taken slot (`comboVulnMul` > 1 while `comboVulnT` > 0); it adds to Rockfall's and Freeze's. */
  comboVulnT: number;
  comboVulnMul: number;
  /** Stage C2, Deluge: its slow (`comboSlowFrac` while `comboSlowT` > 0), the strongest slow wins. */
  comboSlowT: number;
  comboSlowFrac: number;
  /**
   * Stage H4a, Freeze: no moving or attacking while `freezeT` (s) > 0; `freezeBonus` more damage
   * from heroes while `freezeVulnT` > 0 (its own slot, so it adds to Rockfall); the boss's slow
   * (`freezeSlowFrac` while `freezeSlowT` > 0) and the time before an ultimate can freeze it again.
   */
  freezeT: number;
  freezeVulnT: number;
  freezeBonus: number;
  freezeSlowT: number;
  freezeSlowFrac: number;
  ultLockT: number;
  /** Stage 3h, assassin: the hero it picked, and the time until it picks again (s). */
  pickId: string | null;
  pickT: number;
  /** Stage 3h, assassin: dash cooldown (s); the dash's direction and metres left; hit landed. */
  dashCd: number;
  dashDirX: number;
  dashDirZ: number;
  dashLeft: number;
  dashHit: boolean;
  /** Stage 3h, shieldbearer: the block spark's time left (s). */
  blockT: number;
  /** Stage 3i, revenant: its one rise is used up (its next 0 HP is final). */
  rose: boolean;
  /** Stage 3i, bone priest: time until the next heal pulse and raise may fire; the ring's time left (s). */
  healCd: number;
  raiseCd: number;
  channelT: number;
  /** Stage M1, Mortar Mage: the spot its cast locked, and the slow window's time left (s). */
  lobX: number;
  lobZ: number;
  lobSlowT: number;
}

/** The slow an enemy moves with: Wind wall, Stone ward, Deluge and (the boss) Freeze, the strongest. */
export function enemySlow(e: SimEnemy): number {
  return Math.max(
    strongestSlow(e.wallSlowFrac, e.wallSlowT, e.wardSlowT > 0 ? e.wardSlowFrac : 0),
    e.freezeSlowT > 1e-9 ? e.freezeSlowFrac : 0,
    e.comboSlowT > 1e-9 ? e.comboSlowFrac : 0,
  );
}

/** The `ENEMY_FX` bits the client shows for an enemy (stage 2c: moved here from the room). */
export function enemyFx(e: SimEnemy): number {
  return (
    (enemySlow(e) > 0 ? ENEMY_FX.slowed : 0) |
    (e.stunT > 0 || e.freezeT > 1e-9 ? ENEMY_FX.stunned : 0) |
    (e.burnT > 0 || e.heated ? ENEMY_FX.burning : 0) |
    (e.blindT > 0 ? ENEMY_FX.blinded : 0) |
    (e.rootT > 0 ? ENEMY_FX.rooted : 0) |
    (e.vulnT > 1e-9 || e.freezeVulnT > 1e-9 || e.comboVulnT > 1e-9 ? ENEMY_FX.vulnerable : 0) |
    (e.blockT > 1e-9 ? ENEMY_FX.blocked : 0) |
    (e.channelT > 1e-9 ? ENEMY_FX.channel : 0) |
    (e.freezeT > 1e-9 || e.freezeSlowT > 1e-9 ? ENEMY_FX.frozen : 0)
  );
}

function blank(): SimEnemy {
  return {
    uid: 0,
    kind: 'rusher',
    speedVar: 1,
    slamCd: 0,
    summonsFired: 0,
    summonsPending: 0,
    x: 0,
    z: 0,
    facing: 0,
    hp: 0,
    maxHp: 0,
    level: 1,
    damage: 0,
    speed: 0,
    scale: 1,
    radius: 0,
    state: 'spawning',
    timer: 0,
    swingCd: 0,
    targetId: null,
    targetable: false,
    stunT: 0,
    blindT: 0,
    rootT: 0,
    burnT: 0,
    burnDps: 0,
    heated: false,
    lastHitBy: '',
    burnBy: '',
    wallSlowFrac: 0,
    wallSlowT: 0,
    sapT: 0,
    sapMul: 1,
    wardSlowFrac: 0,
    wardSlowT: 0,
    tauntId: null,
    tauntT: 0,
    aggroId: null,
    aggroT: 0,
    outT: 0,
    node: -1,
    prev: -1,
    loopback: false,
    kvx: 0,
    kvz: 0,
    dashHitId: 0,
    vulnT: 0,
    vulnMul: 1,
    comboVulnT: 0,
    comboVulnMul: 1,
    comboSlowT: 0,
    comboSlowFrac: 0,
    freezeT: 0,
    freezeVulnT: 0,
    freezeBonus: 0,
    freezeSlowT: 0,
    freezeSlowFrac: 0,
    ultLockT: 0,
    pickId: null,
    pickT: 0,
    dashCd: 0,
    dashDirX: 0,
    dashDirZ: 0,
    dashLeft: 0,
    dashHit: false,
    blockT: 0,
    rose: false,
    healCd: 0,
    raiseCd: 0,
    channelT: 0,
    lobX: 0,
    lobZ: 0,
    lobSlowT: 0,
  };
}

/** Fixed-size pool. Active enemies are items[0..count); release swaps with the last. */
export class EnemyPool {
  readonly items: SimEnemy[];
  count = 0;
  private nextUid = 1;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, blank);
  }

  /**
   * A new enemy of `kind` at a level. `speedVar` multiplies its speed; `hpMul` its HP (the boss
   * scales with players). With `telegraph`, it is first marked on the ground (stage 1e).
   */
  spawn(
    x: number,
    z: number,
    level: number,
    t: Tuning,
    kind: EnemyKind = 'rusher',
    speedVar = 1,
    hpMul = 1,
    telegraph = false,
  ): SimEnemy | null {
    if (this.count >= this.capacity) return null;
    const e = this.items[this.count++]!;
    const k = t.enemies[kind];
    const s = enemyStats(level, k);
    e.uid = this.nextUid++;
    e.kind = kind;
    e.speedVar = speedVar;
    e.slamCd = kind === 'boss' ? t.enemies.boss.slam.everySec : 0;
    e.summonsFired = 0;
    e.summonsPending = 0;
    e.x = x;
    e.z = z;
    e.facing = Math.atan2(-x, -z);
    e.hp = s.maxHp * hpMul;
    e.maxHp = s.maxHp * hpMul;
    e.level = level;
    e.damage = s.damage;
    e.speed = s.speed * speedVar;
    e.scale = s.scale;
    // The type's radius at its own size, grown by the level step.
    e.radius = k.radius * (s.scale / k.scale);
    const tel = telegraph && t.enemies.telegraphSec > 0;
    e.state = tel ? 'telegraph' : 'spawning';
    e.timer = tel ? t.enemies.telegraphSec : k.spawnSec;
    e.swingCd = 0;
    e.targetId = null;
    e.targetable = false;
    e.stunT = 0;
    e.blindT = 0;
    e.rootT = 0;
    e.burnT = 0;
    e.burnDps = 0;
    e.heated = false;
    e.lastHitBy = '';
    e.burnBy = '';
    e.wallSlowFrac = 0;
    e.wallSlowT = 0;
    e.sapT = 0;
    e.sapMul = 1;
    e.wardSlowFrac = 0;
    e.wardSlowT = 0;
    e.tauntId = null;
    e.tauntT = 0;
    e.aggroId = null;
    e.aggroT = 0;
    e.outT = 0;
    e.node = -1;
    e.prev = -1;
    e.loopback = false;
    e.kvx = 0;
    e.kvz = 0;
    e.dashHitId = 0;
    e.vulnT = 0;
    e.vulnMul = 1;
    e.comboVulnT = 0;
    e.comboVulnMul = 1;
    e.comboSlowT = 0;
    e.comboSlowFrac = 0;
    e.freezeT = 0;
    e.freezeVulnT = 0;
    e.freezeBonus = 0;
    e.freezeSlowT = 0;
    e.freezeSlowFrac = 0;
    e.ultLockT = 0;
    e.pickId = null;
    e.pickT = 0;
    e.dashCd = 0;
    e.dashDirX = 0;
    e.dashDirZ = 0;
    e.dashLeft = 0;
    e.dashHit = false;
    e.blockT = 0;
    e.rose = false;
    e.healCd = 0;
    e.raiseCd = 0;
    e.channelT = 0;
    e.lobX = 0;
    e.lobZ = 0;
    e.lobSlowT = 0;
    return e;
  }

  release(i: number): void {
    if (i < 0 || i >= this.count) return;
    const last = this.count - 1;
    if (i !== last) {
      const tmp = this.items[i]!;
      this.items[i] = this.items[last]!;
      this.items[last] = tmp;
    }
    this.count--;
  }

  clear(): void {
    this.count = 0;
  }
}
