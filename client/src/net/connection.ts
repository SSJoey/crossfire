import { Client, type Room } from '@colyseus/sdk';
import { ROOM_NAME } from '@crossfire/shared/types';
import { serverUrl } from '../config';
import { holdDuringHandshake } from './handshake';
import type { RoomState } from './state';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the client has no server room type
export type GameRoom = Room<any, RoomState>;

let client: Client | null = null;

function sdk(): Client {
  client ??= new Client(serverUrl());
  return client;
}

/**
 * Automatic reconnection after a Wi-Fi drop (stage 1f.2): the SDK's defaults (15 tries,
 * 100 ms–5 s backoff, about 56 s) outlast the server's 30 s window. `minUptime` drops to 0 so a
 * room just rejoined after a reload still retries (the default 5 s would give up at once).
 * Messages are held while a reconnect's handshake is in progress (`holdDuringHandshake`).
 */
function withReconnection(room: GameRoom): GameRoom {
  room.reconnection.minUptime = 0;
  return holdDuringHandshake(room);
}

/** Joins a lobby as a player. Throws the SDK's error on refusal (see joinflow.ts). */
export async function joinAsPlayer(code: string, name: string): Promise<GameRoom> {
  return withReconnection(await sdk().joinById<RoomState>(code, { name }));
}

/** Takes my seat back after a page reload (stage 1f.2). Throws if the seat is gone. */
export async function reconnectAsPlayer(token: string): Promise<GameRoom> {
  return withReconnection(await sdk().reconnect<RoomState>(token));
}

/** Opens a new room as the host page (only allowed from the host laptop). */
export async function openAsHost(): Promise<GameRoom> {
  return holdDuringHandshake(await sdk().create<RoomState>(ROOM_NAME, { role: 'host' }));
}

/** Asks the server which LAN addresses players can use. */
export async function lanAddresses(): Promise<string[]> {
  try {
    const res = await fetch('/api/lan');
    if (!res.ok) return [];
    const body = (await res.json()) as { addresses?: unknown };
    return Array.isArray(body.addresses)
      ? body.addresses.filter((a): a is string => typeof a === 'string')
      : [];
  } catch {
    return [];
  }
}
