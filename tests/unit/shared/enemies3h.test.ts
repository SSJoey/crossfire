import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_KINDS, ENEMY_FX } from '@crossfire/shared/types';
import { waveCounts } from '@crossfire/shared/rules/scaling';
import { huntTarget, type HuntHero } from '@crossfire/shared/rules/behaviour';
import {
  assassinPick,
  isAnchor,
  isShooter,
  shieldBlocks,
  turnToward,
} from '@crossfire/shared/rules/enemies3h';

/** Stage 3h (NOTES.md 2026-11-29, "Stage 3h planning"): shieldbearer, archer, assassin. */
const RAD = Math.PI / 180;
const E = TUNING.enemies;

describe('the new kinds', () => {
  it('are appended, so the synced indices of the old ones stay put', () => {
    // Stage 3i appends the revenant and the priest after them.
    expect(ENEMY_KINDS.slice(0, 7)).toEqual([
      'rusher',
      'brute',
      'ranged',
      'boss',
      'shield',
      'archer',
      'assassin',
    ]);
  });

  it('starting values (tuning)', () => {
    expect(E.shield).toMatchObject({
      baseHp: 160,
      damage: 14,
      speed: 1.45,
      radius: 0.55,
      swingIntervalSec: 1.8,
      swingWindupSec: 0.5,
      scale: 1.15,
      arcDeg: 60,
      blockFxSec: 0.2,
      turnDegPerSec: 45,
    });
    expect(E.archer).toMatchObject({
      baseHp: 36,
      damage: 14,
      speed: 1.75,
      radius: 0.45,
      swingWindupSec: 0.8,
      swingIntervalSec: 3.2,
      attackReach: 15,
      keepDist: 12,
      backOffDist: 8,
      boltSpeed: 26,
      boltRange: 16,
      boltHitRadius: 0.25,
    });
    expect(E.assassin).toMatchObject({
      baseHp: 70,
      damage: 10,
      speed: 2.6,
      radius: 0.45,
      lowHpFrac: 0.4,
      repickSec: 3,
    });
    expect(E.assassin.dash).toEqual({ range: 7, tellSec: 0.4, speed: 18, cooldownSec: 5, damage: 22 });
  });

  it('a blocked bit for the shield spark', () => {
    expect(ENEMY_FX.blocked).toBe(64);
  });
});

describe('shieldBlocks: projectiles from the front arc', () => {
  // Facing +x: facing = atan2(1, 0) = 90°. A projectile from the front travels −x.
  const f = Math.atan2(1, 0);
  const from = (deg: number) => {
    // The shot comes from `deg` off the facing, travelling toward the shield.
    const a = f + deg * RAD;
    return [-Math.sin(a), -Math.cos(a)] as const;
  };

  it('head on, 59° and −59° are blocked', () => {
    for (const d of [0, 59, -59]) expect(shieldBlocks(f, ...from(d), 60), `${d}°`).toBe(true);
  });

  it('61°, the side and the back are not', () => {
    for (const d of [61, -61, 90, 135, 180]) expect(shieldBlocks(f, ...from(d), 60), `${d}°`).toBe(false);
  });
});

describe('turnToward: a limited turn, the short way round', () => {
  it('turns by at most maxStep toward the target', () => {
    expect(turnToward(0, 1, 0.25)).toBeCloseTo(0.25, 9);
    expect(turnToward(0, -1, 0.25)).toBeCloseTo(-0.25, 9);
    expect(turnToward(0, 0.1, 0.25)).toBeCloseTo(0.1, 9);
  });

  it('goes the short way across ±π', () => {
    // From 170° to −170°: 20° the short way, through 180°.
    const r = turnToward(170 * RAD, -170 * RAD, 5 * RAD);
    expect(Math.cos(r)).toBeCloseTo(Math.cos(175 * RAD), 9);
    expect(Math.sin(r)).toBeCloseTo(Math.sin(175 * RAD), 9);
  });

  it('an unlimited step lands on the target', () => {
    expect(turnToward(0.3, 2, Infinity)).toBeCloseTo(2, 9);
  });
});

describe('assassinPick: weakest below 40%, else the loneliest', () => {
  const h = (x: number, z: number, hp = 100, status: HuntHero['status'] = 'standing') => ({
    x,
    z,
    hp,
    maxHp: 100,
    status,
  });

  it('a hero below 40% HP beats a lonelier healthy one; the lowest fraction wins', () => {
    const heroes = [h(0, 0), h(1, 0, 35), h(2, 0, 20), h(30, 0)];
    expect(assassinPick(heroes)).toBe(2);
  });

  it('exactly 40% is not low', () => {
    expect(assassinPick([h(0, 0, 40), h(1, 0), h(20, 0)])).toBe(2);
  });

  it('with nobody low: the hero farthest from any teammate', () => {
    expect(assassinPick([h(0, 0), h(2, 0), h(10, 0), h(-30, 5)])).toBe(3);
  });

  it('downed and dead heroes are neither targets nor teammates', () => {
    // The hero at 30 has a downed body next to it, so it is still the loneliest; the low one is downed.
    const heroes = [h(0, 0), h(2, 0), h(30, 0), h(31, 0, 5, 'downed'), h(-1, 0, 0, 'dead')];
    expect(assassinPick(heroes)).toBe(2);
  });

  it('a lone hero is the pick; ties go to the earlier joiner; nobody standing is −1', () => {
    expect(assassinPick([h(5, 5)])).toBe(0);
    expect(assassinPick([h(0, 0), h(10, 0)])).toBe(0);
    expect(assassinPick([h(0, 0, 30), h(10, 0, 30)])).toBe(0);
    expect(assassinPick([h(0, 0, 0, 'downed')])).toBe(-1);
  });
});

describe('anchors and shooters', () => {
  it('brutes and shieldbearers anchor; mages and archers hold behind them', () => {
    expect(ENEMY_KINDS.filter(isAnchor)).toEqual(['brute', 'shield']);
    expect(ENEMY_KINDS.filter(isShooter)).toEqual(['ranged', 'archer']);
  });
});

describe('hunting by kind', () => {
  // A downed hero at (10, 0); a reviver at (11, 0) holding F; the enemy at (14, 0).
  const body = { x: 10, z: 0, status: 'downed', canRevive: false } as HuntHero;
  const reviver = { x: 11, z: 0, status: 'standing', canRevive: true } as HuntHero;
  const idle = { x: 11, z: 0, status: 'standing', canRevive: false } as HuntHero;

  it('shieldbearers hunt revivers and bodies; archers revivers only; assassins neither', () => {
    expect(huntTarget(14, 0, 'shield', [body, reviver])).toBe(1);
    expect(huntTarget(14, 0, 'shield', [body, idle])).toBe(0);
    expect(huntTarget(14, 0, 'archer', [body, reviver])).toBe(1);
    expect(huntTarget(14, 0, 'archer', [body, idle])).toBe(-1);
    expect(huntTarget(14, 0, 'assassin', [body, reviver])).toBe(-1);
  });
});

describe('the wave table (JCCJ 2026-11-29: swapped in from wave 2; stage 3i: revenants and priests too)', () => {
  const rows: [number, number, number, number, number, number, number, number, number][] = [
    // rusher, brute, shield, ranged, archer, assassin, revenant, priest, boss (stage 3i's rows)
    [10, 0, 0, 0, 0, 0, 0, 0, 0],
    [11, 1, 1, 0, 0, 1, 0, 0, 0],
    [10, 0, 0, 4, 1, 1, 1, 0, 0],
    [14, 4, 1, 4, 1, 2, 1, 0, 0],
    [17, 5, 1, 4, 1, 2, 1, 1, 0],
    [18, 5, 2, 4, 2, 3, 2, 1, 0],
    [21, 6, 2, 5, 2, 3, 2, 1, 0],
    [22, 7, 3, 5, 3, 4, 3, 2, 0],
    [28, 10, 4, 8, 4, 5, 3, 2, 0],
    [14, 5, 2, 3, 2, 3, 2, 2, 1],
  ];
  /** The totals of the 2026-11-29 rows before 3h (rusher + brute + ranged, boss apart). */
  const before = [10, 14, 17, 27, 32, 37, 42, 49, 64, 33];

  it('each row at 1 player', () => {
    rows.forEach(([rusher, brute, shield, ranged, archer, assassin, revenant, priest, boss], i) => {
      // Stage M1: from wave 4 one Mage per player is a Mortar Mage (the table's Mage column).
      const mortarMage = i >= 3 ? 1 : 0;
      expect(waveCounts(i + 1, 1), `wave ${i + 1}`).toEqual({
        rusher,
        brute,
        shield,
        ranged: ranged - mortarMage,
        mortarMage,
        archer,
        assassin,
        revenant,
        priest,
        boss,
      });
    });
  });

  it('each row keeps its 1-player total', () => {
    rows.forEach((r, i) => {
      expect(
        r.slice(0, 8).reduce((a, b) => a + b, 0),
        `wave ${i + 1}`,
      ).toBe(before[i]);
    });
  });

  it('× the player factor, each kind rounded up on its own', () => {
    // 4 players: factor 4.3. Wave 5: 17/5/1/4/1/2/1/1.
    expect(waveCounts(5, 4)).toEqual({
      rusher: 74,
      brute: 22,
      shield: 5,
      ranged: 13,
      mortarMage: 5,
      archer: 5,
      assassin: 9,
      revenant: 5,
      priest: 5,
      boss: 0,
    });
    // 8 players: factor 8.7. Wave 10: 14/5/2/3/2/3/2/2 + boss.
    expect(waveCounts(10, 8)).toEqual({
      rusher: 122,
      brute: 44,
      shield: 18,
      ranged: 18,
      mortarMage: 9,
      archer: 18,
      assassin: 27,
      revenant: 18,
      priest: 18,
      boss: 1,
    });
  });

  it('endless follows row 9 (wave 11 at 1 player: × 1.16)', () => {
    expect(waveCounts(11, 1, TUNING.waves, 'endless')).toEqual({
      rusher: 33,
      brute: 12,
      shield: 5,
      ranged: 7,
      mortarMage: 3,
      archer: 5,
      assassin: 6,
      revenant: 4,
      priest: 3,
      boss: 0,
    });
  });

  it('XP for the new kills', () => {
    expect(TUNING.xp.kill).toMatchObject({ shield: 3, archer: 2, assassin: 2 });
  });
});
