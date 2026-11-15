import { ELEMENT_COLOR } from '@crossfire/shared/heroes';
import type { ComboShape } from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_FX } from '@crossfire/shared/types';

const FADE_IN = 0.25;
const FADE_OUT = 0.5;

/**
 * A zone's opacity from its time left: fades in after the cast and out before it ends. A fused
 * zone (1c.2) has at most `fusedFadeSec` left and fades out evenly over it.
 */
export function zoneOpacity(remaining: number, duration: number, fused = false): number {
  if (!(remaining > 0) || !(duration > 0)) return 0;
  const age = duration - remaining;
  const fin = Math.min(1, Math.max(0, age / FADE_IN));
  const fout = Math.min(1, remaining / (fused ? TUNING.combos.fusedFadeSec : FADE_OUT));
  return Math.min(fin, fout);
}

export const STUN_COLOR = 0xffe14a;
/** Steam burst's blind (1c.2). */
export const BLIND_COLOR = 0xffffff;
/** Mud's root (1c.2; the Mud combo's first colour). */
export const ROOT_COLOR = 0x8a6438;
/** Rockfall's vulnerability (stage 2c.3, JCCJ 2026-11-15): a violet no element uses. */
export const VULN_COLOR = 0xd65cff;

/**
 * The one status glow an enemy shows: stunned, blinded, rooted, burning, vulnerable (2c.3), then
 * slowed; null for none.
 */
export function statusGlow(fx: number): number | null {
  if (fx & ENEMY_FX.stunned) return STUN_COLOR;
  if (fx & ENEMY_FX.blinded) return BLIND_COLOR;
  if (fx & ENEMY_FX.rooted) return ROOT_COLOR;
  if (fx & ENEMY_FX.burning) return ELEMENT_COLOR.fire;
  if (fx & ENEMY_FX.vulnerable) return VULN_COLOR;
  if (fx & ENEMY_FX.slowed) return ELEMENT_COLOR.water;
  return null;
}

/** How long a combo of this shape lives (s). */
export function comboLife(shape: ComboShape): number {
  const c = TUNING.combos;
  return shape === 'line' ? c.line.lifeSec : shape === 'burst' ? c.burst.lifeSec : c.zone.lifeSec;
}

/** A combo's age from its time left. */
export function comboAge(shape: ComboShape, remaining: number): number {
  return comboLife(shape) - remaining;
}

/** A combo shape's opacity (0..1): a burst fades over its life; lines and zones fade in and out. */
export function comboOpacity(shape: ComboShape, remaining: number): number {
  if (!(remaining > 0)) return 0;
  const life = comboLife(shape);
  if (shape === 'burst') return Math.min(1, remaining / life);
  const k = TUNING.client.combo;
  const fin = Math.min(1, Math.max(0, (life - remaining) / k.meshFadeIn));
  const fout = Math.min(1, remaining / k.meshFadeOut);
  return Math.min(fin, fout);
}

export interface Placement {
  x: number;
  z: number;
  /** Rotation about Y that turns a plane's local +Z to the line's direction. */
  rotY: number;
}

/** Where a line's mesh centre goes: it starts `backOffset` behind the fuse centre. */
export function linePlacement(cx: number, cz: number, dirX: number, dirZ: number, out: Placement): Placement {
  const L = TUNING.combos.line;
  const ahead = L.length / 2 - L.backOffset;
  out.x = cx + dirX * ahead;
  out.z = cz + dirZ * ahead;
  out.rotY = Math.atan2(dirX, dirZ);
  return out;
}
