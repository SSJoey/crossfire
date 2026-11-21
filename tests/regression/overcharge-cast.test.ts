/**
 * Stage 3b: the overcharge rides the input message as a new cast id ('g'), so it gets a regression
 * test (CLAUDE.md, guard rule; BRIEF-3.md 3b). It takes effect only from a standing hero within 3 m
 * of a standing citadel, once per element cooldown, in a running unpaused run; a modified client
 * sending it anyway changes nothing.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { elementIndex } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG } from '@crossfire/shared/types';
import { HoldRoom } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, joinPlayer, openLobby, sleep, until } from '../integration/helpers';

let colyseus: ColyseusTestServer;
const R = TUNING.ring.holdRadius;
const FIRE = elementIndex('fire');

beforeAll(async () => {
  colyseus = await bootServer();
});
afterAll(async () => {
  await colyseus.shutdown();
});
beforeEach(async () => {
  await colyseus.cleanup();
});

/** A citadel run with ready players (Ember, the default hero); Ann is the first. */
async function citadelRun(citadel = true, names = ['Ann']) {
  const lobby = await openLobby(colyseus);
  lobby.host.send(MSG.setMode, { mode: 'waves', citadel });
  await until(() => lobby.room.state.citadel === citadel, 3000, 'citadel set');
  const players = [];
  for (const n of names) players.push(await joinPlayer(colyseus, lobby.code, n));
  for (const p of players) p.send(MSG.ready, { ready: true });
  await until(() => [...lobby.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
  const ann = players[0]!;
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'running');
  const h = lobby.room.world.heroes.get(ann.sessionId)!;
  return { ...lobby, ann, h };
}

/** Puts the hero 1 m off the wall and holds it there. */
function park(h: { x: number; z: number }, gap = 1): void {
  h.x = 0;
  h.z = -(R + gap);
}

describe("cast 'g' does nothing", () => {
  it('with the citadel off', async () => {
    const { room, ann, h } = await citadelRun(false);
    park(h);
    for (let i = 1; i <= 10; i++) ann.send(MSG.input, input(i, { cast: 'g', aimX: h.x, aimZ: h.z - 5 }));
    await sleep(300);
    expect(room.world.ocCd.every((c) => c === 0)).toBe(true);
    expect(room.world.ocCounts.every((c) => c === 0)).toBe(true);
    expect(room.state.citadelTiers).toBe(0);
  });

  it('out of range', async () => {
    const { room, ann, h } = await citadelRun();
    park(h, TUNING.citadel.overcharge.range + 2);
    ann.send(MSG.input, input(1, { cast: 'g', aimX: h.x, aimZ: h.z - 5 }));
    await sleep(300);
    expect(room.world.ocCd[FIRE]).toBe(0);
  });

  it('while downed (a teammate keeps the run going)', async () => {
    const { room, ann, h } = await citadelRun(true, ['Ann', 'Bo']);
    park(h);
    h.status = 'downed';
    h.prevStatus = 'downed';
    h.hp = 0;
    ann.send(MSG.input, input(1, { cast: 'g', aimX: h.x, aimZ: h.z - 5 }));
    await sleep(300);
    expect(room.state.phase).toBe('running');
    expect(room.world.ocCd[FIRE]).toBe(0);
  });

  it('while paused (ignored, not saved for the resume)', async () => {
    const { room, host, ann, h } = await citadelRun();
    park(h);
    host.send(MSG.pause, {});
    await until(() => room.state.paused, 3000, 'paused');
    ann.send(MSG.input, input(1, { cast: 'g', aimX: h.x, aimZ: h.z - 5 }));
    await sleep(200);
    host.send(MSG.resume, {});
    await until(() => !room.state.paused, 3000, 'resumed');
    await sleep(200);
    expect(room.world.ocCounts[FIRE]).toBe(0);
  });

  it('in the lobby', async () => {
    const { room, code, host } = await openLobby(colyseus);
    host.send(MSG.setMode, { mode: 'waves', citadel: true });
    const ann = await joinPlayer(colyseus, code, 'Ann');
    await until(() => room.state.players.has(ann.sessionId), 3000, 'joined');
    ann.send(MSG.input, input(1, { cast: 'g' }));
    await sleep(200);
    expect(room.world.heroes.size).toBe(0);
    expect(room.world.ocCounts.every((c) => c === 0)).toBe(true);
  });
});

describe("cast 'g' in range", () => {
  it('a burst of them overcharges once, then the cooldown refuses the rest', async () => {
    const { room, ann, h } = await citadelRun();
    park(h);
    for (let i = 1; i <= 30; i++) ann.send(MSG.input, input(i, { cast: 'g', aimX: h.x, aimZ: h.z - 5 }));
    await until(() => room.world.ocCounts[FIRE]! > 0, 3000, 'overcharge');
    await sleep(300);
    park(h);
    expect(room.world.ocCounts[FIRE]).toBe(1);
    expect(room.world.ocCd[FIRE]).toBeGreaterThan(TUNING.citadel.overcharge.cooldownSec - 1);
    await until(() => room.state.ocCdFire > 0, 3000, 'synced cooldown');
  });

  it('look-alike cast ids are refused as bad inputs', async () => {
    HoldRoom.debugHeroSwitch = false;
    const { room, ann, h } = await citadelRun();
    park(h);
    const before = room.netStats(ann.sessionId)!.rejected;
    for (const [i, cast] of ['G', 'oc', ' g', 'g '].entries()) ann.send(MSG.input, { ...input(i + 1), cast });
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 4, 3000, 'rejected');
    expect(room.world.ocCd[FIRE]).toBe(0);
  });
});
