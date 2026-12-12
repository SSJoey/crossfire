/**
 * Stage 7 (NOTES.md 2026-12-12, "Stage 7 planning"): Holdout through a real room. The mode is
 * picked by the host in the lobby only, synced with its clock (`runSec`) and the minute (`wave`),
 * named in the log's start line, and the ended message carries the mode and the minute.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG, SERVER_MSG, type RunEndedMessage } from '@crossfire/shared/types';
import { bootServer, joinPlayer, openLobby, sleep, until } from './helpers';

let colyseus: ColyseusTestServer;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  process.env.LOG_DIR = mkdtempSync(join(tmpdir(), 'crossfire-holdout-'));
  colyseus = await bootServer();
});
afterAll(async () => {
  await colyseus.shutdown();
  if (prevDir === undefined) delete process.env.LOG_DIR;
  else process.env.LOG_DIR = prevDir;
});
beforeEach(async () => {
  await colyseus.cleanup();
});

describe('Holdout in a room', () => {
  it('the host picks it in the lobby; it is synced and kept across Back to lobby', async () => {
    const { room, host } = await openLobby(colyseus);
    host.send(MSG.setMode, { mode: 'holdout', citadel: true, map: 'plateau' });
    await until(() => room.state.mode === 'holdout', 3000, 'holdout');
    expect(room.state.map).toBe('plateau');
    host.send(MSG.setMode, { mode: 'holdoutEndless' });
    await until(() => room.state.mode === 'holdoutEndless', 3000, 'endless holdout');
    host.send(MSG.restart, {});
    await sleep(200);
    expect(room.state.mode).toBe('holdoutEndless');
  });

  it('a run has the clock and the minute, and a wipe ends it with the mode in the message', async () => {
    const { room, host, code } = await openLobby(colyseus);
    host.send(MSG.setMode, { mode: 'holdout' });
    await until(() => room.state.mode === 'holdout', 3000, 'holdout');
    const ann = await joinPlayer(colyseus, code, 'Ann');
    let ended: RunEndedMessage | null = null;
    ann.onMessage(SERVER_MSG.ended, (m: RunEndedMessage) => (ended = m));
    ann.send(MSG.ready, { ready: true });
    await until(() => room.state.players.get(ann.sessionId)?.ready === true, 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'running');
    expect(room.state.wave).toBe(1);
    expect(room.state.waveState).toBe('spawning');
    await until(() => room.state.runSec >= 1, 5000, 'the clock runs');
    const h = room.world.heroes.get(ann.sessionId)!;
    h.hp = 0;
    h.status = 'dead';
    await until(() => ended !== null, 5000, 'ended');
    expect(ended!.mode).toBe('holdout');
    expect(ended!.result).toBe('wiped');
    expect(ended!.wave).toBe(1);
  });

  it('a non-host cannot pick it', async () => {
    const { room, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    ann.send(MSG.setMode, { mode: 'holdout' });
    await sleep(300);
    expect(room.state.mode).toBe('waves');
  });
});
