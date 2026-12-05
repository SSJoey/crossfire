import { HEROES, isHeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroView, PlayerView, SyncMap } from '../net/state';
import { playerColor } from './colors';
import { crateSlotView } from './crate';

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
  /** Stage 2a.2: "73%", or '' for the dead, a dropped player or no hero yet. */
  hpText: string;
  /** Stage 2a.2: the crate held or armed ("Gun, 12 left"), or '' for none. */
  crate: string;
  me: boolean;
  bot: boolean;
  /** Stage 2d.2: the hero's level for the pips, 0 for no hero yet. */
  level: number;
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
      hpText: '',
      crate: '',
      me: false,
      bot: false,
      level: 0,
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
    r.crate = h ? crateText(h) : '';
    r.level = h ? h.level : 0;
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
    r.hpText = h && r.status !== 'dead' && r.status !== 'reconnecting' ? pctText(r.hpFrac) : '';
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

/** "0%" … "100%", one string per value (made once, so a patch allocates nothing). */
const PCT = Array.from({ length: 101 }, (_, i) => `${i}%`);

function pctText(frac: number): string {
  return PCT[Math.round(frac * 100)]!;
}

/** The crate column: what is held or armed, '' for nothing (or an unknown id). */
function crateText(h: HeroView): string {
  if (h.crate === '' && h.armed === '') return '';
  const v = crateSlotView(h.crate, h.armed, h.ammo);
  return v.label === 'None' ? '' : v.label;
}

/**
 * The host page's hero column (stage 2a.2): every player's hero by name. A bot in the lobby gets
 * a select instead (''), and an unknown id shows nothing.
 */
export function hostHeroText(hero: string, bot: boolean, phase: string, hasHero = true): string {
  if (bot && phase === 'lobby') return '';
  if (phase === 'running' && !hasHero) return 'choosing a hero';
  return isHeroId(hero) ? HEROES[hero].name : '';
}
