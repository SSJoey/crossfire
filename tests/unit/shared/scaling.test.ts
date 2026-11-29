import { describe, expect, it } from 'vitest';
import {
  enemyStats,
  playerFactor,
  spawnInterval,
  WAVE_COUNT,
  waveCounts,
} from '@crossfire/shared/rules/scaling';
import { TUNING } from '@crossfire/shared/tuning';

describe('wave scaling', () => {
  it('player factor at 1, 4 and 8 players', () => {
    expect(playerFactor(1)).toBe(1);
    // 1e.3: +1.0 per extra player (was 0.5); 2d retune: +1.1.
    expect(playerFactor(4)).toBeCloseTo(4.3, 10);
    expect(playerFactor(8)).toBeCloseTo(8.7, 10);
  });

  it('clamps player count to 1..8', () => {
    expect(playerFactor(0)).toBe(1);
    expect(playerFactor(-3)).toBe(1);
    expect(playerFactor(20)).toBeCloseTo(8.7, 10);
  });
});

/**
 * The 10-wave table at 1 player (tuned in 1e.3, NOTES.md 2026-11-11; waves 4-10 × 1.2 in the 2d
 * retune, JCCJ 2026-11-16; every wave × 1.3, JCCJ 2026-11-19, undone 2026-11-29): [rusher, brute,
 * ranged, boss].
 */
const TABLE: [number, number, number, number][] = [
  [10, 0, 0, 0],
  [12, 2, 0, 0],
  [12, 0, 5, 0],
  [17, 5, 5, 0],
  [20, 6, 6, 0],
  [23, 7, 7, 0],
  [26, 8, 8, 0],
  [29, 10, 10, 0],
  [36, 14, 14, 0],
  [19, 7, 7, 1],
];

describe('the 10-wave table (stage 1e)', () => {
  it('exactly 10 waves; the boss only on wave 10', () => {
    expect(WAVE_COUNT).toBe(10);
    expect(TUNING.waves.table).toHaveLength(10);
    for (let w = 1; w <= 9; w++) expect(waveCounts(w, 1).boss).toBe(0);
    expect(waveCounts(10, 1).boss).toBe(1);
  });

  it.each(TABLE.map((row, i) => [i + 1, row] as const))('wave %i at 1 player', (wave, row) => {
    expect(waveCounts(wave, 1)).toEqual({ rusher: row[0], brute: row[1], ranged: row[2], boss: row[3] });
  });

  it('4 and 8 players scale every type by the player factor (rounded up); the boss stays 1', () => {
    for (const players of [4, 8]) {
      const f = playerFactor(players);
      for (let w = 1; w <= 10; w++) {
        const c = waveCounts(w, players);
        const row = TABLE[w - 1]!;
        // Rounded up, without the float error of a fractional factor (stage 2d).
        expect(c.rusher).toBe(Math.ceil(+(row[0] * f).toFixed(6)));
        expect(c.brute).toBe(Math.ceil(+(row[1] * f).toFixed(6)));
        expect(c.ranged).toBe(Math.ceil(+(row[2] * f).toFixed(6)));
        expect(c.boss).toBe(row[3]);
      }
    }
    // 20 × 4.3 = 86 exactly (not 87 from the float error); 6 × 4.3 = 25.8 → 26.
    expect(waveCounts(5, 4)).toEqual({ rusher: 86, brute: 26, ranged: 26, boss: 0 });
    expect(waveCounts(10, 8)).toEqual({ rusher: 166, brute: 61, ranged: 61, boss: 1 });
  });

  it('there is no wave 11 (or 0): no enemies', () => {
    const none = { rusher: 0, brute: 0, ranged: 0, boss: 0 };
    expect(waveCounts(11, 4)).toEqual(none);
    expect(waveCounts(0, 4)).toEqual(none);
  });
});

describe('enemy level', () => {
  const m = TUNING.enemies.rusher;

  it('level 1 is the base minion', () => {
    const s = enemyStats(1);
    expect(s.maxHp).toBe(m.baseHp);
    expect(s.damage).toBe(m.damage);
    expect(s.speed).toBe(m.speed);
    expect(s.scale).toBe(1);
  });

  it('HP grows 12% of base per level', () => {
    expect(enemyStats(5).maxHp).toBeCloseTo(m.baseHp * 1.48);
    expect(enemyStats(10).maxHp).toBeCloseTo(m.baseHp * 2.08);
  });

  it('damage, speed and size grow but are capped', () => {
    const s10 = enemyStats(10);
    expect(s10.damage).toBeGreaterThan(m.damage);
    expect(s10.speed).toBeGreaterThan(m.speed);
    expect(s10.scale).toBeGreaterThan(1);
    const s100 = enemyStats(100);
    expect(s100.damage).toBeCloseTo(m.damage * m.levelDamageCap);
    expect(s100.speed).toBeCloseTo(m.speed * m.levelSpeedCap);
    expect(s100.scale).toBeCloseTo(m.levelScaleCap);
  });

  it('treats levels below 1 as 1', () => {
    expect(enemyStats(0)).toEqual(enemyStats(1));
  });
});

describe('enemy types (stage 1e)', () => {
  const E = TUNING.enemies;

  it('starting values (NOTES.md 2026-11-11; damage × 1.4 in the 2d retune, 2026-11-16)', () => {
    expect(E.rusher).toMatchObject({
      baseHp: 55, // 42 × 1.3 (JCCJ 2026-11-29)
      damage: 8.4,
      speed: 1.75,
      radius: 0.45,
      scale: 1,
      swingIntervalSec: 1.6,
    });
    expect(E.brute).toMatchObject({
      baseHp: 195, // 150 × 1.3 (JCCJ 2026-11-29)
      damage: 19.6,
      speed: 1.3,
      radius: 0.6,
      scale: 1.25,
      swingIntervalSec: 2.2,
    });
    expect(E.ranged).toMatchObject({ baseHp: 39, damage: 11.2, swingIntervalSec: 2.4, swingWindupSec: 0.5 });
    expect(E.ranged).toMatchObject({
      keepDist: 9,
      backOffDist: 6,
      boltSpeed: 9,
      boltRange: 12,
      boltHitRadius: 0.4,
    });
    expect(E.boss).toMatchObject({
      baseHp: 3500, // 2500 → 3500 in 1e.3
      damage: 35,
      swingIntervalSec: 2.4,
      speed: 1.4,
      scale: 2.4,
      radius: 1.1,
    });
    expect(E.boss.slam).toEqual({ everySec: 8, windupSec: 1.2, radius: 4, damage: 40, knockback: 4 });
    expect(E.boss.summon).toEqual({ atHpFrac: [0.66, 0.33], count: 6 });
    expect(E.telegraphSec).toBe(2);
    expect([E.speedVarMin, E.speedVarMax]).toEqual([0.9, 1.1]);
  });

  it('each type levels like the rusher, from its own base; size includes its base scale', () => {
    const b1 = enemyStats(1, E.brute);
    expect(b1).toEqual({ maxHp: 195, damage: 19.6, speed: 1.3, scale: 1.25 });
    const b5 = enemyStats(5, E.brute);
    expect(b5.maxHp).toBeCloseTo(195 * (1 + E.brute.levelHpStep * 4), 9);
    expect(b5.scale).toBeCloseTo(1.25 * Math.min(1 + E.brute.levelScaleStep * 4, E.brute.levelScaleCap), 9);
  });
});

describe('spawn interval scales with players (JCCJ, NOTES.md 2026-11-11, slice 1e.3)', () => {
  it('is the tuned interval over the player factor', () => {
    const w = TUNING.waves;
    for (const p of [1, 2, 4, 8])
      expect(spawnInterval(p, w)).toBeCloseTo(w.spawnIntervalSec / playerFactor(p, w));
    expect(spawnInterval(1, w)).toBe(w.spawnIntervalSec);
  });

  it('a wave takes about as long to spawn at every team size', () => {
    const w = TUNING.waves;
    const time = (p: number) => waveCounts(5, p, w).rusher * spawnInterval(p, w);
    expect(Math.abs(time(8) - time(1)) / time(1)).toBeLessThan(0.05);
  });

  it('uses the same clamped player count as the factor', () => {
    const w = TUNING.waves;
    expect(spawnInterval(0, w)).toBe(w.spawnIntervalSec);
    expect(spawnInterval(20, w)).toBe(spawnInterval(8, w));
  });
});
