/** The support flare: a ping for teammates. Stage 2a: any state, one per 10 s cooldown. */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { DT, Sim, quietTuning } from './sim1d';

function two(t = quietTuning()): Sim {
  return new Sim(
    [
      ['a', 'ember'],
      ['b', 'tide'],
    ],
    t,
  );
}

/** Two heroes; `a` is dead, `b` stands. */
function deadA(t = quietTuning()): Sim {
  const s = two(t);
  const a = s.hero('a');
  a.hp = 0;
  s.tick();
  s.run(TUNING.revive.bleedOutSec + DT);
  expect(a.status).toBe('dead');
  return s;
}

describe('World.flare', () => {
  it('a dead hero places a flare that fades after its duration', () => {
    const s = deadA();
    expect(s.w.flare('a', 5, -6)).toBe(true);
    expect(s.w.flares.count).toBe(1);
    const f = s.w.flares.items[0]!;
    expect(f).toMatchObject({ ownerId: 'a', name: 'a', x: 5, z: -6 });
    expect(f.remaining).toBeCloseTo(TUNING.flare.durationSec, 9);
    s.run(TUNING.flare.durationSec - 0.2);
    expect(s.w.flares.count).toBe(1);
    s.run(0.3);
    expect(s.w.flares.count).toBe(0);
  });

  it('standing and downed heroes can flare too (stage 2a)', () => {
    const s = two();
    expect(s.hero('a').status).toBe('standing');
    expect(s.w.flare('a', 1, 1)).toBe(true);
    s.hero('b').hp = 0;
    s.tick();
    expect(s.hero('b').status).toBe('downed');
    expect(s.w.flare('b', 2, 2)).toBe(true);
    expect(s.w.flares.count).toBe(2);
  });

  it('a second flare within the cooldown is refused; after it, accepted', () => {
    const s = two();
    expect(s.w.flare('a', 1, 1)).toBe(true);
    expect(s.w.flare('a', 2, 2)).toBe(false);
    s.run(TUNING.flare.cooldownSec - 0.5);
    expect(s.w.flare('a', 2, 2)).toBe(false);
    s.run(0.6);
    expect(s.w.flare('a', 2, 2)).toBe(true);
  });

  it('the cooldown is per hero', () => {
    const s = two();
    expect(s.w.flare('a', 1, 1)).toBe(true);
    expect(s.w.flare('b', 1, 1)).toBe(true);
  });

  it('the cooldown counts sim time only: without steps (a pause) it does not run', () => {
    const s = two();
    expect(s.w.flare('a', 1, 1)).toBe(true);
    const cd = s.hero('a').flareCd;
    expect(cd).toBeCloseTo(TUNING.flare.cooldownSec, 9);
    // A paused room doesn't step the world; time passing outside step changes nothing.
    s.now += 60_000;
    expect(s.hero('a').flareCd).toBe(cd);
    expect(s.w.flare('a', 1, 1, true)).toBe(false);
  });

  it('refused while paused', () => {
    const s = two();
    expect(s.w.flare('a', 1, 1, true)).toBe(false);
    expect(s.w.flares.count).toBe(0);
  });

  it('a point off the map is clamped to the 40 m edge; an unknown hero is refused', () => {
    const s = deadA();
    expect(s.w.flare('a', 400, 0)).toBe(true);
    expect(s.w.flares.items[0]!.x).toBeCloseTo(TUNING.ring.mapRadius, 9);
    expect(s.w.flare('nobody', 0, 0)).toBe(false);
  });

  it('a new run clears flares and the cooldown', () => {
    const s = two();
    s.w.flare('a', 1, 1);
    s.w.start(s.now);
    expect(s.w.flares.count).toBe(0);
    expect(s.hero('a').flareCd).toBe(0);
    expect(s.w.flare('a', 1, 1)).toBe(true);
  });
});
