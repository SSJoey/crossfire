import type { Room as ClientRoom } from '@colyseus/sdk';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS, MSG } from '@crossfire/shared/types';
import { HoldRoom, QUICK_ROOM } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, joinPlayer, openLobby, sleep, until } from './helpers';

/** Hero auras (stage 1d.3, NOTES.md 2026-11-11) through a real room. */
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

/** The quick room (empty waves) with each player on the given hero. */
async function start(picks: [string, string][]) {
  const lobby = await openLobby(colyseus, QUICK_ROOM);
  const players: ClientRoom[] = [];
  for (const [n, hero] of picks) {
    const p = await joinPlayer(colyseus, lobby.code, n);
    p.send(MSG.pick, { hero });
    players.push(p);
  }
  await until(
    () => [...lobby.room.state.players.values()].every((p, i) => p.hero === picks[i]![1]),
    3000,
    'picks',
  );
  for (const p of players) p.send(MSG.ready, { ready: true });
  await until(() => [...lobby.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'run start');
  return { ...lobby, players };
}

describe('auras sync (1d.3)', () => {
  it("each hero's synced aura bits follow who stands near whom", async () => {
    const { room, players } = await start([
      ['Ann', 'bastion'],
      ['Bo', 'tide'],
    ]);
    const [ann, bo] = players as [ClientRoom, ClientRoom];
    const hs = (p: ClientRoom) => room.state.heroes.get(p.sessionId)!;
    const both = AURA_BITS.bulwark | AURA_BITS.wellspring;
    // Start slots are spread over 8 seats around the hold point: neighbours are 2.8 m apart. Stage H2:
    // Bulwark is for allies only, so Ann (Bastion) is under Bo's Wellspring but not her own Bulwark.
    await until(
      () => hs(ann).auras === AURA_BITS.wellspring && hs(bo).auras === both,
      3000,
      'both under both',
    );

    // Bo walks straight out, away from the hold point, until Bo is under only their own aura.
    const seq = { n: 0 };
    const t0 = Date.now();
    while (hs(bo).auras !== AURA_BITS.wellspring || hs(ann).auras !== 0) {
      if (Date.now() - t0 > 8000) throw new Error('Bo never left Ann');
      const b = hs(bo);
      const l = Math.hypot(b.x, b.z) || 1;
      bo.send(MSG.input, input(++seq.n, { moveX: b.x / l, moveZ: b.z / l }));
      ann.send(MSG.input, input(seq.n));
      await sleep(50);
    }
    const a = hs(ann);
    const b = hs(bo);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(TUNING.heroes.bastion.aura.radius - 0.5);
  });
});

describe('the removed 1d.2 messages (1d.3)', () => {
  it('choosePassive and debugIntermission are unknown types: counted, and the run goes on', async () => {
    HoldRoom.debugHeroSwitch = true;
    try {
      const { room, players } = await start([['Ann', 'ember']]);
      const ann = players[0]!;
      const before = room.netStats(ann.sessionId)!.unknown;
      ann.send('choosePassive', { index: 0 });
      ann.send('debugIntermission', {});
      await until(() => room.netStats(ann.sessionId)!.unknown === before + 2, 3000, 'unknown counted');
      expect(room.state.phase).toBe('running');
      expect(room.state.waveState).not.toBe('intermission');
      expect('choosePassive' in MSG).toBe(false);
      expect('debugIntermission' in MSG).toBe(false);
    } finally {
      HoldRoom.debugHeroSwitch = false;
    }
  });
});
