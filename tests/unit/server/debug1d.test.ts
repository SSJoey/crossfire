import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { DEBUG_CRATES_EXTRA } from '../../../server/src/sim/world';
import { DT, Sim, quietTuning } from './sim1d';

describe('debug crate (stage 1d.2, CROSSFIRE_DEBUG only; the room checks the flag)', () => {
  it('drops the chosen crate at the hero, who takes it on the next tick', () => {
    const s = new Sim([['a', 'ember']]);
    s.tick();
    expect(s.w.debugCrate('a', 'mortar')).toBe(true);
    expect(s.w.crates.count).toBe(1);
    const c = s.w.crates.items[0]!;
    expect(c.kind).toBe('mortar');
    expect(c.x).toBeCloseTo(s.hero('a').x, 9);
    expect(c.z).toBeCloseTo(s.hero('a').z, 9);
    s.tick();
    expect(s.hero('a').crate).toBe('mortar');
    expect(s.w.crates.count).toBe(0);
  });

  it('is refused for a downed hero and an unknown hero', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    s.tick();
    expect(s.w.debugCrate('nobody', 'gun')).toBe(false);
    s.hero('b').hp = 0;
    s.tick();
    expect(s.hero('b').status).toBe('downed');
    expect(s.w.debugCrate('b', 'gun')).toBe(false);
    expect(s.w.crates.count).toBe(0);
  });

  it('is limited to one per heroSwitchSec per hero', () => {
    const s = new Sim([['a', 'ember']]);
    s.tick();
    expect(s.w.debugCrate('a', 'gun')).toBe(true);
    expect(s.w.debugCrate('a', 'gun')).toBe(false);
    s.hold(Math.round(TUNING.heroSwitchSec / DT));
    expect(s.w.debugCrate('a', 'flak')).toBe(true);
  });

  it('works with the natural crates on the ground: up to DEBUG_EXTRA crates beyond the cap', () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 0.1;
    t.pickups.crateIntervalMinSec = 0.1;
    t.pickups.crateIntervalMaxSec = 0.1;
    const s = new Sim([['a', 'ember']], t);
    s.hero('a').crate = 'steroids';
    s.hold(10);
    expect(s.w.crates.count).toBe(TUNING.pickups.maxCrates);
    for (let i = 0; i < DEBUG_CRATES_EXTRA; i++) {
      expect(s.w.debugCrate('a', 'gun')).toBe(true);
      s.hold(Math.round(TUNING.heroSwitchSec / DT));
    }
    expect(s.w.crates.count).toBe(TUNING.pickups.maxCrates + DEBUG_CRATES_EXTRA);
    expect(s.w.debugCrate('a', 'gun')).toBe(false);
    // Natural spawns never go past the cap while debug crates lie around.
    s.hero('a').crate = '';
    s.tick();
    s.hero('a').x = 30;
    s.hold(20);
    expect(s.w.crates.count).toBeLessThanOrEqual(TUNING.pickups.maxCrates + DEBUG_CRATES_EXTRA - 1);
  });
});
