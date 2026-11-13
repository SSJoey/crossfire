/**
 * Stage 2a.1 (JCCJ, NOTES.md 2026-11-13): "Leave game" is a consented `room.leave()`. It frees
 * the seat at once, with no 30 s reconnect hold, removes the hero, keeps the player's
 * end-screen row marked `left`, and logs `left { reason: 'quit' }`. The player can join again
 * at the next run (a join mid-run is refused, as before). A dropped socket (Wi-Fi loss, a
 * closed tab) still holds the seat: the two must not be mixed up.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@colyseus/sdk';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MSG } from '@crossfire/shared/types';
import { QUICK_ROOM } from '../../server/src/rooms/HoldRoom';
import { bootServer, joinPlayer, openLobby, TEST_PORT, until } from '../integration/helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-quit-'));
  process.env.LOG_DIR = dir;
  colyseus = await bootServer();
});
afterAll(async () => {
  await colyseus.shutdown();
  if (prevDir === undefined) delete process.env.LOG_DIR;
  else process.env.LOG_DIR = prevDir;
});

function lines(code: string): { ev: string; name?: string; reason?: string }[] {
  const f = existsSync(dir) ? readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`)) : undefined;
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as { ev: string; name?: string; reason?: string });
}

describe('2a.1: a deliberate leave mid-run', () => {
  it('frees the seat at once, logs quit, keeps a left row, and the player can rejoin next run', async () => {
    const { host, room, code } = await openLobby(colyseus, QUICK_ROOM);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    const bo = await joinPlayer(colyseus, code, 'Bo');
    for (const p of [ann, bo]) p.send(MSG.ready, { ready: true });
    await until(() => [...room.state.players.values()].every((p) => p.ready), 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'run start');
    const annId = ann.sessionId;
    const token = ann.reconnectionToken;

    await ann.leave(true);
    // Well under the 30 s hold: the seat and the hero are gone straight away.
    await until(() => !room.state.players.has(annId), 1000, 'Ann removed');
    expect(room.world.heroes.has(annId)).toBe(false);
    expect(room.state.heroes.has(annId)).toBe(false);

    const annLines = lines(code).filter((l) => l.name === 'Ann');
    expect(annLines.some((l) => l.ev === 'dropped')).toBe(false);
    expect(annLines.find((l) => l.ev === 'left')?.reason).toBe('quit');

    const row = room.world.playerStats().find((r) => r.name === 'Ann');
    expect(row?.left).toBe(true);
    expect(room.world.playerStats().find((r) => r.name === 'Bo')?.left).toBe(false);

    // The old token no longer resumes anything.
    await expect(new Client(`http://127.0.0.1:${TEST_PORT}`).reconnect(token)).rejects.toThrow();
    // A fresh join mid-run is refused, as before; back in the lobby it is accepted.
    await expect(joinPlayer(colyseus, code, 'Ann')).rejects.toThrow();
    host.send(MSG.restart, {});
    await until(() => room.state.phase === 'lobby', 3000, 'back to lobby');
    const again = await joinPlayer(colyseus, code, 'Ann');
    await until(() => room.state.players.has(again.sessionId), 1000, 'Ann back in the lobby');

    await again.leave();
    await bo.leave();
    await host.leave();
  });

  it('a dropped socket (not a leave) still holds the seat', async () => {
    const { host, room, code } = await openLobby(colyseus, QUICK_ROOM);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    const bo = await joinPlayer(colyseus, code, 'Bo');
    for (const p of [ann, bo]) p.send(MSG.ready, { ready: true });
    await until(() => [...room.state.players.values()].every((p) => p.ready), 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'run start');
    const annId = ann.sessionId;

    ann.reconnection.enabled = false;
    await ann.leave(false);
    await until(() => room.state.players.get(annId)?.connected === false, 3000, 'Ann dropped');
    expect(room.world.heroes.has(annId)).toBe(true);
    expect(lines(code).some((l) => l.name === 'Ann' && l.ev === 'left')).toBe(false);

    await bo.leave();
    await host.leave();
  });
});
