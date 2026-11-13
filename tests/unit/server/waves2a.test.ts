/**
 * Stage 2a.1: the wave break is 2 s (JCCJ, NOTES.md 2026-11-13), and the next wave's spawn
 * telegraphs already show during it, so its first enemies rise as the break ends.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind } from '@crossfire/shared/types';
import { WaveDirector } from '../../../server/src/sim/waves';
import { DT, Sim, quietTuning } from './sim1d';

function director(table: Record<string, number>[], breakSec = 2, telegraphSec = 2) {
  const t = structuredClone(TUNING);
  t.waves.table = table;
  t.waves.breakSec = breakSec;
  t.enemies.telegraphSec = telegraphSec;
  return { t, d: new WaveDirector(t, () => 0.5) };
}

interface Spawn {
  tick: number;
  level: number;
  kind: EnemyKind;
}

/**
 * Steps the director tick by tick. `alive` is a live count: every spawn adds one, and wave 1's
 * enemies (level 1) are "killed" once all of them have spawned, so wave 1 clears.
 */
function drive(d: WaveDirector, ticks: number, standing = 1) {
  const spawns: Spawn[] = [];
  const log: { tick: number; wave: number; state: string; r: string | null }[] = [];
  let alive = 0;
  for (let i = 0; i < ticks; i++) {
    if (d.wave === 1 && d.state === 'spawning' && d.spawned === d.total) {
      alive -= spawns.filter((s) => s.level === 1).length;
      alive = Math.max(0, alive);
    }
    const r = d.step(DT, alive, 1, standing, (level, kind) => {
      spawns.push({ tick: i, level, kind });
      alive++;
      return true;
    });
    log.push({ tick: i, wave: d.wave, state: d.state, r });
  }
  return { spawns, log };
}

describe('the wave break (stage 2a.1)', () => {
  it('is 2 s by default', () => {
    expect(TUNING.waves.breakSec).toBe(2);
  });

  it('lasts breakSec, with state `break` and the old wave number throughout', () => {
    const { d } = director([{ rusher: 1 }, { rusher: 3 }]);
    d.start(1);
    const { log } = drive(d, 200);
    const cleared = log.find((l) => l.r === 'cleared')!;
    const started = log.find((l) => l.r === 'started')!;
    expect(cleared).toBeDefined();
    expect(started.wave).toBe(2);
    expect((started.tick - cleared.tick) * DT).toBeCloseTo(2, 6);
    for (const l of log.filter((x) => x.tick >= cleared.tick && x.tick < started.tick)) {
      expect(l.state).toBe('break');
      expect(l.wave).toBe(1);
    }
  });

  it("spawns the next wave's first enemies during the break, at the next wave's level", () => {
    const { d } = director([{ rusher: 1 }, { rusher: 3 }]);
    d.start(1);
    const { spawns, log } = drive(d, 200);
    const cleared = log.find((l) => l.r === 'cleared')!.tick;
    const started = log.find((l) => l.r === 'started')!.tick;
    const early = spawns.filter((s) => s.tick >= cleared && s.tick < started);
    expect(early.length).toBeGreaterThan(0);
    expect(early.every((s) => s.level === 2)).toBe(true);
    // Telegraph = break = 2 s: the first one is marked at once.
    expect(early[0]!.tick - cleared).toBeLessThanOrEqual(1);
    // No enemy of wave 2 is spawned twice: the queue carries on after the break.
    expect(spawns.filter((s) => s.level === 2)).toHaveLength(3);
  });

  it('with a break longer than the telegraph, the first mark comes telegraphSec before its end', () => {
    const { d } = director([{ rusher: 1 }, { rusher: 3 }], 10, 2);
    d.start(1);
    const { spawns, log } = drive(d, 600);
    const cleared = log.find((l) => l.r === 'cleared')!.tick;
    const first = spawns.find((s) => s.level === 2)!.tick;
    expect((first - cleared) * DT).toBeCloseTo(8, 1);
  });

  it('no early spawns after the last wave', () => {
    const { d } = director([{ rusher: 1 }]);
    d.start(1);
    const { spawns } = drive(d, 200);
    expect(spawns).toHaveLength(1);
    expect(d.state).toBe('done');
  });

  it('no early spawns with nobody standing', () => {
    const { d } = director([{ rusher: 1 }, { rusher: 3 }]);
    d.start(1);
    // One tick to spawn wave 1's enemy while a hero stands, then nobody is.
    const first = drive(d, 1, 1);
    expect(first.spawns).toHaveLength(1);
    const { spawns } = drive(d, 200, 0);
    expect(spawns).toHaveLength(0);
  });

  it('a zero telegraph means no early spawns', () => {
    const { d } = director([{ rusher: 1 }, { rusher: 3 }], 2, 0);
    d.start(1);
    const { spawns, log } = drive(d, 200);
    const started = log.find((l) => l.r === 'started')!.tick;
    expect(spawns.filter((s) => s.level === 2).every((s) => s.tick >= started)).toBe(true);
  });
});

describe('the break in the World (stage 2a.1)', () => {
  it("the next wave's enemies are telegraph marks during the break and rise as it ends", () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 1 }, { rusher: 2 }];
    const s = new Sim([['a', 'ember']], t);
    // Wave 1: wait for its rusher, then kill it.
    let guard = 0;
    while (s.w.enemies.count === 0 && guard++ < 200) s.tick();
    for (let i = 0; i < 200 && s.w.waveState !== 'break'; i++) {
      for (let j = 0; j < s.w.enemies.count; j++) s.w.enemies.items[j]!.hp = 0;
      s.tick();
    }
    expect(s.w.waveState).toBe('break');
    expect(s.w.wave).toBe(1);
    s.tick();
    const marks = () =>
      Array.from({ length: s.w.enemies.count }, (_, i) => s.w.enemies.items[i]!).filter(
        (e) => e.hp > 0 && e.level === 2,
      );
    expect(marks().length).toBeGreaterThan(0);
    expect(marks().every((e) => e.state === 'telegraph')).toBe(true);
    // Through the break: still marks. Within a tick of its end: the first one rises.
    let ticks = 1;
    while (s.w.waveState === 'break' && ticks++ < 200) {
      expect(marks()[0]!.state).toBe('telegraph');
      s.tick();
    }
    expect(s.w.wave).toBe(2);
    expect(ticks * DT).toBeCloseTo(TUNING.waves.breakSec, 1);
    s.tick();
    expect(marks()[0]!.state).not.toBe('telegraph');
  });
});
