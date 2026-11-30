/**
 * Stage 3k: `MSG.setMode` accepts `map: 'coil'`, The Coil, which needs the citadel (NOTES.md
 * 2026-11-30, "Stage 3k planning", JCCJ answer 4). A changed message gets a regression test
 * (CLAUDE.md, guard rule): The Coil without the citadel is refused and counted; turning the
 * citadel off on The Coil switches the map to Three gates; a player still can't pick it.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG } from '@crossfire/shared/types';
import { bootServer, joinPlayer, openLobby, sleep, until } from '../integration/helpers';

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

describe('setMode with The Coil', () => {
  it('The Coil with the citadel on is taken', async () => {
    const { room, host } = await openLobby(colyseus);
    host.send(MSG.setMode, { mode: 'waves', citadel: true, map: 'coil' });
    await until(() => room.state.map === 'coil', 3000, 'coil');
    expect(room.state.citadel).toBe(true);
  });

  it('The Coil without the citadel is refused, and counted', async () => {
    const { room, host } = await openLobby(colyseus);
    const junk: unknown[] = [
      { mode: 'waves', citadel: false, map: 'coil' },
      { mode: 'waves', map: 'coil' },
      { mode: 'endless', map: 'coil' },
      { mode: 'waves', map: 'Coil' },
    ];
    const before = room.netStats(host.sessionId)!.rejected;
    for (const j of junk) host.send(MSG.setMode, j);
    await until(() => room.netStats(host.sessionId)!.rejected >= before + junk.length, 3000, 'all rejected');
    expect(room.state.map).toBe('field');
    expect(room.state.citadel).toBe(false);
  });

  it('turning the citadel off on The Coil switches to Three gates', async () => {
    const { room, host } = await openLobby(colyseus);
    host.send(MSG.setMode, { mode: 'waves', citadel: true, map: 'coil' });
    await until(() => room.state.map === 'coil', 3000, 'coil');
    host.send(MSG.setMode, { mode: 'waves', citadel: false });
    await until(() => !room.state.citadel, 3000, 'citadel off');
    expect(room.state.map).toBe('gates');
  });

  it('a player cannot pick The Coil', async () => {
    const { room, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    await until(() => room.state.players.has(ann.sessionId), 3000, 'joined');
    ann.send(MSG.setMode, { mode: 'waves', citadel: true, map: 'coil' });
    await sleep(300);
    expect(room.state.map).toBe('field');
  });
});
