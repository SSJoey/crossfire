/**
 * Audit 3, A1 (high). A web page open in the host laptop's browser could talk to
 * 127.0.0.1:2567: Colyseus echoed any Origin (with credentials), the WebSocket upgrade never
 * looked at Origin, and any Host was accepted (DNS rebinding). A page could find the room code by
 * brute force, join as host and kick players. Now the guard accepts only IP-literal or localhost
 * Host names, and a browser Origin must be the page's own (same-origin; the Vite dev client's
 * port only with the dev switch). Requests without an Origin (bots, scripts) pass as before.
 */
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hostAllowed, originAllowed } from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';
import { createApp } from '../../server/src/app';
import { TEST_PORT } from '../integration/helpers';
import { rawHttp, rawJoin, rawUpgrade } from './raw';

const EVIL = 'https://evil.example';
const SELF = `http://127.0.0.1:${TEST_PORT}`;

describe('A1: pure rules', () => {
  it('Host: localhost and IP literals only (a rebound DNS name is refused)', () => {
    for (const h of [
      '127.0.0.1:2567',
      'localhost:2567',
      'LOCALHOST',
      '192.168.1.11:2567',
      '[::1]:2567',
      undefined,
    ])
      expect(hostAllowed(h), String(h)).toBe(true);
    for (const h of [
      'rebind.evil.example:2567',
      'evil.example',
      'localhost.evil.example',
      '127.0.0.1.nip.io:2567',
      '',
    ])
      expect(hostAllowed(h), h).toBe(false);
  });

  it('Origin: absent, or exactly the page itself; the dev port only when allowed', () => {
    expect(originAllowed(undefined, '127.0.0.1:2567')).toBe(true);
    expect(originAllowed('http://127.0.0.1:2567', '127.0.0.1:2567')).toBe(true);
    expect(originAllowed('http://192.168.1.11:2567', '192.168.1.11:2567')).toBe(true);
    expect(originAllowed(EVIL, '127.0.0.1:2567')).toBe(false);
    expect(originAllowed('null', '127.0.0.1:2567')).toBe(false);
    expect(originAllowed('http://localhost', 'localhost:2567')).toBe(false);
    expect(originAllowed('http://192.168.1.50:2567', '127.0.0.1:2567')).toBe(false);
    expect(originAllowed('https://127.0.0.1:2567', '127.0.0.1:2567')).toBe(false);
    const dev = `http://192.168.1.11:${TUNING.net.devClientPort}`;
    expect(originAllowed(dev, '192.168.1.11:2567')).toBe(false);
    expect(originAllowed(dev, '192.168.1.11:2567', TUNING.net.devClientPort)).toBe(true);
    expect(
      originAllowed(
        `http://10.0.0.9:${TUNING.net.devClientPort}`,
        '192.168.1.11:2567',
        TUNING.net.devClientPort,
      ),
    ).toBe(false);
  });
});

describe('A1: a cross-origin page against the real server', () => {
  let colyseus: ColyseusTestServer;
  beforeAll(async () => {
    colyseus = await boot(createApp({ testRooms: true }), TEST_PORT);
  });
  afterAll(async () => {
    await colyseus.shutdown();
  });
  beforeEach(async () => {
    await colyseus.cleanup();
  });

  const create = (headers: Record<string, string>) =>
    rawHttp(TEST_PORT, { method: 'POST', path: '/matchmake/create/hold', body: '{"role":"host"}', headers });

  async function roomCount(): Promise<number> {
    const { matchMaker } = await import('@colyseus/core');
    return (await matchMaker.query({})).length;
  }

  it('a foreign Origin cannot create a room (JSON or a no-preflight text/plain request)', async () => {
    const a = await create({ origin: EVIL });
    expect(a.status).toBe(403);
    expect(a.headers['access-control-allow-origin']).toBeUndefined();
    const b = await create({ origin: EVIL, 'content-type': 'text/plain' });
    expect(b.status).toBe(403);
    expect(await roomCount()).toBe(0);
  });

  it('a rebound Host name is refused, even with a matching Origin', async () => {
    const r = await create({
      host: `rebind.evil.example:${TEST_PORT}`,
      origin: `http://rebind.evil.example:${TEST_PORT}`,
    });
    expect(r.status).toBe(421);
    const g = await rawHttp(TEST_PORT, { path: '/api/lan', headers: { host: 'rebind.evil.example' } });
    expect(g.status).toBe(421);
    expect(await roomCount()).toBe(0);
  });

  it('a preflight from a foreign Origin gets no CORS permission', async () => {
    const r = await rawHttp(TEST_PORT, {
      method: 'OPTIONS',
      path: '/matchmake/create/hold',
      headers: { origin: EVIL, 'access-control-request-method': 'POST' },
    });
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
    expect(r.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('the page itself (same origin) and scripts without an Origin still work', async () => {
    const a = await create({ origin: SELF });
    expect(a.status).toBe(200);
    const host = await colyseus.sdk.create('hold', { role: 'host' });
    expect(host.roomId).toMatch(/^[A-Z]{4}$/);
    await host.leave();
  });

  it('the WebSocket upgrade refuses a foreign Origin and a rebound Host', async () => {
    const room = await colyseus.createRoom('hold', {});
    room.autoDispose = false;
    const evil = await rawJoin(
      TEST_PORT,
      'joinById',
      room.roomId,
      { role: 'host' },
      { headers: { origin: EVIL } },
    );
    expect('refused' in evil && evil.refused).toBe('ws');
    expect(await rawUpgrade(TEST_PORT, '/', { origin: EVIL })).toBe('refused');
    expect(await rawUpgrade(TEST_PORT, '/', { host: 'rebind.evil.example' })).toBe('refused');
    expect(await rawUpgrade(TEST_PORT, '/', { origin: SELF })).toBe('open');
  });

  it('pages cannot be framed by another site', async () => {
    const r = await rawHttp(TEST_PORT, { path: '/api/lan' });
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  it(`a host page beyond the ${TUNING.lobby.maxHostConnections} allowed connections is refused`, async () => {
    const first = await colyseus.sdk.create('hold', { role: 'host' });
    const code = first.roomId;
    const extra = [];
    for (let i = 1; i < TUNING.lobby.maxHostConnections; i++)
      extra.push(await colyseus.sdk.joinById(code, { role: 'host' }));
    await expect(colyseus.sdk.joinById(code, { role: 'host' })).rejects.toThrow();
    for (const h of [first, ...extra]) await h.leave();
  });
});
