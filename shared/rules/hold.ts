import { TUNING, type Tuning } from '../tuning';
import type { GameMode, MapId } from '../types';

/**
 * Stage 9 (NOTES.md 2026-12-13, "Stage 9 planning"): the moving hold point's pure rules. The hold
 * point is a centre `{x, z}`; with no centre given, every rule uses the map centre (0, 0).
 */
export interface HoldPos {
  x: number;
  z: number;
}

/** The map centre: where the hold point is unless it has moved. */
export const HOLD_HOME: HoldPos = Object.freeze({ x: 0, z: 0 });

/** The hold point moves on Open field in Waves and Endless only. */
export function holdMovesIn(map: MapId, mode: GameMode): boolean {
  return map === 'field' && (mode === 'waves' || mode === 'endless');
}

/** True when the hold point moves in the break after `wave`: every `everyWaves`-th wave. */
export function holdMoveAfterWave(wave: number, t: Tuning = TUNING): boolean {
  return Number.isInteger(wave) && wave >= 1 && wave % t.movingHold.everyWaves === 0;
}

/** True when the next site is announced as `wave` starts (a move wave less `announceWaves - 1`). */
export function announcesAtWave(wave: number, t: Tuning = TUNING): boolean {
  const m = t.movingHold;
  return Number.isInteger(wave) && wave >= 1 && holdMoveAfterWave(wave + m.announceWaves - 1, t);
}

const sitesCache = new WeakMap<Tuning, readonly HoldPos[]>();

/** The 4 sites, `siteRadius` m from the map centre at 45° + k × 90°. Built once per tuning. */
export function holdSites(t: Tuning = TUNING): readonly HoldPos[] {
  let s = sitesCache.get(t);
  if (!s) {
    const r = t.movingHold.siteRadius;
    s = Object.freeze(
      [0, 1, 2, 3].map((k) => {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        return Object.freeze({ x: Math.cos(a) * r, z: Math.sin(a) * r });
      }),
    );
    sitesCache.set(t, s);
  }
  return s;
}

/**
 * The next site: a roll in [0, 1] picks among the sites other than `current` (so never the same
 * place twice). A roll of 1 counts as just under 1.
 */
export function nextHoldSite(current: HoldPos, roll: number, t: Tuning = TUNING): HoldPos {
  const all = holdSites(t);
  const rest = all.filter((p) => p.x !== current.x || p.z !== current.z);
  const r = Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 1 - 1e-9) : 0;
  return rest[Math.floor(r * rest.length)]!;
}
