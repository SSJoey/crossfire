import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Room as ClientRoom } from '@colyseus/sdk';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG, PICKUP_IDS } from '@crossfire/shared/types';
import { QUICK_ROOM } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, joinPlayer, openLobby, sleep, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-pickups-'));
  process.env.LOG_DIR = dir;
  colyseus = await bootServer();
});
afterAll(async () => {
  await colyseus.shutdown();
  if (prevDir === undefined) delete process.env.LOG_DIR;
  else process.env.LOG_DIR = prevDir;
});
beforeEach(async () => {
  await colyseus.cleanup();
});

type Line = Record<string, unknown> & { t: number; ev: string };

function lines(code: string): Line[] {
  const f = existsSync(dir) ? readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`)) : undefined;
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as Line);
}

/** The test-only quick room: empty waves with short breaks, fast crates (see QuickHoldRoom). */
async function start(names: string[]) {
  const lobby = await openLobby(colyseus, QUICK_ROOM);
  const players: ClientRoom[] = [];
  for (const n of names) players.push(await joinPlayer(colyseus, lobby.code, n));
  for (const p of players) p.send(MSG.ready, { ready: true });
  await until(() => [...lobby.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'run start');
  return { ...lobby, players };
}

/** Sends inputs at 20 Hz until `done()`; `patch()` gives each input's controls. */
async function drive(
  p: ClientRoom,
  seq: { n: number },
  patch: () => Parameters<typeof input>[1],
  done: () => boolean,
  timeoutMs = 12000,
): Promise<void> {
  const startMs = Date.now();
  while (!done()) {
    if (Date.now() - startMs > timeoutMs) throw new Error('drive timed out');
    p.send(MSG.input, input(++seq.n, patch()));
    await sleep(50);
  }
}

describe('crates through real inputs (1d)', () => {
  it('a crate syncs, a player walks onto it and fills the slot; R arms a gun and ammo counts down', async () => {
    const { room, code, players } = await start(['Ann']);
    const ann = players[0]!;
    await until(() => room.state.crates.size === 1, 3000, 'a crate');
    const crate = [...room.state.crates.values()][0]!;
    // Stage 3d: any of the eight kinds.
    expect([...PICKUP_IDS] as string[]).toContain(crate.kind);
    const d = Math.hypot(crate.x, crate.z);
    expect(d).toBeGreaterThanOrEqual(TUNING.ring.radius + 1.8 - 1e-3);
    expect(d).toBeLessThanOrEqual(TUNING.ring.radius + 4.2 + 1e-3);
    const kind = crate.kind;

    const seq = { n: 0 };
    const hs = () => room.state.heroes.get(ann.sessionId)!;
    await drive(
      ann,
      seq,
      () => {
        const dx = crate.x - hs().x;
        const dz = crate.z - hs().z;
        const l = Math.hypot(dx, dz) || 1;
        return { moveX: dx / l, moveZ: dz / l, aimX: crate.x, aimZ: crate.z };
      },
      () => hs().crate !== '',
    );
    expect(hs().crate).toBe(kind);

    // A known slot from here on: the gun.
    room.world.heroes.get(ann.sessionId)!.crate = 'gun';
    await drive(
      ann,
      seq,
      () => ({ cast: 'r' }),
      () => hs().armed === 'gun',
      3000,
    );
    expect(hs().ammo).toBe(30);
    await drive(
      ann,
      seq,
      () => ({ attack: true, aimX: 0, aimZ: 0 }),
      () => hs().ammo <= 25,
      3000,
    );
    expect(hs().crate).toBe('');

    const log = lines(code);
    expect(log.some((l) => l.ev === 'crate' && l.kind === kind)).toBe(true);
    expect(log.some((l) => l.ev === 'pickup' && l.name === 'Ann' && l.kind === kind)).toBe(true);
    expect(log.some((l) => l.ev === 'used' && l.name === 'Ann' && l.kind === 'gun')).toBe(true);
  });
});

describe('no intermission (1d.3)', () => {
  it('wave 4 follows wave 3 after a normal break', async () => {
    const { room } = await start(['Ann']);
    const states = new Set<string>();
    const t0 = Date.now();
    while (room.state.wave < 4) {
      if (Date.now() - t0 > 10000) throw new Error('wave 4 never came');
      states.add(room.state.waveState);
      await sleep(20);
    }
    expect([...states].sort()).toEqual(['break', 'spawning']);
  });
});
