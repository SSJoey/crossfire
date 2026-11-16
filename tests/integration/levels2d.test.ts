/**
 * Stage 2d.1: levels and XP through a real room (NOTES.md 2026-11-16). The level, the XP and the
 * packed aura levels reach the clients; the debug level-up works with CROSSFIRE_DEBUG=1; each
 * level-up writes a `level` line to the match log.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { heroKit } from '@crossfire/shared/heroes';
import { auraLevel } from '@crossfire/shared/rules/auras';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS, MSG } from '@crossfire/shared/types';
import { HoldRoom } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, startRun, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-levels-'));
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
afterEach(() => {
  HoldRoom.debugHeroSwitch = false;
});

type Line = Record<string, unknown> & { ev: string };
function lines(code: string): Line[] {
  if (!existsSync(dir)) return [];
  const f = readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`));
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as Line);
}

interface ClientHero {
  level: number;
  xp: number;
  auras: number;
  maxHp: number;
}
function clientHero(room: { state: unknown }, id: string): ClientHero | undefined {
  return (room.state as { heroes: Map<string, ClientHero> }).heroes.get(id);
}

describe('stage 2d synced state', () => {
  it('level, XP and max HP start at level 1 and reach the client', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    await until(() => clientHero(ann, ann.sessionId) !== undefined, 3000, 'hero on the client');
    expect(clientHero(ann, ann.sessionId)!.level).toBe(1);
    expect(clientHero(ann, ann.sessionId)!.xp).toBe(0);
    room.world.heroes.get(ann.sessionId)!.xp = 12.5;
    await until(() => clientHero(ann, ann.sessionId)!.xp === 12.5, 3000, 'xp synced');
  });

  it('the debug level-up (flag on): level 2 with its max HP, and a level line in the log', async () => {
    HoldRoom.debugHeroSwitch = true;
    const { room, code, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const id = ann.sessionId;
    ann.send(MSG.input, input(1));
    ann.send(MSG.debugLevel, {});
    await until(() => clientHero(ann, id)?.level === 2, 3000, 'level 2 on the client');
    expect(clientHero(ann, id)!.maxHp).toBeCloseTo(heroKit('ember', 2).maxHp, 3);
    expect(room.state.heroes.get(id)!.xp).toBe(TUNING.levels.xpToLevel[1]);
    await until(() => lines(code).some((l) => l.ev === 'level'), 5000, 'level line');
    const l = lines(code).find((x) => x.ev === 'level')!;
    expect(l).toMatchObject({ ev: 'level', name: 'Ann', level: 2, cause: 'debug', wave: 1 });
  });

  it('packed aura levels: a level-3 Bastion gives a level-3 Bulwark', async () => {
    const { room, players } = await startRun(colyseus, ['Ann', 'Bo']);
    const [ann, bo] = players as [(typeof players)[0], (typeof players)[0]];
    expect(room.world.switchHero(bo.sessionId, 'bastion')).toBe(true);
    const a = room.world.heroes.get(ann.sessionId)!;
    const b = room.world.heroes.get(bo.sessionId)!;
    b.level = 3;
    b.x = a.x + 1;
    b.z = a.z;
    await until(
      () => auraLevel(clientHero(ann, ann.sessionId)?.auras ?? 0, AURA_BITS.bulwark) === 3,
      3000,
      'level-3 Bulwark on the client',
    );
  });
});
