/**
 * Stage 3d: the four new crates through a real room: the new synced fields (amphetamines, the
 * magnet's pull, a flying crate's position, turrets, a rocket's look) and the log lines that carry
 * the new kinds (NOTES.md 2026-11-21, "Stage 3d planning").
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BOLT_LOOKS, MSG, PULL_KINDS } from '@crossfire/shared/types';
import { bootServer, input, startRun, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-crates3d-'));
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

describe('the new crates in a room', () => {
  it('amphetamines sync their time; the used line names the kind', async () => {
    const { room, code, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    h.crate = 'amphetamines';
    ann.send(MSG.input, input(1, { cast: 'r' }));
    await until(() => (room.state.heroes.get(ann.sessionId)?.ampT ?? 0) > 7, 3000, 'ampT synced');
    await until(() => lines(code).some((l) => l.ev === 'used' && l.kind === 'amphetamines'), 5000, 'log');
  });

  it('a turret syncs its owner and place; its bolts sync their look', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const w = room.world;
    const h = w.heroes.get(ann.sessionId)!;
    h.x = 10;
    h.z = 0;
    h.crate = 'turret';
    ann.send(MSG.input, input(1, { cast: 'r', aimX: 10, aimZ: 5 }));
    await until(() => room.state.turrets.size === 1, 3000, 'turret synced');
    const s = [...room.state.turrets.values()][0]!;
    expect(s.owner).toBe(ann.sessionId);
    expect(s.x).toBeCloseTo(10, 3);
    expect(s.remaining).toBeGreaterThan(14);
    const e = w.enemies.spawn(15, 0, 1, w.t, 'rusher')!;
    e.targetable = true;
    e.state = 'moving';
    e.speed = 0;
    e.hp = 10_000;
    await until(
      () => [...room.state.bolts.values()].some((b) => b.look === BOLT_LOOKS.turret),
      3000,
      'turret bolt',
    );
  });

  it('a rocket syncs its look', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const h = room.world.heroes.get(ann.sessionId)!;
    h.x = 10;
    h.z = 0;
    h.crate = 'rockets';
    ann.send(MSG.input, input(1, { cast: 'r', aimX: 10, aimZ: 5 }));
    await until(() => h.armed === 'rockets', 3000, 'armed');
    ann.send(MSG.input, input(2, { attack: true, aimX: 10, aimZ: 15 }));
    await until(
      () => [...room.state.bolts.values()].some((b) => b.look === BOLT_LOOKS.rocket),
      3000,
      'rocket bolt',
    );
    expect(room.state.heroes.get(ann.sessionId)!.armed).toBe('rockets');
  });

  it('a magnet pull syncs pullKind and the flying crate moves', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const w = room.world;
    const h = w.heroes.get(ann.sessionId)!;
    h.x = 10;
    h.z = 0;
    h.crate = 'magnet';
    ann.send(MSG.input, input(1, { cast: 'r', aimX: 10, aimZ: 5 }));
    await until(() => h.armed === 'magnet', 3000, 'armed');
    const c = w.crates.spawn('gun', 10, 14)!;
    await until(() => room.state.crates.has(String(c.uid)), 3000, 'crate synced');
    ann.send(MSG.input, input(2, { attack: true, aimX: 10, aimZ: 14 }));
    await until(() => room.state.heroes.get(ann.sessionId)!.pullKind === PULL_KINDS.crate, 3000, 'pulling');
    await until(() => (room.state.crates.get(String(c.uid))?.z ?? 0) < 13, 3000, 'crate moved');
    expect(room.state.heroes.get(ann.sessionId)!.pullZ).toBeLessThan(14);
    await until(() => room.state.heroes.get(ann.sessionId)!.crate === 'gun', 3000, 'landed');
    expect(room.state.crates.has(String(c.uid))).toBe(false);
    expect(room.state.heroes.get(ann.sessionId)!.pullKind).toBe(PULL_KINDS.none);
  });
});
