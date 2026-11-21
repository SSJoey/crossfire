import { isBossWave } from '@crossfire/shared/rules/scaling';
import { isGameMode, type GameMode } from '@crossfire/shared/types';

/**
 * Stage 2g.2 (NOTES.md 2026-11-18): the game mode's texts on the host page, in the lobby, the
 * HUD and the boss-wave banner. A synced mode string that isn't a known mode reads as 'waves'.
 */
export function asMode(mode: string): GameMode {
  return isGameMode(mode) ? mode : 'waves';
}

/** Stage 3a: with the citadel on, the four modes read 10 waves, Endless, Citadel, Endless citadel. */
export function modeName(mode: string, citadel = false): string {
  const endless = asMode(mode) === 'endless';
  if (citadel) return endless ? 'Endless citadel' : 'Citadel';
  return endless ? 'Endless' : '10 waves';
}

export function lobbyModeLine(mode: string, citadel = false): string {
  return `Mode: ${modeName(mode, citadel)}`;
}

/** The HUD wave stat's key. */
export function waveKey(mode: string): string {
  return asMode(mode) === 'endless' ? 'Endless wave' : 'Wave';
}

/** The banner as an endless boss wave starts spawning, or ''. */
export function bossWaveBanner(wave: number, mode: string): string {
  return asMode(mode) === 'endless' && isBossWave(wave, 'endless') ? `Wave ${wave}: boss wave!` : '';
}
