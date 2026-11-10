import { describe, expect, it } from 'vitest';
import { DT, input, Sim, TICK_MS } from './sim1d';

/**
 * A click must not be lost when two inputs land in one tick (a slow client frame, or network
 * jitter): the attack press is latched until the next tick, like casts (found in 1d.2).
 */
function twoInputsThenStep(s: Sim, id: string, first: boolean, second: boolean): void {
  const h = s.hero(id);
  const base = { aimX: h.x, aimZ: h.z + 5 };
  s.now += TICK_MS;
  s.w.setInput(id, input(1000, { ...base, attack: first }), s.now - 10);
  s.w.setInput(id, input(1001, { ...base, attack: second }), s.now - 5);
  s.w.step(s.now);
}

describe('the attack press is latched until the next tick', () => {
  it('press then release in one tick still makes a basic attack', () => {
    const s = new Sim([['a', 'ember']]);
    s.tick();
    const seq = s.hero('a').actSeq;
    twoInputsThenStep(s, 'a', true, false);
    expect(s.hero('a').act).toBe('attack');
    expect(s.hero('a').actSeq).not.toBe(seq);
  });

  it('press then release in one tick marks an armed mortar', () => {
    const s = new Sim([['a', 'tide']]);
    s.hero('a').crate = 'mortar';
    s.tick({ a: { cast: 'r' } });
    expect(s.hero('a').armed).toBe('mortar');
    twoInputsThenStep(s, 'a', true, false);
    expect(s.hero('a').armed).toBe('');
    expect(s.w.shells.count).toBe(3);
  });

  it('the latch lasts one tick only: no second attack without a new press', () => {
    const s = new Sim([['a', 'ember']]);
    s.tick();
    twoInputsThenStep(s, 'a', true, false);
    const seq = s.hero('a').actSeq;
    // Long enough for the attack cooldown, with attack released.
    s.hold(Math.ceil(1 / DT));
    expect(s.hero('a').actSeq).toBe(seq);
  });

  it('a press during an intermission is dropped, not saved for the next wave', () => {
    const s = new Sim([['a', 'ember']]);
    s.tick();
    s.w.debugIntermission('a');
    twoInputsThenStep(s, 'a', true, false);
    s.w.choosePassive('a', 0);
    const seq = s.hero('a').actSeq;
    s.tick();
    expect(s.w.waveState).toBe('spawning');
    s.tick();
    expect(s.hero('a').actSeq).toBe(seq);
  });
});
