/**
 * Stage 2c.1: the new heroes' synced state through a real room (NOTES.md 2026-11-15). Most cases
 * switch the heroes in the room's world directly; since 2c.3 the debug switch reaches them too.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG } from '@crossfire/shared/types';
import { HoldRoom } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, sleep, startRun, until } from './helpers';

let colyseus: ColyseusTestServer;

beforeAll(async () => {
  colyseus = await bootServer();
});
afterAll(async () => {
  await colyseus.shutdown();
});
beforeEach(async () => {
  await colyseus.cleanup();
});

describe('stage 2c synced state', () => {
  it('a debug switch to a new hero works (stage 2c.3: every hero is playable)', async () => {
    HoldRoom.debugHeroSwitch = true;
    try {
      const { room, players } = await startRun(colyseus, ['Ann']);
      const ann = players[0]!;
      ann.send(MSG.debugHero, { hero: 'brand' });
      await until(() => room.state.heroes.get(ann.sessionId)?.hero === 'brand', 3000, 'switch to brand');
      // One switch per heroSwitchSec.
      await sleep(TUNING.heroSwitchSec * 1000 + 100);
      ann.send(MSG.debugHero, { hero: 'tide' });
      await until(() => room.state.heroes.get(ann.sessionId)?.hero === 'tide', 3000, 'switch to tide');
    } finally {
      HoldRoom.debugHeroSwitch = false;
    }
  });

  it('syncs the zone id, the Tidal guard shield and a wind wall', async () => {
    const { room, players } = await startRun(colyseus, ['Ann', 'Bo']);
    const [ann, bo] = players as [(typeof players)[0], (typeof players)[0]];
    expect(room.world.switchHero(ann.sessionId, 'surge')).toBe(true);
    expect(room.world.switchHero(bo.sessionId, 'zephyr')).toBe(true);
    await until(() => room.state.heroes.get(ann.sessionId)?.hero === 'surge', 3000, 'surge synced');
    expect(room.state.heroes.get(bo.sessionId)!.hero).toBe('zephyr');

    ann.send(MSG.input, input(1, { cast: 'q', aimX: 0, aimZ: 5 }));
    await until(() => room.state.zones.size === 1, 3000, 'rain zone');
    const z = [...room.state.zones.values()][0]!;
    expect(z.zone).toBe('rain');
    expect(z.element).toBe('water');

    ann.send(MSG.input, input(2, { cast: 'e' }));
    await until(() => (room.state.heroes.get(ann.sessionId)?.shield ?? 0) > 0, 3000, 'shield');
    expect(room.state.heroes.get(ann.sessionId)!.shield).toBeLessThanOrEqual(
      TUNING.heroes.surge.utility.shield,
    );

    bo.send(MSG.input, input(1, { cast: 'e', aimX: 0, aimZ: 10 }));
    await until(() => room.state.walls.size === 1, 3000, 'wind wall');
    const w = [...room.state.walls.values()][0]!;
    expect(Math.hypot(w.x2 - w.x1, w.z2 - w.z1)).toBeCloseTo(TUNING.heroes.zephyr.utility.length, 3);
    expect(w.remaining).toBeGreaterThan(0);
  });
});
