/**
 * Stage 3a: Citadel mode through a real room: the toggle, the synced fields, the ended message
 * and the match log (NOTES.md 2026-11-21, "Phase 3 planning session").
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG, SERVER_MSG, type RunEndedMessage } from '@crossfire/shared/types';
import { bootServer, joinPlayer, openLobby, sleep, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-citadel-'));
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

/** A lobby with the citadel on and one ready player, then the run started. */
async function citadelRun(mode: 'waves' | 'endless' = 'waves') {
  const lobby = await openLobby(colyseus);
  lobby.host.send(MSG.setMode, { mode, citadel: true });
  await until(() => lobby.room.state.citadel === true, 3000, 'citadel on');
  const ann = await joinPlayer(colyseus, lobby.code, 'Ann');
  let ended: RunEndedMessage | null = null;
  ann.onMessage(SERVER_MSG.ended, (m: RunEndedMessage) => (ended = m));
  ann.send(MSG.ready, { ready: true });
  await until(() => lobby.room.state.players.get(ann.sessionId)?.ready === true, 3000, 'ready');
  lobby.host.send(MSG.start, {});
  await until(() => lobby.room.state.phase === 'running', 3000, 'running');
  return { ...lobby, ann, ended: () => ended };
}

describe('Citadel mode in a room', () => {
  it('starts off; the host turns it on; it is kept across Back to lobby', async () => {
    const { room, host } = await openLobby(colyseus);
    expect(room.state.citadel).toBe(false);
    host.send(MSG.setMode, { mode: 'waves', citadel: true });
    await until(() => room.state.citadel, 3000, 'on');
    // The old payload keeps the setting.
    host.send(MSG.setMode, { mode: 'endless' });
    await until(() => room.state.mode === 'endless', 3000, 'endless');
    expect(room.state.citadel).toBe(true);
    host.send(MSG.restart, {});
    await sleep(200);
    expect(room.state.citadel).toBe(true);
  });

  it('the run syncs its health; the start line names it', async () => {
    const { room, code } = await citadelRun();
    expect(room.world.citadelOn).toBe(true);
    await until(() => room.state.citadelMaxHp === 2000, 3000, 'synced max');
    expect(room.state.citadelHp).toBe(2000);
    room.world.citadelHp = 1234;
    await until(() => room.state.citadelHp === 1234, 3000, 'synced hp');
    await until(() => lines(code).some((l) => l.ev === 'start'), 5000, 'start line');
    expect(lines(code).find((l) => l.ev === 'start')!.citadel).toBe(true);
  });

  it('a pause freezes it', async () => {
    const { room, host } = await citadelRun();
    host.send(MSG.pause, {});
    await until(() => room.state.paused, 3000, 'paused');
    const before = room.world.simTimeSec;
    await sleep(300);
    expect(room.world.simTimeSec).toBe(before);
  });

  it('the fall: result fell, a citadelFell line, the damage on runEnded', async () => {
    const { room, code, ann, ended } = await citadelRun();
    room.world.citadelDmgTotal = 2000;
    room.world.citadelHp = 0;
    await until(() => ended() !== null, 5000, 'ended');
    expect(ended()!.result).toBe('fell');
    expect(ended()!.citadel).toBe(true);
    expect(room.state.result).toBe('fell');
    expect(room.world.heroes.get(ann.sessionId)!.status).toBe('standing');
    await until(() => lines(code).some((l) => l.ev === 'end'), 5000, 'end line');
    const fell = lines(code).filter((l) => l.ev === 'citadelFell');
    expect(fell).toHaveLength(1);
    expect(fell[0]!.wave).toBe(1);
    expect(lines(code).find((l) => l.ev === 'end')!.citadelDamage).toBe(2000);
  });

  it('with the citadel off, the log lines carry no citadel fields', async () => {
    const { room, host, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    ann.send(MSG.ready, { ready: true });
    await until(() => room.state.players.get(ann.sessionId)?.ready === true, 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'running');
    const h = room.world.heroes.get(ann.sessionId)!;
    h.hp = 0;
    h.status = 'dead';
    await until(() => lines(code).some((l) => l.ev === 'end'), 5000, 'end line');
    expect(lines(code).find((l) => l.ev === 'start')!.citadel).toBe(false);
    expect(lines(code).find((l) => l.ev === 'end')).not.toHaveProperty('citadelDamage');
    expect(lines(code).some((l) => l.ev === 'citadelFell')).toBe(false);
  });
});
