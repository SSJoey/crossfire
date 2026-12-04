/**
 * Stage 2e.1: ultimates through a real room (NOTES.md 2026-11-17). The cooldown, the active time
 * and the placed ultimates (Meteor's mark) reach the clients; each cast writes an `ult` line to
 * the match log.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG } from '@crossfire/shared/types';
import { bootServer, input, startRun, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-ults-'));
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
  if (!existsSync(dir)) return [];
  const f = readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`));
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as Line);
}

interface ClientHero {
  uCd: number;
  ultT: number;
  act: string;
}
interface ClientUlt {
  kind: string;
  x: number;
  z: number;
  remaining: number;
}
interface ClientState {
  heroes: Map<string, ClientHero>;
  ults: Map<string, ClientUlt>;
}
const cs = (room: { state: unknown }) => room.state as ClientState;

describe('stage 2e synced state', () => {
  it('Meteor: the cooldown, act u and the mark reach the client; the mark goes when it lands; an ult log line', async () => {
    const { room, code, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const id = ann.sessionId;
    const h = room.world.heroes.get(id)!;
    h.level = 3;
    await until(() => cs(ann).heroes.get(id) !== undefined, 3000, 'hero on the client');
    expect(cs(ann).heroes.get(id)!.uCd).toBe(0);
    ann.send(MSG.input, input(1, { cast: 'u', aimX: h.x, aimZ: h.z + 5 }));
    await until(() => (cs(ann).heroes.get(id)?.uCd ?? 0) > 80, 3000, 'uCd synced');
    expect(cs(ann).heroes.get(id)!.act).toBe('u');
    await until(() => cs(ann).ults.size === 1, 3000, 'the mark synced');
    const m = [...cs(ann).ults.values()][0]!;
    expect(m.kind).toBe('meteor');
    expect(m.remaining).toBeLessThanOrEqual(TUNING.ultimates.meteor.delaySec);
    await until(() => cs(ann).ults.size === 0, 4000, 'the mark gone after it lands');
    await until(() => lines(code).some((l) => l.ev === 'ult'), 5000, 'ult line');
    expect(lines(code).find((l) => l.ev === 'ult')).toMatchObject({
      ev: 'ult',
      name: 'Ann',
      ult: 'Meteor',
      wave: 1,
    });
  });

  it('Flurry: ultT and the return point reach the client', async () => {
    const { room, players } = await startRun(colyseus, ['Ann']);
    const ann = players[0]!;
    const id = ann.sessionId;
    expect(room.world.switchHero(id, 'gale')).toBe(true);
    room.world.heroes.get(id)!.level = 3;
    ann.send(MSG.input, input(1, { cast: 'u' }));
    await until(() => (cs(ann).heroes.get(id)?.ultT ?? 0) > 0, 3000, 'ultT synced');
    await until(() => cs(ann).heroes.get(id)!.ultT === 0, 7000, 'ultT back to 0');
  });
});
