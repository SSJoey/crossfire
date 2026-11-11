import { describe, expect, it } from 'vitest';
import { spawnInterval } from '@crossfire/shared/rules/scaling';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind } from '@crossfire/shared/types';
import { WaveDirector } from '../../../server/src/sim/waves';

// Slice 1e.3: spawns come faster with more players (JCCJ, NOTES.md 2026-11-11).
const DT = 1 / TUNING.tickHz;

function director(table = [{ rusher: 40 }]) {
  const t = structuredClone(TUNING);
  t.waves.table = table;
  return { t, d: new WaveDirector(t, () => 0.5) };
}

/** Steps `sec` seconds with `alive` enemies; returns how many spawned. */
function run(d: WaveDirector, players: number, sec: number, alive = 0): number {
  let n = 0;
  for (let i = 0; i < Math.round(sec / DT); i++)
    d.step(DT, alive, players, players, (_l: number, _k: EnemyKind) => {
      n++;
      return true;
    });
  return n;
}

describe('wave director spawn rate', () => {
  it.each([1, 4, 8])('%i players: one spawn at the start, then one every interval / factor', (p) => {
    const { t, d } = director();
    d.start(p);
    const n = run(d, p, 2);
    expect(n).toBe(Math.min(d.total, 1 + Math.floor(2 / spawnInterval(p, t.waves) + 1e-6)));
  });

  it('an interval under one tick spawns several per tick, at the exact rate', () => {
    const { t, d } = director([{ rusher: 100 }]);
    t.waves.spawnIntervalSec = 0.15;
    expect(spawnInterval(8, t.waves)).toBeLessThan(DT);
    d.start(8);
    expect(run(d, 8, 1)).toBe(1 + Math.floor(1 / spawnInterval(8, t.waves) + 1e-6));
  });

  it('an interval between one and two ticks is not rounded up to two ticks', () => {
    const { t, d } = director([{ rusher: 100 }]);
    t.waves.spawnIntervalSec = 0.6;
    const gap = spawnInterval(8, t.waves);
    expect(gap).toBeGreaterThan(DT);
    expect(gap).toBeLessThan(2 * DT);
    d.start(8);
    expect(run(d, 8, 3)).toBe(1 + Math.floor(3 / gap + 1e-6));
  });

  it('no burst of banked spawns after the enemy cap', () => {
    const { t, d } = director();
    d.start(8);
    run(d, 8, 0.2);
    const before = d.spawned;
    run(d, 8, 3, t.waves.enemyCap);
    expect(d.spawned).toBe(before);
    // One tick under the cap: at most what one tick's worth of interval allows.
    expect(run(d, 8, DT)).toBeLessThanOrEqual(Math.ceil(DT / spawnInterval(8, t.waves)) + 1);
  });

  it('never spawns past the cap within one tick', () => {
    const { t, d } = director();
    d.start(8);
    let n = 0;
    d.step(DT, t.waves.enemyCap - 1, 8, 8, () => {
      n++;
      return true;
    });
    expect(n).toBe(1);
  });
});
