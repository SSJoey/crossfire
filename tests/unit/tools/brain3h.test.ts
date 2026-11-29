/**
 * Stage 3h: bots and the new enemies (NOTES.md 2026-11-29, "Stage 3h planning"): unchanged, except
 * Zephyr's Wind wall now also goes up against an archer.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind } from '@crossfire/shared/types';
import { decide, type BotView } from '../../../server/src/bots/brain';

function view(kind: EnemyKind, at: [number, number] = [0, 12], facing?: number): BotView {
  return {
    meId: 'z',
    heroes: [
      {
        id: 'z',
        x: 0,
        z: 5,
        status: 'standing',
        hero: 'zephyr',
        hp: 300,
        maxHp: 300,
        qCd: 9,
        eCd: 0,
        level: 1,
        uCd: 99,
      },
    ],
    enemies: [{ x: at[0], z: at[1], state: 'moving', kind, facing }],
    timeSec: 10,
    seed: 1,
    chasing: false,
    map: 'field',
  };
}

describe('Zephyr bots wall off shooters', () => {
  it('against a mage and against an archer, but not a shieldbearer', () => {
    expect(decide(view('ranged'), TUNING).cast).toBe('e');
    expect(decide(view('archer'), TUNING).cast).toBe('e');
    expect(decide(view('shield'), TUNING).cast).not.toBe('e');
  });
});

describe('melee bots chase archers out like mages', () => {
  it('a healthy Gale goes out after an archer past the ring', () => {
    const r = TUNING.ring.radius;
    const v = view('archer', [0, r + 3]);
    v.heroes[0] = { ...v.heroes[0]!, hero: 'gale', z: r - 1, hp: 400, maxHp: 400, eCd: 9 };
    const c = decide(v, TUNING);
    expect(c.chasing).toBe(true);
    expect(c.moveZ).toBeGreaterThan(0.9);
  });
});

describe('the archer chase reaches further (it holds 12 m out, the mage 9)', () => {
  it('an archer at ring + 11 m is chased; a mage there is not', () => {
    const r = TUNING.ring.radius;
    const go = (kind: EnemyKind) => {
      const v = view(kind, [0, r + 11]);
      v.heroes[0] = { ...v.heroes[0]!, hero: 'gale', z: r - 1, hp: 400, maxHp: 400, eCd: 9 };
      return decide(v, TUNING).chasing;
    };
    expect(go('archer')).toBe(true);
    expect(go('ranged')).toBe(false);
  });
});

describe('ranged bots strafe round a shieldbearer that faces them', () => {
  // The bot at (0, 5); a shieldbearer at (0, 11) facing −z (at the bot): facing = atan2(0, −1) = π.
  function tide(facing: number) {
    const v = view('shield', [0, 11], facing);
    v.heroes[0] = { ...v.heroes[0]!, hero: 'tide', eCd: 9 };
    return decide(v, TUNING);
  }

  it('facing it: mostly sideways, still shooting', () => {
    const c = tide(Math.PI);
    expect(Math.abs(c.moveX)).toBeGreaterThan(0.7);
    expect(c.attack).toBe(true);
  });

  it('facing away: no strafe', () => {
    const c = tide(0);
    expect(Math.abs(c.moveX)).toBeLessThan(0.7);
  });
});
