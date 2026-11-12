import { PLAYER_COLORS } from '@crossfire/shared/heroes';

/** A player's colour (stage 1f) from its synced index; anything out of range is the first. */
export function playerColor(i: number): number {
  return (Number.isInteger(i) && PLAYER_COLORS[i]) || PLAYER_COLORS[0]!;
}

export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
