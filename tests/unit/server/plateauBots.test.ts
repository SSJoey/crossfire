/** Stage 6a (NOTES.md 2026-12-08): bots use the ramps and walk off the edge only for a body. */
import { describe, expect, it } from 'vitest';
import { isUp } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';
import { decide, type BotUnit, type BotView } from '../../../server/src/bots/brain';

const unit = (id: string, x: number, z: number, status: BotUnit['status'] = 'standing'): BotUnit => ({
  id,
  x,
  z,
  status,
  hero: 'bastion',
  hp: 100,
  maxHp: 100,
  qCd: 5,
  eCd: 5,
  level: 1,
  uCd: 5,
});

const view = (me: BotUnit, others: BotUnit[] = []): BotView => ({
  meId: me.id,
  heroes: [me, ...others],
  enemies: [],
  timeSec: 0,
  seed: 0,
  chasing: false,
  map: 'plateau',
});

describe('bots on the Plateau', () => {
  it('walk off the edge to reach a downed teammate below', () => {
    const c = decide(view(unit('a', 0, 15.8), [unit('b', 0, 19, 'downed')]), TUNING);
    expect(c.moveZ).toBeGreaterThan(0.9);
  });

  it('keep walking to a body near them but below the cliff', () => {
    const c = decide(view(unit('a', 0, 15.9), [unit('b', 0, 16.8, 'downed')]), TUNING);
    expect(Math.hypot(c.moveX, c.moveZ)).toBeGreaterThan(0.5);
  });

  it('go round by a ramp to a body on the top', () => {
    const c = decide(view(unit('a', 0, 19), [unit('b', 0, 14, 'downed')]), TUNING);
    // Not straight at the cliff: sideways to a ramp's foot.
    expect(Math.abs(c.moveX)).toBeGreaterThan(0.5);
  });

  it('never step off the edge while backing away from an enemy', () => {
    const v = view(unit('a', 0, 15.9));
    v.enemies = [{ x: 0, z: 14.5, state: 'moving', kind: 'rusher' }];
    v.heroes[0]!.hero = 'ember';
    const c = decide(v, TUNING);
    const z = 15.9 + c.moveZ * 0.5;
    const x = c.moveX * 0.5;
    expect(isUp(x, z)).toBe(true);
  });
});

describe('a melee bot with a skeleton just across a cliff', () => {
  it('walks round to it instead of standing there', () => {
    const v = view(unit('a', -10.49, 15));
    v.enemies = [{ x: -9.01, z: 16.26, state: 'moving', kind: 'rusher' }];
    const c = decide(v, TUNING);
    expect(Math.hypot(c.moveX, c.moveZ)).toBeGreaterThan(0.5);
  });
});
