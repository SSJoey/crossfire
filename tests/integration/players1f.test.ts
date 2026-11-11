/** Stage 1f through a real room: player colours, the flare, the aim-assist setting, end stats. */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import type { Room as ClientRoom } from '@colyseus/sdk';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG, SERVER_MSG, type RunEndedMessage } from '@crossfire/shared/types';
import { QUICK_ROOM } from '../../server/src/rooms/HoldRoom';
import { bootServer, joinPlayer, openLobby, sleep, until, type Lobby } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-1f-'));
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

async function lobbyWith(names: string[]): Promise<Lobby & { players: ClientRoom[] }> {
  const lobby = await openLobby(colyseus, QUICK_ROOM);
  const players: ClientRoom[] = [];
  for (const n of names) players.push(await joinPlayer(colyseus, lobby.code, n));
  return { ...lobby, players };
}

async function start(l: Lobby & { players: ClientRoom[] }): Promise<void> {
  for (const p of l.players) p.send(MSG.ready, { ready: true });
  await until(() => [...l.room.state.players.values()].every((p) => p.ready), 3000, 'ready');
  l.host.send(MSG.start, {});
  await until(() => l.room.state.phase === 'running', 3000, 'run start');
}

function rejected(l: Lobby, id: string): number {
  return l.room.netStats(id)?.rejected ?? -1;
}

describe('player colours', () => {
  it('each player gets the lowest free colour; a leaver frees theirs; bots get one too', async () => {
    const l = await lobbyWith(['Ann', 'Bo', 'Cy']);
    const color = (p: ClientRoom) => l.room.state.players.get(p.sessionId)!.color;
    expect(l.players.map(color)).toEqual([0, 1, 2]);
    expect(l.room.state.players.get(l.players[0]!.sessionId)!.connected).toBe(true);
    await l.players[1]!.leave();
    await until(() => l.room.state.players.size === 2, 3000, 'Bo left');
    const dee = await joinPlayer(colyseus, l.code, 'Dee');
    expect(color(dee)).toBe(1);
    l.host.send(MSG.addBot, { hero: 'tide' });
    await until(() => l.room.state.players.size === 4, 5000, 'bot joined');
    const bot = [...l.room.state.players.values()].find((p) => p.bot)!;
    expect(bot.color).toBe(3);
    l.host.send(MSG.removeBots, {});
    await until(() => l.room.state.players.size === 3, 5000, 'bot gone');
  });
});

describe('the flare', () => {
  it('a dead player flares once per wave; it is synced with name and colour, and logged', async () => {
    const l = await lobbyWith(['Ann', 'Bo']);
    await start(l);
    const [ann, bo] = l.players as [ClientRoom, ClientRoom];
    // Bo is standing: refused.
    bo.send(MSG.flare, { x: 1, z: 1 });
    await until(() => rejected(l, bo.sessionId) === 1, 3000, 'standing flare refused');
    const h = l.room.world.heroes.get(ann.sessionId)!;
    h.hp = 0;
    h.status = 'dead';
    h.prevStatus = 'dead';
    ann.send(MSG.flare, { x: 4, z: -3 });
    await until(() => l.room.state.flares.size === 1, 3000, 'flare synced');
    const f = [...l.room.state.flares.values()][0]!;
    expect(f).toMatchObject({ x: 4, z: -3, name: 'Ann', color: 0 });
    expect(f.remaining).toBeGreaterThan(0);
    // Same wave again: refused (or a malformed payload: refused too).
    const before = rejected(l, ann.sessionId);
    ann.send(MSG.flare, { x: 1, z: 1 });
    ann.send(MSG.flare, { x: 'a', z: 1 });
    await until(() => rejected(l, ann.sessionId) === before + 2, 3000, 'second flare refused');
    expect(lines(l.code).filter((x) => x.ev === 'flare')).toEqual([
      expect.objectContaining({ ev: 'flare', name: 'Ann' }),
    ]);
    // The quick room's next wave (1 s breaks) allows another.
    const w = l.room.state.wave;
    await until(() => l.room.state.wave > w, 5000, 'next wave');
    ann.send(MSG.flare, { x: 2, z: 2 });
    await until(() => lines(l.code).filter((x) => x.ev === 'flare').length === 2, 3000, 'second flare');
  });

  it('the host page cannot flare', async () => {
    const l = await lobbyWith(['Ann']);
    await start(l);
    l.host.send(MSG.flare, { x: 1, z: 1 });
    await sleep(200);
    expect(l.room.state.flares.size).toBe(0);
  });
});

describe('the aim-assist setting', () => {
  it('sent in the lobby, it applies when the run starts; sent mid-run, at once', async () => {
    const l = await lobbyWith(['Ann', 'Bo']);
    const [ann, bo] = l.players as [ClientRoom, ClientRoom];
    ann.send(MSG.settings, { assist: false });
    await sleep(150);
    await start(l);
    expect(l.room.world.heroes.get(ann.sessionId)!.assist).toBe(false);
    expect(l.room.world.heroes.get(bo.sessionId)!.assist).toBe(true);
    bo.send(MSG.settings, { assist: false });
    ann.send(MSG.settings, { assist: true });
    await until(
      () =>
        l.room.world.heroes.get(bo.sessionId)!.assist === false &&
        l.room.world.heroes.get(ann.sessionId)!.assist === true,
      3000,
      'mid-run setting',
    );
  });

  it('a bad payload, or one from the host page, is refused', async () => {
    const l = await lobbyWith(['Ann']);
    const ann = l.players[0]!;
    ann.send(MSG.settings, { assist: 'off' });
    await until(() => rejected(l, ann.sessionId) === 1, 3000, 'bad settings refused');
    l.host.send(MSG.settings, { assist: false });
    await sleep(150);
    expect(rejected(l, l.host.sessionId)).toBe(1);
  });
});

describe('end-of-run stats', () => {
  it('the ended message and the log end line carry a row per player', async () => {
    const l = await lobbyWith(['Ann', 'Bo']);
    const [ann, bo] = l.players as [ClientRoom, ClientRoom];
    ann.send(MSG.pick, { hero: 'tide' });
    await sleep(100);
    await start(l);
    let ended: RunEndedMessage | null = null;
    bo.onMessage(SERVER_MSG.ended, (m: RunEndedMessage) => {
      ended = m;
    });
    const a = l.room.world.heroes.get(ann.sessionId)!;
    a.stats.kills = 4;
    a.stats.combos = 1;
    for (const h of l.room.world.heroes.values()) {
      h.hp = 0;
      h.status = 'dead';
    }
    await until(() => ended !== null, 3000, 'ended message');
    const rows = ended!.players;
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.name === 'Ann')).toEqual({
      name: 'Ann',
      hero: 'tide',
      color: 0,
      kills: 4,
      combos: 1,
      revives: 0,
      downs: 0,
    });
    expect(rows.find((r) => r.name === 'Bo')).toMatchObject({ hero: 'ember', color: 1 });
    await until(() => lines(l.code).some((x) => x.ev === 'end'), 3000, 'end line');
    const end = lines(l.code).find((x) => x.ev === 'end')!;
    expect(end.players).toEqual(rows);
  });
});
