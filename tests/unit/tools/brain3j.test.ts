/**
 * Stage 3j: bots read the Citadel layout's ring (30 m), so their leashes grow with it
 * (NOTES.md 2026-11-30, "Citadel fixes planned": "Bots: they read the layout's ring").
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind } from '@crossfire/shared/types';
import { decide, type BotView } from '../../../server/src/bots/brain';

function view(z: number, citadel: boolean, enemies: [EnemyKind, number, number][] = []): BotView {
  return {
    meId: 'z',
    heroes: [
      {
        id: 'z',
        x: 0,
        z,
        status: 'standing',
        hero: 'gale',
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
    ...(citadel ? { citadel: { up: true, ocCd: [99, 99, 99, 99] } } : {}),
  };
}

describe('bots on the ×1.5 Citadel field', () => {
  it('at 18 m with nothing to do: normal mode walks straight home (past 70% of 20 m); Citadel mode only drifts (inside 70% of 30 m)', () => {
    const home = decide(view(18, false), TUNING);
    expect(home.moveZ).toBeCloseTo(-1, 6);
    expect(home.moveX).toBeCloseTo(0, 6);
    const c = decide(view(18, true), TUNING);
    // The idle drift walks at most at its pace (under full speed).
    expect(Math.hypot(c.moveX, c.moveZ)).toBeLessThan(0.99);
  });

  it('a rusher at 24 m is chased in Citadel mode (inside 85% of 30 m), not in normal mode', () => {
    expect(decide(view(10, false, [['rusher', 0, 24]]), TUNING).moveZ).toBeLessThan(0.5);
    expect(decide(view(10, true, [['rusher', 0, 24]]), TUNING).moveZ).toBeGreaterThan(0.9);
  });
});
