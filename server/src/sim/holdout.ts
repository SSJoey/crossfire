import { holdoutCounts, holdoutGap, holdoutMinute } from '@crossfire/shared/rules/holdout';
import type { Tuning } from '@crossfire/shared/tuning';
import { ENEMY_KINDS, type EnemyKind, type GameMode, type WaveState } from '@crossfire/shared/types';

/**
 * Stage 7 (NOTES.md 2026-12-12, "Stage 7 planning"): Holdout's spawner. No waves and no breaks: a
 * step every minute (read from the run clock) queues that minute's enemies, shuffled with the run's
 * seeded generator and the boss first, and they spawn one every `minuteSec / count` s while under
 * the enemy cap. What the cap holds back stays queued and carries into the next minute (the
 * backlog grows; the oldest spawn first, at the current minute's level). Nothing spawns, and no
 * minute starts, while no hero is standing (the run is ending).
 *
 * It has the members `World` reads from a `WaveDirector`: `wave` is the minute, `state` is always
 * `spawning`, and `spawned` / `total` count the run's spawns and queued enemies.
 */
export class HoldoutDirector {
  wave = 1;
  readonly state: WaveState = 'spawning';
  /** Enemies queued and spawned over the whole run. */
  total = 0;
  spawned = 0;
  readonly breakTimer = 0;
  mode: GameMode = 'holdout';
  private spawnTimer = 0;
  private gap = 1;
  private queue: EnemyKind[] = [];
  private head = 0;

  /** `onPrepare` runs each time a minute's queue is ready (the World picks its flank sides there). */
  constructor(
    private readonly t: Tuning,
    private readonly random: () => number,
    private readonly onPrepare?: () => void,
  ) {}

  /** The enemies queued and not yet spawned. */
  get pending(): number {
    return this.queue.length - this.head;
  }

  start(players: number, mode: GameMode = 'holdout'): void {
    this.mode = mode;
    this.queue = [];
    this.head = 0;
    this.total = 0;
    this.spawned = 0;
    this.spawnTimer = 0;
    this.wave = 1;
    this.enqueue(1, players);
  }

  /** Queues `minute`'s enemies behind the backlog (its boss at the front of the backlog). */
  private enqueue(minute: number, players: number): void {
    const c = holdoutCounts(minute, players, this.mode, this.t);
    if (this.head > 0) {
      this.queue = this.queue.slice(this.head);
      this.head = 0;
    }
    const fresh: EnemyKind[] = [];
    for (const k of ENEMY_KINDS) if (k !== 'boss') for (let i = 0; i < c[k]; i++) fresh.push(k);
    // Fisher–Yates with the run's generator.
    for (let i = fresh.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      const tmp = fresh[i]!;
      fresh[i] = fresh[j]!;
      fresh[j] = tmp;
    }
    for (const k of fresh) this.queue.push(k);
    for (let i = 0; i < c.boss; i++) this.queue.unshift('boss');
    this.total += fresh.length + c.boss;
    this.gap = holdoutGap(fresh.length + c.boss, this.t);
    this.onPrepare?.();
  }

  /**
   * Advances the director to `elapsedSec` into the run. `alive` is the enemies alive now and
   * `standing` the heroes still standing. Calls `spawn` for each enemy to create, with its place
   * in the run's spawn order (false if the pool is full). Returns 'minute' on a new minute.
   */
  step(
    dt: number,
    elapsedSec: number,
    alive: number,
    players: number,
    standing: number,
    spawn: (level: number, kind: EnemyKind, index: number) => boolean,
  ): 'minute' | null {
    if (standing === 0) return null;
    let r: 'minute' | null = null;
    // The timed run's last minute is its limit's: the winning tick doesn't start another.
    const last =
      this.mode === 'holdout' ? Math.ceil(this.t.holdout.limitSec / this.t.holdout.minuteSec) : Infinity;
    const minute = Math.min(holdoutMinute(elapsedSec, this.t), last);
    while (this.wave < minute) {
      this.wave++;
      this.enqueue(this.wave, players);
      r = 'minute';
    }
    this.spawnTimer -= dt;
    let n = alive;
    while (this.spawnTimer <= 1e-9 && this.head < this.queue.length && n < this.t.waves.enemyCap) {
      if (!spawn(this.wave, this.queue[this.head]!, this.spawned)) break;
      this.head++;
      this.spawned++;
      n++;
      this.spawnTimer += this.gap;
    }
    // Blocked by the cap, a full pool or an empty queue: no banked burst afterwards.
    if (this.spawnTimer < 0) this.spawnTimer = 0;
    return r;
  }
}
