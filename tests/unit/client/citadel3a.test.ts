/**
 * Stage 3a, client: the citadel bar, the under-attack arrow, the mode names, the end screen and
 * own-hero prediction against the citadel (NOTES.md 2026-11-21).
 */
import { describe, expect, it } from 'vitest';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { TUNING } from '@crossfire/shared/tuning';
import { citadelBarView, edgeArrow, markerActive } from '../../../client/src/hud/citadel';
import { endScreenText, hostEndLine } from '../../../client/src/hud/end';
import { lobbyModeLine, modeName } from '../../../client/src/hud/mode';
import { Predictor } from '../../../client/src/net/prediction';

describe('the citadel bar', () => {
  it('hidden with the citadel off', () => {
    expect(citadelBarView(false, 0, 0)).toBeNull();
  });

  it('full, empty and a rounding case (health rounds up, so 0 only when it fell)', () => {
    expect(citadelBarView(true, 2000, 2000)).toEqual({ frac: 1, text: '2000 / 2000' });
    expect(citadelBarView(true, 0, 2000)).toEqual({ frac: 0, text: '0 / 2000' });
    expect(citadelBarView(true, 0.2, 2000)!.text).toBe('1 / 2000');
    expect(citadelBarView(true, 1000, 2000)!.frac).toBeCloseTo(0.5, 9);
  });

  it('bad synced numbers never break it', () => {
    expect(citadelBarView(true, 5000, 2000)!.frac).toBe(1);
    expect(citadelBarView(true, -3, 2000)!.frac).toBe(0);
    expect(citadelBarView(true, 10, 0)).toEqual({ frac: 0, text: '0 / 0' });
  });
});

describe('the under-attack arrow', () => {
  const W = 1000;
  const H = 600;
  const M = 30;

  it('no arrow while the citadel is on screen', () => {
    expect(edgeArrow(500, 300, W, H, M)).toBeNull();
    expect(edgeArrow(990, 10, W, H, M)).toBeNull();
  });

  it('off to the right: the arrow sits on the right edge, pointing right', () => {
    const a = edgeArrow(1600, 300, W, H, M)!;
    expect(a.x).toBeCloseTo(W - M, 6);
    expect(a.y).toBeCloseTo(300, 6);
    expect(a.angle).toBeCloseTo(0, 6);
  });

  it('off above: on the top edge, pointing up', () => {
    const a = edgeArrow(500, -400, W, H, M)!;
    expect(a.y).toBeCloseTo(M, 6);
    expect(a.x).toBeCloseTo(500, 6);
    expect(a.angle).toBeCloseTo(-Math.PI / 2, 6);
  });

  it('off a corner: clamped inside the margin box, along the line from the centre', () => {
    const a = edgeArrow(-2000, 2000, W, H, M)!;
    expect(a.x).toBeGreaterThanOrEqual(M - 1e-6);
    expect(a.y).toBeLessThanOrEqual(H - M + 1e-6);
    expect(a.angle).toBeCloseTo(Math.atan2(2000 - 300, -2000 - 500), 6);
  });

  it('shows only within hitMarkerSec of the last hit', () => {
    const s = TUNING.citadel.hitMarkerSec;
    expect(markerActive(-1, 10)).toBe(false);
    expect(markerActive(10, 10)).toBe(true);
    expect(markerActive(10, 10 + s - 0.01)).toBe(true);
    expect(markerActive(10, 10 + s + 0.01)).toBe(false);
  });
});

describe('mode names (four combinations)', () => {
  it('names each', () => {
    expect(modeName('waves')).toBe('10 waves');
    expect(modeName('endless')).toBe('Endless');
    expect(modeName('waves', true)).toBe('Citadel');
    expect(modeName('endless', true)).toBe('Endless citadel');
    expect(lobbyModeLine('endless', true)).toBe('Mode: Endless citadel');
  });
});

describe('the end screen when the citadel fell', () => {
  it('player screen and host line, in 10 waves and endless', () => {
    for (const mode of ['waves', 'endless']) {
      expect(endScreenText('fell', mode, 4)).toEqual({
        eyebrow: 'Run over',
        title: 'Citadel fell on wave 4',
      });
      expect(hostEndLine('fell', 4, mode)).toBe(
        'Run over: the citadel fell on wave 4. Press "Back to lobby" for a new run.',
      );
    }
  });

  it('the other results are unchanged', () => {
    expect(endScreenText('won')).toEqual({ eyebrow: 'Run won', title: 'Victory!' });
    expect(endScreenText('wiped')).toEqual({ eyebrow: 'Run over', title: 'The hold has fallen' });
  });
});

describe('own-hero prediction and the citadel', () => {
  // Ember at (5, 0) blinks toward (−5, 0): straight across the platform.
  function blinkAcross(citadel: boolean): number {
    const p = new Predictor();
    p.setHero('ember');
    p.setObstacles(obstaclesFor(citadel));
    p.reset(5, 0);
    p.applyInput(1, 0, 0, 'e', -5, 0);
    return p.x;
  }

  it('stage H3: the blink passes the citadel, on or off, and lands outside it', () => {
    // (5, 0) toward (−5, 0) by 6 m ends at x = −1, inside the platform: it lands on the near side
    // of it unless the far side is in reach.
    const near = TUNING.ring.holdRadius + TUNING.heroes.ember.radius;
    expect(blinkAcross(true)).toBeCloseTo(near, 1);
    expect(blinkAcross(false)).toBeLessThan(5);
  });
});
