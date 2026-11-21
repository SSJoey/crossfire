/**
 * Stage 3b: bots overcharge when already in range and ready (NOTES.md 2026-11-21, "Phase 3
 * planning session" answer 17 and "Stage 3b planning" answer 4); they never walk there for it.
 */
import { describe, expect, it } from 'vitest';
import { elementIndex, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';
import { decide, type BotUnit, type BotView } from '../../../server/src/bots/brain';

const R = TUNING.ring.holdRadius;

function unit(x: number, z: number, hero: HeroId, more: Partial<BotUnit> = {}): BotUnit {
  return {
    id: 'a',
    x,
    z,
    status: 'standing' as HeroStatus,
    hero,
    hp: 400,
    maxHp: 400,
    qCd: 3,
    eCd: 3,
    level: 1,
    uCd: 0,
    ...more,
  };
}

function view(me: BotUnit, citadel: BotView['citadel']): BotView {
  return { meId: me.id, heroes: [me], enemies: [], timeSec: 0, seed: 1, chasing: false, citadel };
}

const ready = { up: true, ocCd: [0, 0, 0, 0] };

describe('bot brain: the overcharge (stage 3b)', () => {
  it('in range and ready: G', () => {
    for (const hero of ['ember', 'bastion', 'tide', 'gale', 'zephyr'] as HeroId[])
      expect(decide(view(unit(0, -(R + 1), hero), ready), TUNING).cast).toBe('g');
  });

  it('not out of range, on its element cooldown, downed, or with no citadel', () => {
    expect(
      decide(view(unit(0, -(R + TUNING.citadel.overcharge.range + 1), 'ember'), ready), TUNING).cast,
    ).not.toBe('g');
    const cd = [0, 0, 0, 0];
    cd[elementIndex('fire')] = 5;
    expect(decide(view(unit(0, -(R + 1), 'ember'), { up: true, ocCd: cd }), TUNING).cast).not.toBe('g');
    // Another element's cooldown doesn't hold it.
    expect(decide(view(unit(0, -(R + 1), 'tide'), { up: true, ocCd: cd }), TUNING).cast).toBe('g');
    expect(decide(view(unit(0, -(R + 1), 'ember', { status: 'downed' }), ready), TUNING).cast).not.toBe('g');
    expect(decide(view(unit(0, -(R + 1), 'ember'), undefined), TUNING).cast).not.toBe('g');
    expect(decide(view(unit(0, -(R + 1), 'ember'), { up: false, ocCd: [0, 0, 0, 0] }), TUNING).cast).not.toBe(
      'g',
    );
  });

  it('does not change where the bot walks', () => {
    const me = unit(0, -(R + 1), 'ember', { status: 'standing' });
    const a = decide(view(me, ready), TUNING);
    const b = decide(view(me, undefined), TUNING);
    expect([a.moveX, a.moveZ]).toEqual([b.moveX, b.moveZ]);
  });
});
