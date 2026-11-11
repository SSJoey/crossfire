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

describe('the support flare (stage 1f): a ping, dead players only, once per wave', () => {
  const ok: FlareCheck = { status: 'dead', running: true, paused: false, wave: 3, lastFlareWave: 2 };

  it('a dead player in a running run, not yet flared this wave, may flare', () => {
    expect(canFlare(ok)).toBe(true);
    expect(canFlare({ ...ok, lastFlareWave: 0 })).toBe(true);
  });

  it('standing and downed players may not', () => {
    expect(canFlare({ ...ok, status: 'standing' })).toBe(false);
    expect(canFlare({ ...ok, status: 'downed' })).toBe(false);
  });

  it('only once per wave number', () => {
    expect(canFlare({ ...ok, lastFlareWave: 3 })).toBe(false);
    expect(canFlare({ ...ok, wave: 4, lastFlareWave: 3 })).toBe(true);
  });

  it('not while paused, and not outside a run', () => {
    expect(canFlare({ ...ok, paused: true })).toBe(false);
    expect(canFlare({ ...ok, running: false })).toBe(false);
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
