/**
 * Audit 3, A4 (medium; P3 + P4). The kick cooldown was checked only when the socket joined, so a
 * kicked address still got HTTP seat reservations. And Colyseus counts unused reservations toward
 * `maxClients` (was 8 players + 4 host pages = 12): a few addresses on one device, two
 * reservations each, locked the lobby for everyone ("room is locked"). Now the HTTP gate refuses
 * a kicked address before any reservation, and the room's Colyseus limit is far above the real
 * caps (8 players, 4 host pages), which onJoin enforces itself.
 * `lanClients` treats loopback as LAN; 127.0.0.2… stand in for extra addresses (Linux loopback).
 */
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { KickCooldown } from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';
import { JOIN_ERRORS } from '@crossfire/shared/types';
import { createApp } from '../../server/src/app';
import type { HoldRoom } from '../../server/src/rooms/HoldRoom';
import { TEST_PORT } from '../integration/helpers';
import { rawHttp } from './raw';

let colyseus: ColyseusTestServer;

beforeAll(async () => {
  colyseus = await boot(createApp({ testRooms: true, lanClients: true }), TEST_PORT);
});
afterAll(async () => {
  await colyseus.shutdown();
});
beforeEach(async () => {
  await colyseus.cleanup();
});

function reserve(code: string, from: string, name: string) {
  return rawHttp(TEST_PORT, {
    method: 'POST',
    path: `/matchmake/joinById/${code}`,
    body: JSON.stringify({ name }),
    localAddress: from,
  });
}

function reservedSeats(room: HoldRoom): number {
  return Object.keys((room as unknown as { _reservedSeats: object })._reservedSeats).length;
}

describe('A4: seat reservations', () => {
  it('a kicked address gets no seat reservation over HTTP', async () => {
    const room = colyseus.getRoomById<HoldRoom>((await colyseus.createRoom('hold', {})).roomId);
    room.autoDispose = false;
    const kicks = (room as unknown as { kicks: KickCooldown }).kicks;
    for (const ip of ['127.0.0.3', '::ffff:127.0.0.3']) kicks.block(ip, performance.now());
    const r = await reserve(room.roomId, '127.0.0.3', 'Mal');
    expect(r.status).toBe(403);
    expect(JSON.parse(r.text).error).toBe(JOIN_ERRORS.kickedWait);
    expect(reservedSeats(room)).toBe(0);
    // Another address is not affected.
    expect((await reserve(room.roomId, '127.0.0.4', 'Ann')).status).toBe(200);
  });

  it('unused reservations from several addresses do not lock the lobby', async () => {
    const room = colyseus.getRoomById<HoldRoom>((await colyseus.createRoom('hold', {})).roomId);
    room.autoDispose = false;
    const code = room.roomId;
    const old = TUNING.lobby.maxPlayers + TUNING.lobby.maxHostConnections;
    let n = 0;
    for (let a = 10; n < old; a++)
      for (let i = 0; i < TUNING.lobby.maxReservationsPerIp && n < old; i++, n++)
        expect((await reserve(code, `127.0.0.${a}`, `M${n}`)).status).toBe(200);
    const friend = await reserve(code, '127.0.0.99', 'Friend');
    expect(friend.status, friend.text).toBe(200);
  });
});
