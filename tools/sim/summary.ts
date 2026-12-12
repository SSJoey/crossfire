import { HERO_IDS, type HeroId } from '@crossfire/shared/heroes';

/** One headless bot run (stage 1e.3). */
export interface RunStats {
  seed: number;
  players: number;
  heroes: HeroId[];
  /**
   * `cleared`: a table without a boss ran out of waves; `timeout`: the time limit hit first;
   * `capped`: an endless run started the wave after the wave limit (stage 2g); `fell`: the citadel
   * fell (stage 3a).
   */
  result: 'won' | 'wiped' | 'fell' | 'cleared' | 'timeout' | 'capped';
  /** The wave the run ended on. */
  wave: number;
  /** Sim minutes from the start to the end. */
  minutes: number;
  downs: number;
  deaths: number;
  revives: number;
  kills: number;
  combos: number;
  /** Q and E casts that went off (the cooldown started); stage 2e: ultimates cast. */
  casts: { q: number; e: number; u: number };
  /** Heroes downed outside the ring within a few seconds of a boss slam landing. */
  slamDrainDowns: number;
  /** Seconds from each wave's start to its clear. */
  waveSec: number[];
  /**
   * Stage 2d: for each level above 1, the wave each hero reached it on (one entry per hero that
   * got there, by XP or catch-up), and how many level-ups the catch-up rule gave.
   */
  levelWaves: Record<number, number[]>;
  catchUps: number;
  /** Stage H4a: the minute each hero reached level 3, and each hero kind's ultimates cast. */
  level3Min: number[];
  ultsByHero: Partial<Record<HeroId, number>>;
  /** Stage 2g: bosses killed in the run. */
  bosses: number;
  /** Stage 7: the most enemies alive at once (Holdout's crowd). */
  peakEnemies?: number;
  /** Stage 3a: Citadel runs only: its max health and the lowest it reached (3b: and the overcharges). */
  citadel?: { maxHp: number; minHp: number; overcharges?: number };
}

/**
 * Stage 3a, citadel runs (report only, targets paused; JCCJ 2026-11-21): how many runs ended with
 * the citadel falling and the median wave of a fall, the median lowest health (as % of max), and
 * the wins (stage 3b: and the median overcharges per run).
 */
export function citadelPace(runs: RunStats[]): string {
  const fell = runs.filter((r) => r.result === 'fell');
  const fw = median(fell.map((r) => r.wave));
  const low = median(runs.filter((r) => r.citadel).map((r) => (100 * r.citadel!.minHp) / r.citadel!.maxHp));
  const won = runs.filter((r) => r.result === 'won').length;
  const oc = median(runs.filter((r) => r.citadel).map((r) => r.citadel!.overcharges ?? 0));
  return (
    `citadel: fell ${fell.length}/${runs.length} (median wave ${Number.isNaN(fw) ? '-' : fw}), ` +
    `median lowest health ${Number.isNaN(low) ? '-' : Math.round(low)}%, won ${won}/${runs.length}, ` +
    `median overcharges ${Number.isNaN(oc) ? '-' : oc}`
  );
}

/**
 * Stage 2d: the median wave each level was reached on, over every hero of every run, with how
 * many of them got there (e.g. "L2 wave 3.5 (20/20), L3 wave 7 (18/20)").
 */
export function levelPace(runs: RunStats[], maxLevel = 3): string {
  const heroes = runs.reduce((n, r) => n + r.players, 0);
  const parts: string[] = [];
  for (let l = 2; l <= maxLevel; l++) {
    const waves = runs.flatMap((r) => r.levelWaves[l] ?? []);
    const m = median(waves);
    parts.push(`L${l} wave ${Number.isNaN(m) ? '-' : m} (${waves.length}/${heroes})`);
  }
  const ups = runs.reduce((n, r) => n + r.catchUps, 0);
  return `${parts.join(', ')}, catch-up level-ups ${ups}`;
}

/** Stage 2e: the median number of ultimates per run, and the total (e.g. "ultimates per run 2 (7 in all)"). */
export function ultPace(runs: RunStats[]): string {
  const m = median(runs.map((r) => r.casts.u));
  const all = runs.reduce((n, r) => n + r.casts.u, 0);
  return `ultimates per run ${Number.isNaN(m) ? '-' : m} (${all} in all)`;
}

/** Stage H4a: each hero kind's mean ultimates over the runs it played in (a duplicate counts once). */
export function ultHeroPace(runs: RunStats[]): string {
  const parts = HERO_IDS.flatMap((h) => {
    const played = runs.filter((r) => r.heroes.includes(h));
    if (played.length === 0) return [];
    const casts = played.reduce((n, r) => n + (r.ultsByHero[h] ?? 0), 0);
    return [`${h} ${(casts / played.length).toFixed(1)}`];
  });
  return `ultimates per hero per run: ${parts.join(', ')}`;
}

/** Stage H4a: the median minute level 3 was reached, over the heroes that got there. */
export function level3Pace(runs: RunStats[]): string {
  const mins = runs.flatMap((r) => r.level3Min);
  const m = median(mins);
  return `level 3 at minute ${Number.isNaN(m) ? '-' : m.toFixed(1)} (${mins.length} heroes)`;
}

/**
 * Stage 7, Holdout runs (report only): wins, how the others ended, the median minute reached, the
 * median run length, kills and the median peak crowd.
 */
export function holdoutPace(runs: RunStats[]): string {
  const f1 = (v: number) => (Number.isNaN(v) ? '-' : v.toFixed(1));
  const wins = runs.filter((r) => r.result === 'won').length;
  const fell = runs.filter((r) => r.result === 'fell').length;
  const wiped = runs.filter((r) => r.result === 'wiped').length;
  const peak = median(runs.map((r) => r.peakEnemies ?? 0));
  return (
    `holdout: wins ${wins}/${runs.length}, citadel fell ${fell}, wiped ${wiped}, ` +
    `median minute reached ${f1(median(runs.map((r) => r.wave)))}, median ${f1(median(runs.map((r) => r.minutes)))} min, ` +
    `median kills ${f1(median(runs.map((r) => r.kills)))}, median peak crowd ${f1(peak)}`
  );
}

/**
 * Stage 2g, endless runs (report only, no band; JCCJ 2026-11-18): the median wave reached, the
 * median run length, the bosses killed in all, and how many runs hit the wave limit.
 */
export function endlessPace(runs: RunStats[]): string {
  const w = median(runs.map((r) => r.wave));
  const m = median(runs.map((r) => r.minutes));
  const bosses = runs.reduce((n, r) => n + r.bosses, 0);
  const capped = runs.filter((r) => r.result === 'capped').length;
  return (
    `endless: median wave reached ${Number.isNaN(w) ? '-' : w}, median ${Number.isNaN(m) ? '-' : m.toFixed(1)} min, ` +
    `bosses killed ${bosses}, runs at the wave limit ${capped}/${runs.length}`
  );
}

/**
 * The team for one run: `mix` takes all eight heroes in turn (stage 2c.2; the sim is headless, so
 * the playable gate doesn't apply), starting one further for each
 * seed, so 1-player runs cover every hero; a list is cycled over the team.
 */
export function teamFor(players: number, seedIndex: number, heroes: 'mix' | readonly HeroId[]): HeroId[] {
  const list = heroes === 'mix' ? HERO_IDS : heroes;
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
 * Stage 2d.1 (JCCJ, 2026-11-16): levels make heroes stronger, so the table and enemy damage were
 * retuned to harder bands: 4 bots win 1-2 in 5 (was 1-4), the 8-bot band is 11-14 min (was 10-14).
 * Stage 2e.1 (JCCJ, 2026-11-17): ultimates make 4-bot teams stronger (10 seeds: 6/10 wins, was 4/10),
 * so 4 bots may win up to 3 in 5 (was 2). The wave table is unchanged.
 */
/**
 * JCCJ, 2026-11-19: the waves went × 1.3 and the targets are paused until the next retune.
 * While false, `npm run sim` prints its figures as INFO and never fails, and the run-length
 * regression test is skipped. Set back to true (with new bands) to check again.
 */
export const TARGETS_ACTIVE = false;

export const TARGETS = {
  1: { medianWave: [6, 8], maxWinRate: 0.2 },
  4: { minMedianWave: 9, winRate: [0.2, 0.6] },
  8: { minWinRate: 0.6, medianWinMinutes: [11, 14] },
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
    return {
      pass,
      line: `${facts} (target: median wave 9+, ${t.winRate[0] * 5}-${t.winRate[1] * 5} in 5 win)`,
    };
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
