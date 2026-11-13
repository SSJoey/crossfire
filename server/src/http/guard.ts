import { type IncomingMessage, Server, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import type { Duplex } from 'node:stream';
import {
  hostAllowed,
  isLoopbackAddress,
  matchmakeGate,
  originAllowed,
  plainV4,
  ReservationLimiter,
} from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';
import { JOIN_ERRORS } from '@crossfire/shared/types';

/**
 * Headers Colyseus prefers over the real socket address when it resolves a client's IP.
 * Crossfire has no proxy in front of it, so a client that sends one is forging it (audit 1, F1).
 */
export const FORGEABLE_IP_HEADERS = ['x-real-ip', 'x-forwarded-for', 'x-client-ip'] as const;

/** Exactly POST /matchmake/<method>/<room>, the only shape the SDK sends. */
const MATCHMAKE = /^\/matchmake\/([^/]+)\/([^/]+)$/;

/** http.Server's own emit, without its per-event overloads. */
const baseEmit = Server.prototype.emit as (
  this: Server,
  event: string | symbol,
  ...args: unknown[]
) => boolean;

/** A refusal from the room before a seat is reserved: an HTTP status and a JOIN_ERRORS text. */
export interface SeatRefusal {
  status: number;
  error: string;
}

export interface GuardOptions {
  /** Tests only: treat every caller as a LAN laptop, even over loopback. Never in production. */
  lanClients?: boolean;
  /** `npm run dev` only (CROSSFIRE_DEBUG=1): also accept the Vite dev client's origin (audit 3, A1). */
  devClientPort?: number;
  /**
   * Asked before a LAN address reserves a seat in room `roomId` (joinById, reconnect): null to
   * go on, or why not. Lets the room refuse a kicked address before any reservation (audit 3, A4).
   */
  seatGate?: (roomId: string, ip: string) => SeatRefusal | null;
}

/**
 * The game's HTTP server, guarding the LAN boundary before Colyseus or Express sees a request:
 * forged IP headers are removed from every request and WebSocket upgrade, and the matchmaking
 * route only takes what the game needs (audit 1, F1 and F2).
 */
export class GuardedServer extends Server {
  private readonly lanClients: boolean;
  private readonly devClientPort: number | undefined;
  private readonly seatGate: GuardOptions['seatGate'];
  private readonly reservations = new ReservationLimiter();
  /** Open connections per LAN address (audit 3, A6). */
  private readonly open = new Map<string, number>();

  constructor(opts: GuardOptions = {}) {
    super();
    this.lanClients = opts.lanClients === true;
    this.devClientPort = opts.devClientPort;
    this.seatGate = opts.seatGate;
    this.maxConnections = TUNING.net.maxConnections;
    this.headersTimeout = TUNING.net.headersTimeoutSec * 1000;
    this.requestTimeout = TUNING.net.requestTimeoutSec * 1000;
  }

  override emit(event: string | symbol, ...args: unknown[]): boolean {
    if (event === 'connection') {
      if (!this.countConnection(args[0] as Socket)) return true;
    } else if (event === 'upgrade') {
      const req = args[0] as IncomingMessage;
      stripForgedIp(req);
      if (!this.sameSite(req)) {
        const socket = args[1] as Duplex;
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
        socket.destroy();
        return true;
      }
    } else if (event === 'request') {
      const req = args[0] as IncomingMessage;
      stripForgedIp(req);
      if (!this.admit(req, args[1] as ServerResponse)) return true;
    }
    return baseEmit.call(this, event, ...args);
  }

  /** At most maxConnectionsPerIp open sockets per LAN address; the host laptop is exempt. */
  private countConnection(socket: Socket): boolean {
    const ip = plainV4(socket.remoteAddress ?? '');
    if (!this.lanClients && isLoopbackAddress(ip)) return true;
    const n = this.open.get(ip) ?? 0;
    if (n >= TUNING.net.maxConnectionsPerIp) {
      socket.destroy();
      return false;
    }
    this.open.set(ip, n + 1);
    socket.once('close', () => {
      const left = (this.open.get(ip) ?? 1) - 1;
      if (left <= 0) this.open.delete(ip);
      else this.open.set(ip, left);
    });
    return true;
  }

  /** Audit 3, A1: the Host names this machine directly, and a browser Origin is the page itself. */
  private sameSite(req: IncomingMessage): boolean {
    const origin = req.headers.origin;
    return hostAllowed(req.headers.host) && originAllowed(origin, req.headers.host, this.devClientPort);
  }

  /** False when the request was refused (and answered here). */
  private admit(req: IncomingMessage, res: ServerResponse): boolean {
    if (!hostAllowed(req.headers.host)) return refuse(req, res, 421, JOIN_ERRORS.notAllowed, false);
    if (!originAllowed(req.headers.origin, req.headers.host, this.devClientPort))
      return refuse(req, res, 403, JOIN_ERRORS.notAllowed, false);
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
    // The game's only write route is the matchmaking POST, so nothing else gets a body in.
    if (req.method !== 'POST') return refuse(req, res, 405, JOIN_ERRORS.notAllowed);
    const m = MATCHMAKE.exec((req.url ?? '').split('?')[0]!);
    if (!m) return refuse(req, res, 404, JOIN_ERRORS.notAllowed);
    const ip = req.socket.remoteAddress ?? '';
    const loopback = !this.lanClients && isLoopbackAddress(ip);
    const verdict = matchmakeGate({
      method: m[1]!,
      contentLength: req.headers['content-length'],
      chunked: req.headers['transfer-encoding'] !== undefined,
      loopback,
    });
    if (!verdict.ok) return refuse(req, res, verdict.status, verdict.error);
    // A reconnect takes a seat back the same way, so it shares the per-address limit (stage 1f).
    const seat = m[1] === 'joinById' || m[1] === 'reconnect';
    if (seat && !loopback && !this.reservations.allow(ip, performance.now()))
      return refuse(req, res, 429, JOIN_ERRORS.tooManyJoins);
    if (seat && !loopback) {
      const no = this.seatGate?.(m[2]!, ip);
      if (no) return refuse(req, res, no.status, no.error);
    }
    return true;
  }
}

/** Removes every header in FORGEABLE_IP_HEADERS (Node keeps the parsed headers object). */
function stripForgedIp(req: IncomingMessage): void {
  delete req.headers['x-real-ip'];
  delete req.headers['x-forwarded-for'];
  delete req.headers['x-client-ip'];
}

/** Answers like Colyseus' own matchmaking errors ({ code, error }), without reading the body. */
function refuse(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  error: string,
  originChecked = true,
): false {
  const body = JSON.stringify({ code: status, error });
  res.writeHead(status, {
    // No CORS echo (audit 3, A1). An allowed cross-origin page (the Vite dev client) gets its
    // own origin back, so it can read the error.
    ...(originChecked && req.headers.origin !== undefined
      ? { 'access-control-allow-origin': req.headers.origin, 'access-control-allow-credentials': 'true' }
      : {}),
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(body),
    connection: 'close',
  });
  res.end(body);
  // Don't drain an oversized or endless body: drop the connection once the reply is out.
  res.on('finish', () => (req.socket as Duplex).destroy());
  return false;
}
