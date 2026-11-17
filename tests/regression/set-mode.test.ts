/**
 * Stage 2g.1: the mode picker's message (`MSG.setMode`) is a new message, so it gets a regression
 * test (CLAUDE.md, guard rule). Host page only, lobby only, exactly `{ mode }` with a known mode.
 * A player's attempt is ignored like the other host-only messages; the host's refusals count as
 * rejected. The mode is kept across Back to lobby and goes into the run and its ended message.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG, SERVER_MSG, type RunEndedMessage } from '@crossfire/shared/types';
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

describe('setMode', () => {
  it('a new room starts on the 10-wave mode', async () => {
    const { room } = await openLobby(colyseus);
    expect(room.state.mode).toBe('waves');
  });

  it('the host sets it in the lobby; the run and the ended message carry it', async () => {
    const { room, host, code } = await openLobby(colyseus);
    host.send(MSG.setMode, { mode: 'endless' });
    await until(() => room.state.mode === 'endless', 3000, 'endless');
    const ann = await joinPlayer(colyseus, code, 'Ann');
    let ended: RunEndedMessage | null = null;
    ann.onMessage(SERVER_MSG.ended, (m: RunEndedMessage) => (ended = m));
    ann.send(MSG.ready, { ready: true });
    await until(() => room.state.players.get(ann.sessionId)?.ready === true, 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'running');
    expect(room.world.mode).toBe('endless');
    // A wipe ends it.
    const h = room.world.heroes.get(ann.sessionId)!;
    h.hp = 0;
    h.status = 'dead';
    await until(() => ended !== null, 5000, 'ended');
    expect(ended!.mode).toBe('endless');
    expect(ended!.result).toBe('wiped');
  });

  it('is kept across Back to lobby', async () => {
    const { room, host } = await startRun(colyseus, ['Ann']);
    host.send(MSG.restart, {});
    await until(() => room.state.phase === 'lobby', 3000, 'lobby');
    host.send(MSG.setMode, { mode: 'endless' });
    await until(() => room.state.mode === 'endless', 3000, 'endless');
    host.send(MSG.restart, {});
    await sleep(200);
    expect(room.state.mode).toBe('endless');
  });

  it('a player cannot set it', async () => {
    const { room, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    await until(() => room.state.players.has(ann.sessionId), 3000, 'joined');
    ann.send(MSG.setMode, { mode: 'endless' });
    await sleep(300);
    expect(room.state.mode).toBe('waves');
  });

  it('refused during a run', async () => {
    const { room, host } = await startRun(colyseus, ['Ann']);
    const before = room.netStats(host.sessionId)!.rejected;
    host.send(MSG.setMode, { mode: 'endless' });
    await until(() => room.netStats(host.sessionId)!.rejected >= before + 1, 3000, 'rejected');
    expect(room.state.mode).toBe('waves');
    expect(room.world.mode).toBe('waves');
  });

  it('refuses junk payloads from the host, each counted', async () => {
    const { room, host } = await openLobby(colyseus);
    const junk: unknown[] = [
      undefined,
      'endless',
      ['endless'],
      {},
      { mode: 'citadel' },
      { mode: 'endless', x: 1 },
      { mode: 7 },
    ];
    const before = room.netStats(host.sessionId)!.rejected;
    for (const j of junk) host.send(MSG.setMode, j);
    await until(() => room.netStats(host.sessionId)!.rejected >= before + junk.length, 3000, 'all rejected');
    expect(room.state.mode).toBe('waves');
  });
});
