/**
 * Stage 2h.1: damage numbers through a real room (NOTES.md 2026-11-18, "Stage 2h planning").
 * A private `numbers` message per player: only their own numbers, none on an empty tick, none
 * in the lobby, none to the host page.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG, SERVER_MSG, type NumbersMessage } from '@crossfire/shared/types';
import { bootServer, joinPlayer, openLobby, sleep, startRun, until } from './helpers';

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

describe('the numbers message', () => {
  it('goes only to the player whose numbers they are, compact and whole', async () => {
    const { room, host, players } = await startRun(colyseus, ['Ann', 'Bob']);
    const [ann, bob] = players as [(typeof players)[0], (typeof players)[0]];
    const annGot = listen(ann);
    const bobGot = listen(bob);
    const hostGot = listen(host);
    // An enemy far out, burning for Ann.
    const e = room.world.enemies.spawn(30, 0, 1, room.world.t, 'rusher')!;
    e.state = 'moving';
    e.targetable = true;
    e.speed = 0;
    e.hp = 10_000;
    e.maxHp = 10_000;
    e.burnT = 30;
    e.burnDps = 10;
    e.burnBy = ann.sessionId;
    await until(() => annGot.length >= 2, 3000, 'numbers for Ann');
    for (const m of annGot) {
      expect(Object.keys(m)).toEqual(['d']);
      expect(m.d![0]).toBe(e.uid);
      expect(Number.isInteger(m.d![1])).toBe(true);
      expect(m.d![1]).toBeGreaterThan(0);
    }
    await sleep(200);
    expect(bobGot).toEqual([]);
    expect(hostGot).toEqual([]);
  });

  it('nothing in the lobby or on a quiet run', async () => {
    const { host, code } = await openLobby(colyseus);
    const p = await joinPlayer(colyseus, code, 'Ann');
    const got = listen(p);
    await sleep(300);
    expect(got).toEqual([]);
    p.send(MSG.ready, { ready: true });
    host.send(MSG.start, {});
    await sleep(500);
    // Heroes start inside the ring at full HP and no enemy has risen yet.
    expect(got).toEqual([]);
  });
});
