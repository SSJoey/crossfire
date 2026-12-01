/**
 * Stage 3l round 2 (NOTES.md 2026-12-01, "Overview closer"): JCCJ found Overview zoomed out too
 * far. On every map it now fits 75% of the drain ring plus its margin, and still zooms out to
 * keep the farthest hero (plus its margin) in view, up to the same cap.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import { fitRadiusFor } from '../../../client/src/render/camera';

const O = TUNING.client.camera.overview;

describe('Overview 25% closer, on every map', () => {
  it('fits 75% of the ring plus its margin', () => {
    expect(O.ringFitShare).toBe(0.75);
    expect(fitRadiusFor(0, TUNING)).toBeCloseTo((TUNING.ring.radius + O.ringMargin) * 0.75, 9);
    for (const [id, citadel] of [
      ['field', true],
      ['gates', true],
      ['coil', true],
      ['gates', false],
    ] as const) {
      const ring = mapLayout(id, TUNING, citadel).ring;
      expect(fitRadiusFor(0, TUNING, ring), id).toBeCloseTo((ring.radius + O.ringMargin) * 0.75, 9);
    }
    // The Coil: about 21 m (was 28.6).
    expect(fitRadiusFor(0, TUNING, mapLayout('coil', TUNING, true).ring)).toBeCloseTo(21.45, 9);
  });

  it('still zooms out for a hero farther out (the hero margin is not scaled), up to the cap', () => {
    expect(fitRadiusFor(18, TUNING)).toBe(18 + O.heroMargin);
    expect(fitRadiusFor(60, TUNING)).toBe(O.maxFitRadius);
  });
});
