import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_KINDS } from '@crossfire/shared/types';
import { isShooter } from '@crossfire/shared/rules/enemies3h';
import { keepsDistance } from '@crossfire/shared/rules/enemies3i';
import { huntTarget } from '@crossfire/shared/rules/behaviour';
import { waveCounts } from '@crossfire/shared/rules/scaling';
import {
  lobDamage,
  lobSlowMul,
  lobSpot,
  walksIn,
  type LobHero,
  type LobSpot,
} from '@crossfire/shared/rules/enemies4m';

/** Stage M1 (NOTES.md 2026-12-03, "The Mortar Mage"): the tenth kind, its rules and its waves. */
const M = TUNING.enemies.mortarMage;

const hero = (x: number, z: number, status: LobHero['status'] = 'standing'): LobHero => ({
  x,
  z,
  status,
  away: false,
});

describe('kind and numbers', () => {
  it('mortarMage is appended at index 9; the older indices stay put', () => {
    expect(ENEMY_KINDS.indexOf('mortarMage')).toBe(9);
    expect(ENEMY_KINDS.length).toBe(10);
    expect(ENEMY_KINDS[8]).toBe('priest');
  });

  it('the settled numbers', () => {
    expect(M.baseHp).toBe(60);
    expect(M.levelHpStep).toBe(0.06);
    expect(M.levelHpCap).toBe(1.5);
    expect(M.damage).toBe(22);
    expect(M.levelDamageStep).toBe(0.05);
    expect(M.levelDamageCap).toBe(2);
    expect(M.speed).toBe(1.6);
    expect(M.keepDist).toBe(16);
    expect(M.backOffDist).toBe(12);
    expect(M.attackReach).toBe(18);
    expect(M.swingIntervalSec).toBe(5);
    expect(M.swingWindupSec).toBe(0.5);
    expect(M.lob.delaySec).toBe(1.5);
    expect(M.lob.radius).toBe(2.5);
    expect(M.lob.markGap).toBe(2.5);
    expect(M.lob.poolCap).toBe(16);
    expect(M.lob.slowMul).toBe(0.25);
    expect(M.lob.slowAfterSec).toBe(1.5);
    expect(M.walkIn.aliveMax).toBe(3);
    expect(M.walkIn.dist).toBe(8);
    expect(TUNING.xp.kill.mortarMage).toBe(3);
  });

  it('it outranges every shooter and every hero basic attack', () => {
    expect(M.keepDist).toBeGreaterThan(TUNING.enemies.archer.keepDist);
    expect(M.attackReach).toBeGreaterThan(TUNING.enemies.archer.attackReach);
    expect(M.attackReach).toBeGreaterThan(14.5);
  });

  it('keeps its distance but is not an isShooter, and never hunts the downed', () => {
    expect(keepsDistance('mortarMage')).toBe(true);
    expect(isShooter('mortarMage')).toBe(false);
    const heroes = [{ x: 1, z: 0, status: 'downed' as const, canRevive: false }];
    expect(huntTarget(0, 0, 'mortarMage', heroes, TUNING)).toBe(-1);
    expect(huntTarget(0, 0, 'rusher', heroes, TUNING)).toBe(0);
  });
});

describe('lobDamage', () => {
  it('22 at level 1, +5% a level: about 25 on wave 4 and 31 on wave 9, capped at x2', () => {
    expect(lobDamage(1)).toBeCloseTo(22);
    expect(lobDamage(4)).toBeCloseTo(22 * 1.15);
    expect(lobDamage(9)).toBeCloseTo(22 * 1.4);
    expect(lobDamage(100)).toBeCloseTo(44);
  });
});

describe('lobSlowMul', () => {
  it('is 1 when the window is over and slowMul inside it', () => {
    expect(lobSlowMul(0)).toBe(1);
    expect(lobSlowMul(1.2)).toBe(M.lob.slowMul);
  });
});

describe('walksIn', () => {
  it('with 3 or fewer alive and the wave all spawned, and only then', () => {
    expect(walksIn(3, true)).toBe(true);
    expect(walksIn(1, true)).toBe(true);
    expect(walksIn(4, true)).toBe(false);
    expect(walksIn(2, false)).toBe(false);
  });
});

describe('lobSpot', () => {
  const out: LobSpot = { x: 0, z: 0 };
  const none: { x: number; z: number }[] = [];

  it('picks the spot covering the most standing heroes', () => {
    // Two heroes 1 m apart at x = 14; one alone at x = 10 (nearer to the caster).
    const hs = [hero(10, 0), hero(14, 0), hero(15, 0)];
    expect(lobSpot(out, 0, 0, hs, hs.length, none, 0)).toBe(true);
    expect(out.x === 14 || out.x === 15).toBe(true);
  });

  it('breaks ties toward the hero nearest the caster', () => {
    const hs = [hero(15, 0), hero(8, 0)];
    expect(lobSpot(out, 0, 0, hs, hs.length, none, 0)).toBe(true);
    expect(out).toEqual({ x: 8, z: 0 });
  });

  it('never picks a downed or away hero', () => {
    const away = { ...hero(5, 0), away: true };
    const hs = [hero(6, 0, 'downed'), away, hero(12, 0)];
    expect(lobSpot(out, 0, 0, hs, hs.length, none, 0)).toBe(true);
    expect(out).toEqual({ x: 12, z: 0 });
    const only = [hero(6, 0, 'downed'), away];
    expect(lobSpot(out, 0, 0, only, only.length, none, 0)).toBe(false);
  });

  it('a downed hero does not count toward the heroes a spot covers', () => {
    const hs = [hero(10, 0), hero(10.5, 0, 'downed'), hero(11, 0, 'downed'), hero(16, 0), hero(17, 0)];
    expect(lobSpot(out, 0, 0, hs, hs.length, none, 0)).toBe(true);
    expect(out.x === 16 || out.x === 17).toBe(true);
  });

  it('only a spot within its 18 m reach', () => {
    const hs = [hero(25, 0)];
    expect(lobSpot(out, 0, 0, hs, hs.length, none, 0)).toBe(false);
    const near = [hero(18, 0)];
    expect(lobSpot(out, 0, 0, near, near.length, none, 0)).toBe(true);
  });

  it('no stacked marks: skips a spot within 2.5 m of a live mark for the next best', () => {
    const hs = [hero(14, 0), hero(15, 0), hero(8, 0)];
    const marks = [{ x: 14.5, z: 0 }];
    expect(lobSpot(out, 0, 0, hs, hs.length, marks, 1)).toBe(true);
    expect(out).toEqual({ x: 8, z: 0 });
  });

  it('every spot blocked: the nearest hero', () => {
    const hs = [hero(10.5, 0), hero(9, 0)];
    const marks = [{ x: 10, z: 0 }];
    expect(lobSpot(out, 0, 0, hs, hs.length, marks, 1)).toBe(true);
    expect(out).toEqual({ x: 9, z: 0 });
  });

  it('only the first `count` marks and heroes are read', () => {
    const hs = [hero(10, 0), hero(30, 0)];
    const marks = [{ x: 10, z: 0 }];
    expect(lobSpot(out, 0, 0, hs, 1, marks, 0)).toBe(true);
    expect(out).toEqual({ x: 10, z: 0 });
  });
});

describe('waves', () => {
  const total = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0);

  it('a Mortar Mage is one per player on waves 4 to 10, taken out of the Mages', () => {
    for (let w = 4; w <= 10; w++) {
      const row = TUNING.waves.table[w - 1]!;
      expect(row.mortarMage, `wave ${w}`).toBe(1);
      expect(row.ranged, `wave ${w}`).toBeGreaterThanOrEqual(2);
    }
    for (let w = 1; w <= 3; w++) expect(TUNING.waves.table[w - 1]!.mortarMage ?? 0).toBe(0);
  });

  it('the Mage plus Mortar Mage row keeps the old Mage column: 4,4,4,5,5,8,3 from wave 4', () => {
    const old = [4, 4, 4, 5, 5, 8, 3];
    for (let i = 0; i < old.length; i++) {
      const r = TUNING.waves.table[3 + i]!;
      expect((r.ranged ?? 0) + (r.mortarMage ?? 0), `wave ${4 + i}`).toBe(old[i]);
    }
  });

  it('1, 5 and 9 Mortar Mages at 1, 4 and 8 players (4.3 and 8.7, rounded up)', () => {
    expect(waveCounts(4, 1).mortarMage).toBe(1);
    expect(waveCounts(4, 4).mortarMage).toBe(5);
    expect(waveCounts(9, 8).mortarMage).toBe(9);
    expect(waveCounts(3, 4).mortarMage).toBe(0);
  });

  it('the one-player totals are unchanged by the swap', () => {
    const before = [10, 14, 17, 27, 32, 37, 42, 49, 64, 33];
    for (let w = 1; w <= 10; w++)
      expect(total({ ...waveCounts(w, 1), boss: 0 }), `wave ${w}`).toBe(before[w - 1]);
  });

  it('endless: a quarter of the Mage row (rounded up) are Mortar Mages, out of the Mages', () => {
    const base = TUNING.waves.table[TUNING.waves.endless.baseWave - 1]!;
    const mages = (base.ranged ?? 0) + (base.mortarMage ?? 0);
    const c = waveCounts(11, 1, TUNING.waves, 'endless');
    const grow = 1 + TUNING.waves.endless.growthPerWave * (11 - TUNING.waves.endless.baseWave);
    expect(c.mortarMage).toBe(Math.ceil(Math.round(mages * 0.25 * grow * 1e6) / 1e6));
    expect(c.mortarMage).toBeGreaterThan(0);
    expect(c.ranged + c.mortarMage).toBeGreaterThanOrEqual(Math.ceil(mages * grow) - 1);
    // The boss wave's row too (wave 10 is in the table; wave 20 is the boss row in endless).
    const b = waveCounts(20, 1, TUNING.waves, 'endless');
    expect(b.mortarMage).toBeGreaterThan(0);
  });
});
