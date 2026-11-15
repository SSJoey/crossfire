import { PLAYABLE_HERO_IDS, type HeroId } from '@crossfire/shared/heroes';

/** One headless bot run (stage 1e.3). */
export interface RunStats {
  seed: number;
  players: number;
  heroes: HeroId[];
  /** `cleared`: a table without a boss ran out of waves; `timeout`: the time limit hit first. */
  result: 'won' | 'wiped' | 'cleared' | 'timeout';
  /** The wave the run ended on. */
  wave: number;
  /** Sim minutes from the start to the end. */
  minutes: number;
  downs: number;
  deaths: number;
  revives: number;
  kills: number;
  combos: number;
  /** Q and E casts that went off (the cooldown started). */
  casts: { q: number; e: number };
  /** Heroes downed outside the ring within a few seconds of a boss slam landing. */
  slamDrainDowns: number;
  /** Seconds from each wave's start to its clear. */
  waveSec: number[];
}

/**
 * The team for one run: `mix` takes the four heroes in turn, starting one further for each
 * seed, so 1-player runs cover every hero; a list is cycled over the team.
 */
export function teamFor(players: number, seedIndex: number, heroes: 'mix' | readonly HeroId[]): HeroId[] {
  // Stage 2c.1: the playable four, so the numbers stay comparable; 2c.2 moves `mix` to all eight.
  const list = heroes === 'mix' ? PLAYABLE_HERO_IDS : heroes;
  const start = heroes === 'mix' ? seedIndex : 0;
  return Array.from({ length: players }, (_, i) => list[(start + i) % list.length]!);
}

function median(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * The run-length targets agreed for bot teams (JCCJ, NOTES.md 2026-11-11, slice 1e.3). They
 * judge the tool's output, not the game, so they live here and not in `shared/tuning.ts`.
 * Stage 2a.1 (JCCJ, 2026-11-13): 2 s breaks, so the 8-bot win band went from 13-17 to 8-12 min
 * (measured median 9.7 min); humans play much slower than bots.
 * Stage 2b.1 (JCCJ, 2026-11-14): the 20 m ring and obstacles make runs longer and 4-bot teams
 * stronger, so 4 bots may win up to 4 in 5 (was 3) and the 8-bot band is 10-14 min (measured
 * median 12.0). The wave table is retuned in 2d.
 */
export const TARGETS = {
  1: { medianWave: [6, 8], maxWinRate: 0.2 },
  4: { minMedianWave: 9, winRate: [0.2, 0.8] },
  8: { minWinRate: 0.6, medianWinMinutes: [10, 14] },
} as const;

export interface Verdict {
  /** null: no target for this team size. */
  pass: boolean | null;
  line: string;
}

/** Checks a batch of runs at one team size against its target. */
export function judge(players: number, runs: RunStats[]): Verdict {
  const wins = runs.filter((r) => r.result === 'won');
  const winRate = runs.length ? wins.length / runs.length : 0;
  const medWave = median(runs.map((r) => r.wave));
  const medWin = median(wins.map((r) => r.minutes));
  const facts = `median wave ${medWave}, wins ${wins.length}/${runs.length}, median win ${
    Number.isNaN(medWin) ? '-' : medWin.toFixed(1)
  } min`;
  if (players === 1) {
    const t = TARGETS[1];
    const pass = medWave >= t.medianWave[0] && medWave <= t.medianWave[1] && winRate <= t.maxWinRate;
    return { pass, line: `${facts} (target: median wave 6-8, at most 1 in 5 wins)` };
  }
  if (players === 4) {
    const t = TARGETS[4];
    const pass = medWave >= t.minMedianWave && winRate >= t.winRate[0] && winRate <= t.winRate[1];
    return { pass, line: `${facts} (target: median wave 9+, 1-4 in 5 win)` };
  }
  if (players === 8) {
    const t = TARGETS[8];
    const pass =
      winRate >= t.minWinRate && medWin >= t.medianWinMinutes[0] && medWin <= t.medianWinMinutes[1];
    return {
      pass,
      line: `${facts} (target: 3+ in 5 win, median win ${t.medianWinMinutes[0]}-${t.medianWinMinutes[1]} min)`,
    };
  }
  return { pass: null, line: `${facts} (no target)` };
}
