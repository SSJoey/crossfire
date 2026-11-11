/**
 * Audit 2, F2 (low). The ring drain runs in stepHeroes, crates are grabbed in stepCrates, and
 * depleted heroes only went down at the end of the tick. So a hero drained to 0 HP still counted
 * as standing: it took a crate (lost at once when it went down) and a Mending wave cast later in
 * the same hero loop could save it. Depleted heroes now go down straight after stepHeroes, and
 * Mending wave skips heroes on 0 HP (NOTES.md 2026-11-11).
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { DT, Sim, quietTuning } from '../unit/server/sim1d';

/** Quiet, but with the ring drain on (26 HP/s outside the ring). */
function drainTuning() {
  const t = quietTuning();
  t.ring.drainPerSec = TUNING.ring.drainPerSec;
  return t;
}

/** Outside the ring, next to where the crate goes. */
const X = TUNING.ring.radius + 3;

describe('a hero drained to 0 HP this tick (audit 2, F2)', () => {
  it('goes down without taking the crate; the crate stays on the ground', () => {
    const s = new Sim([['a', 'ember']], drainTuning());
    const a = s.hero('a');
    a.x = X;
    a.z = 0;
    a.hp = TUNING.ring.drainPerSec * DT * 0.5;
    s.w.crates.spawn('flak', X + 0.3, 0);
    s.tick();
    expect(a.status).toBe('downed');
    expect(a.crate).toBe('');
    expect(s.w.crates.count).toBe(1);
    expect(s.w.events.some((e) => e.type === 'pickedUp')).toBe(false);
  });

  it('a Mending wave cast later in the same tick does not save them', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['t', 'tide'],
      ],
      drainTuning(),
    );
    const a = s.hero('a');
    const tide = s.hero('t');
    a.x = X;
    a.z = 0;
    a.hp = TUNING.ring.drainPerSec * DT * 0.5;
    tide.x = X;
    tide.z = 1;
    tide.eCd = 0;
    s.tick({ t: { cast: 'e' } });
    expect(tide.eCd).toBeGreaterThan(0);
    expect(a.status).toBe('downed');
    expect(a.hp).toBe(0);
  });

  it('a hero with more than one tick of drain left still takes the crate', () => {
    const s = new Sim([['a', 'ember']], drainTuning());
    const a = s.hero('a');
    a.x = X;
    a.z = 0;
    a.hp = TUNING.ring.drainPerSec * DT * 2;
    s.w.crates.spawn('flak', X + 0.3, 0);
    s.tick();
    expect(a.status).toBe('standing');
    expect(a.crate).toBe('flak');
    expect(s.w.crates.count).toBe(0);
  });
});
