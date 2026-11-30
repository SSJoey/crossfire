import { isBossWave } from '@crossfire/shared/rules/scaling';
import { mapNeedsCitadel } from '@crossfire/shared/rules/validation';
import { isGameMode, isMapId, type GameMode, type MapId } from '@crossfire/shared/types';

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

/** Stage 3c: a synced map id that isn't a known map reads as Open field. */
export function asMap(map: string): MapId {
  return isMapId(map) ? map : 'field';
}

const MAP_NAMES: Record<MapId, string> = { field: 'Open field', gates: 'Three gates', coil: 'The Coil' };

/** Stage 3c: the map's name on the host page and in the lobby. */
export function mapName(map: string): string {
  return MAP_NAMES[asMap(map)];
}

export function lobbyMapLine(map: string): string {
  return `Map: ${mapName(map)}`;
}

/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k planning", JCCJ answer 4): the host page's map pick
 * with the citadel set to `citadel`. The Coil is offered only with the citadel on, and turning
 * the citadel off on The Coil sends Three gates (the server refuses The Coil without it).
 */
export function hostMapPick(citadel: boolean, map: MapId): { map: MapId; coilEnabled: boolean } {
  return { map: mapNeedsCitadel(map) && !citadel ? 'gates' : map, coilEnabled: citadel };
}
