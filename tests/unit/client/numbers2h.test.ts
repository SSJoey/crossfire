import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import {
  numberCap,
  numberClass,
  numberFrame,
  numberPx,
  NumberPool,
  unpackNumbers,
  type NumberSink,
} from '../../../client/src/hud/numbers';

const N = TUNING.client.numbers;

function sink(): NumberSink & { log: string[] } {
  const log: string[] = [];
  return {
    log,
    dealt: (uid, a) => log.push(`d ${uid} ${a}`),
    taken: (a) => log.push(`t ${a}`),
    healed: (id, a) => log.push(`h ${id} ${a}`),
  };
}

describe('damage numbers, the client (2h.2)', () => {
  it('tuning starting values (NOTES.md 2026-11-18 and 2026-11-19)', () => {
    expect(N.riseM).toBe(1);
    expect(N.lifeSec).toBe(0.8);
    expect(N.cap).toBe(40);
    expect(N.capLow).toBe(20);
    expect(N.minPx).toBe(18);
    expect(N.maxPx).toBe(30);
    expect(N.jitterM).toBe(0.4);
  });

  it('the font grows with log10 of the amount, 18 to 30 px (P1a, Medium)', () => {
    expect(numberPx(1)).toBe(18);
    expect(numberPx(9)).toBe(18);
    expect(numberPx(100)).toBe(24);
    expect(numberPx(1000)).toBe(30);
    expect(numberPx(1e6)).toBe(30);
    expect(numberPx(0)).toBe(18);
    expect(numberPx(Number.NaN)).toBe(18);
    expect(numberPx(30)).toBeGreaterThan(18);
    expect(numberPx(30)).toBeLessThan(24);
  });

  it('colour class by kind; cap by tier (Low 20, else 40)', () => {
    expect(numberClass('dealt')).toBe('dmg-num dealt');
    expect(numberClass('taken')).toBe('dmg-num taken');
    expect(numberClass('healed')).toBe('dmg-num healed');
    expect(numberCap('low')).toBe(20);
    expect(numberCap('medium')).toBe(40);
    expect(numberCap('high')).toBe(40);
  });

  it('rises 1 m over 0.8 s and fades out', () => {
    const f = { rise: 0, opacity: 0 };
    expect(numberFrame(0, f)).toBe(true);
    expect(f.rise).toBe(0);
    expect(f.opacity).toBe(1);
    numberFrame(0.4, f);
    expect(f.rise).toBeGreaterThan(0.4);
    expect(f.rise).toBeLessThan(1);
    expect(f.opacity).toBeGreaterThan(0);
    numberFrame(0.79, f);
    expect(f.opacity).toBeLessThan(0.2);
    expect(f.rise).toBeLessThanOrEqual(1);
    expect(numberFrame(0.8, f)).toBe(false);
    expect(numberFrame(5, f)).toBe(false);
  });

  it('unpacks dealt, taken and healed; skips bad pairs and tiny amounts', () => {
    const s = sink();
    unpackNumbers({ d: [7, 24, 9, 300], t: 12, h: ['abc', 15] }, s);
    expect(s.log).toEqual(['d 7 24', 'd 9 300', 't 12', 'h abc 15']);

    const b = sink();
    unpackNumbers(
      {
        d: [1, 0.2, 2, Number.NaN, 3, -5, 4] as number[],
        t: 0.3,
        h: [5, 10, 'x', 'y', 'ok', 8] as (string | number)[],
      },
      b,
    );
    expect(b.log).toEqual(['h ok 8']);
    const c = sink();
    unpackNumbers({} as never, c);
    unpackNumbers(null as never, c);
    unpackNumbers({ d: 'nope', h: 3, t: 'x' } as never, c);
    expect(c.log).toEqual([]);
  });

  it('the pool: one slot per number, the sideways jitter, the oldest reused when full', () => {
    const p = new NumberPool(N.cap, () => 1);
    p.setCap(3);
    const a = p.spawn('dealt', 24, 1, 2, 3, 0);
    expect(a).toBe(0);
    const s = p.slots[a]!;
    expect(s.text).toBe('-24');
    expect(s.px).toBe(numberPx(24));
    expect(s.x).toBeCloseTo(1 + N.jitterM);
    expect(s.y).toBe(2);
    expect(s.z).toBe(3);
    expect(s.live).toBe(true);
    p.spawn('taken', 5, 0, 0, 0, 0.1);
    p.spawn('healed', 5, 0, 0, 0, 0.2);
    expect(p.slots[1]!.text).toBe('-5');
    expect(p.slots[2]!.text).toBe('+5');
    expect(p.liveCount).toBe(3);
    // Full: the oldest (slot 0) is reused.
    expect(p.spawn('dealt', 99, 0, 0, 0, 0.3)).toBe(0);
    expect(p.slots[0]!.text).toBe('-99');
    expect(p.liveCount).toBe(3);
    expect(p.spawned).toBe(4);
    // Jitter spans both sides.
    const q = new NumberPool(N.cap, () => 0);
    q.spawn('dealt', 1, 0, 0, 0, 0);
    expect(q.slots[0]!.x).toBeCloseTo(-N.jitterM);
  });

  it('the pool: nothing under 0.5, nothing when off; finished numbers free their slot', () => {
    const p = new NumberPool(N.cap, () => 0.5);
    expect(p.spawn('dealt', 0.4, 0, 0, 0, 0)).toBe(-1);
    p.enabled = false;
    expect(p.spawn('dealt', 50, 0, 0, 0, 0)).toBe(-1);
    expect(p.spawned).toBe(0);
    p.enabled = true;
    const i = p.spawn('dealt', 50, 0, 0, 0, 0);
    expect(p.liveCount).toBe(1);
    p.expire(i);
    expect(p.liveCount).toBe(0);
    expect(p.spawn('dealt', 50, 0, 0, 0, 1)).toBe(i);
  });

  it('a lower cap (Low tier) frees the slots above it; clear frees all', () => {
    const p = new NumberPool(N.cap, () => 0.5);
    for (let i = 0; i < 30; i++) p.spawn('dealt', 10, 0, 0, 0, i);
    expect(p.liveCount).toBe(30);
    p.setCap(numberCap('low'));
    expect(p.liveCount).toBe(20);
    for (let i = 0; i < 10; i++) p.spawn('dealt', 10, 0, 0, 0, 100 + i);
    expect(p.liveCount).toBe(20);
    expect(p.slots.slice(20).some((s) => s.live)).toBe(false);
    p.setCap(999);
    expect(p.cap).toBe(N.cap);
    p.clear();
    expect(p.liveCount).toBe(0);
  });
});
