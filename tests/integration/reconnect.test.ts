/**
 * Stage 1f (BRIEF.md): "reconnect within 30 seconds keeps the hero; reconnect at 31 seconds does
 * not; a late joiner cannot enter mid-run; the host tab in the background keeps the game running".
 * Real 30 s timing, both drops in one run so the file takes about 32 s.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import type { Room as ClientRoom } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { JOIN_ERRORS, MSG } from '@crossfire/shared/types';
import { QUICK_ROOM } from '../../server/src/rooms/HoldRoom';
import { bootServer, joinPlayer, openLobby, sleep, until } from './helpers';

let colyseus: ColyseusTestServer;
let dir: string;
let prevDir: string | undefined;

beforeAll(async () => {
  prevDir = process.env.LOG_DIR;
  dir = mkdtempSync(join(tmpdir(), 'crossfire-reconnect-'));
  process.env.LOG_DIR = dir;
  colyseus = await bootServer();
});
afterAll(async () => {
  await colyseus.shutdown();
  if (prevDir === undefined) delete process.env.LOG_DIR;
  else process.env.LOG_DIR = prevDir;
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

/** Drops the socket the way a Wi-Fi loss or a closed tab does, with no automatic retry. */
async function drop(r: ClientRoom): Promise<string> {
  r.reconnection.enabled = false;
  const token = r.reconnectionToken;
  await r.leave(false);
  return token;
}

describe('reconnect within 30 s (stage 1f)', () => {
  it('at 29 s the hero, slot, colour and stats are kept; at 31 s the hero is gone and a fresh join is refused; the idle host page keeps the run going', async () => {
    expect(TUNING.lobby.reconnectSec).toBe(30);
    const { host, room, code } = await openLobby(colyseus, QUICK_ROOM);
    const names = ['Ann', 'Bo', 'Cy'];
    const players: ClientRoom[] = [];
    for (const n of names) players.push(await joinPlayer(colyseus, code, n));
    for (const p of players) p.send(MSG.ready, { ready: true });
    await until(() => [...room.state.players.values()].every((p) => p.ready), 3000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'run start');
    const [ann, bo, cy] = players as [ClientRoom, ClientRoom, ClientRoom];
    const annId = ann.sessionId;
    const cyId = cy.sessionId;

    // Something to keep: a crate in the slot and a kill on the stats.
    const annHero = room.world.heroes.get(annId)!;
    annHero.crate = 'flak';
    annHero.stats.kills = 3;
    const annColor = room.state.players.get(annId)!.color;
    const heroId = annHero.heroId;
    const waveAtDrop = room.state.wave;

    const annToken = await drop(ann);
    const cyToken = await drop(cy);
    const droppedAt = Date.now();
    await until(
      () =>
        room.state.players.get(annId)?.connected === false &&
        room.state.players.get(cyId)?.connected === false,
      3000,
      'both marked dropped',
    );
    // The dropped heroes stay on the field; the seats are still held.
    expect(room.world.heroes.has(annId)).toBe(true);
    expect(room.state.players.size).toBe(3);

    // A late joiner can't enter mid-run, even while seats wait for a reconnect.
    await expect(joinPlayer(colyseus, code, 'Dee')).rejects.toThrow(JOIN_ERRORS.inProgress);

    // Ann comes back at about 29 s, through POST /matchmake/reconnect (a reloaded page).
    await sleep(Math.max(0, droppedAt + 29_000 - Date.now()));
    const ann2 = await colyseus.sdk.reconnect(annToken);
    expect(ann2.sessionId).toBe(annId);
    await until(() => room.state.players.get(annId)?.connected === true, 3000, 'Ann back');
    const kept = room.world.heroes.get(annId)!;
    expect(kept).toBe(annHero);
    expect(kept.heroId).toBe(heroId);
    expect(kept.crate).toBe('flak');
    expect(kept.stats.kills).toBe(3);
    expect(room.state.players.get(annId)!.color).toBe(annColor);
    // Back in control: inputs are accepted again.
    ann2.send(MSG.input, {
      seq: 1_000_000,
      moveX: 1,
      moveZ: 0,
      aimX: 0,
      aimZ: 5,
      attack: false,
      revive: false,
      cast: 'none',
      qHeld: false,
    });
    await until(() => kept.input.seq === 1_000_000, 3000, 'input after reconnect');

    // Cy tries at 31 s: too late.
    await sleep(Math.max(0, droppedAt + 31_000 - Date.now()));
    expect(room.world.heroes.has(cyId)).toBe(false);
    expect(room.state.players.has(cyId)).toBe(false);
    await expect(colyseus.sdk.reconnect(cyToken)).rejects.toThrow();
    await expect(joinPlayer(colyseus, code, 'Cy')).rejects.toThrow(JOIN_ERRORS.inProgress);

    // The host page sent nothing for 31 s: it is still connected and the run went on.
    expect(host.connection.isOpen).toBe(true);
    expect(room.state.phase).toBe('running');
    expect(room.state.wave).toBeGreaterThan(waveAtDrop);
    expect(room.hostCount).toBe(1);

    const log = lines(code);
    expect(log.filter((l) => l.ev === 'dropped').map((l) => l.name)).toEqual(['Ann', 'Cy']);
    const back = log.find((l) => l.ev === 'reconnected');
    expect(back).toMatchObject({ name: 'Ann' });
    expect(back!.afterSec as number).toBeGreaterThanOrEqual(28.5);
    expect(back!.afterSec as number).toBeLessThan(30);
    expect(log.find((l) => l.ev === 'left')).toMatchObject({ name: 'Cy', reason: 'timeout' });
    // No IPs or session ids in the log.
    expect(JSON.stringify(log)).not.toContain(annId);

    await ann2.leave();
    await bo.leave();
    await host.leave();
  }, 45_000);
});
