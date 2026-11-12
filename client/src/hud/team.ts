import { HEROES, isHeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroView, PlayerView, SyncMap } from '../net/state';
import { playerColor } from './colors';

export type TeamStatus = 'standing' | 'downed' | 'dead' | 'reconnecting';

/** One line of the team panel (stage 1f.2). */
export interface TeamRow {
  id: string;
  name: string;
  /** The hero's display name, or '' for an unknown id. */
  hero: string;
  color: number;
  /** Used for the sort only. */
  colorIndex: number;
  status: TeamStatus;
  statusText: string;
  /** 0..1. */
  hpFrac: number;
  me: boolean;
  bot: boolean;
}

/** The row pool: one per seat. */
export function newTeamRows(): TeamRow[] {
  const rows: TeamRow[] = [];
  for (let i = 0; i < TUNING.lobby.maxPlayers; i++) {
    rows.push({
      id: '',
      name: '',
      hero: '',
      color: 0,
      colorIndex: 0,
      status: 'standing',
      statusText: '',
      hpFrac: 0,
      me: false,
      bot: false,
    });
  }
  return rows;
}

/**
 * Fills `out` (a pool from `newTeamRows`) with a row per player, in colour order, and returns
 * how many it filled. No allocation: called on every patch.
 */
export function teamRows(
  players: SyncMap<PlayerView>,
  heroes: SyncMap<HeroView>,
  myId: string,
  out: TeamRow[],
): number {
  let n = 0;
  players.forEach((p, id) => {
    if (n >= out.length) return;
    const r = out[n++]!;
    const h = heroes.get(id);
    r.id = id;
    r.name = p.name;
    r.hero = isHeroId(p.hero) ? HEROES[p.hero].name : '';
    r.colorIndex = p.color;
    r.color = playerColor(p.color);
    r.me = id === myId;
    r.bot = p.bot;
    r.hpFrac = h && h.maxHp > 0 ? Math.min(1, Math.max(0, h.hp / h.maxHp)) : 0;
    if (!p.connected) {
      r.status = 'reconnecting';
      r.statusText = 'Reconnecting…';
    } else if (h?.status === 'downed') {
      r.status = 'downed';
      r.statusText = `Downed ${Math.ceil(h.bleedOut)} s`;
    } else if (h?.status === 'dead') {
      r.status = 'dead';
      r.statusText = 'Dead';
    } else {
      r.status = 'standing';
      r.statusText = '';
    }
  });
  // Insertion sort by colour index (at most 8 rows; stable, no allocation).
  for (let i = 1; i < n; i++) {
    const r = out[i]!;
    let j = i - 1;
    while (j >= 0 && out[j]!.colorIndex > r.colorIndex) {
      out[j + 1] = out[j]!;
      j--;
    }
    out[j + 1] = r;
  }
  return n;
}
