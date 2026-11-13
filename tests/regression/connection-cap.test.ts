/**
 * Audit 3, A6 (low; P8). Nothing capped how many TCP connections one device could hold open, and
 * Node's defaults keep a connection 60 s before its headers arrive. Now one LAN address holds at
 * most TUNING.net.maxConnectionsPerIp connections (the host laptop is exempt: bots and its own
 * tabs), the server holds at most TUNING.net.maxConnections, and slow headers time out sooner.
 * A bare GuardedServer is enough here (no Colyseus).
 */
import { type AddressInfo, connect, type Socket } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { GuardedServer } from '../../server/src/http/guard';

const servers: GuardedServer[] = [];
const sockets: Socket[] = [];

afterEach(async () => {
  for (const s of sockets.splice(0)) s.destroy();
  for (const s of servers.splice(0)) await new Promise<void>((r) => s.close(() => r()));
});

async function listen(lanClients: boolean): Promise<number> {
  const s = new GuardedServer({ lanClients });
  s.on('request', (_req, res) => res.end('ok'));
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', () => r()));
  return (s.address() as AddressInfo).port;
}

/** Opens a socket; resolves with whether it is still open after `ms`. */
async function openFor(port: number, ms: number): Promise<boolean> {
  const sock = connect(port, '127.0.0.1');
  sockets.push(sock);
  let closed = false;
  sock.on('close', () => (closed = true));
  sock.on('error', () => (closed = true));
  await new Promise((r) => setTimeout(r, ms));
  return !closed;
}

describe('A6: connection caps', () => {
  it(`one LAN address holds at most ${TUNING.net.maxConnectionsPerIp} connections`, async () => {
    const port = await listen(true);
    const open: Promise<boolean>[] = [];
    for (let i = 0; i < TUNING.net.maxConnectionsPerIp; i++) open.push(openFor(port, 300));
    expect((await Promise.all(open)).every(Boolean)).toBe(true);
    expect(await openFor(port, 200)).toBe(false);
    // Closing one frees a place.
    sockets[0]!.destroy();
    await new Promise((r) => setTimeout(r, 100));
    expect(await openFor(port, 200)).toBe(true);
  });

  it('the host laptop (loopback) is exempt', async () => {
    const port = await listen(false);
    const open: Promise<boolean>[] = [];
    for (let i = 0; i < TUNING.net.maxConnectionsPerIp + 4; i++) open.push(openFor(port, 300));
    expect((await Promise.all(open)).every(Boolean)).toBe(true);
  });

  it('total cap and shorter timeouts', () => {
    const s = new GuardedServer();
    expect(s.maxConnections).toBe(TUNING.net.maxConnections);
    expect(s.headersTimeout).toBe(TUNING.net.headersTimeoutSec * 1000);
    expect(s.requestTimeout).toBe(TUNING.net.requestTimeoutSec * 1000);
    expect(TUNING.net.headersTimeoutSec).toBeLessThan(60);
  });
});
