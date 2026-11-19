/**
 * Stage 2a: the flare works in any state (standing, downed, dead), every 10 s. It is a message a
 * hostile client can send at will, so it gets a regression test here (CLAUDE.md, guard rule;
 * audit 4 side note, NOTES.md 2026-11-19). Exactly `{ x, z }` with finite numbers; clamped to the
 * map; one per cooldown; players only, running runs only; every refusal counted.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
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

describe('the flare in any state', () => {
  it('standing, downed and dead players can flare; the point is clamped to the map', async () => {
    const { room, players } = await startRun(colyseus, ['Ann', 'Bo', 'Cy']);
    const [ann, bo, cy] = players as [(typeof players)[0], (typeof players)[0], (typeof players)[0]];
    const hb = room.world.heroes.get(bo.sessionId)!;
    hb.status = 'downed';
    hb.prevStatus = 'downed';
    const hc = room.world.heroes.get(cy.sessionId)!;
    hc.hp = 0;
    hc.status = 'dead';
    hc.prevStatus = 'dead';
    ann.send(MSG.flare, { x: 1, z: 1 });
    bo.send(MSG.flare, { x: 2, z: 2 });
    cy.send(MSG.flare, { x: 5000, z: 0 }); // allowed (within ±maxAbsNumber), far off the map
    await until(() => room.state.flares.size === 3, 3000, 'three flares');
    for (const f of room.state.flares.values())
      expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(TUNING.ring.mapRadius + 1e-6);
  });

  it('once per cooldown; junk payloads refused, each counted', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    ann.send(MSG.flare, { x: 1, z: 1 });
    await until(() => room.state.flares.size === 1, 3000, 'first flare');
    const junk: unknown[] = [
      { x: 1, z: 1 }, // within the cooldown
      undefined,
      [1, 1],
      { x: 'a', z: 1 },
      { x: Number.NaN, z: 1 },
      { x: 1e6, z: 1 }, // beyond ±maxAbsNumber
      { x: 1 },
      { x: 1, z: 1, y: 0 },
    ];
    const before = room.netStats(ann.sessionId)!.rejected;
    for (const j of junk) ann.send(MSG.flare, j);
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + junk.length, 3000, 'all refused');
    expect(room.state.flares.size).toBe(1);
  });

  it('not from the host page, not in the lobby', async () => {
    const run = await startRun(colyseus, ['Ann']);
    run.host.send(MSG.flare, { x: 1, z: 1 });
    await sleep(200);
    expect(run.room.state.flares.size).toBe(0);
    await colyseus.cleanup();
    const { room, code } = await openLobby(colyseus);
    const bo = await joinPlayer(colyseus, code, 'Bo');
    await until(() => room.state.players.has(bo.sessionId), 3000, 'joined');
    const before = room.netStats(bo.sessionId)!.rejected;
    bo.send(MSG.flare, { x: 1, z: 1 });
    await until(() => room.netStats(bo.sessionId)!.rejected > before, 3000, 'refused in the lobby');
    expect(room.state.flares.size).toBe(0);
  });
});
