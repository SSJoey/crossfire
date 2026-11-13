import { describe, expect, it } from 'vitest';
import {
  canSendFlare,
  isCycleKey,
  nextSpectate,
  pointerAction,
  spectateLine,
  spectating,
  type SpectateCandidate,
} from '../../../client/src/hud/spectate';

function c(id: string, color: number, x: number, z: number, standing = true): SpectateCandidate {
  return { id, name: id.toUpperCase(), color, x, z, standing };
}

describe('spectate target (1f.2)', () => {
  const team = [c('a', 0, 10, 0), c('b', 1, 2, 0), c('d', 3, -5, 0, false), c('e', 4, 0, 6)];

  it('only a dead player spectates; downed keeps their own view', () => {
    expect(spectating('dead')).toBe(true);
    expect(spectating('downed')).toBe(false);
    expect(spectating('standing')).toBe(false);
  });

  it('first pick: the nearest standing teammate to where I fell', () => {
    expect(nextSpectate(team, team.length, null, 0, 0, 0)).toBe('b');
    expect(nextSpectate(team, team.length, null, 0, 0, 7)).toBe('e');
  });

  it('keeps the current target while it stands', () => {
    expect(nextSpectate(team, team.length, 'a', 0, 0, 0)).toBe('a');
  });

  it('the target going down moves the camera to the nearest standing one from it', () => {
    const t = [c('a', 0, 10, 0, false), c('b', 1, 2, 0), c('e', 4, 9, 1)];
    expect(nextSpectate(t, t.length, 'a', 0, 10, 0)).toBe('e');
  });

  it('a click or Tab steps to the next standing one in colour order, wrapping', () => {
    expect(nextSpectate(team, team.length, 'a', 1, 0, 0)).toBe('b');
    expect(nextSpectate(team, team.length, 'b', 1, 0, 0)).toBe('e'); // skips d (not standing)
    expect(nextSpectate(team, team.length, 'e', 1, 0, 0)).toBe('a');
  });

  it('colour order holds whatever order the candidates come in', () => {
    const shuffled = [team[3]!, team[0]!, team[2]!, team[1]!];
    expect(nextSpectate(shuffled, 4, 'a', 1, 0, 0)).toBe('b');
    expect(nextSpectate(shuffled, 4, 'e', 1, 0, 0)).toBe('a');
  });

  it('stepping from a target that is gone picks the nearest', () => {
    expect(nextSpectate(team, team.length, 'zz', 1, 0, 0)).toBe('b');
  });

  it('nobody standing: no target (the camera holds)', () => {
    const t = [c('a', 0, 1, 0, false), c('b', 1, 2, 0, false)];
    expect(nextSpectate(t, 2, 'a', 0, 0, 0)).toBeNull();
    expect(nextSpectate(t, 2, null, 1, 0, 0)).toBeNull();
    expect(nextSpectate([], 0, null, 0, 0, 0)).toBeNull();
  });

  it('only the first n candidates count (a reused pool)', () => {
    expect(nextSpectate(team, 1, null, 0, 0, 0)).toBe('a');
  });
});

describe('dead-player mouse and keys (1f.2)', () => {
  it('left click attacks while alive, cycles the camera when dead', () => {
    expect(pointerAction(0, 'standing')).toBe('attack');
    expect(pointerAction(0, 'downed')).toBe('attack');
    expect(pointerAction(0, 'dead')).toBe('cycle');
  });

  it('right click is the flare when dead and nothing otherwise', () => {
    expect(pointerAction(2, 'dead')).toBe('flare');
    expect(pointerAction(2, 'standing')).toBe('none');
    expect(pointerAction(2, 'downed')).toBe('none');
    expect(pointerAction(1, 'dead')).toBe('none');
  });

  it('with no hero yet, nothing happens', () => {
    expect(pointerAction(0, null)).toBe('attack');
    expect(pointerAction(2, null)).toBe('none');
  });

  it('Tab cycles (once per press)', () => {
    expect(isCycleKey('Tab', false)).toBe(true);
    expect(isCycleKey('Tab', true)).toBe(false);
    expect(isCycleKey('KeyT', false)).toBe(false);
  });
});

describe('client flare gate (cosmetic: the server decides; stage 2a: any state, 10 s cooldown)', () => {
  const base = { status: 'dead' as const, phase: 'running', paused: false, cooldownLeft: 0 };

  it('any state may flare in a running unpaused run once the cooldown is over', () => {
    expect(canSendFlare(base)).toBe(true);
    expect(canSendFlare({ ...base, status: 'downed' })).toBe(true);
    expect(canSendFlare({ ...base, status: 'standing' })).toBe(true);
    expect(canSendFlare({ ...base, cooldownLeft: 3 })).toBe(false);
    expect(canSendFlare({ ...base, status: null })).toBe(false);
    expect(canSendFlare({ ...base, paused: true })).toBe(false);
    expect(canSendFlare({ ...base, phase: 'ended' })).toBe(false);
    expect(canSendFlare({ ...base, phase: 'lobby' })).toBe(false);
  });

  it('the spectate line names the target and the flare state', () => {
    expect(spectateLine('Ann', true)).toBe(
      'Spectating Ann · click or Tab to switch · right-click: flare (every 10 s)',
    );
    expect(spectateLine('Ann', false)).toBe('Spectating Ann · click or Tab to switch · flare recharging');
    expect(spectateLine(null, true)).toBe('Nobody is standing · right-click: flare (every 10 s)');
  });
});
