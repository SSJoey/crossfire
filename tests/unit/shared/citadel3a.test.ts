/**
 * Stage 3a: the citadel's pure rules (NOTES.md 2026-11-21, "Phase 3 planning session").
 */
import { describe, expect, it } from 'vitest';
import { HERO_RADIUS } from '@crossfire/shared/heroes';
import {
  citadelMaxHp,
  citadelObstacle,
  citadelReachDist,
  inTheWay,
  obstaclesFor,
  runOutcome,
} from '@crossfire/shared/rules/citadel';
import { steerAround } from '@crossfire/shared/rules/obstacles';
import { sanitizeMode } from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';

const C = TUNING.citadel;
const R = TUNING.ring.holdRadius;

describe('citadel health', () => {
  it('2,000 at 1 player and 400 more per extra player', () => {
    expect(citadelMaxHp(1)).toBe(C.baseHp);
    expect(citadelMaxHp(4)).toBe(C.baseHp + 3 * C.hpPerPlayer);
    expect(citadelMaxHp(8)).toBe(C.baseHp + 7 * C.hpPerPlayer);
  });

  it('0 players reads as 1; more than the lobby cap reads as the cap', () => {
    expect(citadelMaxHp(0)).toBe(citadelMaxHp(1));
    expect(citadelMaxHp(99)).toBe(citadelMaxHp(TUNING.lobby.maxPlayers));
  });
});

describe('the citadel as an obstacle', () => {
  it('is the hold platform: centred, radius ring.holdRadius', () => {
    const o = citadelObstacle();
    expect(o).toMatchObject({ x: 0, z: 0, r: R, kind: 'citadel' });
  });

  it('off: exactly the arena list (same array); on: the arena list plus the citadel', () => {
    expect(obstaclesFor(false)).toBe(TUNING.arena.obstacles);
    const on = obstaclesFor(true);
    expect(on).toHaveLength(TUNING.arena.obstacles.length + 1);
    expect(on.slice(0, -1)).toEqual(TUNING.arena.obstacles);
    expect(on[on.length - 1]).toEqual(citadelObstacle());
  });
});

describe('reach to the citadel', () => {
  it('an enemy held at the platform edge is at hero-contact distance', () => {
    const eR = TUNING.enemies.rusher.radius;
    // Clamped at holdRadius + its radius: the same gap as touching a hero.
    expect(citadelReachDist(R + eR)).toBeCloseTo(eR + HERO_RADIUS, 9);
    expect(citadelReachDist(R + eR)).toBeLessThanOrEqual(TUNING.enemies.rusher.attackReach);
  });

  it('further out grows one for one', () => {
    expect(citadelReachDist(R + 9)).toBeCloseTo(9 + HERO_RADIUS, 9);
  });
});

describe('a hero in the way', () => {
  // An enemy at (10, 0) heading to the centre (−x); hero radius h, enemy radius e.
  const e = 0.45;
  const h = HERO_RADIUS;
  const gap = C.blockAhead;

  it('straight ahead at a 2 m edge gap: in the way; just over: not', () => {
    expect(inTheWay(10, 0, e, 10 - (e + h + gap), 0, h)).toBe(true);
    expect(inTheWay(10, 0, e, 10 - (e + h + gap + 0.01), 0, h)).toBe(false);
  });

  it('behind the enemy: not in the way', () => {
    expect(inTheWay(10, 0, e, 11, 0, h)).toBe(false);
  });

  it('at 60° of the heading: in; at 61°: not', () => {
    const d = e + h + 1;
    const at = (deg: number) => {
      const a = Math.PI - (deg * Math.PI) / 180;
      return inTheWay(10, 0, e, 10 + Math.cos(a) * d, Math.sin(a) * d, h);
    };
    expect(at(59.9)).toBe(true);
    expect(at(61)).toBe(false);
  });

  it('touching (gap below 0) counts as in the way when ahead', () => {
    expect(inTheWay(10, 0, e, 10 - (e + h) * 0.5, 0, h)).toBe(true);
  });
});

describe('how a citadel run ends', () => {
  it('nothing happened: the run goes on', () => {
    expect(runOutcome(false, false, true)).toBeNull();
  });
  it('the citadel falls with heroes standing: fell', () => {
    expect(runOutcome(false, true, true)).toBe('fell');
  });
  it('nobody standing: wiped', () => {
    expect(runOutcome(false, false, false)).toBe('wiped');
  });
  it('the fall and a wipe in one tick: fell', () => {
    expect(runOutcome(false, true, false)).toBe('fell');
  });
  it('the boss dies in the tick the citadel falls: won (and with a wipe too)', () => {
    expect(runOutcome(true, true, true)).toBe('won');
    expect(runOutcome(true, true, false)).toBe('won');
    expect(runOutcome(true, false, false)).toBe('won');
  });
});

describe('steering toward the citadel', () => {
  const out = { x: 0, z: 0 };
  const obstacles = obstaclesFor(true);

  it('without skipping it, an enemy walking at the citadel slides off sideways', () => {
    steerAround(R + 1.5, 0, -1, 0, 0.45, TUNING.arena.steerLookAhead, obstacles, out);
    expect(Math.abs(out.z)).toBeGreaterThan(0.5);
  });

  it('skipping it (its target), the enemy heads straight in', () => {
    steerAround(R + 1.5, 0, -1, 0, 0.45, TUNING.arena.steerLookAhead, obstacles, out, obstacles.at(-1));
    expect(out.x).toBeCloseTo(-1, 9);
    expect(out.z).toBeCloseTo(0, 9);
  });

  it('other obstacles are still avoided while skipping the citadel', () => {
    const col = TUNING.arena.obstacles[0]!;
    const d = Math.hypot(col.x, col.z);
    const ux = col.x / d;
    const uz = col.z / d;
    // 2 m outside the column, walking toward the centre through it.
    steerAround(col.x + ux * 2, col.z + uz * 2, -ux, -uz, 0.45, 3, obstacles, out, obstacles.at(-1));
    expect(out.x * -ux + out.z * -uz).toBeLessThan(0.999);
  });
});

describe('setMode payloads (stage 3a)', () => {
  it('the old { mode } keeps the citadel setting (citadel undefined)', () => {
    expect(sanitizeMode({ mode: 'endless' })).toEqual({ mode: 'endless', citadel: undefined });
  });

  it('{ mode, citadel } with a boolean', () => {
    expect(sanitizeMode({ mode: 'waves', citadel: true })).toEqual({ mode: 'waves', citadel: true });
    expect(sanitizeMode({ mode: 'endless', citadel: false })).toEqual({ mode: 'endless', citadel: false });
  });

  it('refuses anything else', () => {
    const junk: unknown[] = [
      null,
      undefined,
      'waves',
      [],
      {},
      { citadel: true },
      { mode: 'waves', citadel: 'yes' },
      { mode: 'waves', citadel: 1 },
      { mode: 'waves', citadel: null },
      { mode: 'waves', citadel: [true] },
      { mode: 'waves', citadel: true, map: 1 },
      { mode: 'citadel' },
      Object.create({ mode: 'waves' }),
      Object.assign(Object.create({ evil: 1 }), { mode: 'waves' }),
    ];
    for (const j of junk) expect(sanitizeMode(j), JSON.stringify(j)).toBeNull();
  });
});
