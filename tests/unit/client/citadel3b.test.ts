/**
 * Stage 3b, client: the power chips on the citadel bar, the "G: <power>" cue, the hero card line,
 * the lobby summary and the G key (NOTES.md 2026-11-21, "Stage 3b planning").
 */
import { describe, expect, it } from 'vitest';
import { elementIndex, type HeroId } from '@crossfire/shared/heroes';
import { elementTiers } from '@crossfire/shared/rules/citadel';
import { TUNING } from '@crossfire/shared/tuning';
import { citadelCardLine, overchargeCue, powerChips, teamPowersLine } from '../../../client/src/hud/citadel';
import { CastLatch } from '../../../client/src/input/cast';
import { isGameKey } from '../../../client/src/input/keys';

const R = TUNING.ring.holdRadius;
const st = (...hs: HeroId[]) => elementTiers(hs.map((heroId) => ({ heroId, status: 'standing' as const })));

describe('the power chips', () => {
  it('hidden with the citadel off', () => {
    expect(powerChips(false, 0, [0, 0, 0, 0])).toBeNull();
  });

  it('four chips in element order, with their tier, dim when off, and a ready ring', () => {
    const cd = [0, 0, 0, 0];
    cd[elementIndex('earth')] = 12;
    const chips = powerChips(true, st('ember', 'brand', 'bastion'), cd)!;
    expect(chips.map((c) => c.element)).toEqual(['fire', 'earth', 'water', 'air']);
    expect(chips.map((c) => c.label)).toEqual(['Fire', 'Stone', 'Spring', 'Gale']);
    expect(chips.map((c) => c.tier)).toEqual([2, 1, 0, 0]);
    expect(chips.map((c) => c.lit)).toEqual([true, true, false, false]);
    // Ready only when armed and off cooldown.
    expect(chips.map((c) => c.ready)).toEqual([true, false, false, false]);
  });

  it('bad synced numbers never break it', () => {
    const chips = powerChips(true, 999, [NaN, -1, Infinity, 0])!;
    for (const c of chips) expect([0, 1, 2]).toContain(c.tier);
  });
});

describe('the "G: <power>" cue', () => {
  const at = { x: 0, z: -(R + 1) };
  it('my element, standing, in range, ready, citadel up', () => {
    expect(overchargeCue(true, 100, 'ember', 'standing', at.x, at.z, [0, 0, 0, 0])).toBe('G: Firebolts');
    expect(overchargeCue(true, 100, 'tide', 'standing', at.x, at.z, [0, 0, 0, 0])).toBe('G: Spring');
  });

  it('none out of range, on cooldown, downed, citadel off or fallen', () => {
    const cd = [0, 0, 0, 0];
    cd[elementIndex('fire')] = 3;
    expect(overchargeCue(true, 100, 'ember', 'standing', 0, -(R + 4), [0, 0, 0, 0])).toBeNull();
    expect(overchargeCue(true, 100, 'ember', 'standing', at.x, at.z, cd)).toBeNull();
    expect(overchargeCue(true, 100, 'ember', 'downed', at.x, at.z, [0, 0, 0, 0])).toBeNull();
    expect(overchargeCue(false, 100, 'ember', 'standing', at.x, at.z, [0, 0, 0, 0])).toBeNull();
    expect(overchargeCue(true, 0, 'ember', 'standing', at.x, at.z, [0, 0, 0, 0])).toBeNull();
  });
});

describe('the hero cards and the lobby', () => {
  it('each card names its citadel power', () => {
    expect(citadelCardLine('ember')).toBe('Citadel: Firebolts');
    expect(citadelCardLine('brand')).toBe('Citadel: Firebolts');
    expect(citadelCardLine('quarry')).toBe('Citadel: Stone ward');
    expect(citadelCardLine('surge')).toBe('Citadel: Spring');
    expect(citadelCardLine('zephyr')).toBe('Citadel: Gale pulse');
  });

  it('the lobby summary of the team picks', () => {
    expect(teamPowersLine(['ember', 'brand', 'tide'])).toBe(
      'Citadel powers: Firebolts (tier 2), Spring (tier 1)',
    );
    expect(teamPowersLine(['gale'])).toBe('Citadel powers: Gale pulse (tier 1)');
    expect(teamPowersLine([])).toBe('Citadel powers: none yet');
  });
});

describe('the G key', () => {
  it('is a game key', () => {
    expect(isGameKey('KeyG')).toBe(true);
  });

  it('a press goes out once as g when ready; dropped when not', () => {
    const l = new CastLatch();
    l.keyDown('KeyG', false);
    expect(l.take(true, true, false, false, true)).toBe('g');
    expect(l.take(true, true, false, false, true)).toBe('none');
    l.keyDown('KeyG', true);
    expect(l.take(true, true, false, false, true)).toBe('none');
    l.keyUp('KeyG');
    l.keyDown('KeyG', false);
    expect(l.take(true, true, false, false, false)).toBe('none');
  });

  it('dropped when not standing; cancelled on blur', () => {
    const l = new CastLatch();
    l.keyDown('KeyG', false);
    expect(l.take(false, true, false, false, true)).toBe('none');
    l.keyUp('KeyG');
    l.keyDown('KeyG', false);
    l.cancel();
    expect(l.take(true, true, false, false, true)).toBe('none');
  });
});
