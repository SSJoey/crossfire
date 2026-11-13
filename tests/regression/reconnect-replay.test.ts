/**
 * Audit 3, A3 (medium). When a reconnection token is used while its player's old socket is still
 * open (a reload after a silent Wi-Fi drop, before the server notices), Colyseus closes the old
 * socket with 4002 and expects onDrop to allow the reconnection. HoldRoom treated every 4002 as
 * "the server cut this client off" and removed the player (logged as `protocol`). Now a socket
 * replaced by its own token is a normal drop: the reload gets the same seat and hero back.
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
  dir = mkdtempSync(join(tmpdir(), 'crossfire-replay-'));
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

describe('A3: a reconnect while the old socket is still open', () => {
  it('resumes the same seat and hero instead of removing the player', async () => {
    const { host, room, code } = await openLobby(colyseus, QUICK_ROOM);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    const bo = await joinPlayer(colyseus, code, 'Bo');
    ann.reconnection.enabled = false;
    for (const p of [ann, bo]) p.send(MSG.ready, { ready: true });
    await until(() => [...room.state.players.values()].every((p) => p.ready), 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'run start');
    const annId = ann.sessionId;
    const heroId = room.world.heroes.get(annId)!.heroId;

    // The "reload": a new client with Ann's token, while Ann's first socket is still open.
    const reload = await new Client(`http://127.0.0.1:${TEST_PORT}`).reconnect(ann.reconnectionToken);
    expect(reload.sessionId).toBe(annId);
    await until(() => room.state.players.get(annId)?.connected === true, 3000, 'Ann back');
    expect(room.world.heroes.get(annId)?.heroId).toBe(heroId);
    expect(room.state.players.size).toBe(2);
    const annLines = lines(code).filter((l) => l.name === 'Ann');
    expect(annLines.some((l) => l.ev === 'left')).toBe(false);
    expect(annLines.some((l) => l.ev === 'dropped')).toBe(true);

    await reload.leave();
    await bo.leave();
    await host.leave();
  });
});
