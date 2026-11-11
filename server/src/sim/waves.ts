import { spawnInterval, waveCounts } from '@crossfire/shared/rules/scaling';
import type { Tuning } from '@crossfire/shared/tuning';
import { ENEMY_KINDS, type EnemyKind, type WaveState } from '@crossfire/shared/types';

/**
 * The fixed wave table (stage 1e, NOTES.md 2026-11-11). Wave N spawns its row of the table
 * (× the player factor) at level N, one enemy every spawn interval (÷ the player factor, slice
 * 1e.3; several in one tick when the interval is shorter) while under the enemy cap,
 * in an order shuffled with the run's seeded generator (the boss first). When all are spawned
 * and none are left, a break starts; after it the next wave begins. After the last wave of a
 * table without a boss (test tunings) the director is `done`. A wave never starts while no hero
 * is standing (the run is ending).
 */
export class WaveDirector {
  wave = 1;
  state: WaveState = 'spawning';
  total = 0;
  spawned = 0;
  private spawnTimer = 0;
  breakTimer = 0;
  /** This wave's spawn order (reused between waves). */
  private readonly queue: EnemyKind[] = [];

  constructor(
    private readonly t: Tuning,
    private readonly random: () => number,
  ) {}

  start(players: number): void {
    this.begin(1, players);
  }

  private begin(wave: number, players: number): void {
    this.wave = wave;
    this.state = 'spawning';
    const c = waveCounts(wave, players, this.t.waves);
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
  }

  /**
   * Advances the director. `alive` is the number of enemies alive now and `standing` the heroes
   * still standing. Calls `spawn` for each enemy to create (false if the pool is full).
   * Returns 'cleared', 'started' or null.
   */
  step(
    dt: number,
    alive: number,
    players: number,
    standing: number,
    spawn: (level: number, kind: EnemyKind) => boolean,
  ): 'cleared' | 'started' | null {
    if (this.state === 'done') return null;
    if (this.state === 'break') {
      this.breakTimer -= dt;
      if (this.breakTimer <= 1e-9) {
        // Nobody standing: the run ends this tick, so no wave starts (BRIEF.md 1e).
        if (standing === 0) return null;
        this.begin(this.wave + 1, players);
        return 'started';
      }
      return null;
    }
    if (this.spawned < this.total) {
      this.spawnTimer -= dt;
      const gap = spawnInterval(players, this.t.waves);
      let n = alive;
      while (this.spawnTimer <= 1e-9 && this.spawned < this.total && n < this.t.waves.enemyCap) {
        if (!spawn(this.wave, this.queue[this.spawned]!)) break;
        this.spawned++;
        n++;
        this.spawnTimer += gap;
      }
      // Blocked by the cap or a full pool: no banked burst once there is room again.
      if (this.spawnTimer < 0) this.spawnTimer = 0;
      return null;
    }
    if (alive === 0) {
      this.state = this.wave >= this.t.waves.table.length ? 'done' : 'break';
      this.breakTimer = this.t.waves.breakSec;
      return 'cleared';
    }
    return null;
  }
}
