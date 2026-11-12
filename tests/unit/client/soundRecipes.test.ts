import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { noteFreq, SOUND_NAMES } from '../../../client/src/sound/recipes';

const R = TUNING.client.sound.recipes;

describe('sound recipes (1g.2)', () => {
  it('every sound the game plays has a recipe', () => {
    for (const n of SOUND_NAMES) expect(R[n], n).toBeDefined();
    expect(SOUND_NAMES.length).toBeGreaterThanOrEqual(20);
  });

  it('every recipe is sane: positive length, gain ≤ 1, pitches 20 Hz – 12 kHz, caps ≥ 1', () => {
    for (const [n, r] of Object.entries(R)) {
      expect(r.dur, n).toBeGreaterThan(0);
      expect(r.attack, n).toBeGreaterThan(0);
      expect(r.attack, n).toBeLessThan(r.dur);
      expect(r.gain, n).toBeGreaterThan(0);
      expect(r.gain, n).toBeLessThanOrEqual(1);
      expect(r.cap, n).toBeGreaterThanOrEqual(1);
      expect(r.gap, n).toBeGreaterThanOrEqual(0);
      for (const f of [r.f0, r.f1, ...(r.notes ?? []).map((s) => noteFreq(r.f0, s)), r.filter ?? 1000]) {
        expect(f, n).toBeGreaterThanOrEqual(20);
        expect(f, n).toBeLessThanOrEqual(12000);
      }
    }
  });

  it('notes are semitones: 12 up is an octave', () => {
    expect(noteFreq(440, 12)).toBeCloseTo(880, 6);
    expect(noteFreq(440, 0)).toBe(440);
  });
});
