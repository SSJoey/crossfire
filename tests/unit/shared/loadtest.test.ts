import { ENEMY_KINDS } from '@crossfire/shared/types';
import { describe, expect, it } from 'vitest';
import { loadTuning } from '@crossfire/shared/rules/loadtest';
import { waveCounts } from '@crossfire/shared/rules/scaling';
import { TUNING } from '@crossfire/shared/tuning';

describe('load-test tuning', () => {
  it('heroes take no damage: every enemy type, the slam and the ring drain are 0', () => {
    const t = loadTuning(TUNING, 120);
    for (const k of ENEMY_KINDS) expect(t.enemies[k].damage).toBe(0);
    // Stage 3h: the assassin's dash too.
    expect(t.enemies.assassin.dash.damage).toBe(0);
    expect(t.enemies.boss.slam.damage).toBe(0);
    expect(t.ring.drainPerSec).toBe(0);
  });

  it('keeps the field full: one spawn per tick and a wave far larger than the cap', () => {
    const t = loadTuning(TUNING, 120);
    expect(t.waves.spawnIntervalSec).toBeCloseTo(1 / TUNING.tickHz);
    // One endless wave of the real mix (stage 1e: rushers, brutes and ranged 3:1:1), no boss.
    const c = waveCounts(1, 1, t.waves);
    expect(c.rusher + c.brute + c.ranged).toBeGreaterThan(100 * TUNING.waves.enemyCap);
    expect(c.rusher).toBe(3 * c.brute);
    expect(c.brute).toBe(c.ranged);
    expect(c.boss).toBe(0);
  });

  it('the cap is clamped to 1..the game cap and rounded down', () => {
    expect(loadTuning(TUNING, 80).waves.enemyCap).toBe(80);
    expect(loadTuning(TUNING, 80.9).waves.enemyCap).toBe(80);
    expect(loadTuning(TUNING, 500).waves.enemyCap).toBe(TUNING.waves.enemyCap);
    expect(loadTuning(TUNING, 0).waves.enemyCap).toBe(1);
    expect(loadTuning(TUNING, -5).waves.enemyCap).toBe(1);
  });

  it('anything that is not a finite number gives the game cap', () => {
    for (const v of [undefined, null, 'abc', NaN, Infinity, {}, '80'])
      expect(loadTuning(TUNING, v).waves.enemyCap).toBe(TUNING.waves.enemyCap);
  });

  it('leaves the real tuning untouched', () => {
    const before = JSON.stringify(TUNING);
    loadTuning(TUNING, 50);
    expect(JSON.stringify(TUNING)).toBe(before);
  });
});

describe('stage 3h: the load mix has every kind but the boss', () => {
  it('rushers 3 : 1 of each other kind (stage 3i: the revenant and the priest too)', () => {
    const row = loadTuning(TUNING, 120).waves.table[0]!;
    const n = TUNING.loadTest.waveBase / 10;
    expect(row).toEqual({
      rusher: 3 * n,
      brute: n,
      ranged: n,
      shield: n,
      archer: n,
      assassin: n,
      revenant: n,
      priest: n,
      mortarMage: n,
    });
  });
});

describe('load-test tuning in Holdout (stage 7)', () => {
  it('every minute queues about 6000 enemies, so the stream keeps the field at the cap', async () => {
    const { holdoutCounts, holdoutGap } = await import('@crossfire/shared/rules/holdout');
    const t = loadTuning(TUNING, 120);
    for (let m = 1; m <= 15; m++) {
      const c = holdoutCounts(m, 8, 'holdout', t);
      const total = Object.values(c).reduce((a, b) => a + b, 0);
      expect(total, `minute ${m}`).toBeGreaterThan(5000);
      expect(holdoutGap(total, t), `minute ${m}`).toBeLessThan(0.05);
    }
  });
});
