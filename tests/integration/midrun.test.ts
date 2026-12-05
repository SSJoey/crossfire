/**
 * Joining a run in progress (NOTES.md 2026-12-05): the joiner picks a hero and appears at once,
 * at the team's lowest level; citadel health and the crate cap scale with a new highest hero count.
 */
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import type { Room as ClientRoom } from '@colyseus/sdk';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { citadelMaxHp } from '@crossfire/shared/rules/citadel';
import { crateCap } from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';
import { JOIN_ERRORS, MSG } from '@crossfire/shared/types';
import { bootServer, input, joinPlayer, openLobby, sleep, startRun, until, type Lobby } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-midrun-'));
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

function log(code: string): Record<string, unknown>[] {
  const f = readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`));
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

async function enter(lobby: Lobby, c: ClientRoom, hero = 'tide'): Promise<void> {
  c.send(MSG.pick, { hero });
  c.send(MSG.ready, { ready: true });
  await until(() => lobby.room.world.heroes.has(c.sessionId), 3000, 'hero spawned');
}

/** Starts a Citadel run for `names`. */
async function citadelRun(names: string[]) {
  const lobby = await openLobby(colyseus);
  lobby.room.state.citadel = true;
  const players: ClientRoom[] = [];
  for (const n of names) players.push(await joinPlayer(colyseus, lobby.code, n));
  for (const p of players) p.send(MSG.ready, { ready: true });
  await until(() => [...lobby.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'run');
  return { ...lobby, players };
}

describe('joining a run in progress', () => {
  it('has no hero until they ready, then appears at once with the picked hero', async () => {
    const run = await startRun(colyseus, ['Ann']);
    const bo = await joinPlayer(colyseus, run.code, 'Bo');
    await sleep(150);
    expect(run.room.state.players.has(bo.sessionId)).toBe(true);
    expect(run.room.world.heroes.has(bo.sessionId)).toBe(false);
    expect(run.room.state.heroes.has(bo.sessionId)).toBe(false);
    await enter(run, bo, 'gale');
    const h = run.room.world.heroes.get(bo.sessionId)!;
    expect(h.heroId).toBe('gale');
    expect(h.status).toBe('standing');
    expect(h.hp).toBe(h.maxHp);
    expect(h.uCd).toBe(0);
    expect(run.room.state.heroes.get(bo.sessionId)?.hero).toBe('gale');
    expect(run.room.state.phase).toBe('running');
    await until(() => log(run.code).some((e) => e.ev === 'joined'), 3000, 'log');
    expect(log(run.code).find((e) => e.ev === 'joined')).toMatchObject({
      name: 'Bo',
      hero: 'gale',
      level: 1,
      wave: 1,
    });
  });

  it("starts at the team's lowest level with that level's XP", async () => {
    const run = await startRun(colyseus, ['Ann', 'Cy']);
    const [ann, cy] = run.players;
    // Paused: no tick, so the catch-up rule can't move these two before Bo is in.
    run.host.send(MSG.pause, {});
    await until(() => run.room.state.paused, 3000, 'paused');
    Object.assign(run.room.world.heroes.get(ann!.sessionId)!, { level: 3, xp: TUNING.levels.xpToLevel[2] });
    Object.assign(run.room.world.heroes.get(cy!.sessionId)!, {
      level: 2,
      xp: TUNING.levels.xpToLevel[1],
      status: 'dead',
    });
    const bo = await joinPlayer(colyseus, run.code, 'Bo');
    await enter(run, bo);
    const h = run.room.world.heroes.get(bo.sessionId)!;
    expect(h.level).toBe(2);
    expect(h.xp).toBe(TUNING.levels.xpToLevel[1]);
    expect(h.hp).toBe(h.maxHp);
  });

  it('works while the run is paused', async () => {
    const run = await startRun(colyseus, ['Ann']);
    run.host.send(MSG.pause, {});
    await until(() => run.room.state.paused, 3000, 'paused');
    const bo = await joinPlayer(colyseus, run.code, 'Bo');
    await enter(run, bo);
    expect(run.room.state.heroes.has(bo.sessionId)).toBe(true);
    expect(run.room.state.paused).toBe(true);
  });

  it('scales the citadel and the crate cap once per new highest hero count', async () => {
    const run = await citadelRun(['Ann']);
    const w = run.room.world;
    const cap = () => (w as unknown as { crateCapRun: number }).crateCapRun;
    w.citadelHp -= 100;
    const bo = await joinPlayer(colyseus, run.code, 'Bo');
    await enter(run, bo, 'ember'); // not Tide: its citadel power repairs
    expect(w.citadelMaxHp).toBe(citadelMaxHp(2));
    expect(w.citadelHp).toBe(citadelMaxHp(2) - 100);
    expect(cap()).toBe(crateCap(2, TUNING));
    await bo.leave();
    await until(() => w.heroes.size === 1, 3000, 'left');
    const again = await joinPlayer(colyseus, run.code, 'Bo');
    await enter(run, again, 'ember');
    expect(w.citadelMaxHp).toBe(citadelMaxHp(2));
    expect(w.citadelHp).toBe(citadelMaxHp(2) - 100);
  });

  it('is refused on the end screen', async () => {
    const run = await startRun(colyseus, ['Ann']);
    run.room.state.phase = 'ended';
    await expect(joinPlayer(colyseus, run.code, 'Bo')).rejects.toThrow(JOIN_ERRORS.inProgress);
  });

  it('keeps the 8-player cap', async () => {
    const run = await startRun(colyseus, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    await expect(joinPlayer(colyseus, run.code, 'Nine')).rejects.toThrow(JOIN_ERRORS.full);
  });

  it('goes to the lobby when the last hero leaves, even with someone still choosing', async () => {
    const run = await startRun(colyseus, ['Ann']);
    await joinPlayer(colyseus, run.code, 'Bo');
    await run.players[0]!.leave();
    await until(() => run.room.state.phase === 'lobby', 3000, 'lobby');
    expect(run.room.state.players.size).toBe(1);
  });
});

describe('what a mid-run join must not open up', () => {
  it('a player with a hero still cannot pick or change ready', async () => {
    const run = await startRun(colyseus, ['Ann']);
    const ann = run.players[0]!;
    const before = run.room.world.heroes.get(ann.sessionId)!;
    ann.send(MSG.pick, { hero: 'gale' });
    ann.send(MSG.ready, { ready: false });
    ann.send(MSG.ready, { ready: true });
    await sleep(200);
    expect(run.room.state.players.get(ann.sessionId)).toMatchObject({ hero: 'ember', ready: true });
    expect(run.room.world.heroes.get(ann.sessionId)).toBe(before);
    expect(run.room.world.heroes.size).toBe(1);
  });

  it('a player still choosing cannot act on the run', async () => {
    const run = await startRun(colyseus, ['Ann']);
    const bo = await joinPlayer(colyseus, run.code, 'Bo');
    bo.send(MSG.input, input(1, { attack: true }));
    bo.send(MSG.pause, {});
    bo.send(MSG.flare, { x: 1, z: 1 });
    bo.send(MSG.ready, { ready: false });
    await sleep(200);
    expect(run.room.state.paused).toBe(false);
    expect(run.room.state.flares.size).toBe(0);
    expect(run.room.world.heroes.has(bo.sessionId)).toBe(false);
  });
});
