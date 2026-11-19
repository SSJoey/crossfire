/**
 * Stage 2h: the private `numbers` message (server to client). Each player gets only their own
 * numbers; nobody learns another player's hits, damage or heals (audit 4 side note, NOTES.md
 * 2026-11-19). Also: none to the host page, none in the lobby.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SERVER_MSG, type NumbersMessage } from '@crossfire/shared/types';
import { bootServer, joinPlayer, openLobby, sleep, startRun, until } from '../integration/helpers';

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

type Room = { onMessage: (type: string, cb: (m: NumbersMessage) => void) => void };
function listen(room: Room): NumbersMessage[] {
  const got: NumbersMessage[] = [];
  room.onMessage(SERVER_MSG.numbers, (m) => got.push(m));
  return got;
}

describe('numbers are private', () => {
  it("Ann's burn on an enemy and Bob's damage taken reach only their owners", async () => {
    const { room, host, players } = await startRun(colyseus, ['Ann', 'Bob']);
    const [ann, bob] = players as [(typeof players)[0], (typeof players)[0]];
    const annGot = listen(ann);
    const bobGot = listen(bob);
    const hostGot = listen(host);
    const e = room.world.enemies.spawn(30, 0, 1, room.world.t, 'rusher')!;
    e.state = 'moving';
    e.targetable = true;
    e.speed = 0;
    e.hp = 10_000;
    e.maxHp = 10_000;
    e.burnT = 30;
    e.burnDps = 10;
    e.burnBy = ann.sessionId;
    room.world.numbers.taken(bob.sessionId, 12, true);
    await until(() => annGot.length >= 2 && bobGot.length >= 1, 3000, 'numbers for both');
    await sleep(200);
    for (const m of annGot) expect(Object.keys(m)).toEqual(['d']);
    for (const m of bobGot) {
      expect(m.d).toBeUndefined();
      expect(m.h).toBeUndefined();
    }
    expect(bobGot.some((m) => m.t === 12)).toBe(true);
    expect(annGot.some((m) => m.t !== undefined)).toBe(false);
    expect(hostGot).toEqual([]);
  });

  it('nothing in the lobby', async () => {
    const { host, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    const annGot = listen(ann);
    const hostGot = listen(host);
    await sleep(500);
    expect(annGot).toEqual([]);
    expect(hostGot).toEqual([]);
  });
});
