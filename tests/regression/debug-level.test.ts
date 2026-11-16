/**
 * Stage 2d.1: the debug level-up message (`MSG.debugLevel`, key L in 2d.2) is a new message, so it
 * gets a regression test (CLAUDE.md, guard rule). Only with CROSSFIRE_DEBUG=1, only from a player
 * in a running, unpaused run, only with an empty payload; each refusal counts as rejected.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { isEmptyPayload } from '@crossfire/shared/rules/validation';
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
afterEach(() => {
  HoldRoom.debugHeroSwitch = false;
});

describe('isEmptyPayload', () => {
  it('takes nothing or an empty plain object; refuses everything else', () => {
    expect(isEmptyPayload(undefined)).toBe(true);
    expect(isEmptyPayload({})).toBe(true);
    for (const junk of [null, 0, 'x', [], [1], { level: 3 }, { __proto__: { a: 1 }, b: 1 }, true])
      expect(isEmptyPayload(junk), JSON.stringify(junk)).toBe(false);
  });
});

describe('debugLevel is refused', () => {
  it('without the debug flag', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const before = room.netStats(ann.sessionId)!.rejected;
    ann.send(MSG.debugLevel, {});
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 1, 3000, 'rejected');
    expect(room.world.heroes.get(ann.sessionId)!.level).toBe(1);
  });

  it('with the flag: from the host page, with a payload, while paused', async () => {
    HoldRoom.debugHeroSwitch = true;
    const { room, host, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    host.send(MSG.debugLevel, {});
    ann.send(MSG.debugLevel, { level: 3 });
    ann.send(MSG.debugLevel, 'up');
    await sleep(200);
    expect(h.level).toBe(1);
    host.send(MSG.pause, {});
    await until(() => room.state.paused, 3000, 'paused');
    const before = room.netStats(ann.sessionId)!.rejected;
    ann.send(MSG.debugLevel, {});
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 1, 3000, 'rejected');
    expect(h.level).toBe(1);
  });

  it('with the flag: in the lobby', async () => {
    HoldRoom.debugHeroSwitch = true;
    const { room, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    await until(() => room.state.players.has(ann.sessionId), 3000, 'joined');
    const before = room.netStats(ann.sessionId)!.rejected;
    ann.send(MSG.debugLevel, {});
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 1, 3000, 'rejected');
  });

  it('with the flag: a second one within the debug limit, and at level 3', async () => {
    HoldRoom.debugHeroSwitch = true;
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    ann.send(MSG.input, input(1));
    ann.send(MSG.debugLevel, {});
    ann.send(MSG.debugLevel, {});
    await until(() => h.level === 2, 3000, 'level 2');
    await sleep(200);
    expect(h.level).toBe(2);
    h.level = 3;
    await sleep(1100);
    const before = room.netStats(ann.sessionId)!.rejected;
    ann.send(MSG.debugLevel, {});
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 1, 3000, 'rejected at 3');
    expect(h.level).toBe(3);
  });
});
