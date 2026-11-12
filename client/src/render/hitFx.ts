import { TUNING } from '@crossfire/shared/tuning';
import { particleBurst } from './combos';
import type { Emitter } from './zoneFx';

const H = TUNING.client.hitFx;

/** A hit, seen by comparing two patches: the HP went down (a first sighting is no hit). */
export function hpDropped(prev: number | undefined, hp: number): boolean {
  return prev !== undefined && prev > hp + 1e-3;
}

/**
 * Hit, death, spawn and hurt bursts (stage 1g.1, look test), found on the client from the patches,
 * so the server is unchanged. At most `maxPerFrame` bursts a frame, so a combo through 120
 * skeletons can't flood the shared particle pool; the counts scale per graphics tier.
 */
export class HitFx {
  private budget = 0;
  private scale = 1;

  constructor(
    private readonly p: Emitter,
    private readonly rng: () => number,
  ) {}

  /** Call once per frame. Paused: no bursts. */
  beginFrame(scale: number, paused: boolean): void {
    this.scale = scale;
    this.budget = paused ? 0 : H.maxPerFrame;
  }

  private n(base: number): number {
    return Math.max(1, Math.round(base * this.scale));
  }

  private take(): boolean {
    if (this.budget <= 0) return false;
    this.budget--;
    return true;
  }

  /** Bone chips off a skeleton that took damage. */
  enemyHit(x: number, z: number): void {
    if (this.take())
      particleBurst(this.p, x, z, 0xe8e0c8, this.n(H.enemyHit), 2.2, 0.35, 0.35, 1, 6, this.rng);
  }

  /** A skeleton falls apart. */
  death(x: number, z: number): void {
    if (this.take()) particleBurst(this.p, x, z, 0xd8d0b8, this.n(H.death), 3, 0.45, 0.7, 1, 7, this.rng);
  }

  /** Dirt thrown up where a skeleton climbs out of the ground. */
  spawn(x: number, z: number): void {
    if (this.take()) particleBurst(this.p, x, z, 0x6b5a44, this.n(H.spawn), 2.5, 0.5, 0.8, 0.8, 5, this.rng);
  }

  /** Red sparks off a hero that took damage. */
  heroHit(x: number, z: number): void {
    if (this.take()) particleBurst(this.p, x, z, 0xff3a2a, this.n(H.heroHit), 2, 0.3, 0.35, 1, 6, this.rng);
  }
}
