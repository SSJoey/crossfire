/**
 * Stage 7 (NOTES.md 2026-12-12, "Stage 7 planning"): the Holdout director. No breaks, no wave end:
 * a step every minute queues that minute's enemies, spread evenly over it; the cap holds spawns
 * back and the backlog carries into the next minute; the boss only on its minute.
 */
import { describe, expect, it } from 'vitest';
import { holdoutCounts } from '@crossfire/shared/rules/holdout';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind } from '@crossfire/shared/types';
import { HoldoutDirector } from '../../../server/src/sim/holdout';
import { DT } from './sim1d';

interface Spawn {
  t: number;
  level: number;
  kind: EnemyKind;
  index: number;
}

function drive(
  d: HoldoutDirector,
  seconds: number,
  opts: { players?: number; standing?: number; alive?: () => number; start?: number } = {},
) {
  const spawns: Spawn[] = [];
  const steps: { t: number; r: string | null }[] = [];
  const ticks = Math.round(seconds / DT);
  for (let i = 0; i < ticks; i++) {
    const t = (opts.start ?? 0) + i * DT;
    const alive = opts.alive ? opts.alive() : 0;
    const r = d.step(DT, t, alive, opts.players ?? 1, opts.standing ?? 1, (level, kind, index) => {
      spawns.push({ t, level, kind, index });
      return true;
    });
    if (r) steps.push({ t, r });
  }
  return { spawns, steps };
}

function make(players = 1, mode: 'holdout' | 'holdoutEndless' = 'holdout') {
  const prepared: number[] = [];
  const d = new HoldoutDirector(
    TUNING,
    () => 0.5,
    () => prepared.push(d.wave),
  );
  d.start(players, mode);
  return { d, prepared };
}

describe('HoldoutDirector', () => {
  it('starts on minute 1, spawning, and never has a break or ends', () => {
    const { d } = make();
    expect(d.wave).toBe(1);
    expect(d.state).toBe('spawning');
    drive(d, 200);
    expect(d.state).toBe('spawning');
  });

  it("minute 1's 10 rushers spread over the minute: one every 6 s, level 1", () => {
    const { d } = make();
    const { spawns } = drive(d, 59);
    expect(spawns).toHaveLength(10);
    expect(spawns.every((s) => s.kind === 'rusher' && s.level === 1)).toBe(true);
    expect(spawns[1]!.t - spawns[0]!.t).toBeCloseTo(6, 0);
    expect(spawns[9]!.t).toBeGreaterThan(50);
  });

  it('steps once a minute, returning "minute", at the next level and calling onPrepare each time', () => {
    const { d, prepared } = make();
    const { steps, spawns } = drive(d, 185);
    expect(steps.map((s) => Math.round(s.t))).toEqual([60, 120, 180]);
    expect(d.wave).toBe(4);
    expect(prepared).toEqual([1, 2, 3, 4]);
    expect(Math.max(...spawns.map((s) => s.level))).toBe(4);
    expect(new Set(spawns.filter((s) => s.level === 2).map((s) => s.kind)).size).toBeGreaterThan(1);
  });

  it('spawn indexes keep counting across minutes (the flank side is index mod k)', () => {
    const { d } = make();
    const { spawns } = drive(d, 130);
    expect(spawns.map((s) => s.index)).toEqual(spawns.map((_, i) => i));
  });

  it('the cap holds spawns back and the backlog carries into the next minute', () => {
    const { d } = make(8);
    // Always full: nothing spawns for two minutes.
    const full = drive(d, 125, { players: 8, alive: () => TUNING.waves.enemyCap });
    expect(full.spawns).toHaveLength(0);
    expect(d.wave).toBe(3);
    // Room again: the backlog of minutes 1 to 3 spawns, oldest first, all at the current level.
    const want =
      Object.values(holdoutCounts(1, 8, 'holdout')).reduce((a, b) => a + b, 0) +
      Object.values(holdoutCounts(2, 8, 'holdout')).reduce((a, b) => a + b, 0) +
      Object.values(holdoutCounts(3, 8, 'holdout')).reduce((a, b) => a + b, 0);
    const room = drive(d, 50, { players: 8, start: 125 });
    expect(room.spawns.length).toBeGreaterThan(0);
    expect(room.spawns.every((s) => s.level === 3)).toBe(true);
    expect(room.spawns.length).toBeLessThanOrEqual(want);
  });

  it('no banked burst after a blocked stretch: spawns resume at the minute’s rhythm', () => {
    const { d } = make(1);
    const spawns: number[] = [];
    for (let i = 0; i < Math.round(30 / DT); i++) {
      d.step(DT, i * DT, TUNING.waves.enemyCap, 1, 1, () => {
        spawns.push(i * DT);
        return true;
      });
    }
    expect(spawns).toHaveLength(0);
    for (let i = Math.round(30 / DT); i < Math.round(45 / DT); i++) {
      d.step(DT, i * DT, 0, 1, 1, () => {
        spawns.push(i * DT);
        return true;
      });
    }
    // At 6 s a spawn, 15 s allow about 3 (not the 5 backlogged at once).
    expect(spawns.length).toBeGreaterThanOrEqual(2);
    expect(spawns.length).toBeLessThanOrEqual(4);
  });

  it('the boss comes first on minute 12 only (timed), one boss', () => {
    const { d } = make(1, 'holdout');
    const { spawns } = drive(d, 60 * 14);
    const bosses = spawns.filter((s) => s.kind === 'boss');
    expect(bosses).toHaveLength(1);
    expect(bosses[0]!.level).toBe(12);
    expect(bosses[0]!.t).toBeGreaterThanOrEqual(11 * 60 - 1);
    expect(bosses[0]!.t).toBeLessThan(11 * 60 + 8);
  });

  it('the timed run stops at minute 15 (the winning tick starts no minute 16); Endless goes on', () => {
    const timed = make(1, 'holdout');
    drive(timed.d, 905);
    expect(timed.d.wave).toBe(15);
    const endless = make(1, 'holdoutEndless');
    drive(endless.d, 905);
    expect(endless.d.wave).toBe(16);
  });

  it('Endless: a boss on 12 and 22', () => {
    const { d } = make(1, 'holdoutEndless');
    const { spawns } = drive(d, 60 * 23);
    expect(spawns.filter((s) => s.kind === 'boss').map((s) => s.level)).toEqual([12, 22]);
  });

  it('spawns nothing and does not step while nobody is standing', () => {
    const { d } = make();
    const { spawns, steps } = drive(d, 130, { standing: 0 });
    expect(spawns).toHaveLength(0);
    expect(steps).toHaveLength(0);
  });

  it('a pool-full refusal leaves the enemy queued', () => {
    const { d } = make();
    let refuse = true;
    let n = 0;
    for (let i = 0; i < Math.round(20 / DT); i++) {
      d.step(DT, i * DT, 0, 1, 1, () => {
        if (refuse) return false;
        n++;
        return true;
      });
      if (i === Math.round(10 / DT)) refuse = false;
    }
    expect(n).toBeGreaterThan(0);
  });
});
