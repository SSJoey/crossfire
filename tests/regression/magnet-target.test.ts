/**
 * Stage 3d: the magnet's target rides the ordinary attack input (the aim point), resolved on the
 * server (BRIEF-3.md 3d, audit 5's threat model: "faked magnet targets"). A modified client can
 * only aim; whatever it aims at, the server catches only what the rules allow: a downed teammate,
 * else a crate on the ground, else a risen enemy that isn't the boss, within 1.5 m of the aim and
 * 15 m of the hero, one pull at a time.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG, PULL_KINDS } from '@crossfire/shared/types';
import { bootServer, input, sleep, startRun, until } from '../integration/helpers';

let colyseus: ColyseusTestServer;

beforeAll(async () => {
  colyseus = await bootServer();
});
afterAll(async () => {
  await colyseus.shutdown();
});
beforeEach(async () => {
  await colyseus.cleanup();
});

/** Ann and Bo in a run; Ann's magnet is armed (R on a magnet in her slot). */
async function armed() {
  const run = await startRun(colyseus, ['Ann', 'Bo']);
  const [ann, bo] = run.players as [(typeof run.players)[0], (typeof run.players)[0]];
  const w = run.room.world;
  const a = w.heroes.get(ann.sessionId)!;
  const b = w.heroes.get(bo.sessionId)!;
  a.x = 10;
  a.z = 0;
  b.x = 13;
  b.z = 0;
  a.crate = 'magnet';
  let seq = 1;
  ann.send(MSG.input, input(seq++, { cast: 'r', aimX: 10, aimZ: 5 }));
  await until(() => a.armed === 'magnet', 3000, 'armed');
  /** One click at (x, z) and its release. */
  const click = async (x: number, z: number): Promise<void> => {
    ann.send(MSG.input, input(seq++, { attack: true, aimX: x, aimZ: z }));
    await sleep(120);
    ann.send(MSG.input, input(seq++, { aimX: x, aimZ: z }));
    await sleep(120);
  };
  return { ...run, ann, bo, w, a, b, click, nextSeq: () => seq++ };
}

describe('faked magnet targets catch nothing', () => {
  it('a standing teammate, my own feet, the boss, empty ground', async () => {
    const { w, a, b, click } = await armed();
    await click(b.x, b.z);
    await click(a.x, a.z);
    const boss = w.enemies.spawn(10, 6, 1, w.t, 'boss')!;
    boss.targetable = true;
    boss.state = 'moving';
    boss.speed = 0;
    await click(10, 6);
    await click(-5, -5);
    expect(a.armed).toBe('magnet');
    expect(a.pullKind).toBe(PULL_KINDS.none);
  });

  it('a crate more than 15 m away, even with the click on it', async () => {
    const { w, a, click } = await armed();
    w.crates.spawn('gun', 10, -16);
    await click(10, -16);
    expect(a.pullKind).toBe(PULL_KINDS.none);
    expect(a.armed).toBe('magnet');
    expect(w.crates.items[0]!.flying).toBe('');
  });

  it('huge or non-finite aims are clamped or refused, never caught', async () => {
    const { room, ann, a, nextSeq } = await armed();
    const before = room.netStats(ann.sessionId)!.rejected;
    ann.send(MSG.input, { ...input(nextSeq(), { attack: true }), aimX: 1e9, aimZ: 0 });
    ann.send(MSG.input, { ...input(nextSeq(), { attack: true }), aimX: null, aimZ: 0 });
    ann.send(MSG.input, { ...input(nextSeq(), { attack: true }), aimX: 'x', aimZ: 0 });
    await until(() => room.netStats(ann.sessionId)!.rejected >= before + 2, 3000, 'rejected');
    await sleep(150);
    expect(a.pullKind).toBe(PULL_KINDS.none);
  });

  it("a crate already flying to someone else's magnet", async () => {
    const { w, a, b, bo, click } = await armed();
    w.crates.spawn('flak', 13, 6);
    b.crate = 'magnet';
    bo.send(MSG.input, input(1, { cast: 'r', aimX: 13, aimZ: 6 }));
    await until(() => b.armed === 'magnet', 3000, 'Bo armed');
    bo.send(MSG.input, input(2, { attack: true, aimX: 13, aimZ: 6 }));
    await until(() => b.pullKind === PULL_KINDS.crate, 3000, 'Bo pulls');
    const c = w.crates.items[0]!;
    await click(c.x, c.z);
    expect(a.pullKind).toBe(PULL_KINDS.none);
    expect(c.flying === bo.sessionId || (b.crate as string) === 'flak').toBe(true);
  });

  it('a second R or click while pulling does nothing more', async () => {
    const { ann, w, a, click, nextSeq } = await armed();
    const e = w.enemies.spawn(10, 12, 1, w.t, 'rusher')!;
    e.targetable = true;
    e.state = 'moving';
    e.speed = 0;
    e.hp = 10_000;
    ann.send(MSG.input, input(nextSeq(), { attack: true, aimX: 10, aimZ: 12 }));
    await until(() => a.pullKind === PULL_KINDS.enemy, 3000, 'pulling');
    for (let i = 0; i < 10; i++)
      ann.send(MSG.input, input(nextSeq(), { cast: 'r', attack: true, aimX: 10, aimZ: 12 }));
    await sleep(200);
    expect(a.armed).toBe('');
    expect(a.crate).toBe('');
    await click(10, 12);
    expect(a.armed).toBe('');
  });
});
