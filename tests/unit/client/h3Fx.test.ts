import { FX } from '@crossfire/shared/rules/fx';
import { TUNING } from '@crossfire/shared/tuning';
import { describe, expect, it } from 'vitest';
import { EffectCues } from '../../../client/src/render/h3Fx';

/** Stage H3: the simple cues for the server's burst, strike, arc, push and trail events. */
interface Shot {
  x: number;
  y: number;
  z: number;
}
const sink = () => {
  const shots: Shot[] = [];
  return { shots, emit: (x: number, y: number, z: number) => void shots.push({ x, y, z }) };
};
const rng = () => 0.5;

describe('effect cues', () => {
  it('a burst rings out to its real 2 m radius', () => {
    const p = sink();
    new EffectCues().add(p, [FX.burst, 4, 1], 1);
    expect(p.shots.length).toBeGreaterThan(8);
    for (const s of p.shots)
      expect(Math.hypot(s.x - 4, s.z - 1)).toBeCloseTo(TUNING.zones.flashpoint.burstRadius, 6);
  });
  it('a trail burns on for 2 s, then stops; clear ends it at once', () => {
    const p = sink();
    const c = new EffectCues();
    c.add(p, [FX.trail, 0, 0, 0, 6], 1);
    p.shots.length = 0;
    c.step(p, 0.5, 1, rng);
    expect(p.shots.length).toBeGreaterThan(0);
    for (const s of p.shots) {
      expect(Math.abs(s.x)).toBeLessThanOrEqual(0.6 + 1e-9);
      expect(s.z).toBeGreaterThanOrEqual(-1e-9);
      expect(s.z).toBeLessThanOrEqual(6 + 1e-9);
    }
    c.step(p, 1.6, 1, rng);
    p.shots.length = 0;
    c.step(p, 0.1, 1, rng);
    expect(p.shots).toHaveLength(0);
    c.add(p, [FX.trail, 0, 0, 0, 6], 1);
    c.clear();
    p.shots.length = 0;
    c.step(p, 0.1, 1, rng);
    expect(p.shots).toHaveLength(0);
  });
  it('junk draws nothing', () => {
    const p = sink();
    new EffectCues().add(p, 'x', 1);
    expect(p.shots).toHaveLength(0);
  });
});

/** Stage H3v: the events' own shapes (bolts, flashes, shake, the push wave). */
describe('effect cues, H3v', () => {
  const stage = () => {
    const calls: [string, ...number[]][] = [];
    return {
      calls,
      bolt: (...a: number[]) => void calls.push(['bolt', ...a]),
      flash: (x: number, y: number, z: number) => void calls.push(['flash', x, y, z]),
      shake: (a: number) => void calls.push(['shake', a]),
      wave: (...a: number[]) => void calls.push(['wave', ...a]),
    };
  };
  const names = (s: ReturnType<typeof stage>) => s.calls.map((c) => c[0]).sort();

  it('a strike is a bolt from the cloud with a flash and a small shake', () => {
    const s = stage();
    new EffectCues(s).add(sink(), [FX.strike, 2, 3], 1);
    expect(names(s)).toEqual(['bolt', 'flash', 'shake']);
    const b = s.calls.find((c) => c[0] === 'bolt')!;
    expect(b[2]).toBeGreaterThan(4);
    expect([b[4], b[6]]).toEqual([2, 3]);
  });
  it('an arc is a thinner bolt between the two, a burst flashes and shakes', () => {
    const s = stage();
    new EffectCues(s).add(sink(), [FX.arc, 0, 0, 2, 0], 1);
    expect(names(s)).toEqual(['bolt']);
    s.calls.length = 0;
    new EffectCues(s).add(sink(), [FX.burst, 4, 1], 1);
    expect(names(s)).toEqual(['flash', 'shake']);
  });
  it('the push wave and its spray go straight away from Tide', () => {
    const s = stage();
    const p = sink();
    new EffectCues(s).add(p, [FX.push, 10, 6, 10, 0], 1);
    expect(s.calls.find((c) => c[0] === 'wave')).toEqual(['wave', 10, 6, 0, 1]);
    for (const shot of p.shots) expect(Math.abs(shot.x - 10)).toBeLessThanOrEqual(TUNING.zones.radius + 1e-9);
  });
  it('cast on her own feet there is no direction to show', () => {
    const s = stage();
    new EffectCues(s).add(sink(), [FX.push, 1, 1, 1, 1], 1);
    expect(s.calls.filter((c) => c[0] === 'wave')).toHaveLength(0);
  });
});
