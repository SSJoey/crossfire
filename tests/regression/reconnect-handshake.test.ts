/**
 * Found while fixing the flaky browser tests (NOTES.md 2026-11-20): after a short drop, the SDK
 * opens a new socket and `room.send` writes to it at once, before the reconnect's JOIN handshake
 * is done. The server (audit 1: a joining client may only send JOIN or LEAVE frames) then kicks
 * the player as "protocol". On a busy laptop the game loop easily sends in that gap. The client
 * now holds its messages during the gap (`holdDuringHandshake`), and the player stays.
 */
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import type { Room as ClientRoom } from '@colyseus/sdk';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG } from '@crossfire/shared/types';
import { holdDuringHandshake, inHandshakeGap, sendAfterReconnect } from '../../client/src/net/handshake';
import { RECONNECT_ROOM } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, joinPlayer, openLobby, sleep, until } from '../integration/helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-handshake-'));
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

function events(code: string): string[] {
  const f = readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`));
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => {
      const o = JSON.parse(l) as { ev: string; reason?: string };
      return o.reason ? `${o.ev}:${o.reason}` : o.ev;
    });
}

/** A slow browser: the reconnect's JOIN handshake (frame 10) is handled `ms` after it arrives. */
function slowHandshake(r: ClientRoom, ms: number): void {
  const room = r as unknown as {
    connection: { events: { onmessage: (e: { data: ArrayBuffer }) => void } };
    reconnection: { isReconnecting: boolean };
  };
  const orig = room.connection.events.onmessage;
  room.connection.events.onmessage = (e) => {
    if (room.reconnection.isReconnecting && new Uint8Array(e.data)[0] === 10) setTimeout(() => orig(e), ms);
    else orig(e);
  };
}

async function dropWhileSending(guarded: boolean) {
  const lobby = await openLobby(colyseus, RECONNECT_ROOM);
  const ann = await joinPlayer(colyseus, lobby.code, 'Ann');
  if (guarded) holdDuringHandshake(ann);
  ann.send(MSG.ready, { ready: true });
  await until(() => [...lobby.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'run');
  ann.reconnection.minUptime = 0;
  ann.reconnection.minDelay = 50;
  let seq = 0;
  // The game loop: an input every tick (20 Hz).
  const loop = setInterval(() => ann.send(MSG.input, input(++seq)), 50);
  await sleep(300);
  slowHandshake(ann, 300);
  void ann.leave(false);
  await sleep(2000);
  const acceptedBefore = lobby.room.netStats(ann.sessionId)?.accepted ?? -1;
  await sleep(500);
  clearInterval(loop);
  const acceptedAfter = lobby.room.netStats(ann.sessionId)?.accepted ?? -1;
  return { lobby, ann, acceptedBefore, acceptedAfter };
}

describe('a reconnect with a slow handshake while the game sends', () => {
  it('without the guard the server kicks the player (the bug, kept as a check of the setup)', async () => {
    const { lobby } = await dropWhileSending(false);
    expect(events(lobby.code)).toContain('left:protocol');
  });

  it('with the guard the player is back in the same seat, and inputs flow again', async () => {
    const { lobby, ann, acceptedBefore, acceptedAfter } = await dropWhileSending(true);
    const ev = events(lobby.code);
    expect(ev).toContain('dropped');
    expect(ev).toContain('reconnected');
    expect(ev.some((e) => e.startsWith('left'))).toBe(false);
    expect(lobby.room.state.players.get(ann.sessionId)?.connected).toBe(true);
    expect(acceptedAfter).toBeGreaterThan(acceptedBefore);
  });

  // 4 Dec: join.ts re-sends the settings from `onReconnect`, which the SDK calls before it
  // acknowledges the rejoin.
  async function resendOnReconnect(deferred: boolean) {
    const lobby = await openLobby(colyseus, RECONNECT_ROOM);
    const ann = await joinPlayer(colyseus, lobby.code, 'Ann');
    holdDuringHandshake(ann);
    ann.send(MSG.ready, { ready: true });
    await until(() => [...lobby.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
    lobby.host.send(MSG.start, {});
    await until(() => lobby.room.state.phase === 'running', 3000, 'run');
    ann.reconnection.minUptime = 0;
    ann.reconnection.minDelay = 50;
    const resend = () => ann.send(MSG.settings, { assist: false });
    if (deferred) sendAfterReconnect(ann, resend);
    else ann.onReconnect(resend);
    await sleep(200);
    void ann.leave(false);
    await sleep(1500);
    return { lobby, ann };
  }

  it('a send straight from onReconnect gets the player kicked (the bug, as a setup check)', async () => {
    const { lobby } = await resendOnReconnect(false);
    expect(events(lobby.code)).toContain('left:protocol');
  });

  it('sendAfterReconnect: the send goes out after the acknowledgement, and the player stays', async () => {
    const { lobby, ann } = await resendOnReconnect(true);
    const ev = events(lobby.code);
    expect(ev).toContain('reconnected');
    expect(ev.some((e) => e.startsWith('left'))).toBe(false);
    expect(lobby.room.netStats(ann.sessionId)?.accepted).toBeGreaterThanOrEqual(2);
  });

  it('inHandshakeGap: only while reconnecting on an open socket', () => {
    const r = (reconnecting: boolean, open: boolean) => ({
      reconnection: { isReconnecting: reconnecting },
      connection: { isOpen: open },
    });
    expect(inHandshakeGap(r(true, true))).toBe(true);
    expect(inHandshakeGap(r(true, false))).toBe(false); // closed: the SDK queues it
    expect(inHandshakeGap(r(false, true))).toBe(false);
    expect(inHandshakeGap({ reconnection: { isReconnecting: true } })).toBe(false);
  });
});
