/**
 * Stage 3b: the citadel powers through a real room: the tiers and cooldowns synced, and the
 * `overcharge` log line (NOTES.md 2026-11-21, "Stage 3b planning").
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tierOf } from '@crossfire/shared/rules/citadel';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG } from '@crossfire/shared/types';
import { bootServer, input, joinPlayer, openLobby, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;
const R = TUNING.ring.holdRadius;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-citadel3b-'));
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

type Line = Record<string, unknown> & { ev: string };

function lines(code: string): Line[] {
  const f = existsSync(dir) ? readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`)) : undefined;
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as Line);
}

describe('Citadel powers in a room', () => {
  it('the tiers sync; an overcharge syncs its cooldown and counter and writes a log line', async () => {
    const lobby = await openLobby(colyseus);
    const { room, host, code } = lobby;
    host.send(MSG.setMode, { mode: 'waves', citadel: true });
    await until(() => room.state.citadel, 3000, 'citadel on');
    const ann = await joinPlayer(colyseus, code, 'Ann');
    const bo = await joinPlayer(colyseus, code, 'Bo');
    bo.send(MSG.pick, { hero: 'tide' });
    await until(() => room.state.players.get(bo.sessionId)?.hero === 'tide', 3000, 'tide');
    ann.send(MSG.ready, { ready: true });
    bo.send(MSG.ready, { ready: true });
    await until(() => [...room.state.players.values()].every((p) => p.ready), 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'running');

    await until(() => room.state.citadelTiers !== 0, 3000, 'tiers');
    expect(tierOf(room.state.citadelTiers, 'fire')).toBe(1);
    expect(tierOf(room.state.citadelTiers, 'water')).toBe(1);
    expect(tierOf(room.state.citadelTiers, 'earth')).toBe(0);

    const h = room.world.heroes.get(ann.sessionId)!;
    h.x = 0;
    h.z = -(R + 1);
    ann.send(MSG.input, input(1, { cast: 'g', aimX: h.x, aimZ: h.z - 5 }));
    await until(() => room.state.ocCdFire > 0, 3000, 'synced cooldown');
    expect(room.state.ocCountFire).toBe(1);
    expect(room.state.fireRingT).toBeGreaterThan(0);
    expect(room.state.ocCdWater).toBe(0);
    await until(() => lines(code).some((l) => l.ev === 'overcharge'), 5000, 'overcharge line');
    expect(lines(code).find((l) => l.ev === 'overcharge')).toMatchObject({ element: 'fire', name: 'Ann' });
  });

  it('with the citadel off the new fields stay 0', async () => {
    const { room, host, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    ann.send(MSG.ready, { ready: true });
    await until(() => room.state.players.get(ann.sessionId)?.ready === true, 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'running');
    await new Promise((r) => setTimeout(r, 300));
    expect(room.state.citadelTiers).toBe(0);
    expect(room.state.ocCdFire).toBe(0);
    expect(room.state.fireRingT).toBe(0);
  });
});
