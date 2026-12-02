import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ENEMY_KINDS, MSG } from '@crossfire/shared/types';
import { BOSS_ROOM } from '../../server/src/rooms/HoldRoom';
import { bootServer, input, joinPlayer, openLobby, sleep, until } from './helpers';

/**
 * Stage 1e.1 through a real room (test-only boss room: one wave of a weak, fast boss and a
 * ranged skeleton, a short telegraph). Enemy kinds, the telegraph state, enemy bolts, the
 * synced result and the log's `won` end reason.
 */
let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-run1e-'));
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

function logLines(code: string): { ev: string; reason?: string; what?: string }[] {
  if (!existsSync(dir)) return [];
  const f = readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`));
  if (!f) return [];
  return readFileSync(join(dir, f), 'utf8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as { ev: string });
}

describe('the full run through a room (1e.1)', () => {
  it('syncs kinds, the telegraph and enemy bolts; the boss kill ends the run as won', async () => {
    const { room, host, code } = await openLobby(colyseus, BOSS_ROOM);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    ann.send(MSG.pick, { hero: 'ember' });
    await until(() => [...room.state.players.values()][0]?.hero === 'ember', 3000, 'pick');
    ann.send(MSG.ready, { ready: true });
    await until(() => [...room.state.players.values()].every((p) => p.ready), 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'run start');
    expect(room.state.result).toBe('');

    const states = new Set<string>();
    const kinds = new Set<number>();
    let sawEnemyBolt = false;
    let seq = 0;
    const t0 = Date.now();
    while (room.state.phase === 'running') {
      if (Date.now() - t0 > 20_000) throw new Error('the boss never died');
      for (const e of room.state.enemies.values()) {
        states.add(e.state);
        kinds.add(e.kind);
      }
      if (room.state.enemyBolts.size > 0) sawEnemyBolt = true;
      // Shoot at the boss once it has risen (it is the only enemy aim assist should not miss).
      const boss = [...room.state.enemies.values()].find((e) => ENEMY_KINDS[e.kind] === 'boss');
      const shoot = !!boss && boss.state !== 'telegraph' && sawEnemyBolt;
      ann.send(MSG.input, input(++seq, { attack: shoot, aimX: boss?.x ?? 0, aimZ: boss?.z ?? 5 }));
      await sleep(50);
    }
    expect(states.has('telegraph')).toBe(true);
    // Ember's burn chips the 1 HP boss below 66% before the kill, so summoned rushers may show up too.
    expect(kinds.has(ENEMY_KINDS.indexOf('boss'))).toBe(true);
    expect(kinds.has(ENEMY_KINDS.indexOf('ranged'))).toBe(true);
    expect([...kinds].every((k) => k < ENEMY_KINDS.length)).toBe(true);
    expect(sawEnemyBolt).toBe(true);
    expect(room.state.phase).toBe('ended');
    expect(room.state.result).toBe('won');
    await until(() => logLines(code).some((l) => l.ev === 'end'), 5000, 'end line');
    const lines = logLines(code);
    expect(lines.find((l) => l.ev === 'end')!.reason).toBe('won');
    expect(lines.filter((l) => l.ev === 'boss').map((l) => l.what)).toEqual(['spawned', 'killed']);
  }, 30_000);
});
