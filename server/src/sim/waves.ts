import { isIntermissionAfter } from '@crossfire/shared/rules/passives';
import { waveSize } from '@crossfire/shared/rules/scaling';
import type { Tuning } from '@crossfire/shared/tuning';
import type { WaveState } from '@crossfire/shared/types';

/**
 * Endless count-based waves. Wave N spawns waveSize(N, players) minions of level N, one every
 * spawn interval while under the enemy cap. When all are spawned and none are left, a break
 * starts; after it the next wave begins. After every 3rd wave the break is an intermission
 * instead (stage 1d): the World runs its pick timer and calls `next()` when it ends.
 */
export class WaveDirector {
  wave = 1;
  state: WaveState = 'spawning';
  total = 0;
  spawned = 0;
  /** Pick time left in an intermission (s); the World steps it. */
  intermissionLeft = 0;
  private spawnTimer = 0;
  private breakTimer = 0;

  constructor(private readonly t: Tuning) {}

  start(players: number): void {
    this.begin(1, players);
  }

  /** Ends the intermission: the next wave begins. */
  next(players: number): void {
    this.intermissionLeft = 0;
    this.begin(this.wave + 1, players);
  }

  /** Debug only (stage 1d.2): the current wave counts as cleared and an intermission starts. */
  forceIntermission(): void {
    this.spawned = this.total;
    this.state = 'intermission';
    this.intermissionLeft = this.t.intermission.pickSec;
  }

  private begin(wave: number, players: number): void {
    this.wave = wave;
    this.state = 'spawning';
    this.total = waveSize(wave, players, this.t.waves);
    this.spawned = 0;
    this.spawnTimer = 0;
  }

  /**
   * Advances the director. `alive` is the number of enemies alive now. Calls `spawn` for each
   * enemy to create (it returns false if the pool is full). Returns 'cleared', 'started' or null.
   * In an intermission it does nothing (the World owns that timer).
   */
  step(
    dt: number,
    alive: number,
    players: number,
    spawn: (level: number) => boolean,
  ): 'cleared' | 'started' | null {
    if (this.state === 'intermission') return null;
    if (this.state === 'break') {
      this.breakTimer -= dt;
      if (this.breakTimer <= 1e-9) {
        this.begin(this.wave + 1, players);
        return 'started';
      }
      return null;
    }
    if (this.spawned < this.total) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 1e-9 && alive < this.t.waves.enemyCap) {
        if (spawn(this.wave)) {
          this.spawned++;
          this.spawnTimer = this.t.waves.spawnIntervalSec;
        }
      }
      return null;
    }
    if (alive === 0) {
      if (isIntermissionAfter(this.wave, this.t)) {
        this.state = 'intermission';
        this.intermissionLeft = this.t.intermission.pickSec;
      } else {
        this.state = 'break';
        this.breakTimer = this.t.waves.breakSec;
      }
      return 'cleared';
    }
    return null;
  }
}
