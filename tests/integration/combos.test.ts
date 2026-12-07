import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Room as ClientRoom } from '@colyseus/sdk';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ENEMY_FX, MSG } from '@crossfire/shared/types';
import { bootServer, input, joinPlayer, openLobby, sleep, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-combos-'));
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

async function pickAndStart(picks: [string, string][]) {
  const lobby = await openLobby(colyseus);
  const players: ClientRoom[] = [];
  for (const [name, hero] of picks) {
    const p = await joinPlayer(colyseus, lobby.code, name);
    p.send(MSG.pick, { hero });
    players.push(p);
  }
  await until(
    () => picks.every(([, hero], i) => lobby.room.state.players.get(players[i]!.sessionId)?.hero === hero),
    3000,
    'picks',
  );
  for (const p of players) p.send(MSG.ready, { ready: true });
  await until(() => [...lobby.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'run start');
  return { ...lobby, players };
}

/** Inside every hero's cast range at the start (heroes stand 3.6 m from the centre). */
const AIM = { aimX: 0, aimZ: 5 };

describe('combos through real inputs (1c)', () => {
  it('Ember + Tide on one spot: a synced Steam burst (burst shape), and a combo line in the log', async () => {
    const { room, code, players } = await pickAndStart([
      ['Ann', 'ember'],
      ['Bo', 'tide'],
    ]);
    const [ann, bo] = players as [ClientRoom, ClientRoom];
    ann.send(MSG.input, input(1, { cast: 'q', ...AIM }));
    await until(() => room.state.zones.size === 1, 3000, "Ann's zone");
    const z = [...room.state.zones.values()][0]!;
    expect(z.owner).toBe(ann.sessionId);
    expect(z.fused).toBe(false);

    bo.send(MSG.input, input(1, { cast: 'q', ...AIM }));
    await until(() => room.state.combos.size === 1, 3000, 'combo');
    const c = [...room.state.combos.values()][0]!;
    expect(c).toMatchObject({ kind: 'steam', shape: 'burst', nameA: 'Ann', nameB: 'Bo' });
    expect(c.dirZ).toBeGreaterThan(0.9); // out from the hold point through (0, ~5)
    expect([...room.state.zones.values()].every((zn) => zn.fused)).toBe(true);

    // The clients see it too.
    await until(() => ann.state.combos?.size === 1, 3000, 'combo synced');

    await until(() => lines(code).some((l) => l.ev === 'combo'), 5000, 'combo log line');
    const line = lines(code).find((l) => l.ev === 'combo')!;
    expect(line).toMatchObject({ ev: 'combo', combo: 'steam', shape: 'burst', names: ['Ann', 'Bo'] });
  });

  it('a combo shows the blinded bit on the enemies it covers', async () => {
    const { room, players } = await pickAndStart([
      ['Ann', 'ember'],
      ['Bo', 'tide'],
    ]);
    const w = room.world;
    const e = w.enemies.spawn(0, 7, 1, w.t)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.hp = e.maxHp = 100_000;
    players[0]!.send(MSG.input, input(1, { cast: 'q', ...AIM }));
    await until(() => room.state.zones.size === 1, 3000, 'zone');
    players[1]!.send(MSG.input, input(1, { cast: 'q', ...AIM }));
    await until(
      () => ((room.state.enemies.get(String(e.uid))?.fx ?? 0) & ENEMY_FX.blinded) !== 0,
      3000,
      'blinded bit',
    );
  });

  it('a player leaves between the two casts: the combo still fires under their name', async () => {
    const { room, players } = await pickAndStart([
      ['Ann', 'ember'],
      ['Bo', 'tide'],
    ]);
    const [ann, bo] = players as [ClientRoom, ClientRoom];
    ann.send(MSG.input, input(1, { cast: 'q', ...AIM }));
    await until(() => room.state.zones.size === 1, 3000, 'zone');
    await ann.leave();
    await until(() => !room.state.players.has(ann.sessionId), 3000, 'Ann gone');
    expect(room.state.phase).toBe('running');
    bo.send(MSG.input, input(1, { cast: 'q', ...AIM }));
    await until(() => room.state.combos.size === 1, 3000, 'combo');
    expect([...room.state.combos.values()][0]).toMatchObject({ kind: 'steam', nameA: 'Ann', nameB: 'Bo' });
  });

  it('a pause freezes a running combo', async () => {
    const { room, host, players } = await pickAndStart([
      ['Ann', 'bastion'],
      ['Bo', 'ember'],
    ]);
    players[0]!.send(MSG.input, input(1, { cast: 'q', ...AIM }));
    await until(() => room.state.zones.size === 1, 3000, 'zone');
    players[1]!.send(MSG.input, input(1, { cast: 'q', ...AIM }));
    await until(() => room.state.combos.size === 1, 3000, 'combo');
    host.send(MSG.pause, {});
    await until(() => room.state.paused, 3000, 'paused');
    const left = [...room.state.combos.values()][0]!.remaining;
    await sleep(300);
    expect([...room.state.combos.values()][0]!.remaining).toBe(left);
    host.send(MSG.resume, {});
    await until(() => [...room.state.combos.values()][0]!.remaining < left, 3000, 'ticking again');
  });
});
