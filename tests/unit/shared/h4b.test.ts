/** Stage H4b (NOTES.md 2026-12-04, "Stage H4b planning"): the pure rules of Rampart and Flurry. */
import { describe, expect, it } from 'vitest';
import { flurryStrikes, pickFlurryTarget } from '@crossfire/shared/rules/flurry';
import { segmentBlocked, pushOutOfObstacles } from '@crossfire/shared/rules/obstacles';
import { pillarRiseSec, rampartDetour, rampartSpots, type Pillar } from '@crossfire/shared/rules/rampart';
import { ULTIMATE_IDS, ULTIMATE_VALUE_CAP, ultimateValue } from '@crossfire/shared/rules/ultimates';
import { TUNING } from '@crossfire/shared/tuning';

const R = TUNING.ultimates.rampart;
const F = TUNING.ultimates.flurry;

/** Quarry at the origin side (0, 0), the wall's middle at (10, 0). */
const wall = (group = 1): Pillar[] =>
  rampartSpots(0, 0, 10, 0, 0).map((p, seq) => ({ ...p, r: R.pillarRadius, kind: 'pillar', group, seq }));

describe('Rampart: the arc', () => {
  it('six touching pillars, the middle on the aim, bulging away from Quarry', () => {
    const s = rampartSpots(0, 0, 10, 0, 0);
    expect(s).toHaveLength(6);
    for (let i = 1; i < 6; i++)
      expect(Math.hypot(s[i]!.x - s[i - 1]!.x, s[i]!.z - s[i - 1]!.z)).toBeCloseTo(2 * R.pillarRadius, 6);
    // Every centre lies on the circle of `arcRadius` whose far point is the aim.
    for (const p of s) expect(Math.hypot(p.x - (10 - R.arcRadius), p.z)).toBeCloseTo(R.arcRadius, 6);
    // The ends are nearer to Quarry than the middle.
    expect(s[0]!.x).toBeLessThan(s[2]!.x);
    expect(s[5]!.x).toBeLessThan(s[3]!.x);
    expect(s[0]!.z).toBeCloseTo(-s[5]!.z, 6);
  });

  it('aiming at itself uses the facing', () => {
    const s = rampartSpots(2, 2, 2, 2, Math.PI / 2);
    const mid = { x: (s[2]!.x + s[3]!.x) / 2, z: (s[2]!.z + s[3]!.z) / 2 };
    expect(mid.x).toBeGreaterThan(1.5);
    expect(mid.z).toBeCloseTo(2, 6);
  });

  it('rises one by one: 0.4 s, then 0.12 s apart', () => {
    expect(pillarRiseSec(0)).toBeCloseTo(R.riseSec, 9);
    expect(pillarRiseSec(5)).toBeCloseTo(R.riseSec + 5 * R.riseEverySec, 9);
  });
});

describe('Rampart: walking round', () => {
  /** Walks a unit of `radius` toward (tx, tz), detouring; returns the steps taken, or -1. */
  function walk(
    x: number,
    z: number,
    tx: number,
    tz: number,
    pillars: Pillar[],
    radius = 0.45,
    solids: readonly { x: number; z: number; r: number }[] = pillars,
  ): number {
    const p = { x, z };
    const out = { x: 0, z: 0 };
    for (let step = 0; step < 800; step++) {
      if (Math.hypot(tx - p.x, tz - p.z) < 1) return step;
      const via = rampartDetour(p.x, p.z, radius, tx, tz, pillars, solids, out);
      const gx = via ? out.x : tx;
      const gz = via ? out.z : tz;
      const d = Math.hypot(gx - p.x, gz - p.z);
      const s = Math.min(0.1, d);
      p.x += ((gx - p.x) / d) * s;
      p.z += ((gz - p.z) / d) * s;
      pushOutOfObstacles(p, radius, solids);
    }
    return -1;
  }

  it('nothing in the way: no detour', () => {
    expect(rampartDetour(20, 0, 0.45, 30, 0, wall(), wall(), { x: 0, z: 0 })).toBe(false);
    expect(rampartDetour(20, 0, 0.45, 0, 0, [], [], { x: 0, z: 0 })).toBe(false);
  });

  it('gets from the far side to the near side, and back, for a rusher and the boss', () => {
    const w = wall();
    for (const radius of [0.45, TUNING.enemies.boss.radius]) {
      for (const z of [-3, 0, 0.2, 3]) {
        expect(walk(18, z, 4, 0, w, radius)).toBeGreaterThan(0);
        expect(walk(4, z, 18, 0, w, radius)).toBeGreaterThan(0);
      }
    }
  });

  it('takes the open end when the other is closed', () => {
    const w = wall();
    const end = w[0]!;
    const block = { x: end.x, z: end.z - 2.5, r: 2.2 };
    const out = { x: 0, z: 0 };
    expect(rampartDetour(18, -1, 0.45, 4, 0, w, [...w, block], out)).toBe(true);
    expect(out.z).toBeGreaterThan(0);
  });

  it('both ends closed: no detour (it waits)', () => {
    const w = wall();
    const blocks = [w[0]!, w[5]!].map((e) => ({ x: e.x, z: e.z + Math.sign(e.z) * 2.5, r: 2.2 }));
    const out = { x: 0, z: 0 };
    expect(rampartDetour(18, 0, 0.45, 4, 0, w, [...w, ...blocks], out)).toBe(false);
  });

  it('a unit pushed out of touching pillars is left inside none', () => {
    const w = wall();
    for (let i = 0; i < 5; i++) {
      for (const radius of [0.45, 0.5, TUNING.enemies.boss.radius]) {
        const p = { x: (w[i]!.x + w[i + 1]!.x) / 2 + 0.05, z: (w[i]!.z + w[i + 1]!.z) / 2 };
        pushOutOfObstacles(p, radius, w);
        for (const o of w) expect(Math.hypot(p.x - o.x, p.z - o.z)).toBeGreaterThan(o.r + radius - 0.01);
      }
    }
  });
});

describe('Flurry: who is struck next', () => {
  const e = (uid: number, x: number, z: number, extra: object = {}) => ({
    uid,
    x,
    z,
    hp: 100,
    targetable: true,
    ...extra,
  });
  const pick = (list: ReturnType<typeof e>[], hits: number[], from = [0, 0], walls: object[] = []) =>
    pickFlurryTarget(0, 0, from[0]!, from[1]!, list, list.length, hits, walls as never);

  it('16 strikes in all', () => {
    expect(flurryStrikes()).toBe(16);
  });

  it('fewest strikes first, then the nearest to where Gale stands', () => {
    const list = [e(1, 2, 0), e(2, 5, 0), e(3, -6, 0)];
    expect(pick(list, [])).toBe(0);
    expect(pick(list, [1])).toBe(1);
    expect(pick(list, [1, 2], [-5, 0])).toBe(2);
    expect(pick(list, [1, 2, 3])).toBe(0);
  });

  it('at most 3 strikes each, then nobody', () => {
    const list = [e(1, 2, 0)];
    expect(pick(list, [1, 1])).toBe(0);
    expect(pick(list, [1, 1, 1])).toBe(-1);
    expect(F.perEnemy).toBe(3);
  });

  it('8 m from the cast point, not from Gale; never the dead or the untargetable', () => {
    expect(pick([e(1, 8.1, 0)], [], [7, 0])).toBe(-1);
    expect(pick([e(1, F.radius, 0)], [])).toBe(0);
    expect(pick([e(1, 2, 0, { hp: 0 }), e(2, 2, 0, { targetable: false })], [])).toBe(-1);
  });

  it('never through an outer wall', () => {
    const walls = [{ x: 3, z: 0, r: 1, kind: 'wall' }];
    expect(segmentBlocked(0, 0, 6, 0, 0, walls)).toBeGreaterThanOrEqual(0);
    expect(pick([e(1, 6, 0)], [], [0, 0], walls)).toBe(-1);
  });
});

describe('the ultimate ladder', () => {
  it('Flurry is worth 255 to one enemy, Rampart nothing, all within the cap', () => {
    expect(ultimateValue('flurry')).toBe(255);
    expect(ultimateValue('rampart')).toBe(0);
    for (const id of ULTIMATE_IDS) expect(ultimateValue(id)).toBeLessThanOrEqual(ULTIMATE_VALUE_CAP);
  });
});
