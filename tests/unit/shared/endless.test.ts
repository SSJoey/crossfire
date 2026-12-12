/**
 * Stage 2g.1: endless mode's wave rows (JCCJ, NOTES.md 2026-11-18). Past the table, a normal
 * wave is the wave-9 row and a boss wave (every 10th) the wave-10 row, both × (1 + 0.08 per wave
 * past that row), then × the player factor. One boss per boss wave, its HP × 1.25 per earlier boss.
 */
import { describe, expect, it } from 'vitest';
import { bossHpMul, isBossWave, playerFactor, waveCounts } from '@crossfire/shared/rules/scaling';
import { sanitizeMode } from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';
import { GAME_MODES } from '@crossfire/shared/types';

const W = TUNING.waves;
const ROW9 = W.table[8]!;
const ROW10 = W.table[9]!;
const up = (v: number) => Math.ceil(Math.round(v * 1e6) / 1e6);

describe('the endless tuning', () => {
  it('has the approved starting values', () => {
    expect(W.endless).toEqual({
      bossEvery: 10,
      baseWave: 9,
      bossWave: 10,
      growthPerWave: 0.08,
      bossHpMulPerBoss: 1.25,
      mortarFrac: 0.25,
    });
    // Stage 7 added the two Holdout modes after these.
    expect(GAME_MODES).toEqual(['waves', 'endless', 'holdout', 'holdoutEndless']);
  });
});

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

describe('waveCounts in endless', () => {
  it('waves 1–10 are the same in both modes', () => {
    for (let wave = 1; wave <= W.table.length; wave++)
      for (const p of [1, 4, 8]) expect(waveCounts(wave, p, W, 'endless')).toEqual(waveCounts(wave, p, W));
  });

  it('the 10-wave mode still has nothing past the table', () => {
    expect(waveCounts(11, 1, W)).toEqual(NONE);
    expect(waveCounts(11, 1, W, 'waves')).toEqual(NONE);
  });

  it('a normal wave past 10 is the wave-9 row grown 8% per wave past 9', () => {
    for (const [wave, p] of [
      [11, 1],
      [11, 8],
      [19, 1],
      [19, 4],
      [37, 8],
    ] as const) {
      const g = 1 + 0.08 * (wave - 9);
      const f = playerFactor(p, W);
      expect(waveCounts(wave, p, W, 'endless'), `wave ${wave}, ${p}p`).toEqual({
        rusher: up(ROW9.rusher! * g * f),
        brute: up(ROW9.brute! * g * f),
        // Stage M1: a quarter of the Mage column (Mages + Mortar Mages) are Mortar Mages.
        ranged: up((ROW9.ranged! + ROW9.mortarMage!) * 0.75 * g * f),
        mortarMage: up((ROW9.ranged! + ROW9.mortarMage!) * 0.25 * g * f),
        shield: up(ROW9.shield! * g * f),
        archer: up(ROW9.archer! * g * f),
        assassin: up(ROW9.assassin! * g * f),
        revenant: up(ROW9.revenant! * g * f),
        priest: up(ROW9.priest! * g * f),
        boss: 0,
      });
    }
  });

  it('pinned: wave 11 at 1 player', () => {
    // Row 9 × 1.16 (stage 3i's row, JCCJ 2026-11-30): 28 → 32.48, 10 → 11.6, 8 → 9.28, 4 → 4.64,
    // 5 → 5.8, 3 → 3.48, 2 → 2.32. Stage M1: the 8 Mages are 6 Mages (6.96 → 7) and 2 Mortar Mages (2.32 → 3).
    expect(waveCounts(11, 1, W, 'endless')).toEqual({
      rusher: 33,
      brute: 12,
      ranged: 7,
      mortarMage: 3,
      boss: 0,
      shield: 5,
      archer: 5,
      assassin: 6,
      revenant: 4,
      priest: 3,
    });
  });

  it('a boss wave is the wave-10 row grown 8% per wave past 10, with exactly one boss', () => {
    for (const [wave, p] of [
      [20, 1],
      [20, 8],
      [30, 4],
    ] as const) {
      const g = 1 + 0.08 * (wave - 10);
      const f = playerFactor(p, W);
      expect(waveCounts(wave, p, W, 'endless'), `wave ${wave}, ${p}p`).toEqual({
        rusher: up(ROW10.rusher! * g * f),
        brute: up(ROW10.brute! * g * f),
        ranged: up((ROW10.ranged! + ROW10.mortarMage!) * 0.75 * g * f),
        mortarMage: up((ROW10.ranged! + ROW10.mortarMage!) * 0.25 * g * f),
        shield: up(ROW10.shield! * g * f),
        archer: up(ROW10.archer! * g * f),
        assassin: up(ROW10.assassin! * g * f),
        revenant: up(ROW10.revenant! * g * f),
        priest: up(ROW10.priest! * g * f),
        boss: 1,
      });
    }
  });

  it('junk waves give nothing', () => {
    for (const wave of [0, -1, 1.5, NaN, Infinity]) expect(waveCounts(wave, 1, W, 'endless')).toEqual(NONE);
  });
});

describe('isBossWave', () => {
  it('the 10-wave mode: only the table rows with a boss', () => {
    expect(isBossWave(10, 'waves', W)).toBe(true);
    for (const w of [1, 9, 11, 20]) expect(isBossWave(w, 'waves', W)).toBe(false);
  });

  it('endless: every 10th wave', () => {
    for (const w of [10, 20, 30, 100]) expect(isBossWave(w, 'endless', W)).toBe(true);
    for (const w of [1, 9, 11, 19, 21, 0, -10, 1.5]) expect(isBossWave(w, 'endless', W)).toBe(false);
  });
});

describe('bossHpMul', () => {
  it('×1 at wave 10, then ×1.25 per earlier boss', () => {
    expect(bossHpMul(10, W)).toBe(1);
    expect(bossHpMul(20, W)).toBeCloseTo(1.25, 10);
    expect(bossHpMul(30, W)).toBeCloseTo(1.5625, 10);
  });

  it('never below 1 (test tables with an early boss, junk)', () => {
    for (const w of [1, 5, 0, -3, NaN]) expect(bossHpMul(w, W)).toBe(1);
  });
});

describe('sanitizeMode', () => {
  it('takes exactly { mode } with a known mode', () => {
    // Stage 3a: the result also carries the optional citadel flag (undefined: not sent).
    expect(sanitizeMode({ mode: 'waves' })).toEqual({ mode: 'waves', citadel: undefined });
    expect(sanitizeMode({ mode: 'endless' })).toEqual({ mode: 'endless', citadel: undefined });
  });

  it('refuses everything else', () => {
    for (const junk of [
      undefined,
      null,
      'endless',
      [],
      ['endless'],
      {},
      { mode: 'citadel' },
      { mode: 'Endless' },
      { mode: 1 },
      { mode: 'endless', extra: 1 },
      { mode: '__proto__' },
      { mode: 'toString' },
      Object.create({ mode: 'endless' }) as object,
    ])
      expect(sanitizeMode(junk), JSON.stringify(junk)).toBeNull();
  });
});
