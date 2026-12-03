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
  it('a strike falls from the cloud to the enemy; an arc runs between two', () => {
    const p = sink();
    const c = new EffectCues();
    c.add(p, [FX.strike, 2, 2], 1);
    expect(Math.max(...p.shots.map((s) => s.y))).toBeGreaterThan(4);
    expect(p.shots.every((s) => s.x === 2 && s.z === 2)).toBe(true);
    p.shots.length = 0;
    c.add(p, [FX.arc, 0, 0, 2, 0], 1);
    expect(p.shots.every((s) => s.z === 0 && s.x >= 0 && s.x <= 2)).toBe(true);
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
