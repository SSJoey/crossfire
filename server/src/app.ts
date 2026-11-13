import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { defineRoom, defineServer, matchMaker } from '@colyseus/core';
import { isLoopbackAddress } from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';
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
  /** Lets the Vite dev client (another port) talk to the server (CROSSFIRE_DEBUG=1). Never in Docker. */
  devOrigins?: boolean;
}

/**
 * Audit 3, A1: Colyseus answered every request with `Access-Control-Allow-Origin: <any origin>`
 * and credentials. The guard now refuses a foreign Origin before Colyseus sees it, so only
 * the page itself (or the dev client) gets here: no wildcard, and no permission for anyone else.
 */
function lockCors(): void {
  const c = matchMaker.controller;
  // Typed with all five keys; the two dropped here are then never sent (no wildcard).
  const base: Record<string, string> = {
    'Access-Control-Allow-Headers': c.DEFAULT_CORS_HEADERS['Access-Control-Allow-Headers'],
    'Access-Control-Allow-Methods': 'GET,HEAD,POST',
    'Access-Control-Max-Age': c.DEFAULT_CORS_HEADERS['Access-Control-Max-Age'],
  };
  c.DEFAULT_CORS_HEADERS = base as typeof c.DEFAULT_CORS_HEADERS;
  c.getCorsHeaders = (headers: Headers): Record<string, string> => {
    const origin = headers.get('origin');
    return origin
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' }
      : {};
  };
}

export function createApp(opts: AppOptions = {}) {
  const clientDir = opts.clientDir ?? DEFAULT_CLIENT_DIR;
  HoldRoom.botUrl = opts.botUrl;
  HoldRoom.treatLoopbackAsLan = opts.lanClients === true;
  HoldRoom.debugHeroSwitch = opts.debugHeroSwitch === true;
  lockCors();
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
      server: new GuardedServer({
        lanClients: opts.lanClients === true,
        devClientPort: opts.devOrigins === true ? TUNING.net.devClientPort : undefined,
        seatGate: (roomId, ip) => HoldRoom.seatRefusal(roomId, ip),
      }),
      maxPayload: 16 * 1024,
    }),
    greet: false,
    express: (app) => {
      app.disable('x-powered-by');
      // No other site may frame the game's pages (clickjacking the host's Kick or Start) (audit 3, A1).
      app.use((_req, res, next) => {
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
        next();
      });
      // Only the host page uses this, on the host laptop (audit 3, A7).
      app.get('/api/lan', (req, res) => {
        if (opts.lanClients === true || !isLoopbackAddress(req.socket.remoteAddress)) {
          res.status(403).json({ error: 'host laptop only' });
          return;
        }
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
