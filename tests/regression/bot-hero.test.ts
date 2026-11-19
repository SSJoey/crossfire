/**
 * Stage 2a / 1e.3: the host page picks a bot's hero (`MSG.botHero`). A message a client can send
 * at will, so it gets a regression test here (CLAUDE.md, guard rule; audit 4 side note, NOTES.md
 * 2026-11-19). Host page only, lobby only, a bot's session only, a real hero only.
 */
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MSG } from '@crossfire/shared/types';
import { bootServer, joinPlayer, openLobby, sleep, until } from '../integration/helpers';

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
afterEach(async () => {
  // Closing the room stops its bot process.
  await colyseus.cleanup();
});

describe('botHero', () => {
  it('host only, lobby only, bots only, real heroes only; junk counted', async () => {
    const { host, room, code } = await openLobby(colyseus);
    const ann = await joinPlayer(colyseus, code, 'Ann');
    host.send(MSG.addBot, { hero: 'ember' });
    await until(() => room.state.players.size === 2, 8000, 'bot joined');
    const botId = [...room.state.players.entries()].find(([, p]) => p.bot)![0];
    const bot = room.state.players.get(botId)!;

    host.send(MSG.botHero, { sessionId: botId, hero: 'zephyr' });
    await until(() => bot.hero === 'zephyr', 3000, 'bot hero changed');

    const junk: unknown[] = [
      { sessionId: ann.sessionId, hero: 'gale' }, // a human
      { sessionId: 'nobody', hero: 'gale' },
      { sessionId: botId, hero: 'random' },
      { sessionId: botId, hero: 'citadel' },
      { sessionId: botId },
      { sessionId: botId, hero: 'gale', x: 1 },
      [botId, 'gale'],
      undefined,
    ];
    const before = room.netStats(host.sessionId)!.rejected;
    for (const j of junk) host.send(MSG.botHero, j);
    await until(() => room.netStats(host.sessionId)!.rejected >= before + junk.length, 3000, 'all refused');
    expect(room.state.players.get(ann.sessionId)!.hero).toBe('ember');
    expect(bot.hero).toBe('zephyr');

    // A player can't.
    ann.send(MSG.botHero, { sessionId: botId, hero: 'gale' });
    await sleep(400);
    expect(bot.hero).toBe('zephyr');

    // Not in a run.
    ann.send(MSG.ready, { ready: true });
    await until(() => [...room.state.players.values()].every((p) => p.ready), 4000, 'ready');
    host.send(MSG.start, {});
    await until(() => room.state.phase === 'running', 3000, 'running');
    const r = room.netStats(host.sessionId)!.rejected;
    host.send(MSG.botHero, { sessionId: botId, hero: 'gale' });
    await until(() => room.netStats(host.sessionId)!.rejected > r, 3000, 'refused in a run');
    expect(room.state.heroes.get(botId)!.hero).toBe('zephyr');
  });
});
