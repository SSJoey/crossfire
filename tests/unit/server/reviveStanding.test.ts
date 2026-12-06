/**
 * Stage P1a (NOTES.md 2026-12-07, "Stage P1 planning"): revive by standing. A standing hero within
 * the revive radius works on the nearest body with no key; casting and dashing do not stop it;
 * a Flurry (a cutscene) does.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { DT, Sim } from './sim1d';

const T = TUNING.revive;

function downed(): { s: Sim; a: ReturnType<Sim['hero']>; b: ReturnType<Sim['hero']> } {
  const s = new Sim([
    ['a', 'ember'],
    ['b', 'tide'],
  ]);
  const a = s.hero('a');
  const b = s.hero('b');
  a.hp = 0;
  s.tick();
  expect(a.status).toBe('downed');
  return { s, a, b };
}

describe('revive by standing', () => {
  it('a standing hero within the radius revives with no input at all', () => {
    const { s, a, b } = downed();
    b.x = a.x + 1.5;
    b.z = a.z;
    s.run(T.downedReviveSec + 0.3);
    expect(a.status).toBe('standing');
    expect(b.stats.revives).toBe(1);
  });

  it('nothing happens beyond the radius', () => {
    const { s, a, b } = downed();
    b.x = a.x + T.radius + 0.5;
    b.z = a.z;
    s.run(T.downedReviveSec + 0.3);
    expect(a.status).toBe('downed');
    expect(a.reviveProgress).toBe(0);
  });

  it('walking out pauses nothing wrongly: the downed timer resets as before when nobody is near', () => {
    const { s, a, b } = downed();
    b.x = a.x + 1;
    b.z = a.z;
    s.run(1.5);
    expect(a.reviveProgress).toBeGreaterThan(1.3);
    b.x = a.x + 9;
    s.run(0.1);
    expect(a.reviveProgress).toBe(0);
  });

  it('casting does not stop a revive (JCCJ 2026-12-07)', () => {
    const { s, a, b } = downed();
    b.x = a.x + 1;
    b.z = a.z;
    s.run(1);
    s.tick({ b: { cast: 'q', aimX: b.x, aimZ: b.z + 5 } });
    s.tick({ b: { attack: true, aimX: b.x, aimZ: b.z + 5 } });
    s.run(T.downedReviveSec);
    expect(a.status).toBe('standing');
  });

  it('a hero in a Flurry (a cutscene) does not revive', () => {
    const { s, a, b } = downed();
    b.x = a.x + 1;
    b.z = a.z;
    b.away = true;
    s.run(2);
    expect(a.reviveProgress).toBe(0);
  });

  it('a downed or dead hero never revives', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const a = s.hero('a');
    const b = s.hero('b');
    a.hp = 0;
    b.hp = 0;
    b.x = a.x + 0.5;
    b.z = a.z;
    s.tick();
    s.run(T.downedReviveSec + 0.5);
    expect(a.status).not.toBe('standing');
    expect(DT).toBeGreaterThan(0);
  });
});
