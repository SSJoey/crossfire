import { describe, expect, it } from 'vitest';
import { TUNING, type WaveRow } from '@crossfire/shared/tuning';
import { ENEMY_FX, ENEMY_KINDS, type EnemyKind } from '@crossfire/shared/types';
import {
  keepsDistance,
  lethalOutcome,
  pickCorpse,
  priestHeal,
  priestHeals,
  type Corpse,
} from '@crossfire/shared/rules/enemies3i';
import { isAnchor, isShooter } from '@crossfire/shared/rules/enemies3h';

/** Stage 3i (NOTES.md 2026-11-30, "Stage 3i planning"): the revenant and the bone priest. */
const R = TUNING.enemies.revenant;
const P = TUNING.enemies.priest;

describe('kinds and numbers', () => {
  it('revenant and priest are appended (indices 7 and 8), the older ones stay put', () => {
    expect(ENEMY_KINDS).toEqual([
      'rusher',
      'brute',
      'ranged',
      'boss',
      'shield',
      'archer',
      'assassin',
      'revenant',
      'priest',
      'mortarMage',
    ]);
  });

  it('the channel fx bit is 128, distinct from the others', () => {
    expect(ENEMY_FX.channel).toBe(128);
    const bits = Object.values(ENEMY_FX);
    expect(new Set(bits).size).toBe(bits.length);
  });

  it('the answered numbers: collapse 4 s, remains 25%, rise 50%; pulse 4 s, 15%, 6 m; raise 8 s, 6 s, 50%', () => {
    expect(R.collapseSec).toBe(4);
    expect(R.remainsFrac).toBe(0.25);
    expect(R.riseFrac).toBe(0.5);
    expect(P.heal).toMatchObject({ everySec: 4, frac: 0.15, radius: 6 });
    expect(P.raise).toMatchObject({ everySec: 8, windowSec: 6, radius: 6, hpFrac: 0.5 });
  });

  it('the default stats', () => {
    expect(R).toMatchObject({ baseHp: 110, damage: 14, speed: 1.6, radius: 0.5, scale: 1.1 });
    expect(P).toMatchObject({
      baseHp: 60,
      damage: 0,
      speed: 1.6,
      radius: 0.45,
      keepDist: 10,
      backOffDist: 7,
    });
  });

  it('XP for kills: 3 each', () => {
    expect(TUNING.xp.kill.revenant).toBe(3);
    expect(TUNING.xp.kill.priest).toBe(3);
  });

  it('the priest keeps its distance like a shooter, but casts nothing and anchors nobody', () => {
    expect(keepsDistance('priest')).toBe(true);
    expect(keepsDistance('ranged')).toBe(true);
    expect(keepsDistance('archer')).toBe(true);
    expect(keepsDistance('revenant')).toBe(false);
    expect(isShooter('priest')).toBe(false);
    expect(isAnchor('priest')).toBe(false);
    expect(isAnchor('revenant')).toBe(false);
  });
});

describe('the wave rows', () => {
  const table = TUNING.waves.table;
  const total = (r: WaveRow) =>
    ENEMY_KINDS.filter((k) => k !== 'boss').reduce(
      (s, k) => s + (r[k as Exclude<EnemyKind, 'boss'>] ?? 0),
      0,
    );

  it('the planned rows (rusher/brute/shield/ranged/archer/assassin/revenant/priest)', () => {
    expect(table[0]).toEqual({ rusher: 10 });
    expect(table[1]).toEqual({ rusher: 11, brute: 1, shield: 1, assassin: 1 });
    expect(table[2]).toEqual({ rusher: 10, ranged: 4, archer: 1, assassin: 1, revenant: 1 });
    expect(table[3]).toEqual({
      rusher: 14,
      brute: 4,
      shield: 1,
      ranged: 3,
      mortarMage: 1,
      archer: 1,
      assassin: 2,
      revenant: 1,
    });
    expect(table[4]).toEqual({
      rusher: 17,
      brute: 5,
      shield: 1,
      ranged: 3,
      mortarMage: 1,
      archer: 1,
      assassin: 2,
      revenant: 1,
      priest: 1,
    });
    expect(table[5]).toEqual({
      rusher: 18,
      brute: 5,
      shield: 2,
      ranged: 3,
      mortarMage: 1,
      archer: 2,
      assassin: 3,
      revenant: 2,
      priest: 1,
    });
    expect(table[6]).toEqual({
      rusher: 21,
      brute: 6,
      shield: 2,
      ranged: 4,
      mortarMage: 1,
      archer: 2,
      assassin: 3,
      revenant: 2,
      priest: 1,
    });
    expect(table[7]).toEqual({
      rusher: 22,
      brute: 7,
      shield: 3,
      ranged: 4,
      mortarMage: 1,
      archer: 3,
      assassin: 4,
      revenant: 3,
      priest: 2,
    });
    expect(table[8]).toEqual({
      rusher: 28,
      brute: 10,
      shield: 4,
      ranged: 7,
      mortarMage: 1,
      archer: 4,
      assassin: 5,
      revenant: 3,
      priest: 2,
    });
    expect(table[9]).toEqual({
      rusher: 14,
      brute: 5,
      shield: 2,
      ranged: 2,
      mortarMage: 1,
      archer: 2,
      assassin: 3,
      revenant: 2,
      priest: 2,
      boss: 1,
    });
  });

  it('every row keeps its 1-player total from stage 3h', () => {
    expect(table.map(total)).toEqual([10, 14, 17, 27, 32, 37, 42, 49, 64, 33]);
  });
});

describe('lethalOutcome', () => {
  it('above 0 HP: nothing', () => {
    expect(lethalOutcome('revenant', 0.5, false, false)).toBe('none');
    expect(lethalOutcome('rusher', 1, false, false)).toBe('none');
  });

  it('a revenant’s first 0 collapses it', () => {
    expect(lethalOutcome('revenant', 0, false, false)).toBe('collapse');
    expect(lethalOutcome('revenant', -50, false, false)).toBe('collapse');
  });

  it('finished while collapsed, or after its rise: final', () => {
    expect(lethalOutcome('revenant', 0, false, true)).toBe('final');
    expect(lethalOutcome('revenant', 0, true, false)).toBe('final');
  });

  it('every other kind dies at once', () => {
    for (const k of ENEMY_KINDS)
      if (k !== 'revenant') expect(lethalOutcome(k, 0, false, false), k).toBe('final');
  });
});

describe('the priest’s heal', () => {
  it('15% of max HP, capped at max', () => {
    expect(priestHeal(50, 200)).toBeCloseTo(80);
    expect(priestHeal(190, 200)).toBe(200);
    expect(priestHeal(200, 200)).toBe(200);
  });

  it('heals every kind but the boss', () => {
    for (const k of ENEMY_KINDS) expect(priestHeals(k), k).toBe(k !== 'boss');
  });
});

describe('pickCorpse', () => {
  const c = (x: number, z: number, diedAt: number, kind: EnemyKind = 'rusher'): Corpse => ({
    x,
    z,
    kind,
    level: 1,
    diedAt,
  });

  it('the youngest corpse within 6 m that died within 6 s', () => {
    const list = [c(1, 0, 3), c(2, 0, 5), c(0, 3, 4)];
    expect(pickCorpse(list, 3, 0, 0, 6)).toBe(1);
  });

  it('none beyond the radius, none older than the window', () => {
    expect(pickCorpse([c(6.1, 0, 5)], 1, 0, 0, 6)).toBe(-1);
    expect(pickCorpse([c(6, 0, 5)], 1, 0, 0, 6)).toBe(0);
    expect(pickCorpse([c(1, 0, 0)], 1, 0, 0, 6.01)).toBe(-1);
    expect(pickCorpse([c(1, 0, 0)], 1, 0, 0, 6)).toBe(0);
  });

  it('never the boss; only the first `count` entries count', () => {
    expect(pickCorpse([c(1, 0, 5, 'boss')], 1, 0, 0, 6)).toBe(-1);
    expect(pickCorpse([c(1, 0, 5), c(1, 0, 5.5)], 1, 0, 0, 6)).toBe(0);
  });
});
