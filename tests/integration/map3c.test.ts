/**
 * Stage 3c: the map pick through a real room: synced, kept across Back to lobby, in the world,
 * the `start` line and the ended message (NOTES.md 2026-11-21, "Stage 3c planning").
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { MSG, SERVER_MSG, type RunEndedMessage } from '@crossfire/shared/types';
import { bootServer, joinPlayer, openLobby, sleep, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-map-'));
  process.env.LOG_DIR = dir;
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

type Line = Record<string, unknown> & { ev: string };

function lines(code: string): Line[] {
  const f = existsSync(dir) ? readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`)) : undefined;
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as Line);
}

async function gatesRun(citadel = false) {
  const lobby = await openLobby(colyseus);
  lobby.host.send(MSG.setMode, { mode: 'waves', citadel, map: 'gates' });
  await until(() => lobby.room.state.map === 'gates', 3000, 'gates picked');
  const ann = await joinPlayer(colyseus, lobby.code, 'Ann');
  let ended: RunEndedMessage | null = null;
  ann.onMessage(SERVER_MSG.ended, (m: RunEndedMessage) => (ended = m));
  ann.send(MSG.ready, { ready: true });
  await until(() => lobby.room.state.players.get(ann.sessionId)?.ready === true, 3000, 'ready');
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'running');
  return { ...lobby, ann, ended: () => ended };
}

describe('the map pick in a room', () => {
  it('Open field by default; the host picks Three gates; kept across Back to lobby', async () => {
    const { room, host } = await openLobby(colyseus);
    expect(room.state.map).toBe('field');
    host.send(MSG.setMode, { mode: 'waves', map: 'gates' });
    await until(() => room.state.map === 'gates', 3000, 'gates');
    host.send(MSG.restart, {});
    await sleep(200);
    expect(room.state.map).toBe('gates');
  });

  it('a gates run uses the gates layout; the start line and the ended message name it', async () => {
    const { room, code, ann, ended } = await gatesRun(true);
    expect(room.world.map).toBe('gates');
    expect(room.world.citadelOn).toBe(true);
    // Stage 3j: a Citadel run uses the ×1.5 layout.
    expect(room.world.obstacles.length).toBe(mapLayout('gates', room.world.t, true).obstacles.length + 1);
    await until(() => lines(code).some((l) => l.ev === 'start'), 5000, 'start line');
    expect(lines(code).find((l) => l.ev === 'start')!.map).toBe('gates');
    const h = room.world.heroes.get(ann.sessionId)!;
    h.hp = 0;
    h.status = 'dead';
    await until(() => ended() !== null, 5000, 'ended');
    expect(ended()!.map).toBe('gates');
  });

  it('an Open field run says field in the start line', async () => {
    const { room, host, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    ann.send(MSG.ready, { ready: true });
    await until(() => room.state.players.get(ann.sessionId)?.ready === true, 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'running');
    expect(room.world.map).toBe('field');
    await until(() => lines(code).some((l) => l.ev === 'start'), 5000, 'start line');
    expect(lines(code).find((l) => l.ev === 'start')!.map).toBe('field');
  });
});
