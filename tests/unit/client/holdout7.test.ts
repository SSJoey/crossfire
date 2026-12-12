/**
 * Stage 7 (NOTES.md 2026-12-12, "Stage 7 planning"): Holdout's words on the client: the mode names,
 * the HUD clock ("Time left" for the timed run, "Held" in Endless), the minute banners and the end
 * screen. The wave modes read as before.
 */
import { describe, expect, it } from 'vitest';
import { endScreenText, hostEndLine } from '../../../client/src/hud/end';
import {
  bossWaveBanner,
  clockText,
  holdoutClock,
  lobbyModeLine,
  modeName,
  waveKey,
} from '../../../client/src/hud/mode';

describe('mode names', () => {
  it('Holdout 15 min and Holdout Endless, with "citadel" when it is on', () => {
    expect(modeName('holdout')).toBe('Holdout 15 min');
    expect(modeName('holdoutEndless')).toBe('Holdout Endless');
    expect(modeName('holdout', true)).toBe('Holdout 15 min citadel');
    expect(modeName('holdoutEndless', true)).toBe('Holdout Endless citadel');
    expect(lobbyModeLine('holdout')).toBe('Mode: Holdout 15 min');
  });

  it('the wave modes read as before', () => {
    expect(modeName('waves')).toBe('10 waves');
    expect(modeName('endless')).toBe('Endless');
    expect(modeName('waves', true)).toBe('Citadel');
    expect(modeName('endless', true)).toBe('Endless citadel');
    expect(modeName('nonsense')).toBe('10 waves');
  });
});

describe('the HUD clock', () => {
  it('m:ss', () => {
    expect(clockText(0)).toBe('0:00');
    expect(clockText(65)).toBe('1:05');
    expect(clockText(900)).toBe('15:00');
    expect(clockText(-3)).toBe('0:00');
    expect(clockText(NaN)).toBe('0:00');
  });

  it('timed Holdout counts down, Endless counts up, the wave modes show the wave number', () => {
    expect(waveKey('holdout')).toBe('Time left');
    expect(waveKey('holdoutEndless')).toBe('Held');
    expect(holdoutClock('holdout', 0)).toBe('15:00');
    expect(holdoutClock('holdout', 760)).toBe('2:20');
    expect(holdoutClock('holdout', 2000)).toBe('0:00');
    expect(holdoutClock('holdoutEndless', 760)).toBe('12:40');
    expect(holdoutClock('waves', 760)).toBe('');
    expect(waveKey('waves')).toBe('Wave');
    expect(waveKey('endless')).toBe('Endless wave');
  });
});

describe('the minute banners', () => {
  it('a line from minute 2, and the boss minute says so', () => {
    expect(bossWaveBanner(1, 'holdout')).toBe('');
    expect(bossWaveBanner(5, 'holdout')).toBe('Minute 5');
    expect(bossWaveBanner(12, 'holdout')).toBe('Minute 12: the boss arrives!');
    expect(bossWaveBanner(22, 'holdoutEndless')).toBe('Minute 22: the boss arrives!');
    expect(bossWaveBanner(22, 'holdout')).toBe('Minute 22');
  });

  it('the wave modes keep theirs', () => {
    expect(bossWaveBanner(10, 'endless')).toBe('Wave 10: boss wave!');
    expect(bossWaveBanner(10, 'waves')).toBe('');
  });
});

describe('the end screen', () => {
  it('timed: won, wiped, fell', () => {
    expect(endScreenText('won', 'holdout', 15)).toEqual({ eyebrow: 'Run won', title: 'You held!' });
    expect(endScreenText('wiped', 'holdout', 9).title).toBe('The hold fell in minute 9');
    expect(endScreenText('fell', 'holdout', 7).title).toBe('Citadel fell in minute 7');
  });

  it('Endless shows the minute reached', () => {
    expect(endScreenText('wiped', 'holdoutEndless', 18)).toEqual({
      eyebrow: 'Holdout over',
      title: 'Minute 18 reached',
    });
  });

  it('the wave modes keep their text', () => {
    expect(endScreenText('won', 'waves', 10).title).toBe('Victory!');
    expect(endScreenText('wiped', 'endless', 14).title).toBe('Wave 14 reached');
    expect(endScreenText('fell', 'waves', 6).title).toBe('Citadel fell on wave 6');
  });

  it('the host page’s line', () => {
    expect(hostEndLine('won', 15, 'holdout')).toContain('held to the end');
    expect(hostEndLine('wiped', 9, 'holdout')).toContain('minute 9');
    expect(hostEndLine('wiped', 18, 'holdoutEndless')).toContain('minute 18');
    expect(hostEndLine('wiped', 4, 'waves')).toContain('wave 4');
  });
});
