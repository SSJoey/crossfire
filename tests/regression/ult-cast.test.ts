/**
 * Stage 2e.1: the ultimate rides the input message as a new cast id ('u'), so it gets a regression
 * test (CLAUDE.md, guard rule). It takes effect only from a standing level-3 hero in a running,
 * unpaused run, once per cooldown; anything else that looks like it is refused as a bad input.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG } from '@crossfire/shared/types';
import { HoldRoom } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, joinPlayer, openLobby, sleep, startRun, until } from '../integration/helpers';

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

describe("cast 'u' does nothing", () => {
  it('at level 1 and 2', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    ann.send(MSG.input, input(1, { cast: 'u' }));
    await sleep(200);
    expect(h.uCd).toBe(0);
    expect(room.world.ults.count).toBe(0);
    h.level = 2;
    ann.send(MSG.input, input(2, { cast: 'u' }));
    await sleep(200);
    expect(h.uCd).toBe(0);
  });

  it('while dead', async () => {
    const { room, players } = await startRun(colyseus, ['Ann', 'Bo']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    h.level = 3;
    h.status = 'dead';
    h.prevStatus = 'dead';
    h.hp = 0;
    ann.send(MSG.input, input(1, { cast: 'u' }));
    await sleep(200);
    expect(h.uCd).toBe(0);
  });

  it('while paused (ignored, not saved for the resume)', async () => {
    const { room, host, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    h.level = 3;
    host.send(MSG.pause, {});
    await until(() => room.state.paused, 3000, 'paused');
    ann.send(MSG.input, input(1, { cast: 'u' }));
    await sleep(200);
    host.send(MSG.resume, {});
    await until(() => !room.state.paused, 3000, 'resumed');
    await sleep(200);
    expect(h.uCd).toBe(0);
    expect(room.world.ults.count).toBe(0);
  });

  it('in the lobby', async () => {
    const { room, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    await until(() => room.state.players.has(ann.sessionId), 3000, 'joined');
    ann.send(MSG.input, input(1, { cast: 'u' }));
    await sleep(200);
    expect(room.world.heroes.size).toBe(0);
  });
});

describe("cast 'u' at level 3", () => {
  it('a burst of them casts once, then the cooldown refuses the rest', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    h.level = 3;
    for (let i = 1; i <= 30; i++) ann.send(MSG.input, input(i, { cast: 'u', aimX: h.x, aimZ: h.z + 5 }));
    await until(() => h.uCd > 0, 3000, 'cast');
    await sleep(300);
    expect(room.world.ults.count).toBe(1);
    expect(h.uCd).toBeGreaterThan(TUNING.ultimates.cooldownSec - 1);
    expect(room.netStats(ann.sessionId)).toBeDefined();
  });

  it('look-alike cast ids are refused as bad inputs', async () => {
    HoldRoom.debugHeroSwitch = false;
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    h.level = 3;
    const before = room.netStats(ann.sessionId)!.rejected;
    for (const [i, cast] of ['U', 'ult', ' u', 'u '].entries())
      ann.send(MSG.input, { ...input(i + 1), cast });
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 4, 3000, 'rejected');
    expect(h.uCd).toBe(0);
  });
});
