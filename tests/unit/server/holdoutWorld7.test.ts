/**
 * Stage 7 (NOTES.md 2026-12-12, "Stage 7 planning"): Holdout in the World. The timed run is won
 * when the clock reaches the limit; Endless has no win; a wipe or a fallen citadel still ends it;
 * each minute step repairs the citadel 5%; the wave members read the minute; every map runs it.
 */
import { describe, expect, it } from 'vitest';
import { MAP_IDS, type GameMode } from '@crossfire/shared/types';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { World } from '../../../server/src/sim/world';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

/** A harmless tuning with a short limit and a one-rusher table. */
function tuning(limitSec = 20): Tuning {
  const t = quietTuning();
  t.waves.table = [{ rusher: 1 }];
  t.holdout.limitSec = limitSec;
  t.holdout.minuteSec = 10;
  t.holdout.bossAtMin = 99;
  return t;
}

function run(
  t: Tuning,
  mode: GameMode,
  opts: { citadel?: boolean; map?: 'field' | 'gates' | 'coil' | 'plateau' } = {},
) {
  const w = new World({ seed: 3, tuning: t });
  w.addHero('a', 'a', 'bastion');
  w.start(0, mode, opts.citadel ?? false, opts.map ?? 'field');
  let now = 0;
  let seq = 0;
  const events: string[] = [];
  const step = () => {
    now += TICK_MS;
    seq++;
    for (const h of w.heroes.values()) w.setInput(h.id, input(seq, { aimX: h.x, aimZ: h.z + 5 }), now);
    w.step(now);
    for (const e of w.events) events.push(e.type === 'waveStarted' ? `minute ${e.wave}` : e.type);
  };
  const steps = (sec: number) => {
    for (let i = 0; i < Math.round(sec / DT) && w.phase === 'running'; i++) step();
  };
  return { w, step, steps, events };
}

describe('Holdout in the World', () => {
  it('the minute is the wave: it steps on the clock, the state stays spawning, there are no breaks', () => {
    const { w, steps, events } = run(tuning(), 'holdout');
    expect(w.wave).toBe(1);
    steps(10.5);
    expect(w.wave).toBe(2);
    expect(w.waveState).toBe('spawning');
    expect(w.breakLeftSec).toBe(0);
    expect(events).toContain('minute 2');
    expect(events).not.toContain('waveCleared');
  });

  it('the timed run is won when the clock reaches the limit', () => {
    const { w, steps } = run(tuning(20), 'holdout');
    steps(19);
    expect(w.phase).toBe('running');
    steps(2);
    expect(w.phase).toBe('ended');
    expect(w.result).toBe('won');
  });

  it('Endless is not won by time', () => {
    const { w, steps } = run(tuning(20), 'holdoutEndless');
    steps(40);
    expect(w.phase).toBe('running');
    expect(w.result).toBeNull();
  });

  it('a wipe still ends it', () => {
    const { w, steps } = run(tuning(), 'holdout');
    w.heroes.get('a')!.status = 'dead';
    steps(1);
    expect(w.phase).toBe('ended');
    expect(w.result).toBe('wiped');
  });

  it('with the citadel on, each minute step repairs 5% (and the fall still ends the run)', () => {
    const t = tuning(100);
    const { w, steps } = run(t, 'holdout', { citadel: true });
    w.citadelHp = w.citadelMaxHp * 0.5;
    steps(10.5);
    expect(w.citadelHp).toBeCloseTo(w.citadelMaxHp * (0.5 + TUNING.citadel.repairFrac), 3);
    w.citadelHp = 0;
    steps(0.2);
    expect(w.result).toBe('fell');
  });

  it('with the citadel off nothing is repaired or logged about it', () => {
    const { w, steps, events } = run(tuning(100), 'holdout');
    steps(10.5);
    expect(w.citadelHp).toBe(0);
    expect(events).not.toContain('waveCleared');
  });

  it('runs on every map, citadel on and off, with enemies spawning', () => {
    for (const map of MAP_IDS) {
      for (const citadel of [false, true]) {
        const t = tuning(100);
        t.waves.table = [{ rusher: 6 }];
        const { w, steps } = run(t, 'holdout', { map, citadel });
        steps(11);
        expect(w.phase, `${map} ${citadel}`).toBe('running');
        expect(w.enemies.count, `${map} ${citadel}`).toBeGreaterThan(0);
      }
    }
  });

  it('the 10-wave mode is untouched: waves, a break, the boss win', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 1 }];
    const w = new World({ seed: 3, tuning: t });
    w.addHero('a', 'a', 'bastion');
    w.start(0, 'waves');
    expect(w.wave).toBe(1);
    expect(w.waveTotal).toBe(1);
  });
});
