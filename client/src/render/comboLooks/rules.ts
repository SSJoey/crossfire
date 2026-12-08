import { COMBOS, type ComboId } from '@crossfire/shared/heroes';
import { inComboDisc } from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_FX } from '@crossfire/shared/types';

/** Stage V1c: what a combo's picture depends on, as pure functions. */

/** Two zones of one element: the four signatures. */
export function isSignature(id: ComboId): boolean {
  const [a, b] = COMBOS[id].elements;
  return a === b;
}

/** A fused zone on the ground, as the marks see it. */
export interface ComboSpot {
  kind: ComboId;
  x: number;
  z: number;
}

/** Bits of `comboMark`. */
export const MARK = {
  /** Blinded: a white glow. */
  white: 1,
  /** Rooted: a brown ring at the feet. */
  mud: 2,
  /** Takes more damage inside a Landslide: the amber weak point. */
  weak: 4,
  /** Slowed inside a Deluge: a blue drag at the feet. */
  drag: 8,
  /** Inside Magma or Firestorm. */
  orange: 16,
  /** Inside Conflagration. */
  red: 32,
  /** Inside Hurricane: a display-only turn. */
  turn: 64,
} as const;

/**
 * The marks one enemy shows. A status comes from the server's bits; where it stands only picks the
 * picture. `spots[0..n)` are the fused zones.
 */
export function comboMark(
  fx: number,
  x: number,
  z: number,
  spots: readonly ComboSpot[],
  n: number,
  boss: boolean,
): number {
  let m = 0;
  if (fx & ENEMY_FX.blinded) m |= MARK.white;
  if (fx & ENEMY_FX.rooted) m |= MARK.mud;
  for (let i = 0; i < n; i++) {
    const s = spots[i]!;
    if (!inComboDisc(Math.hypot(x - s.x, z - s.z))) continue;
    switch (s.kind) {
      case 'magma':
      case 'firestorm':
        m |= MARK.orange;
        break;
      case 'conflagration':
        m |= MARK.red;
        break;
      case 'landslide':
        if (fx & ENEMY_FX.vulnerable) m |= MARK.weak;
        break;
      case 'deluge':
        if (fx & ENEMY_FX.slowed) m |= MARK.drag;
        break;
      case 'hurricaneCombo':
        // The boss ignores its pull and throw.
        if (!boss) m |= MARK.turn;
        break;
    }
  }
  return m;
}

/** Whether a combo that just left the state was a Hurricane ending (it throws on its last tick). */
export function hurricaneThrew(kind: ComboId, remaining: number, phase: string): boolean {
  return kind === 'hurricaneCombo' && phase === 'running' && remaining <= TUNING.client.comboLooks.throwSec;
}
