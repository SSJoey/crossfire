import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LOAD_ROOM_NAME, MSG } from '@crossfire/shared/types';
import { TUNING } from '@crossfire/shared/tuning';
import { createApp } from '../../server/src/app';
import type { HoldRoom } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, joinPlayer, until } from './helpers';

const LOAD_ROOM = LOAD_ROOM_NAME;

describe('load room is absent by default', () => {
  let colyseus: ColyseusTestServer;
  beforeAll(async () => {
    colyseus = await bootServer();
  });
  afterAll(async () => {
    await colyseus.shutdown();
  });

  it('creating hold_load fails on a normal server', async () => {
    await expect(colyseus.sdk.create(LOAD_ROOM, { role: 'host' })).rejects.toThrow();
  });
});

describe('load room (CROSSFIRE_LOAD_ROOM)', () => {
  let colyseus: ColyseusTestServer;
  beforeAll(async () => {
    colyseus = await boot(createApp({ loadRooms: true }));
  });
  afterAll(async () => {
    await colyseus.shutdown();
  });
  beforeEach(async () => {
    await colyseus.cleanup();
  });

  it('stage 3d: with turrets: true every standing hero keeps a sentry turret; without it, none', async () => {
    for (const turrets of [true, false]) {
      const host = await colyseus.sdk.create(LOAD_ROOM, { role: 'host', enemyCap: 10, turrets });
      const room = colyseus.getRoomById<HoldRoom>(host.roomId);
      const players = [
        await joinPlayer(colyseus, host.roomId, 'Bot 1'),
        await joinPlayer(colyseus, host.roomId, 'Bot 2'),
      ];
      for (const p of players) p.send(MSG.ready, { ready: true });
      await until(() => [...room.state.players.values()].every((p) => p.ready), 3000, 'ready');
      host.send(MSG.start, {});
      await until(() => room.state.phase === 'running', 3000, 'running');
      if (turrets) await until(() => room.state.turrets.size === 2, 3000, 'two turrets');
      else {
        await new Promise((r) => setTimeout(r, 500));
        expect(room.world.turrets.count).toBe(0);
      }
      await host.leave();
      for (const p of players) await p.leave();
    }
  });

  it('only a host page can open it: a player cannot create one', async () => {
    await expect(colyseus.sdk.create(LOAD_ROOM, { name: 'Mallory' })).rejects.toThrow();
  });

  it('fills to the requested cap, stays there, and heroes take no damage', async () => {
    const host = await colyseus.sdk.create(LOAD_ROOM, { role: 'host', enemyCap: 20 });
    const room = colyseus.getRoomById<HoldRoom>(host.roomId);
    expect(room.world.t.waves.enemyCap).toBe(20);
    const players = [
      await joinPlayer(colyseus, host.roomId, 'Bot 1'),
      await joinPlayer(colyseus, host.roomId, 'Bot 2'),
    ];
    for (const p of players) p.send(MSG.ready, { ready: true });
    await until(() => [...room.state.players.values()].every((p) => p.ready), 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'running');

    // Walk one hero out of the ring and shoot: nothing should hurt either hero. Stage 3g: each
    // shoots at the nearest risen enemy (waves come from only 2 or 3 sides now, so a fixed aim
    // could miss every enemy for the whole test).
    let seq = 1;
    const aimAt = (id: string) => {
      const h = room.world.heroes.get(id);
      let best = { aimX: 10, aimZ: 5 };
      let bd = Infinity;
      if (!h) return best;
      for (let i = 0; i < room.world.enemies.count; i++) {
        const e = room.world.enemies.items[i]!;
        if (!e.targetable) continue;
        const d = (e.x - h.x) ** 2 + (e.z - h.z) ** 2;
        if (d < bd) {
          bd = d;
          best = { aimX: e.x, aimZ: e.z };
        }
      }
      return best;
    };
    const ids = [...room.world.heroes.keys()];
    const timer = setInterval(() => {
      players[0]!.send(MSG.input, input(seq, { moveX: 1, attack: true, ...aimAt(ids[0]!) }));
      players[1]!.send(MSG.input, input(seq, { attack: true, ...aimAt(ids[1]!) }));
      seq++;
    }, 50);
    try {
      await until(() => room.world.enemies.count === 20, 5000, 'cap reached');
      // Enemies need ~6 s to walk in from the spawn ring and start swinging.
      const counts: number[] = [];
      const t0 = Date.now();
      while (Date.now() - t0 < 9000) {
        counts.push(room.world.enemies.count);
        await new Promise((r) => setTimeout(r, 250));
      }
      expect(Math.min(...counts)).toBeGreaterThanOrEqual(18);
      // Stage 3h: the load mix has more slow kinds (brutes, shieldbearers), so the first kill can
      // come later than the 9 s above; wait for it (the walk in from the spawn ring is under 20 s).
      await until(() => room.world.kills > 0, 12000, 'a kill');
      for (const h of room.world.heroes.values()) {
        expect(h.status).toBe('standing');
        expect(h.hp).toBe(TUNING.heroes.ember.maxHp);
      }
      const outside = [...room.world.heroes.values()].some((h) => Math.hypot(h.x, h.z) > TUNING.ring.radius);
      expect(outside).toBe(true);
    } finally {
      clearInterval(timer);
    }
  }, 35_000);

  it('a bad or missing cap falls back to the game cap', async () => {
    const host = await colyseus.sdk.create(LOAD_ROOM, { role: 'host', enemyCap: 'lots' });
    const room = colyseus.getRoomById<HoldRoom>(host.roomId);
    expect(room.world.t.waves.enemyCap).toBe(TUNING.waves.enemyCap);
  });

  it('the normal hold room still uses the real tuning on this server', async () => {
    const host = await colyseus.sdk.create('hold', { role: 'host', enemyCap: 5 });
    const room = colyseus.getRoomById<HoldRoom>(host.roomId);
    expect(room.world.t).toBe(TUNING);
  });
});
