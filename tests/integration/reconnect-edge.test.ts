/**
 * Stage 1f reconnect edge cases, in a test room with a short window (RECONNECT_ROOM: 2 s,
 * otherwise the quick room's empty waves).
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import type { Room as ClientRoom } from '@colyseus/sdk';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG } from '@crossfire/shared/types';
import { HoldRoom, RECONNECT_ROOM, ReconnectHoldRoom } from '../../server/src/rooms/HoldRoom';
import { bootServer, joinPlayer, openLobby, sleep, until, type Lobby } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;
const WINDOW_MS = ReconnectHoldRoom.windowSec * 1000;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-reconnect-edge-'));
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

type Line = Record<string, unknown> & { t: number; ev: string };

function lines(code: string): Line[] {
  const f = existsSync(dir) ? readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`)) : undefined;
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as Line);
}

async function run(names: string[]): Promise<Lobby & { players: ClientRoom[] }> {
  const lobby = await openLobby(colyseus, RECONNECT_ROOM);
  const players: ClientRoom[] = [];
  for (const n of names) players.push(await joinPlayer(colyseus, lobby.code, n));
  for (const p of players) p.send(MSG.ready, { ready: true });
  await until(() => [...lobby.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'run start');
  return { ...lobby, players };
}

/**
 * Drops the socket the way a Wi-Fi loss or a closed tab does, with no automatic retry, and waits
 * until the server has handled it (the client's side settles first).
 */
async function drop(r: ClientRoom, room: HoldRoom): Promise<string> {
  r.reconnection.enabled = false;
  const token = r.reconnectionToken;
  const id = r.sessionId;
  await r.leave(false);
  await until(() => room.state.players.get(id)?.connected !== true, 3000, 'server saw the drop');
  return token;
}

describe('reconnect edge cases (stage 1f)', () => {
  it('a Wi-Fi drop: the SDK reconnects by itself and the player is back in the same seat', async () => {
    const { room, code, players } = await run(['Ann', 'Bo']);
    const ann = players[0]!;
    const id = ann.sessionId;
    ann.reconnection.minUptime = 0;
    ann.reconnection.minDelay = 50;
    let reconnected = false;
    ann.onReconnect(() => {
      reconnected = true;
    });
    // Not awaited: with automatic reconnection the leave never settles (the room carries on).
    void ann.leave(false);
    await until(() => reconnected, 5000, 'SDK reconnect');
    expect(ann.sessionId).toBe(id);
    await until(() => room.state.players.get(id)?.connected === true, 3000, 'marked connected');
    const log = lines(code);
    expect(log.some((l) => l.ev === 'dropped' && l.name === 'Ann')).toBe(true);
    expect(log.some((l) => l.ev === 'reconnected' && l.name === 'Ann')).toBe(true);
  });

  it('a dropped hero stands still and keeps bleeding out while downed', async () => {
    const { room, players } = await run(['Ann', 'Bo']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    h.hp = 0;
    await until(() => h.status === 'downed', 3000, 'downed');
    const token = await drop(ann, room);
    const b0 = h.bleedOut;
    await sleep(1000);
    expect(h.status).toBe('downed');
    expect(b0 - h.bleedOut).toBeGreaterThan(0.7);
    expect(h.input.moveX).toBe(0);
    expect(h.input.moveZ).toBe(0);
    const back = await colyseus.sdk.reconnect(token);
    expect(back.sessionId).toBe(ann.sessionId);
  });

  it(`after the window the hero is removed, logged as a timeout, and its colour is freed`, async () => {
    const { room, code, players } = await run(['Ann', 'Bo']);
    const ann = players[0]!;
    const id = ann.sessionId;
    const color = room.state.players.get(id)!.color;
    const token = await drop(ann, room);
    await sleep(WINDOW_MS + 600);
    expect(room.world.heroes.has(id)).toBe(false);
    expect(room.state.heroes.has(id)).toBe(false);
    expect(room.state.players.has(id)).toBe(false);
    await expect(colyseus.sdk.reconnect(token)).rejects.toThrow();
    expect(lines(code).find((l) => l.ev === 'left')).toMatchObject({ name: 'Ann', reason: 'timeout' });
    expect([...room.state.players.values()].some((p) => p.color === color)).toBe(false);
  });

  it('the window keeps counting while the run is paused', async () => {
    const { room, host, players } = await run(['Ann', 'Bo']);
    const ann = players[0]!;
    host.send(MSG.pause, {});
    await until(() => room.state.paused, 3000, 'paused');
    await drop(ann, room);
    await sleep(WINDOW_MS + 600);
    expect(room.state.players.has(ann.sessionId)).toBe(false);
  });

  it('kicking a dropped player ends its wait: the reconnect is refused', async () => {
    const { room, host, code, players } = await run(['Ann', 'Bo']);
    const ann = players[0]!;
    const id = ann.sessionId;
    const token = await drop(ann, room);
    await until(() => room.state.players.get(id)?.connected === false, 3000, 'dropped');
    host.send(MSG.kick, { sessionId: id });
    await until(() => !room.state.players.has(id), 3000, 'kicked');
    await expect(colyseus.sdk.reconnect(token)).rejects.toThrow();
    expect(lines(code).find((l) => l.ev === 'left')).toMatchObject({ name: 'Ann', reason: 'kicked' });
  });

  it('the host goes back to the lobby while a player is dropped: the player reconnects into the lobby', async () => {
    const { room, host, players } = await run(['Ann', 'Bo']);
    const ann = players[0]!;
    const token = await drop(ann, room);
    host.send(MSG.restart, {});
    await until(() => room.state.phase === 'lobby', 3000, 'lobby');
    const back = await colyseus.sdk.reconnect(token);
    expect(back.sessionId).toBe(ann.sessionId);
    await until(() => room.state.players.get(ann.sessionId)?.connected === true, 3000, 'connected');
  });

  it('a run that ends while a player is dropped: the end screen waits for them', async () => {
    const { room, players } = await run(['Ann', 'Bo']);
    const [ann, bo] = players as [ClientRoom, ClientRoom];
    const token = await drop(ann, room);
    for (const h of room.world.heroes.values()) {
      h.hp = 0;
      h.status = 'dead';
    }
    await until(() => room.state.phase === 'ended', 3000, 'ended');
    const back = await colyseus.sdk.reconnect(token);
    await until(() => back.state !== undefined, 3000, 'state');
    expect(room.state.players.get(ann.sessionId)?.connected).toBe(true);
    await bo.leave();
  });

  it('a drop in the lobby is a plain leave (no wait)', async () => {
    const { room, code } = await openLobby(colyseus, RECONNECT_ROOM);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    const token = await drop(ann, room);
    await until(() => room.state.players.size === 0, 3000, 'left');
    await expect(colyseus.sdk.reconnect(token)).rejects.toThrow();
  });

  it('host pages and bots are never kept for a reconnect', async () => {
    const { room, host } = await openLobby(colyseus, RECONNECT_ROOM);
    const host2 = await colyseus.sdk.joinById(room.roomId, { role: 'host' });
    const token = await drop(host2, room);
    await until(() => room.hostCount === 1, 3000, 'host page gone');
    await expect(colyseus.sdk.reconnect(token)).rejects.toThrow();
    await host.leave();
  });

  it('with the LAN seat rules on, a reconnect is not blocked by its own held seat', async () => {
    const prev = HoldRoom.treatLoopbackAsLan;
    HoldRoom.treatLoopbackAsLan = true;
    try {
      const { room, players } = await run(['Ann']);
      const ann = players[0]!;
      const token = await drop(ann, room);
      const back = await colyseus.sdk.reconnect(token);
      expect(back.sessionId).toBe(ann.sessionId);
      await until(() => room.state.players.get(ann.sessionId)?.connected === true, 3000, 'connected');
    } finally {
      HoldRoom.treatLoopbackAsLan = prev;
    }
  });
});
