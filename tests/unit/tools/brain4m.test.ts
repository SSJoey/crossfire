/**
 * Stage M1: bots and the Mortar Mage (NOTES.md 2026-12-03, "The Mortar Mage", Bots): melee bots
 * chase it out to ring + 18 m, and every bot steps out of a mark about to land.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind } from '@crossfire/shared/types';
import { decide, syncedKind, type BotView } from '../../../server/src/bots/brain';

function view(
  enemies: [EnemyKind, number, number][],
  hero: 'tide' | 'gale' = 'gale',
  z = 5,
  lobs?: { x: number; z: number }[],
): BotView {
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
    lobs,
  };
}

describe('the synced index', () => {
  it('index 9 is the Mortar Mage', () => {
    expect(syncedKind(9)).toBe('mortarMage');
    expect(syncedKind(10)).toBe('rusher');
  });
});

describe('melee bots chase a Mortar Mage out to ring + 18 m', () => {
  const r = TUNING.ring.radius;
  it('chased at ring + 17 m, not at ring + 19 m (a priest holds the shorter leash)', () => {
    expect(decide(view([['mortarMage', 0, r + 17]], 'gale', r - 1), TUNING).chasing).toBe(true);
    expect(decide(view([['mortarMage', 0, r + 19]], 'gale', r - 1), TUNING).chasing).toBe(false);
    expect(decide(view([['priest', 0, r + 17]], 'gale', r - 1), TUNING).chasing).toBe(false);
  });
});

describe('stepping out of a mark', () => {
  it('a bot inside a mark disc walks straight out of it', () => {
    const c = decide(view([['rusher', 0, 40]], 'gale', 5, [{ x: 0, z: 3 }]), TUNING);
    expect(c.moveZ).toBeGreaterThan(0.99);
    expect(Math.abs(c.moveX)).toBeLessThan(0.01);
  });

  it('a mark well away changes nothing', () => {
    const near = decide(view([['rusher', 0, 40]], 'gale', 5, [{ x: 0, z: 30 }]), TUNING);
    const none = decide(view([['rusher', 0, 40]], 'gale', 5), TUNING);
    expect(near.moveX).toBeCloseTo(none.moveX);
    expect(near.moveZ).toBeCloseTo(none.moveZ);
  });
});
