/**
 * Stage 9 (NOTES.md 2026-12-13, "Stage 9 planning"): the moving hold point through a real room:
 * the centre, the announced next site and whether this run moves are synced to the clients.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG } from '@crossfire/shared/types';
import { bootServer, joinPlayer, openLobby, until } from './helpers';

let colyseus: ColyseusTestServer;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  process.env.LOG_DIR = mkdtempSync(join(tmpdir(), 'crossfire-hold9-'));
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

async function run(setup: Record<string, unknown>) {
  const { room, host, code } = await openLobby(colyseus);
  host.send(MSG.setMode, setup);
  await until(() => room.state.map === (setup.map ?? 'field'), 3000, 'map');
  const ann = await joinPlayer(colyseus, code, 'Ann');
  ann.send(MSG.ready, { ready: true });
  await until(() => room.state.players.get(ann.sessionId)?.ready === true, 3000, 'ready');
  host.send(MSG.start, {});
  await until(() => room.state.phase === 'running', 3000, 'running');
  return room;
}

describe('the hold point in a room', () => {
  it('starts at the map centre with nothing announced, on a map where it moves', async () => {
    const room = await run({ mode: 'waves', citadel: true, map: 'field' });
    expect(room.state.holdMoves).toBe(true);
    expect(room.state.holdX).toBe(0);
    expect(room.state.holdZ).toBe(0);
    expect(room.state.nextHoldOn).toBe(false);
  });

  it('syncs the centre and the announced site as the world changes them', async () => {
    const room = await run({ mode: 'waves', citadel: true, map: 'field' });
    room.world.hold = { x: 8.5, z: -8.5 };
    room.world.nextHold = { x: -8.5, z: 8.5 };
    await until(() => room.state.nextHoldOn === true, 3000, 'announced');
    expect(room.state.holdX).toBeCloseTo(8.5);
    expect(room.state.holdZ).toBeCloseTo(-8.5);
    expect(room.state.nextHoldX).toBeCloseTo(-8.5);
    expect(room.state.nextHoldZ).toBeCloseTo(8.5);
    room.world.nextHold = null;
    await until(() => room.state.nextHoldOn === false, 3000, 'cleared');
  });

  it('is off on another map and in Holdout', async () => {
    const a = await run({ mode: 'waves', citadel: true, map: 'gates' });
    expect(a.state.holdMoves).toBe(false);
    await colyseus.cleanup();
    const b = await run({ mode: 'holdout', citadel: true, map: 'field' });
    expect(b.state.holdMoves).toBe(false);
  });
});
