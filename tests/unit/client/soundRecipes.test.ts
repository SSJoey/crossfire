import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { attackSound, endSound, noteFreq, SOUND_NAMES } from '../../../client/src/sound/recipes';
import { HERO_IDS } from '@crossfire/shared/heroes';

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

  it('stage 2d.2: the level-up chime is a rising arpeggio', () => {
    expect(SOUND_NAMES).toContain('levelUp');
    const notes = R.levelUp?.notes ?? [];
    expect(notes.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < notes.length; i++) expect(notes[i]!).toBeGreaterThan(notes[i - 1]!);
  });

  it('notes are semitones: 12 up is an octave', () => {
    expect(noteFreq(440, 12)).toBeCloseTo(880, 6);
    expect(noteFreq(440, 0)).toBe(440);
  });
});

describe('attack sounds by element and style (stage 2c.3, NOTES.md 2026-11-15 answer 8)', () => {
  it('the four Phase 1 heroes keep their sounds; the new four get their own', () => {
    expect(HERO_IDS.map(attackSound)).toEqual([
      'attack.fire',
      'attack.earth',
      'attack.water',
      'attack.air',
      'attack.fire.melee',
      'attack.earth.ranged',
      'attack.water.melee',
      'attack.air.ranged',
    ]);
    for (const id of HERO_IDS) expect(SOUND_NAMES as readonly string[], id).toContain(attackSound(id));
  });
});

describe('the end-of-run sound (3e fix)', () => {
  it('a win plays won; a wipe and a fall play lost', () => {
    expect(endSound('won')).toBe('won');
    expect(endSound('wiped')).toBe('lost');
    expect(endSound('fell')).toBe('lost');
  });
});
