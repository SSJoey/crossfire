import { TUNING } from '@crossfire/shared/tuning';

const S = TUNING.client.sound;

/** Loudness of a sound `dx`, `dz` m from the camera focus: 1 within `near`, 0 from `far` on. */
export function distanceGain(dx: number, dz: number): number {
  const d = Math.hypot(dx, dz);
  if (d <= S.near) return 1;
  if (d >= S.far) return 0;
  return 1 - (d - S.near) / (S.far - S.near);
}

/** Stereo pan from the sideways offset (screen x is world x): −1 left … 1 right. */
export function pan(dx: number): number {
  return Math.max(-1, Math.min(1, dx / S.panWidth));
}

/** The master volume: 0 when muted; bad values are silent. */
export function effectiveVolume(volume: number, muted: boolean): number {
  if (muted || !Number.isFinite(volume)) return 0;
  return Math.max(0, Math.min(1, volume));
}

/**
 * Voice limits (stage 1g.2): at most `total` sounds at once, at most `cap` of one sound, and at
 * least `gap` ms between two starts of one sound. Times are ms. Fixed arrays, no allocation per call
 * once a sound name has been seen.
 */
export class Voices {
  private readonly ends: Float64Array;
  private readonly perName = new Map<string, { ends: number[]; last: number }>();

  constructor(total: number) {
    this.ends = new Float64Array(Math.max(1, total)).fill(-Infinity);
  }

  /** Sounds still playing at `now`. */
  active(now: number): number {
    let n = 0;
    for (let i = 0; i < this.ends.length; i++) if (this.ends[i]! > now) n++;
    return n;
  }

  /** Takes a slot for a sound of `dur` ms starting at `now`, or says no. */
  tryStart(name: string, cap: number, gap: number, now: number, dur: number): boolean {
    let p = this.perName.get(name);
    if (!p) {
      p = { ends: [], last: -Infinity };
      this.perName.set(name, p);
    }
    if (now - p.last < gap) return false;
    let mine = 0;
    let free = -1;
    for (const e of p.ends) if (e > now) mine++;
    if (mine >= cap) return false;
    for (let i = 0; i < this.ends.length; i++) {
      if (this.ends[i]! <= now) {
        free = i;
        break;
      }
    }
    if (free < 0) return false;
    this.ends[free] = now + dur;
    p.last = now;
    // Reuse an ended slot of this sound, or add one (at most `cap` ever).
    let k = -1;
    for (let i = 0; i < p.ends.length; i++) if (p.ends[i]! <= now) k = i;
    if (k >= 0) p.ends[k] = now + dur;
    else p.ends.push(now + dur);
    return true;
  }
}
