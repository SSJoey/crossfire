import { TUNING } from '@crossfire/shared/tuning';

/**
 * Stage P1b (NOTES.md 2026-12-07, "Stage P1b planning"; JCCJ 2026-12-06 points 10 to 13): the
 * pure logic behind the citadel and downed alerts and the crate icons on the minimap. The DOM,
 * the minimap's drawing and the sounds' playing are elsewhere.
 */

export type HornTier = 0 | 1 | 2 | 3;

/** 1 normal, 2 below 50% of the citadel's health, 3 below 25%. */
export function hornTier(frac: number, t = TUNING): 1 | 2 | 3 {
  if (frac < t.client.alerts.hornCriticalFrac) return 3;
  if (frac < t.client.alerts.hornUrgentFrac) return 2;
  return 1;
}

/**
 * The horn to sound for a hit on the citadel now, or 0 for none. At most one every `hornGapSec`
 * while hits continue; a stronger tier than the last horn sounds at once. `lastAt` is the last
 * horn's time (s; below 0 = none yet), `lastTier` its tier.
 */
export function citadelHorn(
  frac: number,
  lastAt: number,
  lastTier: number,
  now: number,
  t = TUNING,
): HornTier {
  if (!Number.isFinite(frac) || !Number.isFinite(now)) return 0;
  const tier = hornTier(frac, t);
  if (lastAt < 0) return tier;
  if (tier > lastTier) return tier;
  return now - lastAt >= t.client.alerts.hornGapSec - 1e-9 ? tier : 0;
}

/**
 * Seconds between heartbeats with `secondsLeft` of the bleed-out left: null above the last
 * `heartbeatSec` (and at 0, where the toll takes over), then from `beatSlowSec` down to `beatFastSec`.
 */
export function heartbeatInterval(secondsLeft: number, t = TUNING): number | null {
  const a = t.client.alerts;
  if (!Number.isFinite(secondsLeft) || secondsLeft <= 0 || secondsLeft > a.heartbeatSec) return null;
  return a.beatFastSec + (a.beatSlowSec - a.beatFastSec) * (secondsLeft / a.heartbeatSec);
}

/** Whether a beat is due: `lastAt` is the last beat's time (s; below 0 = none yet). */
export function beatDue(secondsLeft: number, lastAt: number, now: number, t = TUNING): boolean {
  const gap = heartbeatInterval(secondsLeft, t);
  return gap !== null && now - lastAt >= gap - 1e-9;
}

/** 0 → 1 → 0 once per `period` s (a smooth throb). */
export function pulse(timeSec: number, period: number): number {
  return 0.5 - 0.5 * Math.cos((2 * Math.PI * timeSec) / period);
}

/** The synced crates, as the tracker reads them (a `Map` or the room's `SyncMap`). */
export interface CrateSource {
  forEach(cb: (crate: { x: number; z: number }, id: string) => void): void;
}

/**
 * The crates' places for the minimap (point 13) and the ping when one appears. Reused arrays:
 * read `count` entries of `xs` / `zs`, and `pingCount` of `pingX` / `pingZ` / `pingAge` (0 → 1
 * over `pingSec`). A crate pulled by the magnet moves its icon with its synced place.
 */
export class CrateTracker {
  count = 0;
  pingCount = 0;
  xs: number[] = [];
  zs: number[] = [];
  pingX: number[] = [];
  pingZ: number[] = [];
  pingAge: number[] = [];
  /** id → the time it was first seen (s) and the update that last saw it. */
  private readonly seen = new Map<string, { born: number; gen: number }>();
  private gen = 0;

  /** `first`: the crates already there when the view starts, which don't ping. */
  update(crates: CrateSource, now: number, first = false, pingSec = TUNING.client.minimap.pingSec): void {
    this.gen++;
    let n = 0;
    let np = 0;
    crates.forEach((c, id) => {
      let s = this.seen.get(id);
      if (!s) {
        s = { born: first ? -Infinity : now, gen: this.gen };
        this.seen.set(id, s);
      }
      s.gen = this.gen;
      this.xs[n] = c.x;
      this.zs[n] = c.z;
      n++;
      const age = (now - s.born) / pingSec;
      if (age >= 0 && age < 1) {
        this.pingX[np] = c.x;
        this.pingZ[np] = c.z;
        this.pingAge[np] = age;
        np++;
      }
    });
    if (this.seen.size > n) for (const [id, s] of this.seen) if (s.gen !== this.gen) this.seen.delete(id);
    this.count = n;
    this.pingCount = np;
  }

  reset(): void {
    this.seen.clear();
    this.count = 0;
    this.pingCount = 0;
  }
}
