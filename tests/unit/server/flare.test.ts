/** Stage 1f: the support flare, a ping for teammates (dead players only, once per wave). */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { DT, Sim, quietTuning } from './sim1d';

/** Two heroes; `a` is dead, `b` stands. */
function deadA(t = quietTuning()): Sim {
  const s = new Sim(
    [
      ['a', 'ember'],
      ['b', 'tide'],
    ],
    t,
  );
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

  it('only one per wave: a second one in the same wave is refused', () => {
    const s = deadA();
    expect(s.w.flare('a', 1, 1)).toBe(true);
    expect(s.w.flare('a', 2, 2)).toBe(false);
    s.run(TUNING.flare.durationSec + 1);
    expect(s.w.flare('a', 2, 2)).toBe(false);
  });

  it('the next wave allows another', () => {
    const t = quietTuning();
    // Empty waves: each clears at once, and the next follows a 5 s break.
    t.waves.table = Array.from({ length: 100 }, () => ({}));
    t.waves.breakSec = 5;
    const s = deadA(t);
    const w0 = s.w.wave;
    expect(s.w.flare('a', 1, 1)).toBe(true);
    let guard = 0;
    while (s.w.wave === w0 && guard++ < 400) s.tick();
    expect(s.w.wave).toBe(w0 + 1);
    expect(s.w.flare('a', 1, 1)).toBe(true);
  });

  it('standing and downed heroes cannot flare', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    expect(s.w.flare('a', 1, 1)).toBe(false);
    s.hero('a').hp = 0;
    s.tick();
    expect(s.hero('a').status).toBe('downed');
    expect(s.w.flare('a', 1, 1)).toBe(false);
    expect(s.w.flares.count).toBe(0);
  });

  it('a point off the map is clamped to the 40 m edge; an unknown hero is refused', () => {
    const s = deadA();
    expect(s.w.flare('a', 400, 0)).toBe(true);
    expect(s.w.flares.items[0]!.x).toBeCloseTo(TUNING.ring.mapRadius, 9);
    expect(s.w.flare('nobody', 0, 0)).toBe(false);
  });

  it('a new run clears flares and the per-wave limit', () => {
    const s = deadA();
    s.w.flare('a', 1, 1);
    s.w.start(s.now);
    expect(s.w.flares.count).toBe(0);
    expect(s.hero('a').lastFlareWave).toBe(0);
  });
});
