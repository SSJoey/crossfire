import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { bossWaveBanner, lobbyModeLine, modeName, waveKey } from '../../../client/src/hud/mode';
import { endScreenText, hostEndLine } from '../../../client/src/hud/end';

// Stage 2g.2 (NOTES.md 2026-11-18): the mode on the host page, in the lobby, the HUD and the end.
describe('mode names (2g.2)', () => {
  it('names both modes; junk reads as the 10-wave mode', () => {
    expect(modeName('waves')).toBe('10 waves');
    expect(modeName('endless')).toBe('Endless');
    expect(modeName('')).toBe('10 waves');
    expect(modeName('nope')).toBe('10 waves');
  });

  it('the lobby line', () => {
    expect(lobbyModeLine('waves')).toBe('Mode: 10 waves');
    expect(lobbyModeLine('endless')).toBe('Mode: Endless');
  });

  it("the HUD wave stat's key", () => {
    expect(waveKey('waves')).toBe('Wave');
    expect(waveKey('endless')).toBe('Endless wave');
    expect(waveKey('junk')).toBe('Wave');
  });
});

describe('boss-wave banner (2g.2)', () => {
  it('on every endless boss wave, 10 included', () => {
    expect(bossWaveBanner(10, 'endless')).toBe('Wave 10: boss wave!');
    expect(bossWaveBanner(20, 'endless')).toBe('Wave 20: boss wave!');
    expect(bossWaveBanner(30, 'endless')).toBe('Wave 30: boss wave!');
  });

  it('none on other waves, in the 10-wave mode, or for junk', () => {
    expect(bossWaveBanner(11, 'endless')).toBe('');
    expect(bossWaveBanner(19, 'endless')).toBe('');
    expect(bossWaveBanner(10, 'waves')).toBe('');
    expect(bossWaveBanner(0, 'endless')).toBe('');
    expect(bossWaveBanner(20, 'junk')).toBe('');
  });

  it('shows for a few seconds (a tuning value)', () => {
    expect(TUNING.client.bossBannerSec).toBe(3);
  });
});

describe('end screen and host line in endless (2g.2)', () => {
  it('endless: "Endless run over", "Wave N reached"', () => {
    expect(endScreenText('wiped', 'endless', 14)).toEqual({
      eyebrow: 'Endless run over',
      title: 'Wave 14 reached',
    });
  });

  it('the 10-wave texts are unchanged', () => {
    expect(endScreenText('wiped', 'waves', 7)).toEqual({ eyebrow: 'Run over', title: 'The hold has fallen' });
    expect(endScreenText('won', 'waves', 10)).toEqual(endScreenText('won'));
  });

  it('the host line', () => {
    expect(hostEndLine('wiped', 23, 'endless')).toBe(
      'Endless run over: wave 23 reached. Press "Back to lobby" for a new run.',
    );
    expect(hostEndLine('wiped', 7, 'waves')).toBe('Run over at wave 7. Press "Back to lobby" for a new run.');
    expect(hostEndLine('won', 10, 'waves')).toBe(hostEndLine('won', 10));
  });
});
