import { PLAYER_COLORS } from '../heroes';
import { TUNING } from '../tuning';
import type { HeroStatus } from '../types';

/** The lowest colour index (into `PLAYER_COLORS`) nobody uses; 0 if every one is taken. */
export function nextColor(used: Iterable<number>, n = PLAYER_COLORS.length): number {
  const taken = new Set(used);
  for (let i = 0; i < n; i++) if (!taken.has(i)) return i;
  return 0;
}

export interface FlareCheck {
  status: HeroStatus;
  /** The run is running (not lobby, not ended). */
  running: boolean;
  paused: boolean;
  wave: number;
  /** The wave of this hero's last flare (0: none this run). */
  lastFlareWave: number;
}

/** The support flare (stage 1f): a dead hero, in a running unpaused run, once per wave number. */
export function canFlare(f: FlareCheck): boolean {
  return f.status === 'dead' && f.running && !f.paused && f.wave > f.lastFlareWave;
}

/** Clamps a flare point to the map (like the aim point). */
export function clampFlare(
  x: number,
  z: number,
  out: { x: number; z: number },
  ring = TUNING.ring,
): { x: number; z: number } {
  const d = Math.hypot(x, z);
  const k = d > ring.mapRadius ? ring.mapRadius / d : 1;
  out.x = x * k;
  out.z = z * k;
  return out;
}
