/**
 * Stage 3a: `MSG.setMode` gains an optional `citadel` boolean (NOTES.md 2026-11-21). A changed
 * message gets a regression test (CLAUDE.md, guard rule): host page only, lobby only, own keys
 * `mode` and `citadel` only, `citadel` a real boolean. Each refusal from the host is counted.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG } from '@crossfire/shared/types';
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

describe('setMode with the citadel flag', () => {
  it('a player cannot turn it on', async () => {
    const { room, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    await until(() => room.state.players.has(ann.sessionId), 3000, 'joined');
    ann.send(MSG.setMode, { mode: 'waves', citadel: true });
    await sleep(300);
    expect(room.state.citadel).toBe(false);
  });

  it('refused during a run (the world keeps its setting)', async () => {
    const { room, host } = await startRun(colyseus, ['Ann']);
    const before = room.netStats(host.sessionId)!.rejected;
    host.send(MSG.setMode, { mode: 'waves', citadel: true });
    await until(() => room.netStats(host.sessionId)!.rejected >= before + 1, 3000, 'rejected');
    expect(room.state.citadel).toBe(false);
    expect(room.world.citadelOn).toBe(false);
  });

  it('refuses junk payloads from the host, each counted', async () => {
    const { room, host } = await openLobby(colyseus);
    const junk: unknown[] = [
      { mode: 'waves', citadel: 'yes' },
      { mode: 'waves', citadel: 1 },
      { mode: 'waves', citadel: null },
      { mode: 'waves', citadel: [true] },
      { mode: 'waves', citadel: { on: true } },
      { mode: 'waves', citadel: true, map: 2 },
      { citadel: true },
      { mode: 'citadel', citadel: true },
      { mode: 'waves', citadel: true, pad: 'x'.repeat(8000) },
    ];
    const before = room.netStats(host.sessionId)!.rejected;
    for (const j of junk) host.send(MSG.setMode, j);
    await until(() => room.netStats(host.sessionId)!.rejected >= before + junk.length, 3000, 'all rejected');
    expect(room.state.citadel).toBe(false);
    expect(room.state.mode).toBe('waves');
  });

  it('the old { mode } payload still works and keeps the flag', async () => {
    const { room, host } = await openLobby(colyseus);
    host.send(MSG.setMode, { mode: 'endless', citadel: true });
    await until(() => room.state.citadel, 3000, 'on');
    host.send(MSG.setMode, { mode: 'waves' });
    await until(() => room.state.mode === 'waves', 3000, 'waves');
    expect(room.state.citadel).toBe(true);
    host.send(MSG.setMode, { mode: 'waves', citadel: false });
    await until(() => !room.state.citadel, 3000, 'off');
  });
});
