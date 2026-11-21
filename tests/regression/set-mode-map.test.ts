/**
 * Stage 3c: `MSG.setMode` gains an optional `map` id (NOTES.md 2026-11-21, "Stage 3c planning").
 * A changed message gets a regression test (CLAUDE.md, guard rule): host page only, lobby only,
 * own keys `mode`, `citadel` and `map` only, `map` a known id. Each refusal from the host is counted.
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

describe('setMode with a map', () => {
  it('Open field by default', async () => {
    const { room } = await openLobby(colyseus);
    expect(room.state.map).toBe('field');
  });

  it('a player cannot pick the map', async () => {
    const { room, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    await until(() => room.state.players.has(ann.sessionId), 3000, 'joined');
    ann.send(MSG.setMode, { mode: 'waves', map: 'gates' });
    await sleep(300);
    expect(room.state.map).toBe('field');
  });

  it('refused during a run (the world keeps its map)', async () => {
    const { room, host } = await startRun(colyseus, ['Ann']);
    const before = room.netStats(host.sessionId)!.rejected;
    host.send(MSG.setMode, { mode: 'waves', map: 'gates' });
    await until(() => room.netStats(host.sessionId)!.rejected >= before + 1, 3000, 'rejected');
    expect(room.state.map).toBe('field');
    expect(room.world.map).toBe('field');
  });

  it('refuses fake maps and junk from the host, each counted', async () => {
    const { room, host } = await openLobby(colyseus);
    const junk: unknown[] = [
      { mode: 'waves', map: 2 },
      { mode: 'waves', map: 'Gates' },
      { mode: 'waves', map: 'gates2' },
      { mode: 'waves', map: '__proto__' },
      { mode: 'waves', map: 'constructor' },
      { mode: 'waves', map: null },
      { mode: 'waves', map: ['gates'] },
      { mode: 'waves', map: { id: 'gates' } },
      { mode: 'waves', map: 'x'.repeat(8000) },
      { mode: 'waves', citadel: true, map: 'gates', extra: 1 },
      { map: 'gates' },
    ];
    const before = room.netStats(host.sessionId)!.rejected;
    for (const j of junk) host.send(MSG.setMode, j);
    await until(() => room.netStats(host.sessionId)!.rejected >= before + junk.length, 3000, 'all rejected');
    expect(room.state.map).toBe('field');
    expect(room.state.citadel).toBe(false);
  });

  it('the old payloads keep the map', async () => {
    const { room, host } = await openLobby(colyseus);
    host.send(MSG.setMode, { mode: 'waves', citadel: false, map: 'gates' });
    await until(() => room.state.map === 'gates', 3000, 'gates');
    host.send(MSG.setMode, { mode: 'endless' });
    await until(() => room.state.mode === 'endless', 3000, 'endless');
    host.send(MSG.setMode, { mode: 'endless', citadel: true });
    await until(() => room.state.citadel, 3000, 'citadel');
    expect(room.state.map).toBe('gates');
  });
});
