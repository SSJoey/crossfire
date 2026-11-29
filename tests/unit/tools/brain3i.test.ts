/**
 * Stage 3i: bots and the bone priest (NOTES.md 2026-11-30, "Stage 3i planning"): melee bots chase
 * priests out of the ring like mages; ranged bots shoot a priest in range ahead of the nearest foe.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind } from '@crossfire/shared/types';
import { decide, type BotView } from '../../../server/src/bots/brain';

function view(enemies: [EnemyKind, number, number][], hero: 'tide' | 'gale' = 'tide', z = 5): BotView {
  return {
    meId: 'z',
    heroes: [
      {
        id: 'z',
        x: 0,
        z,
        status: 'standing',
        hero,
        hp: 400,
        maxHp: 400,
        qCd: 9,
        eCd: 9,
        level: 1,
        uCd: 99,
      },
    ],
    enemies: enemies.map(([kind, x, ez]) => ({ x, z: ez, state: 'moving', kind })),
    timeSec: 10,
    seed: 1,
    chasing: false,
    map: 'field',
  };
}

describe('ranged bots shoot the priest first', () => {
  it('a priest in range wins over a nearer rusher', () => {
    const c = decide(
      view([
        ['rusher', 0, 9],
        ['priest', 4, 12],
      ]),
      TUNING,
    );
    expect(c.aimX).toBeCloseTo(4);
    expect(c.aimZ).toBeCloseTo(12);
    expect(c.attack).toBe(true);
  });

  it('a priest out of range: the nearest foe as before', () => {
    const c = decide(
      view([
        ['rusher', 0, 9],
        ['priest', 0, 40],
      ]),
      TUNING,
    );
    expect(c.aimZ).toBeCloseTo(9);
  });
});

describe('melee bots chase priests out like mages', () => {
  it('a healthy Gale goes out after a priest past the ring', () => {
    const r = TUNING.ring.radius;
    const c = decide(view([['priest', 0, r + 3]], 'gale', r - 1), TUNING);
    expect(c.chasing).toBe(true);
    expect(c.moveZ).toBeGreaterThan(0.9);
  });
});

describe('the priest chase reaches as far as the archer’s (it holds 10 m out)', () => {
  it('a priest at ring + 11 m is chased; a mage there is not (found in the sim: a lone priest at 28 m)', () => {
    const r = TUNING.ring.radius;
    expect(decide(view([['priest', 0, r + 11]], 'gale', r - 1), TUNING).chasing).toBe(true);
    expect(decide(view([['ranged', 0, r + 11]], 'gale', r - 1), TUNING).chasing).toBe(false);
  });
});
