import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ColyseusTestServer } from '@colyseus/testing';
import { MSG } from '@crossfire/shared/types';
import { HoldRoom } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, sleep, startRun, until } from './helpers';

/**
 * Debug crates and the debug intermission (stage 1d.2, NOTES.md 2026-11-10): only with the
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

describe('debug crate and intermission messages', () => {
  it('are refused without the debug flag', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const before = room.netStats(ann.sessionId)!.rejected;
    ann.send(MSG.debugCrate, { kind: 'gun' });
    ann.send(MSG.debugIntermission, {});
    await sleep(200);
    expect(room.state.crates.size).toBe(0);
    expect(room.world.heroes.get(ann.sessionId)!.crate).toBe('');
    expect(room.state.waveState).not.toBe('intermission');
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 2, 3000, 'rejected');
  });

  it('with the flag: a crate lands at my feet and I take it; 9 starts an intermission', async () => {
    HoldRoom.debugHeroSwitch = true;
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const id = ann.sessionId;
    ann.send(MSG.input, input(1));
    ann.send(MSG.debugCrate, { kind: 'flak' });
    await until(() => room.state.heroes.get(id)!.crate === 'flak', 3000, 'flak in the slot');
    await sleep(1100);
    ann.send(MSG.debugIntermission, {});
    await until(() => room.state.waveState === 'intermission', 3000, 'intermission');
    expect(room.state.heroes.get(id)!.offers.length).toBe(3);
    expect(room.state.intermissionT).toBeGreaterThan(10);
  });

  it('with the flag: refused from the host page, while paused, and with a bad payload', async () => {
    HoldRoom.debugHeroSwitch = true;
    const { room, host, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    host.send(MSG.debugCrate, { kind: 'gun' });
    host.send(MSG.debugIntermission, {});
    ann.send(MSG.debugCrate, { kind: 'rocket' });
    ann.send(MSG.debugCrate, { kind: 'gun', x: 0, z: 0 });
    ann.send(MSG.debugIntermission, { wave: 9 });
    await sleep(200);
    expect(room.state.crates.size).toBe(0);
    expect(room.state.waveState).not.toBe('intermission');
    host.send(MSG.pause, {});
    await until(() => room.state.paused, 3000, 'paused');
    ann.send(MSG.debugCrate, { kind: 'gun' });
    ann.send(MSG.debugIntermission, {});
    await sleep(200);
    expect(room.state.crates.size).toBe(0);
    expect(room.state.waveState).not.toBe('intermission');
  });
});
