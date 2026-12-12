import { HEROES, isHeroId } from '@crossfire/shared/heroes';
import type { PlayerStats, RunEndedMessage } from '@crossfire/shared/types';
import { playerColor } from './colors';
import { asMode } from './mode';
import { isHoldout } from '@crossfire/shared/rules/holdout';

/**
 * End-of-run text (stage 1e.2): a team win or a wipe; stage 3a: or the citadel fell. Anything
 * else reads as a wipe.
 */
export interface EndScreenText {
  eyebrow: string;
  title: string;
}

export function endScreenText(result: string, mode = 'waves', wave = 0): EndScreenText {
  // Stage 7: Holdout counts minutes, not waves.
  if (isHoldout(asMode(mode))) {
    if (result === 'fell') return { eyebrow: 'Run over', title: `Citadel fell in minute ${wave}` };
    if (asMode(mode) === 'holdoutEndless')
      return { eyebrow: 'Holdout over', title: `Minute ${wave} reached` };
    return result === 'won'
      ? { eyebrow: 'Run won', title: 'You held!' }
      : { eyebrow: 'Run over', title: `The hold fell in minute ${wave}` };
  }
  // Stage 3a: the citadel fell (either mode).
  if (result === 'fell') return { eyebrow: 'Run over', title: `Citadel fell on wave ${wave}` };
  // Stage 2g.2: an endless run only ends on a wipe; it shows the wave reached.
  if (asMode(mode) === 'endless') return { eyebrow: 'Endless run over', title: `Wave ${wave} reached` };
  return result === 'won'
    ? { eyebrow: 'Run won', title: 'Victory!' }
    : { eyebrow: 'Run over', title: 'The hold has fallen' };
}

/** The host page's line once the run has ended. */
export function hostEndLine(result: string, wave: number, mode = 'waves'): string {
  if (isHoldout(asMode(mode))) {
    const back = 'Press "Back to lobby" for a new run.';
    if (result === 'fell') return `Run over: the citadel fell in minute ${wave}. ${back}`;
    if (asMode(mode) === 'holdoutEndless') return `Holdout over: minute ${wave} reached. ${back}`;
    return result === 'won'
      ? `Run won: the team held to the end. ${back}`
      : `Run over in minute ${wave}. ${back}`;
  }
  if (result === 'fell')
    return `Run over: the citadel fell on wave ${wave}. Press "Back to lobby" for a new run.`;
  if (asMode(mode) === 'endless')
    return `Endless run over: wave ${wave} reached. Press "Back to lobby" for a new run.`;
  return result === 'won'
    ? `Run won: the Bone King fell on wave ${wave}. Press "Back to lobby" for a new run.`
    : `Run over at wave ${wave}. Press "Back to lobby" for a new run.`;
}

/** One row of the end-screen table (stage 1f.2). */
export interface EndRow {
  name: string;
  /** The hero's display name, or '' for an unknown id. */
  hero: string;
  color: number;
  kills: number;
  combos: number;
  revives: number;
  downs: number;
  /** Stage 2a.2: left the run before it ended (greyed, "(left)"). */
  left: boolean;
}

/** The table rows: most kills first, ties by name. The message is not changed. */
export function endRows(players: readonly PlayerStats[]): EndRow[] {
  return players
    .map((p) => ({
      name: p.name,
      hero: isHeroId(p.hero) ? HEROES[p.hero].name : '',
      color: playerColor(p.color),
      kills: p.kills,
      combos: p.combos,
      revives: p.revives,
      downs: p.downs,
      left: p.left === true,
    }))
    .sort((a, b) => b.kills - a.kills || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export interface TeamLine {
  wave: number;
  durationSec: number;
  kills: number;
  /** Each combo counts for both casters in the rows, so the team total is half their sum. */
  combos: number;
  revives: number;
  downs: number;
}

export function teamLine(m: RunEndedMessage): TeamLine {
  let kills = 0;
  let combos = 0;
  let revives = 0;
  let downs = 0;
  for (const p of m.players) {
    kills += p.kills;
    combos += p.combos;
    revives += p.revives;
    downs += p.downs;
  }
  return { wave: m.wave, durationSec: m.durationSec, kills, combos: Math.floor(combos / 2), revives, downs };
}
