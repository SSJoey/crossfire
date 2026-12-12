import { spawnInterval, waveCounts } from '@crossfire/shared/rules/scaling';
import type { Tuning } from '@crossfire/shared/tuning';
import { ENEMY_KINDS, type EnemyKind, type GameMode, type WaveState } from '@crossfire/shared/types';

/**
 * The fixed wave table (stage 1e, NOTES.md 2026-11-11). Wave N spawns its row of the table
 * (× the player factor) at level N, one enemy every spawn interval (÷ the player factor, slice
 * 1e.3; several in one tick when the interval is shorter) while under the enemy cap,
 * in an order shuffled with the run's seeded generator (the boss first). When all are spawned
 * and none are left, a break starts; after it the next wave begins. After the last wave of a
 * table without a boss (test tunings) the director is `done`. A wave never starts while no hero
 * is standing (the run is ending).
 *
 * Stage 2a.1: the next wave's queue is ready when the break starts, and its first spawns begin
 * `telegraphSec` before the break ends (at the next wave's level), so their telegraph marks show
 * during the break and they rise as it ends. The state stays `break` and `wave` stays the old
 * number until then.
 *
 * Stage 2g: in endless mode the waves go on past the table by formula (`waveCounts`), and the
 * director never reaches `done`.
 */
export class WaveDirector {
  wave = 1;
  state: WaveState = 'spawning';
  total = 0;
  spawned = 0;
  private spawnTimer = 0;
  breakTimer = 0;
  /**
   * Stage 8: a wave ends this long (s) after its last enemy spawned even if some are alive, and
   * they carry on into the next one (The Spiral: a brute walks its road for minutes). Infinity:
   * the wave waits for the last one, as on every other map.
   */
  limitSec = Number.POSITIVE_INFINITY;
  /** Seconds since the wave's last enemy spawned. */
  private sinceSpawned = 0;
  mode: GameMode = 'waves';
  /** The break between waves (s): `waves.breakSec`, or stage 3j's `citadel.breakSec` (set by `start`). */
  breakSec: number;
  /** This wave's spawn order (reused between waves). */
  private readonly queue: EnemyKind[] = [];

  /**
   * `onPrepare` runs each time a wave's queue is ready (stage 3g: the World picks the wave's flank
   * sides there, so the telegraphs during the break already use them).
   */
  constructor(
    private readonly t: Tuning,
    private readonly random: () => number,
    private readonly onPrepare?: () => void,
  ) {
    this.breakSec = t.waves.breakSec;
  }

  start(
    players: number,
    mode: GameMode = 'waves',
    breakSec = this.t.waves.breakSec,
    limitSec = Number.POSITIVE_INFINITY,
  ): void {
    this.mode = mode;
    this.breakSec = breakSec;
    this.limitSec = limitSec;
    this.prepare(1, players);
    this.wave = 1;
    this.state = 'spawning';
  }

  /** Fills the spawn queue for `wave` (no state change). */
  private prepare(wave: number, players: number): void {
    const c = waveCounts(wave, players, this.t.waves, this.mode);
    const q = this.queue;
    q.length = 0;
    for (const k of ENEMY_KINDS) if (k !== 'boss') for (let i = 0; i < c[k]; i++) q.push(k);
    // Fisher–Yates with the run's generator.
    for (let i = q.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      const tmp = q[i]!;
      q[i] = q[j]!;
      q[j] = tmp;
    }
    for (let i = 0; i < c.boss; i++) q.unshift('boss');
    this.total = q.length;
    this.spawned = 0;
    this.spawnTimer = 0;
    this.sinceSpawned = 0;
    this.onPrepare?.();
  }

  /** Spawns from the queue at the interval, under the cap. */
  private spawnFromQueue(
    dt: number,
    alive: number,
    players: number,
    level: number,
    spawn: (level: number, kind: EnemyKind, index: number) => boolean,
  ): void {
    if (this.spawned >= this.total) return;
    this.spawnTimer -= dt;
    const gap = spawnInterval(players, this.t.waves);
    let n = alive;
    while (this.spawnTimer <= 1e-9 && this.spawned < this.total && n < this.t.waves.enemyCap) {
      if (!spawn(level, this.queue[this.spawned]!, this.spawned)) break;
      this.spawned++;
      n++;
      this.spawnTimer += gap;
    }
    // Blocked by the cap or a full pool: no banked burst once there is room again.
    if (this.spawnTimer < 0) this.spawnTimer = 0;
  }

  /**
   * Advances the director. `alive` is the number of enemies alive now and `standing` the heroes
   * still standing. Calls `spawn` for each enemy to create, with its place in the wave's queue
   * (false if the pool is full).
   * Returns 'cleared', 'started' or null.
   */
  step(
    dt: number,
    alive: number,
    players: number,
    standing: number,
    spawn: (level: number, kind: EnemyKind, index: number) => boolean,
  ): 'cleared' | 'started' | null {
    if (this.state === 'done') return null;
    if (this.state === 'break') {
      // Nobody standing: the run ends this tick, so no wave starts (BRIEF.md 1e).
      if (standing === 0) return null;
      this.breakTimer -= dt;
      if (this.breakTimer <= 1e-9) {
        this.wave++;
        this.state = 'spawning';
        this.spawnFromQueue(dt, alive, players, this.wave, spawn);
        return 'started';
      }
      // The next wave's first telegraphs, so they rise as the break ends (stage 2a.1).
      const lead = Math.max(0, this.t.enemies.telegraphSec);
      if (lead > 0 && this.breakTimer <= lead + 1e-9)
        this.spawnFromQueue(dt, alive, players, this.wave + 1, spawn);
      return null;
    }
    if (this.spawned < this.total) {
      this.spawnFromQueue(dt, alive, players, this.wave, spawn);
      return null;
    }
    this.sinceSpawned += dt;
    // The last wave of a waves run is won by its boss's death, so no limit ends it.
    const last = this.mode === 'waves' && this.wave >= this.t.waves.table.length;
    if (alive === 0 || (!last && this.sinceSpawned >= this.limitSec - 1e-9)) {
      this.state = this.mode === 'waves' && this.wave >= this.t.waves.table.length ? 'done' : 'break';
      this.breakTimer = this.breakSec;
      if (this.state === 'break') this.prepare(this.wave + 1, players);
      return 'cleared';
    }
    return null;
  }
}
