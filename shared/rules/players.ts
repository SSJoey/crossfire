import { PLAYER_COLORS } from '../heroes';
import { TUNING } from '../tuning';

/** The lowest colour index (into `PLAYER_COLORS`) nobody uses; 0 if every one is taken. */
export function nextColor(used: Iterable<number>, n = PLAYER_COLORS.length): number {
  const taken = new Set(used);
  for (let i = 0; i < n; i++) if (!taken.has(i)) return i;
  return 0;
}

export interface FlareCheck {
  /** The run is running (not lobby, not ended). */
  running: boolean;
  paused: boolean;
  /** Seconds left on this player's flare cooldown (0: ready). */
  cooldownLeft: number;
}

/**
 * The support flare: a ping in any state (standing, downed or dead), in a running unpaused run,
 * once per `TUNING.flare.cooldownSec` (stage 2a, JCCJ 2026-11-13; was dead only, once per wave).
 */
export function canFlare(f: FlareCheck): boolean {
  return f.running && !f.paused && f.cooldownLeft <= 1e-9;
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
