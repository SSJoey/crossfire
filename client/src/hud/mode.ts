import { holdoutBossMinute, isHoldout } from '@crossfire/shared/rules/holdout';
import { isBossWave } from '@crossfire/shared/rules/scaling';
import { TUNING } from '@crossfire/shared/tuning';
import { isGameMode, isMapId, type GameMode, type MapId } from '@crossfire/shared/types';

/**
 * Stage 2g.2 (NOTES.md 2026-11-18): the game mode's texts on the host page, in the lobby, the
 * HUD and the boss-wave banner. A synced mode string that isn't a known mode reads as 'waves'.
 */
export function asMode(mode: string): GameMode {
  return isGameMode(mode) ? mode : 'waves';
}

/**
 * Stage 3a: with the citadel on, the first four modes read 10 waves, Endless, Citadel, Endless
 * citadel. Stage 7: Holdout 15 min and Holdout Endless, with " citadel" added when it is on.
 */
export function modeName(mode: string, citadel = false): string {
  const m = asMode(mode);
  if (m === 'holdout' || m === 'holdoutEndless') {
    const base =
      m === 'holdout' ? `Holdout ${Math.round(TUNING.holdout.limitSec / 60)} min` : 'Holdout Endless';
    return citadel ? `${base} citadel` : base;
  }
  const endless = m === 'endless';
  if (citadel) return endless ? 'Endless citadel' : 'Citadel';
  return endless ? 'Endless' : '10 waves';
}

export function lobbyModeLine(mode: string, citadel = false): string {
  return `Mode: ${modeName(mode, citadel)}`;
}

/** The HUD wave stat's key (stage 7: Holdout shows a clock, not a wave). */
export function waveKey(mode: string): string {
  const m = asMode(mode);
  if (m === 'holdout') return 'Time left';
  if (m === 'holdoutEndless') return 'Held';
  return m === 'endless' ? 'Endless wave' : 'Wave';
}

/** Whole seconds as m:ss. */
export function clockText(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Stage 7: the HUD's value for the wave stat: the time left (timed Holdout) or the time held
 * (Holdout Endless) from the synced `runSec`; '' in the wave modes (they show the wave number).
 */
export function holdoutClock(mode: string, runSec: number): string {
  const m = asMode(mode);
  if (m === 'holdout') return clockText(TUNING.holdout.limitSec - runSec);
  if (m === 'holdoutEndless') return clockText(runSec);
  return '';
}

/**
 * The banner as an endless boss wave starts spawning, or ''. Stage 7: in Holdout, a line each
 * minute ("Minute 5"), and the boss's minute says so.
 */
export function bossWaveBanner(wave: number, mode: string): string {
  const m = asMode(mode);
  if (isHoldout(m)) {
    if (wave < 2) return '';
    return holdoutBossMinute(wave, m) ? `Minute ${wave}: the boss arrives!` : `Minute ${wave}`;
  }
  return m === 'endless' && isBossWave(wave, 'endless') ? `Wave ${wave}: boss wave!` : '';
}

/** Stage 3c: a synced map id that isn't a known map reads as Open field. */
export function asMap(map: string): MapId {
  return isMapId(map) ? map : 'field';
}

const MAP_NAMES: Record<MapId, string> = {
  field: 'Open field',
  gates: 'Three gates',
  coil: 'The Coil',
  plateau: 'Plateau',
  spiral: 'The Spiral',
};

/** Stage 3c: the map's name on the host page and in the lobby. */
export function mapName(map: string): string {
  return MAP_NAMES[asMap(map)];
}

export function lobbyMapLine(map: string): string {
  return `Map: ${mapName(map)}`;
}

/**
 * Stage 3k: the host page's map pick with the citadel set to `citadel`. Since 2026-12-02 (NOTES.md,
 * "The Coil with Citadel off") every map, The Coil included, is offered and kept either way.
 */
export function hostMapPick(_citadel: boolean, map: MapId): { map: MapId; coilEnabled: boolean } {
  return { map, coilEnabled: true };
}
