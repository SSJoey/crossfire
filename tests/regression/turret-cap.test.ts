/**
 * Stage 3d: sentry turrets and magnet pulls must not grow without limit (audit 5's threat model).
 * A modified client spamming R gets at most one turret per player (a new one replaces the old);
 * turrets come from a fixed pool; a leaver's turret goes, and nothing is left after the run.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG } from '@crossfire/shared/types';
import { bootServer, input, sleep, startRun, until } from '../integration/helpers';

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

describe('sentry turrets stay bounded', () => {
  it('R spam with a refilled slot: one turret per player, synced as one', async () => {
    const { room, players } = await startRun(colyseus, ['Ann', 'Bo', 'Cy']);
    const w = room.world;
    for (let i = 1; i <= 40; i++) {
      for (const p of players) {
        w.heroes.get(p.sessionId)!.crate = 'turret';
        p.send(MSG.input, input(i, { cast: 'r' }));
      }
      await sleep(10);
    }
    await until(() => room.state.turrets.size === 3, 3000, 'synced');
    await sleep(150);
    expect(w.turrets.count).toBe(3);
    expect(w.turrets.capacity).toBe(TUNING.pickups.turret.cap);
    expect(new Set(w.turrets.items.slice(0, 3).map((t) => t.ownerId)).size).toBe(3);
    expect(room.state.turrets.size).toBe(3);
  });

  it('R without a turret crate places nothing', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    for (let i = 1; i <= 20; i++) players[0]!.send(MSG.input, input(i, { cast: 'r' }));
    await sleep(300);
    expect(room.world.turrets.count).toBe(0);
    expect(room.state.turrets.size).toBe(0);
  });

  it("a leaver's turret is removed; Back to lobby clears the rest", async () => {
    const { room, host, players } = await startRun(colyseus, ['Ann', 'Bo']);
    const w = room.world;
    for (const p of players) {
      w.heroes.get(p.sessionId)!.crate = 'turret';
      p.send(MSG.input, input(1, { cast: 'r' }));
    }
    await until(() => room.state.turrets.size === 2, 3000, 'two turrets');
    await players[0]!.leave();
    await until(() => room.state.turrets.size === 1, 3000, 'one left');
    expect(w.turrets.count).toBe(1);
    host.send(MSG.restart, {});
    await until(() => room.state.phase === 'lobby', 3000, 'lobby');
    expect(room.state.turrets.size).toBe(0);
    expect(w.turrets.count).toBe(0);
  });
});
