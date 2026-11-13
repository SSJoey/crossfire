import { describe, expect, it } from 'vitest';
import { ELEMENT_COLOR, PLAYER_COLORS } from '@crossfire/shared/heroes';
import { canFlare, clampFlare, nextColor, type FlareCheck } from '@crossfire/shared/rules/players';
import { TUNING } from '@crossfire/shared/tuning';

describe('player colours (stage 1f)', () => {
  it('there are 8 distinct colours, none gold and none an element colour', () => {
    expect(PLAYER_COLORS).toHaveLength(TUNING.lobby.maxPlayers);
    expect(new Set(PLAYER_COLORS).size).toBe(PLAYER_COLORS.length);
    const reserved = new Set<number>([...Object.values(ELEMENT_COLOR), 0xf2c14e]);
    for (const c of PLAYER_COLORS) expect(reserved.has(c), c.toString(16)).toBe(false);
  });

  it('nextColor gives the lowest free index', () => {
    expect(nextColor([])).toBe(0);
    expect(nextColor([0, 1, 2])).toBe(3);
    expect(nextColor([1, 2])).toBe(0);
    expect(nextColor(new Set([0, 2]))).toBe(1);
    expect(nextColor([0, 1, 2, 3, 4, 5, 6])).toBe(7);
  });

  it('nextColor falls back to 0 when every colour is taken', () => {
    expect(nextColor([0, 1, 2, 3, 4, 5, 6, 7])).toBe(0);
  });
});

describe('the support flare (stage 2a): a ping in any state, one per cooldown', () => {
  const ok: FlareCheck = { running: true, paused: false, cooldownLeft: 0 };

  it('allowed in a running unpaused run once the cooldown is over', () => {
    expect(canFlare(ok)).toBe(true);
  });

  it('refused while the cooldown runs', () => {
    expect(canFlare({ ...ok, cooldownLeft: 0.05 })).toBe(false);
    expect(canFlare({ ...ok, cooldownLeft: TUNING.flare.cooldownSec })).toBe(false);
  });

  it('not while paused, and not outside a run', () => {
    expect(canFlare({ ...ok, paused: true })).toBe(false);
    expect(canFlare({ ...ok, running: false })).toBe(false);
  });

  it('the cooldown is 10 s (JCCJ, 2026-11-13)', () => {
    expect(TUNING.flare.cooldownSec).toBe(10);
  });

  it('clampFlare keeps the point on the map', () => {
    const out = { x: 0, z: 0 };
    clampFlare(3, 4, out);
    expect(out).toEqual({ x: 3, z: 4 });
    const R = TUNING.ring.mapRadius;
    clampFlare(R * 3, 0, out);
    expect(out.x).toBeCloseTo(R, 9);
    expect(out.z).toBeCloseTo(0, 9);
    clampFlare(-300, -400, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(R, 9);
    expect(out.x).toBeCloseTo((-3 / 5) * R, 9);
  });
});
