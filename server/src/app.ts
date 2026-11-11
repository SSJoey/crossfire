import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { defineRoom, defineServer } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { LOAD_ROOM_NAME, ROOM_NAME } from '@crossfire/shared/types';
import express from 'express';
import { GuardedServer } from './http/guard';
import { lanAddresses } from './lan';
import {
  BOSS_ROOM,
  BossHoldRoom,
  HoldRoom,
  LoadHoldRoom,
  QUICK_ROOM,
  QuickHoldRoom,
  RECONNECT_ROOM,
  ReconnectHoldRoom,
  RemoteOnlyHoldRoom,
} from './rooms/HoldRoom';

/** The production client build. */
const DEFAULT_CLIENT_DIR = resolve(import.meta.dirname, '../../client/dist');

export interface AppOptions {
  /** Registers test-only rooms. Never set in production. */
  testRooms?: boolean;
  /** Registers the load-test room `hold_load` (CROSSFIRE_LOAD_ROOM=1). Never set in production. */
  loadRooms?: boolean;
  /** Where host-added bots connect: this server's own address (loopback). Unset: no bots. */
  botUrl?: string;
  /** Folder with the built client to serve. Skipped when it does not exist (development). */
  clientDir?: string;
  /** Tests only: the HTTP guard treats every caller as a LAN laptop. Never set in production. */
  lanClients?: boolean;
  /** Accepts the 1–4 debug hero switch mid-run (CROSSFIRE_DEBUG=1). Never set in Docker. */
  debugHeroSwitch?: boolean;
}

export function createApp(opts: AppOptions = {}) {
  const clientDir = opts.clientDir ?? DEFAULT_CLIENT_DIR;
  HoldRoom.botUrl = opts.botUrl;
  HoldRoom.treatLoopbackAsLan = opts.lanClients === true;
  HoldRoom.debugHeroSwitch = opts.debugHeroSwitch === true;
  return defineServer({
    rooms: {
      [ROOM_NAME]: defineRoom(HoldRoom),
      ...(opts.testRooms
        ? {
            hold_remote: defineRoom(RemoteOnlyHoldRoom),
            [QUICK_ROOM]: defineRoom(QuickHoldRoom),
            [BOSS_ROOM]: defineRoom(BossHoldRoom),
            [RECONNECT_ROOM]: defineRoom(ReconnectHoldRoom),
          }
        : {}),
      ...(opts.loadRooms ? { [LOAD_ROOM_NAME]: defineRoom(LoadHoldRoom) } : {}),
    },
    // Our own HTTP server guards the LAN boundary before Colyseus sees anything (audit 1).
    transport: new WebSocketTransport({
      server: new GuardedServer({ lanClients: opts.lanClients === true }),
      maxPayload: 16 * 1024,
    }),
    greet: false,
    express: (app) => {
      app.disable('x-powered-by');
      app.get('/api/lan', (_req, res) => {
        res.json({ addresses: lanAddresses(networkInterfaces(), process.env) });
      });
      if (existsSync(join(clientDir, 'index.html'))) {
        const index = join(clientDir, 'index.html');
        app.get(['/', '/host'], (_req, res) => res.sendFile(index));
        app.use(express.static(clientDir, { index: false }));
      }
    },
  });
}
