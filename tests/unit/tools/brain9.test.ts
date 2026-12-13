/**
 * Stage 9 (NOTES.md 2026-12-13, "Stage 9 planning"): bots follow the moved hold point: they
 * overcharge near its wall, drift round it when idle, and head back to it, not to the map centre.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';
import { decide, type BotUnit, type BotView } from '../../../server/src/bots/brain';

const R = TUNING.ring.holdRadius;
const HOLD = { x: 10, z: 10 };

function unit(x: number, z: number): BotUnit {
  return {
    id: 'a',
    x,
    z,
    status: 'standing' as HeroStatus,
    hero: 'bastion',
    hp: 400,
    maxHp: 400,
    qCd: 3,
    eCd: 3,
    level: 1,
    uCd: 0,
  };
}

function view(me: BotUnit, more: Partial<BotView> = {}): BotView {
  return {
    meId: me.id,
    heroes: [me],
    enemies: [],
    timeSec: 0,
    seed: 1,
    chasing: false,
    citadel: { up: true, ocCd: [0, 0, 0, 0] },
    ...more,
  };
}

describe('bot brain: the moved hold point (stage 9)', () => {
  it('overcharges by the moved wall, not by the old centre', () => {
    const at = unit(HOLD.x, HOLD.z - (R + 1));
    expect(decide(view(at, { hold: HOLD }), TUNING).cast).toBe('g');
    expect(decide(view(at), TUNING).cast).not.toBe('g');
    const old = unit(0, -(R + 1));
    expect(decide(view(old, { hold: HOLD }), TUNING).cast).not.toBe('g');
  });

  it('with no hold given it behaves as before (the centre)', () => {
    expect(decide(view(unit(0, -(R + 1))), TUNING).cast).toBe('g');
  });

  it('idle, it drifts toward a spot round the hold point, not round the centre', () => {
    // Its drift spot (seed 1, time 0) lies north of the hold point (z above 10); round the centre it
    // would lie at z about 5, which is below this hero.
    const me = unit(14, 6);
    const c = decide(view(me, { hold: HOLD, citadel: undefined }), TUNING);
    expect(c.moveZ).toBeGreaterThan(0.3);
    expect(decide(view(me, { citadel: undefined }), TUNING).moveZ).toBeLessThan(0.1);
  });

  it('far from the hold point it walks back to it', () => {
    // Inside the ring and near the centre, but 22 m from the hold point: home is the hold point.
    const me = unit(5, -12);
    const c = decide(view(me, { hold: HOLD, citadel: undefined }), TUNING);
    expect(c.moveX).toBeGreaterThan(0);
    expect(c.moveZ).toBeGreaterThan(0.5);
  });
});
