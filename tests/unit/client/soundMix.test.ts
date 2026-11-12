import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { distanceGain, effectiveVolume, pan, Voices } from '../../../client/src/sound/mix';

const S = TUNING.client.sound;

describe('sound mix (1g.2)', () => {
  it('full volume near the camera, fading to silence at `far`', () => {
    expect(distanceGain(0, 0)).toBe(1);
    expect(distanceGain(S.near, 0)).toBe(1);
    expect(distanceGain(0, (S.near + S.far) / 2)).toBeCloseTo(0.5, 9);
    expect(distanceGain(S.far, 0)).toBe(0);
    expect(distanceGain(S.far * 2, S.far)).toBe(0);
  });

  it('pans left and right within ±1', () => {
    expect(pan(0)).toBe(0);
    expect(pan(-S.panWidth / 2)).toBeCloseTo(-0.5, 9);
    expect(pan(S.panWidth * 3)).toBe(1);
    expect(pan(-S.panWidth * 3)).toBe(-1);
  });

  it('volume: 0 when muted, clamped to 0–1, bad values silent', () => {
    expect(effectiveVolume(0.7, false)).toBeCloseTo(0.7, 9);
    expect(effectiveVolume(0.7, true)).toBe(0);
    expect(effectiveVolume(2, false)).toBe(1);
    expect(effectiveVolume(-1, false)).toBe(0);
    expect(effectiveVolume(Number.NaN, false)).toBe(0);
  });
});

describe('voice limits (1g.2)', () => {
  it('at most `cap` of one sound at once; a slot frees when it ends', () => {
    const v = new Voices(24);
    // cap 2, no gap
    for (let i = 0; i < 2; i++) expect(v.tryStart('x', 2, 0, 0, 500)).toBe(true);
    expect(v.tryStart('x', 2, 0, 0, 500)).toBe(false);
    expect(v.tryStart('x', 2, 0, 499, 500)).toBe(false);
    expect(v.tryStart('x', 2, 0, 500, 500)).toBe(true);
  });

  it('at least `gap` ms between two of one sound', () => {
    const v = new Voices(24);
    expect(v.tryStart('hit', 6, 40, 0, 10)).toBe(true);
    expect(v.tryStart('hit', 6, 40, 39, 10)).toBe(false);
    expect(v.tryStart('hit', 6, 40, 40, 10)).toBe(true);
  });

  it('at most `voices` sounds in all', () => {
    const v = new Voices(3);
    expect(v.tryStart('a', 5, 0, 0, 1000)).toBe(true);
    expect(v.tryStart('b', 5, 0, 0, 1000)).toBe(true);
    expect(v.tryStart('c', 5, 0, 0, 1000)).toBe(true);
    expect(v.tryStart('d', 5, 0, 0, 1000)).toBe(false);
    expect(v.active(0)).toBe(3);
    expect(v.active(1000)).toBe(0);
    expect(v.tryStart('d', 5, 0, 1000, 1000)).toBe(true);
  });
});
