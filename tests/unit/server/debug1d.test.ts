import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { DEBUG_CRATES_EXTRA } from '../../../server/src/sim/world';
import { DT, Sim, quietTuning } from './sim1d';

/** Waves with minions (harmless), so a wave is still running when the debug key is pressed. */
function waveTuning() {
  const t = quietTuning();
  t.waves.base = TUNING.waves.base;
  t.waves.growth = TUNING.waves.growth;
  return t;
}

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

  it('is refused for a downed hero, an unknown hero, outside a run and during an intermission', () => {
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
    expect(s.w.debugIntermission('a')).toBe(true);
    expect(s.w.debugCrate('a', 'gun')).toBe(false);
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

describe('debug intermission (stage 1d.2)', () => {
  it('mid-wave: clears the enemies, ends the wave and starts an intermission with offers', () => {
    const s = new Sim([['a', 'ember']], waveTuning());
    s.hold(40);
    expect(s.w.waveState).toBe('spawning');
    expect(s.w.enemies.count).toBeGreaterThan(0);
    const kills = s.w.kills;
    expect(s.w.debugIntermission('a')).toBe(true);
    expect(s.w.waveState).toBe('intermission');
    expect(s.w.enemies.count).toBe(0);
    expect(s.w.kills).toBe(kills);
    expect(s.w.intermissionLeft).toBeCloseTo(TUNING.intermission.pickSec, 9);
    expect(s.hero('a').offers.length).toBe(3);
    expect(s.w.events).toContainEqual({ type: 'waveCleared', wave: 1 });
    expect(s.w.events).toContainEqual({ type: 'intermissionStarted', wave: 1 });
  });

  it('the next wave follows the intermission as usual', () => {
    const s = new Sim([['a', 'ember']], waveTuning());
    s.tick();
    s.w.debugIntermission('a');
    expect(s.w.choosePassive('a', 0)).toBe(true);
    s.tick();
    expect(s.w.waveState).toBe('spawning');
    expect(s.w.wave).toBe(2);
  });

  it('is refused during an intermission, for an unknown hero, and more than once per heroSwitchSec', () => {
    const s = new Sim([['a', 'ember']], waveTuning());
    s.tick();
    expect(s.w.debugIntermission('nobody')).toBe(false);
    expect(s.w.debugIntermission('a')).toBe(true);
    expect(s.w.debugIntermission('a')).toBe(false);
    s.w.choosePassive('a', 0);
    s.tick();
    expect(s.w.waveState).toBe('spawning');
    // The switch cooldown is still running (it only ticks while heroes step).
    expect(s.w.debugIntermission('a')).toBe(false);
    s.hold(Math.round(TUNING.heroSwitchSec / DT));
    expect(s.w.debugIntermission('a')).toBe(true);
  });

  it('works for a downed or dead player too (they still pick)', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
      ],
      waveTuning(),
    );
    s.hero('b').hp = 0;
    s.tick();
    expect(s.w.debugIntermission('b')).toBe(true);
    expect(s.hero('b').offers.length).toBe(3);
  });
});
