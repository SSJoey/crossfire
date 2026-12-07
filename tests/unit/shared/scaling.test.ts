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
 * retune, JCCJ 2026-11-16; every wave × 1.3, JCCJ 2026-11-19, undone 2026-11-29; stage 3h's kinds
 * swapped in from wave 2, JCCJ 2026-11-29; stage 3i's revenants from wave 3 and priests from wave
 * 5, JCCJ 2026-11-30): [rusher, brute, ranged, boss, shield, archer, assassin, revenant, priest].
 * Stage M1: the `ranged` column is the whole Mage column; from wave 4 one per player of it is a
 * Mortar Mage (`mortarOf`).
 */
const TABLE: [number, number, number, number, number, number, number, number, number][] = [
  [10, 0, 0, 0, 0, 0, 0, 0, 0],
  [11, 1, 0, 0, 1, 0, 1, 0, 0],
  [10, 0, 4, 0, 0, 1, 1, 1, 0],
  [14, 4, 4, 0, 1, 1, 2, 1, 0],
  [17, 5, 4, 0, 1, 1, 2, 1, 1],
  [18, 5, 4, 0, 2, 2, 3, 2, 1],
  [21, 6, 5, 0, 2, 2, 3, 2, 1],
  [22, 7, 5, 0, 3, 3, 4, 3, 2],
  [28, 10, 8, 0, 4, 4, 5, 3, 2],
  [14, 5, 3, 1, 2, 2, 3, 2, 2],
];
const mortarOf = (wave: number) => (wave >= 4 ? 1 : 0);
const NONE = {
  mortarMage: 0,
  rusher: 0,
  brute: 0,
  ranged: 0,
  boss: 0,
  shield: 0,
  archer: 0,
  assassin: 0,
  revenant: 0,
  priest: 0,
};

describe('the 10-wave table (stage 1e)', () => {
  it('exactly 10 waves; the boss only on wave 10', () => {
    expect(WAVE_COUNT).toBe(10);
    expect(TUNING.waves.table).toHaveLength(10);
    for (let w = 1; w <= 9; w++) expect(waveCounts(w, 1).boss).toBe(0);
    expect(waveCounts(10, 1).boss).toBe(1);
  });

  it.each(TABLE.map((row, i) => [i + 1, row] as const))('wave %i at 1 player', (wave, row) => {
    expect(waveCounts(wave, 1)).toEqual({
      rusher: row[0],
      brute: row[1],
      ranged: row[2] - mortarOf(wave),
      mortarMage: mortarOf(wave),
      boss: row[3],
      shield: row[4],
      archer: row[5],
      assassin: row[6],
      revenant: row[7],
      priest: row[8],
    });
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
        expect(c.ranged).toBe(Math.ceil(+((row[2] - mortarOf(w)) * f).toFixed(6)));
        expect(c.mortarMage).toBe(Math.ceil(+(mortarOf(w) * f).toFixed(6)));
        expect(c.boss).toBe(row[3]);
        expect(c.shield).toBe(Math.ceil(+(row[4] * f).toFixed(6)));
        expect(c.archer).toBe(Math.ceil(+(row[5] * f).toFixed(6)));
        expect(c.assassin).toBe(Math.ceil(+(row[6] * f).toFixed(6)));
        expect(c.revenant).toBe(Math.ceil(+(row[7] * f).toFixed(6)));
        expect(c.priest).toBe(Math.ceil(+(row[8] * f).toFixed(6)));
      }
    }
    // 10 × 4.3 = 43 exactly (not 44 from the float error): wave 9's brutes.
    expect(waveCounts(9, 4).brute).toBe(43);
    expect(waveCounts(5, 4)).toEqual({
      rusher: 74,
      brute: 22,
      ranged: 13,
      mortarMage: 5,
      boss: 0,
      shield: 5,
      archer: 5,
      assassin: 9,
      revenant: 5,
      priest: 5,
    });
    expect(waveCounts(10, 8)).toEqual({
      rusher: 122,
      brute: 44,
      ranged: 18,
      mortarMage: 9,
      boss: 1,
      shield: 18,
      archer: 18,
      assassin: 27,
      revenant: 18,
      priest: 18,
    });
  });

  it('there is no wave 11 (or 0): no enemies', () => {
    expect(waveCounts(11, 4)).toEqual(NONE);
    expect(waveCounts(0, 4)).toEqual(NONE);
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

  it('HP grows 6% of base per level and stops at 150% (JCCJ, 2026-12-08)', () => {
    expect(enemyStats(5).maxHp).toBeCloseTo(m.baseHp * 1.24);
    expect(enemyStats(10).maxHp).toBeCloseTo(m.baseHp * 1.5);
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
    expect(b5.maxHp).toBeCloseTo(195 * Math.min(1 + E.brute.levelHpStep * 4, E.brute.levelHpCap), 9);
    expect(b5.scale).toBeCloseTo(1.25 * Math.min(1 + E.brute.levelScaleStep * 4, E.brute.levelScaleCap), 9);
  });
});

describe('HP growth (JCCJ, 2026-12-08): +6% of base a level, capped at 150% of base', () => {
  const kinds = Object.keys(TUNING.enemies).filter(
    (k) => typeof (TUNING.enemies as Record<string, { levelHpStep?: number }>)[k]?.levelHpStep === 'number',
  ) as (keyof typeof TUNING.enemies)[];

  it('every kind has the step and the cap', () => {
    expect(kinds.length).toBe(10);
    for (const k of kinds) {
      const m = TUNING.enemies[k] as unknown as { levelHpStep: number; levelHpCap: number };
      expect(m.levelHpStep, k).toBe(0.06);
      expect(m.levelHpCap, k).toBe(1.5);
    }
  });

  it('grows 6% a level from the base, and level 1 is the base', () => {
    const m = TUNING.enemies.rusher;
    expect(enemyStats(1, m).maxHp).toBeCloseTo(m.baseHp, 9);
    expect(enemyStats(5, m).maxHp).toBeCloseTo(m.baseHp * 1.24, 9);
    expect(enemyStats(9, m).maxHp).toBeCloseTo(m.baseHp * 1.48, 9);
  });

  it('stops at 150% of base HP (wave 10 and beyond, endless too)', () => {
    const m = TUNING.enemies.rusher;
    expect(enemyStats(10, m).maxHp).toBeCloseTo(m.baseHp * 1.5, 9);
    expect(enemyStats(40, m).maxHp).toBeCloseTo(m.baseHp * 1.5, 9);
  });

  it('the cap only touches HP: damage, speed and size still follow their own steps', () => {
    const m = TUNING.enemies.rusher;
    expect(enemyStats(10, m).damage).toBeCloseTo(m.damage * (1 + m.levelDamageStep * 9), 9);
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
