import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '@crossfire/shared/heroes';
import { playerFactor } from '@crossfire/shared/rules/scaling';
import { TUNING } from '@crossfire/shared/tuning';
import { simulateRun } from '../../../tools/sim/runner';
import {
  endlessPace,
  judge,
  level3Pace,
  levelPace,
  teamFor,
  ultHeroPace,
  ultPace,
  type RunStats,
} from '../../../tools/sim/summary';

// Stage 1e.3: the headless run tool (npm run sim).

function run(p: Partial<RunStats>): RunStats {
  return {
    seed: 1,
    players: 1,
    heroes: ['ember'],
    result: 'wiped',
    wave: 7,
    minutes: 8,
    downs: 1,
    deaths: 1,
    revives: 0,
    kills: 100,
    combos: 0,
    casts: { q: 0, e: 0, u: 0 },
    slamDrainDowns: 0,
    waveSec: [],
    levelWaves: {},
    catchUps: 0,
    level3Min: [],
    ultsByHero: {},
    bosses: 0,
    ...p,
  };
}

describe('levelPace (stage 2d)', () => {
  it('the median wave per level over every hero, with how many got there, and the catch-ups', () => {
    const runs = [
      run({ players: 2, levelWaves: { 2: [3, 4], 3: [7] }, catchUps: 1 }),
      run({ players: 2, levelWaves: { 2: [4, 4] }, catchUps: 2 }),
    ];
    expect(levelPace(runs)).toBe('L2 wave 4 (4/4), L3 wave 7 (1/4), catch-up level-ups 3');
    expect(levelPace([run({})])).toBe('L2 wave - (0/1), L3 wave - (0/1), catch-up level-ups 0');
  });
});

describe('ultPace (stage 2e)', () => {
  it('ultimates per run (median) and the total', () => {
    const runs = [run({ casts: { q: 0, e: 0, u: 2 } }), run({ casts: { q: 0, e: 0, u: 5 } }), run({})];
    expect(ultPace(runs)).toBe('ultimates per run 2 (7 in all)');
  });
});

describe('the ultimate ladder report (stage H4a)', () => {
  it('gives each hero its mean ultimates per run it played in', () => {
    const runs = [
      run({ heroes: ['ember', 'surge'], ultsByHero: { ember: 3, surge: 1 } }),
      run({ heroes: ['ember'], ultsByHero: { ember: 2 } }),
    ];
    expect(ultHeroPace(runs)).toBe('ultimates per hero per run: ember 2.5, surge 1.0');
  });

  it('counts a hero that never cast as 0', () => {
    expect(ultHeroPace([run({ heroes: ['gale'] })])).toBe('ultimates per hero per run: gale 0.0');
  });

  it('gives the median minute level 3 was reached', () => {
    const runs = [run({ level3Min: [4, 5] }), run({ level3Min: [6] })];
    expect(level3Pace(runs)).toBe('level 3 at minute 5.0 (3 heroes)');
    expect(level3Pace([run({})])).toBe('level 3 at minute - (0 heroes)');
  });
});

describe('teamFor', () => {
  it('mix: all eight heroes in turn, starting one further each seed (stage 2c.2)', () => {
    expect(teamFor(8, 0, 'mix')).toEqual([...HERO_IDS]);
    expect(teamFor(1, 0, 'mix')).toEqual(['ember']);
    expect(teamFor(1, 1, 'mix')).toEqual(['bastion']);
    expect(teamFor(1, 4, 'mix')).toEqual(['brand']);
    expect(teamFor(1, 9, 'mix')).toEqual(['bastion']);
    expect(teamFor(4, 2, 'mix')).toEqual(['tide', 'gale', 'brand', 'quarry']);
    expect(teamFor(8, 6, 'mix')).toEqual([
      'surge',
      'zephyr',
      'ember',
      'bastion',
      'tide',
      'gale',
      'brand',
      'quarry',
    ]);
  });

  it('a given list is cycled over the team', () => {
    expect(teamFor(3, 4, ['gale', 'tide'])).toEqual(['gale', 'tide', 'gale']);
  });
});

describe('judge: the run-length targets (NOTES.md 2026-11-11, slice 1e.3)', () => {
  it('1 player: most runs wipe at waves 6 to 8, at most 1 in 5 wins', () => {
    const ok = [6, 7, 7, 8, 9].map((wave) => run({ wave }));
    expect(judge(1, ok).pass).toBe(true);
    expect(
      judge(
        1,
        [5, 5, 5, 7, 8].map((wave) => run({ wave })),
      ).pass,
    ).toBe(false);
    const wins = [7, 7, 10, 10, 10].map((wave) => run({ wave, result: wave === 10 ? 'won' : 'wiped' }));
    expect(judge(1, wins).pass).toBe(false);
  });

  it('4 players: the median run reaches wave 9, and 1 to 3 in 5 win (2d retune; 2e widened it for ultimates)', () => {
    const r = (wave: number, won = false) => run({ players: 4, wave, result: won ? 'won' : 'wiped' });
    expect(judge(4, [r(8), r(9), r(9), r(10, true), r(10, true)]).pass).toBe(true);
    expect(judge(4, [r(9), r(9), r(9), r(10, true), r(10)]).pass).toBe(true);
    expect(judge(4, [r(9), r(9), r(9), r(10), r(10)]).pass).toBe(false);
    expect(judge(4, [r(10, true), r(10, true), r(10, true), r(9), r(9)]).pass).toBe(true);
    expect(judge(4, [r(10, true), r(10, true), r(10, true), r(10, true), r(9)]).pass).toBe(false);
    expect(judge(4, [r(10, true), r(10, true), r(10, true), r(10, true), r(10, true)]).pass).toBe(false);
    expect(judge(4, [r(7), r(8), r(8), r(10, true), r(10, true)]).pass).toBe(false);
  });

  it('8 players: at least 3 in 5 win, and the median win lasts 11 to 14 min (2d retune)', () => {
    const r = (minutes: number, won = true) =>
      run({ players: 8, wave: 10, minutes, result: won ? 'won' : 'wiped' });
    expect(judge(8, [r(11), r(12), r(13), r(7, false), r(12)]).pass).toBe(true);
    expect(judge(8, [r(10.5), r(10.5), r(10.8), r(10.9), r(12)]).pass).toBe(false);
    expect(judge(8, [r(15), r(16), r(15), r(15), r(14)]).pass).toBe(false);
    expect(judge(8, [r(8), r(9), r(9), r(8), r(9)]).pass).toBe(false);
    expect(judge(8, [r(12), r(12), r(9, false), r(9, false), r(9, false)]).pass).toBe(false);
  });

  it('other sizes have no target', () => {
    expect(judge(3, [run({})]).pass).toBeNull();
  });
});

describe('simulateRun', () => {
  const small = () => {
    const t = structuredClone(TUNING);
    t.waves.table = [{ rusher: 3 }, { rusher: 4 }];
    return t;
  };

  it('plays a short table to its end with bots, and the same seed gives the same run', () => {
    const a = simulateRun({ players: 2, seed: 7, heroes: ['ember', 'gale'], tuning: small(), maxMinutes: 5 });
    expect(a.result).toBe('cleared');
    expect(a.wave).toBe(2);
    // 2 players: each wave × the player factor, rounded up.
    const f = playerFactor(2, TUNING.waves);
    expect(a.kills).toBe(Math.ceil(3 * f) + Math.ceil(4 * f));
    expect(a.waveSec).toHaveLength(2);
    const b = simulateRun({ players: 2, seed: 7, heroes: ['ember', 'gale'], tuning: small(), maxMinutes: 5 });
    expect(b).toEqual(a);
  });

  it('bots use their kits', () => {
    const t = small();
    t.waves.table = [{ rusher: 20 }, { rusher: 20 }];
    const r = simulateRun({
      players: 4,
      seed: 3,
      heroes: ['ember', 'bastion', 'tide', 'gale'],
      tuning: t,
      maxMinutes: 5,
    });
    expect(r.casts.q).toBeGreaterThan(0);
    expect(r.casts.e).toBeGreaterThan(0);
  });

  it('bots cast ultimates once they can (stage 2e)', () => {
    const t = small();
    t.waves.table = [{ rusher: 30 }, { rusher: 30 }];
    t.ultimates.unlockLevel = 1;
    const r = simulateRun({
      players: 4,
      seed: 3,
      heroes: ['ember', 'quarry', 'gale', 'surge'],
      tuning: t,
      maxMinutes: 5,
    });
    expect(r.casts.u).toBeGreaterThan(0);
  });

  it('stops at the time limit', () => {
    const t = small();
    t.waves.table = [{ rusher: 3 }];
    t.enemies.rusher.baseHp = 1e9;
    t.enemies.rusher.damage = 0;
    t.ring.drainPerSec = 0;
    const r = simulateRun({ players: 1, seed: 1, heroes: ['ember'], tuning: t, maxMinutes: 0.5 });
    expect(r.result).toBe('timeout');
    expect(r.minutes).toBeCloseTo(0.5, 1);
  });

  it('endless: plays past the table and stops at the wave limit (stage 2g)', () => {
    const t = small();
    t.waves.table = [{ rusher: 1 }, { rusher: 1, boss: 1 }];
    t.waves.endless = {
      bossEvery: 2,
      baseWave: 1,
      bossWave: 2,
      growthPerWave: 0,
      bossHpMulPerBoss: 1,
      mortarFrac: 0.25,
    };
    t.enemies.boss.baseHp = 1;
    t.enemies.boss.summon.atHpFrac = [];
    t.enemies.rusher.baseHp = 1;
    t.enemies.rusher.damage = 0;
    t.enemies.boss.damage = 0;
    t.enemies.boss.slam.damage = 0;
    t.ring.drainPerSec = 0;
    const r = simulateRun({
      players: 1,
      seed: 1,
      heroes: ['ember'],
      tuning: t,
      maxMinutes: 10,
      mode: 'endless',
      maxWave: 4,
    });
    expect(r.result).toBe('capped');
    expect(r.wave).toBe(5);
    expect(r.bosses).toBe(2);
  });
});

describe('endlessPace (stage 2g)', () => {
  it('the median wave reached, the median length, bosses killed and runs that hit the limit', () => {
    const runs = [
      run({ wave: 12, minutes: 20, bosses: 1 }),
      run({ wave: 15, minutes: 26, bosses: 1 }),
      run({ wave: 41, minutes: 70, bosses: 4, result: 'capped' }),
    ];
    expect(endlessPace(runs)).toBe(
      'endless: median wave reached 15, median 26.0 min, bosses killed 6, runs at the wave limit 1/3',
    );
  });
});

describe('holdoutPace (stage 7)', () => {
  it('counts wins, falls and wipes and reports the medians', async () => {
    const { holdoutPace } = await import('../../../tools/sim/summary');
    const line = holdoutPace([
      run({ result: 'won', wave: 15, minutes: 15, kills: 100, peakEnemies: 120 }),
      run({ result: 'fell', wave: 9, minutes: 9, kills: 60, peakEnemies: 100 }),
      run({ result: 'wiped', wave: 11, minutes: 11, kills: 80, peakEnemies: 110 }),
    ]);
    expect(line).toContain('wins 1/3');
    expect(line).toContain('citadel fell 1');
    expect(line).toContain('wiped 1');
    expect(line).toContain('median minute reached 11.0');
    expect(line).toContain('median peak crowd 110.0');
  });
});
