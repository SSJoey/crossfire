/**
 * Audit 4, B2 (NOTES.md 2026-11-19): in endless, a summed damage number still under 0.5 when its
 * window closed was carried forever, so dead enemies' sums piled up in the ledger (about 3,600
 * per hour at 8 players), each walked every tick. Now a sum carries once at most, then goes.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { NumberLedger } from '../../server/src/sim/numbers';

const DT = 1 / 20;

function run(l: NumberLedger, from: number, sec: number): number {
  let t = from;
  for (let k = 0; k < Math.round(sec / DT); k++) {
    t += DT;
    l.flush(t);
  }
  return t;
}

describe('audit 4, B2: the damage-number ledger does not grow with dead enemies', () => {
  it('1,000 enemies each hit once for under 0.5 (then dead): nothing pending a second later', () => {
    const l = new NumberLedger(TUNING);
    let t = 0;
    for (let uid = 1; uid <= 1000; uid++) {
      l.dealt('a', uid, 0.2, false);
      l.healed('a', `h${uid}`, 0.1, false);
      t = run(l, t, DT);
    }
    expect(l.pending).toBeGreaterThan(0);
    run(l, t, 3 * TUNING.numbers.windowSec);
    expect(l.pending).toBe(0);
  });

  it('a sum under 0.5 still carries once: 0.3 then 0.3 shows a 1', () => {
    const l = new NumberLedger(TUNING);
    const shown: number[] = [];
    let t = 0;
    l.dealt('a', 7, 0.3, false);
    for (let k = 0; k < 20; k++) {
      t += DT;
      if (k === 9) l.dealt('a', 7, 0.3, false);
      l.flush(t);
      const o = l.out.get('a');
      if (o) shown.push(...o.d);
    }
    expect(shown).toEqual([7, 1]);
    expect(l.pending).toBe(0);
  });

  it('taken: a lone 0.2 is dropped after one carry, not kept for the rest of the run', () => {
    const l = new NumberLedger(TUNING);
    l.taken('a', 0.2, false);
    run(l, 0, 3 * TUNING.numbers.windowSec);
    expect(l.pending).toBe(0);
    expect(l.out.size).toBe(0);
  });
});
