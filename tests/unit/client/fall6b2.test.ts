/**
 * Stage 6b2 (NOTES.md "Stage 6b2 planning"): the falling cue. A unit whose drawn ground drops more
 * than 1 m between frames falls: drawn height (drop) × (1 − t²) over 0.35 s. A skeleton tips 20°
 * outward and lands with a squash (and the game's dust and thud); a hero only drops. The sideways
 * motion is the server's (JCCJ 2026-12-11: drop only).
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { Fall } from '../../../client/src/render/fall';

const F = TUNING.client.plateau.fall;
const H = TUNING.client.plateau.height;
const DT = 1 / 60;

describe('Fall', () => {
  it('stays still on level ground and on the first frame', () => {
    const f = new Fall(true);
    f.step(DT, H);
    expect(f.y).toBe(0);
    f.step(DT, H);
    expect(f.y).toBe(0);
    expect(f.falling).toBe(false);
  });

  it('a 2 m drop eases in: 2 × (1 − t²) over 0.35 s, then lands once', () => {
    const f = new Fall(true);
    f.step(DT, H);
    f.step(0, 0);
    expect(f.falling).toBe(true);
    expect(f.y).toBeCloseTo(H, 5);
    f.step(F.sec / 2, 0);
    expect(f.y).toBeCloseTo(H * (1 - 0.25), 5);
    expect(f.landed).toBe(false);
    f.step(F.sec / 2, 0);
    expect(f.y).toBe(0);
    expect(f.landed).toBe(true);
    expect(f.falling).toBe(false);
    f.step(DT, 0);
    expect(f.landed).toBe(false);
  });

  it('a skeleton tips outward up to 20°; a hero does not tip', () => {
    const s = new Fall(true);
    const h = new Fall(false);
    for (const f of [s, h]) {
      f.step(DT, H);
      f.step(0, 0);
      f.step(F.sec * 0.99, 0);
    }
    expect(s.tip).toBeGreaterThan(0);
    expect(s.tip).toBeLessThanOrEqual((F.tipDeg * Math.PI) / 180 + 1e-9);
    expect(h.tip).toBe(0);
  });

  it('a skeleton squashes for 0.1 s after landing; a hero does not', () => {
    const s = new Fall(true);
    const h = new Fall(false);
    for (const f of [s, h]) {
      f.step(DT, H);
      f.step(0, 0);
      f.step(F.sec, 0);
    }
    expect(s.squash).toBeCloseTo(F.squash, 5);
    expect(h.squash).toBe(1);
    s.step(F.squashSec / 2, 0);
    expect(s.squash).toBeGreaterThan(F.squash);
    expect(s.squash).toBeLessThan(1);
    s.step(F.squashSec, 0);
    expect(s.squash).toBe(1);
  });

  it('walking down a ramp, or stepping up, never starts a fall', () => {
    const f = new Fall(true);
    let y = H;
    f.step(DT, y);
    // 0.162 m per m at 5 m/s: 0.0135 m a frame.
    while (y > 0) {
      y = Math.max(0, y - 0.0135);
      f.step(DT, y);
      expect(f.falling).toBe(false);
    }
    f.step(DT, H);
    expect(f.falling).toBe(false);
    expect(f.y).toBe(0);
  });

  it('a smaller step (under 1 m) snaps, as before', () => {
    const f = new Fall(true);
    f.step(DT, 0.8);
    f.step(DT, 0);
    expect(f.falling).toBe(false);
  });

  it('reset forgets the last ground (a unit taken from the pool)', () => {
    const f = new Fall(true);
    f.step(DT, H);
    f.reset();
    f.step(DT, 0);
    expect(f.falling).toBe(false);
  });
});
