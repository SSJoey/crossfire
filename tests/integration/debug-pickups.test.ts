import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ColyseusTestServer } from '@colyseus/testing';
import { MSG } from '@crossfire/shared/types';
import { HoldRoom } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, sleep, startRun, until } from './helpers';

/**
 * Debug crates (stage 1d.2, NOTES.md 2026-11-10): only with the
 * server's debug flag (CROSSFIRE_DEBUG=1), only from a player in a running, unpaused run.
 */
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

describe('debug crate messages', () => {
  it('are refused without the debug flag', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const before = room.netStats(ann.sessionId)!.rejected;
    ann.send(MSG.debugCrate, { kind: 'gun' });
    await sleep(200);
    expect(room.state.crates.size).toBe(0);
    expect(room.world.heroes.get(ann.sessionId)!.crate).toBe('');
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 1, 3000, 'rejected');
  });

  it('with the flag: a crate lands at my feet and I take it', async () => {
    HoldRoom.debugHeroSwitch = true;
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const id = ann.sessionId;
    ann.send(MSG.input, input(1));
    ann.send(MSG.debugCrate, { kind: 'flak' });
    await until(() => room.state.heroes.get(id)!.crate === 'flak', 3000, 'flak in the slot');
  });

  it('with the flag: refused from the host page, while paused, and with a bad payload', async () => {
    HoldRoom.debugHeroSwitch = true;
    const { room, host, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    host.send(MSG.debugCrate, { kind: 'gun' });
    ann.send(MSG.debugCrate, { kind: 'rocket' });
    ann.send(MSG.debugCrate, { kind: 'gun', x: 0, z: 0 });
    await sleep(200);
    expect(room.state.crates.size).toBe(0);
    host.send(MSG.pause, {});
    await until(() => room.state.paused, 3000, 'paused');
    ann.send(MSG.debugCrate, { kind: 'gun' });
    await sleep(200);
    expect(room.state.crates.size).toBe(0);
  });
});
