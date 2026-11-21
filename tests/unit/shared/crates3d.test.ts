import { describe, expect, it } from 'vitest';
import {
  ampSpeed,
  crateCap,
  crateGapDiv,
  crateKind,
  inBlast,
  magnetTarget,
  nextCrateDelay,
  pullStep,
  PULL_STEP,
  slotFull,
  turretTarget,
  type MagnetCrate,
  type MagnetEnemy,
  type MagnetHero,
  type MagnetPick,
} from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';
import { PICKUP_IDS, PULL_KINDS } from '@crossfire/shared/types';
import { PICKUPS } from '@crossfire/shared/heroes';

const P = TUNING.pickups;

describe('stage 3d: eight crate kinds', () => {
  it('has the four new kinds, each with a name and text', () => {
    expect([...PICKUP_IDS]).toEqual([
      'gun',
      'mortar',
      'steroids',
      'flak',
      'magnet',
      'turret',
      'rockets',
      'amphetamines',
    ]);
    for (const k of PICKUP_IDS) expect(PICKUPS[k].name.length).toBeGreaterThan(0);
  });

  it('draws each of the eight at even odds', () => {
    const counts = new Map<string, number>();
    const n = 8000;
    for (let i = 0; i < n; i++) {
      const k = crateKind((i + 0.5) / n);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    expect(counts.size).toBe(8);
    for (const c of counts.values()) expect(c).toBe(n / 8);
    expect(crateKind(0.125)).toBe('mortar');
    expect(crateKind(0.999999)).toBe('amphetamines');
  });
});

describe('stage 3d: more crates with more heroes', () => {
  it('the cap is 2 + 1 per 2 extra heroes', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((n) => crateCap(n))).toEqual([2, 2, 3, 3, 4, 4, 5, 5]);
    expect(crateCap(0)).toBe(2);
  });

  it('the gap is divided by 1 + 0.25 per extra hero; solo unchanged', () => {
    expect(crateGapDiv(1)).toBe(1);
    expect(crateGapDiv(2)).toBeCloseTo(1.25, 9);
    expect(crateGapDiv(4)).toBeCloseTo(1.75, 9);
    expect(crateGapDiv(8)).toBeCloseTo(2.75, 9);
    expect(nextCrateDelay(0)).toBeCloseTo(9, 9);
    expect(nextCrateDelay(0, TUNING, 1)).toBeCloseTo(9, 9);
    expect(nextCrateDelay(0, TUNING, 8)).toBeCloseTo(9 / 2.75, 9);
    expect(nextCrateDelay(0.999999, TUNING, 8)).toBeCloseTo(13 / 2.75, 4);
  });
});

describe('stage 3d: the slot', () => {
  it('a magnet or rockets armed holds the slot; a crate on its way in reserves it', () => {
    const g = { x: 0, z: 0, status: 'standing' as const, crate: '' as const, armed: '' as const };
    expect(slotFull(g)).toBe(false);
    expect(slotFull({ ...g, armed: 'magnet' })).toBe(true);
    expect(slotFull({ ...g, armed: 'rockets' })).toBe(true);
    expect(slotFull({ ...g, pullKind: PULL_KINDS.crate })).toBe(true);
    expect(slotFull({ ...g, pullKind: PULL_KINDS.enemy })).toBe(false);
    expect(slotFull({ ...g, pullKind: PULL_KINDS.hero })).toBe(false);
  });
});

describe('stage 3d: amphetamines', () => {
  it('x1.3 while running, plain speed otherwise', () => {
    expect(P.amphetamines).toEqual({ durationSec: 8, speedMul: 1.3 });
    expect(ampSpeed(5, 3)).toBeCloseTo(6.5, 9);
    expect(ampSpeed(5, 0)).toBe(5);
  });
});

describe('stage 3d: magnet target', () => {
  const out: MagnetPick = { kind: 0, index: -1 };
  const none = (): boolean => false;
  const me: MagnetHero = { x: 0, z: 0, status: 'standing' };
  function pick(
    aimX: number,
    aimZ: number,
    heroes: MagnetHero[],
    crates: MagnetCrate[] = [],
    enemies: MagnetEnemy[] = [],
    busy: (kind: number, index: number) => boolean = none,
  ): MagnetPick {
    return {
      ...magnetTarget(0, 0, aimX, aimZ, 0, heroes, crates, crates.length, enemies, enemies.length, busy, out),
    };
  }
  const foe = (x: number, z: number, kind = 'rusher'): MagnetEnemy => ({
    x,
    z,
    targetable: true,
    hp: 10,
    kind,
  });

  it('uses the tuned numbers', () => {
    expect(P.magnet).toEqual({ range: 15, clickRadius: 1.5, pullSpeed: 14, stunSec: 1 });
  });

  it('catches within 1.5 m of the click, not beyond', () => {
    expect(pick(5, 1.5, [me], [{ x: 5, z: 0, flying: '' }])).toEqual({ kind: PULL_KINDS.crate, index: 0 });
    expect(pick(5, 1.51, [me], [{ x: 5, z: 0, flying: '' }])).toEqual({ kind: PULL_KINDS.none, index: -1 });
  });

  it('needs the target within 15 m of me', () => {
    expect(pick(15, 0, [me], [{ x: 15, z: 0, flying: '' }]).kind).toBe(PULL_KINDS.crate);
    expect(pick(15.2, 0, [me], [{ x: 15.2, z: 0, flying: '' }]).kind).toBe(PULL_KINDS.none);
  });

  it('downed teammate beats crate beats enemy', () => {
    const downed: MagnetHero = { x: 6, z: 1, status: 'downed' };
    const crate: MagnetCrate = { x: 6, z: 0, flying: '' };
    const e = foe(6, 0.2);
    expect(pick(6, 0, [me, downed], [crate], [e])).toEqual({ kind: PULL_KINDS.hero, index: 1 });
    expect(pick(6, 0, [me], [crate], [e])).toEqual({ kind: PULL_KINDS.crate, index: 0 });
    expect(pick(6, 0, [me], [], [e])).toEqual({ kind: PULL_KINDS.enemy, index: 0 });
  });

  it('within a kind, the one nearest the click wins', () => {
    expect(pick(6, 0, [me], [], [foe(6, 1), foe(6, 0.3), foe(6, -0.8)])).toEqual({
      kind: PULL_KINDS.enemy,
      index: 1,
    });
  });

  it('never a standing or dead teammate, never myself, never the boss', () => {
    expect(pick(0, 0, [{ x: 0, z: 0, status: 'downed' }]).kind).toBe(PULL_KINDS.none);
    expect(pick(5, 0, [me, { x: 5, z: 0, status: 'standing' }]).kind).toBe(PULL_KINDS.none);
    expect(pick(5, 0, [me, { x: 5, z: 0, status: 'dead' }]).kind).toBe(PULL_KINDS.none);
    expect(pick(5, 0, [me], [], [foe(5, 0, 'boss')]).kind).toBe(PULL_KINDS.none);
  });

  it('skips flying crates, unrisen or dead enemies, and anything already pulled', () => {
    expect(pick(5, 0, [me], [{ x: 5, z: 0, flying: 'b' }]).kind).toBe(PULL_KINDS.none);
    expect(pick(5, 0, [me], [], [{ ...foe(5, 0), targetable: false }]).kind).toBe(PULL_KINDS.none);
    expect(pick(5, 0, [me], [], [{ ...foe(5, 0), hp: 0 }]).kind).toBe(PULL_KINDS.none);
    const busy = (k: number): boolean => k === PULL_KINDS.enemy;
    expect(pick(5, 0, [me], [], [foe(5, 0)], busy).kind).toBe(PULL_KINDS.none);
  });

  it('a non-finite aim catches nothing', () => {
    expect(pick(NaN, 0, [me], [{ x: 0, z: 0, flying: '' }]).kind).toBe(PULL_KINDS.none);
    expect(pick(Infinity, 0, [me], [{ x: 0, z: 0, flying: '' }]).kind).toBe(PULL_KINDS.none);
  });
});

describe('stage 3d: a pull step', () => {
  const dt = 1 / TUNING.tickHz;

  it('moves at 14 m/s toward the target and stops touching', () => {
    const p = { x: 10, z: 0 };
    expect(pullStep(p, 0, 0, 1, 0.5, 14, dt, [])).toBe(PULL_STEP.moving);
    expect(p.x).toBeCloseTo(10 - 14 * dt, 9);
    let r: number = PULL_STEP.moving;
    for (let i = 0; i < 40 && r === PULL_STEP.moving; i++) r = pullStep(p, 0, 0, 1, 0.5, 14, dt, []);
    expect(r).toBe(PULL_STEP.arrived);
    expect(p.x).toBeCloseTo(1, 9);
    expect(pullStep(p, 0, 0, 1, 0.5, 14, dt, [])).toBe(PULL_STEP.arrived);
    expect(p.x).toBeCloseTo(1, 9);
  });

  it('stops at a solid in the way', () => {
    const col = { x: 5, z: 0, r: 1 };
    const p = { x: 10, z: 0 };
    let r: number = PULL_STEP.moving;
    for (let i = 0; i < 40 && r === PULL_STEP.moving; i++) r = pullStep(p, 0, 0, 1, 0.5, 14, dt, [col]);
    expect(r).toBe(PULL_STEP.blocked);
    expect(p.x).toBeCloseTo(6.5, 6);
  });

  it('a start resting on a solid and heading in is blocked at once (audit 4, B1)', () => {
    const col = { x: 5, z: 0, r: 1 };
    const p = { x: 6.5 + 1e-9, z: 0 };
    expect(pullStep(p, 0, 0, 1, 0.5, 14, dt, [col])).toBe(PULL_STEP.blocked);
    expect(p.x).toBeGreaterThan(6.4);
    // Heading away is clear.
    const q = { x: 6.5, z: 0 };
    expect(pullStep(q, 12, 0, 1, 0.5, 14, dt, [col])).toBe(PULL_STEP.moving);
  });
});

describe('stage 3d: the sentry turret', () => {
  it('uses the tuned numbers', () => {
    expect(P.turret).toMatchObject({ durationSec: 15, range: 10, ratePerSec: 5, damage: 8, cap: 8 });
  });

  it('picks the nearest risen enemy within 10 m in line of sight', () => {
    const e = (x: number, z: number, more = {}) => ({ x, z, targetable: true, hp: 10, ...more });
    expect(turretTarget(0, 0, [e(6, 0), e(4, 0), e(0, 9)], 3, [])).toBe(1);
    expect(turretTarget(0, 0, [e(10.1, 0)], 1, [])).toBe(-1);
    expect(turretTarget(0, 0, [e(10, 0)], 1, [])).toBe(0);
    expect(turretTarget(0, 0, [e(4, 0, { targetable: false }), e(5, 0, { hp: 0 }), e(6, 0)], 3, [])).toBe(2);
    // A column between hides the nearer one.
    expect(turretTarget(0, 0, [e(4, 0), e(0, 6)], 2, [{ x: 2, z: 0, r: 0.6 }])).toBe(1);
    expect(turretTarget(0, 0, [e(4, 0)], 0, [])).toBe(-1);
  });
});

describe('stage 3d: rockets', () => {
  it('uses the tuned numbers', () => {
    expect(P.rockets).toMatchObject({
      shots: 3,
      intervalSec: 0.5,
      speed: 20,
      range: 18,
      damage: 60,
      radius: 3,
      knockback: 9,
    });
  });

  it('the blast takes every centre within 3 m', () => {
    expect(inBlast(3, 0, 0, 0)).toBe(true);
    expect(inBlast(2.1, 2.1, 0, 0)).toBe(true);
    expect(inBlast(3.01, 0, 0, 0)).toBe(false);
  });
});
