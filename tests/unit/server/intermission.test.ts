import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { PASSIVE_IDS, type PassiveId } from '@crossfire/shared/types';
import type { WorldEvent } from '../../../server/src/sim/world';
import { DT, Sim, quietTuning } from './sim1d';

const PICK_TICKS = Math.round(TUNING.intermission.pickSec / DT);

/** Ticks until the intermission after wave 3 starts (waves are empty in the quiet tuning). */
function toIntermission(s: Sim): WorldEvent[] {
  const seen: WorldEvent[] = [];
  for (let i = 0; i < 2000 && s.w.waveState !== 'intermission'; i++) {
    s.tick();
    seen.push(...s.w.events);
  }
  expect(s.w.waveState).toBe('intermission');
  return seen;
}

const total = (c: Record<PassiveId, number>) => PASSIVE_IDS.reduce((n, id) => n + c[id], 0);

describe('when the intermission comes', () => {
  it('after wave 3 is cleared, not after waves 1 and 2', () => {
    const s = new Sim([['a', 'ember']]);
    const seen = toIntermission(s);
    expect(s.w.wave).toBe(3);
    const cleared = seen.filter((e) => e.type === 'waveCleared').map((e) => (e as { wave: number }).wave);
    expect(cleared).toEqual([1, 2, 3]);
    const started = seen.filter((e) => e.type === 'intermissionStarted');
    expect(started).toEqual([{ type: 'intermissionStarted', wave: 3 }]);
    expect(s.w.intermissionLeft).toBeCloseTo(TUNING.intermission.pickSec, 9);
  });

  it('every hero gets 3 different offers, downed and dead ones too', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
      ['c', 'gale'],
    ]);
    s.hero('b').hp = 0;
    s.tick();
    const c = s.hero('c');
    c.status = 'dead';
    c.prevStatus = 'dead';
    c.hp = 0;
    toIntermission(s);
    for (const id of ['a', 'b', 'c']) {
      const h = s.hero(id);
      expect(h.offers.length).toBe(3);
      expect(new Set(h.offers).size).toBe(3);
      expect(h.picked).toBe(false);
    }
  });
});

describe('the intermission times out with no pick made', () => {
  it('at 15 s each player gets one of their 3 offers at random, and wave 4 starts', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    toIntermission(s);
    const offers = { a: [...s.hero('a').offers], b: [...s.hero('b').offers] };
    s.hold(PICK_TICKS - 1);
    expect(s.w.waveState).toBe('intermission');
    expect(total(s.hero('a').passives)).toBe(0);
    s.tick();
    expect(s.w.waveState).toBe('spawning');
    expect(s.w.wave).toBe(4);
    for (const id of ['a', 'b'] as const) {
      const h = s.hero(id);
      expect(total(h.passives)).toBe(1);
      const got = PASSIVE_IDS.find((p) => h.passives[p] === 1)!;
      expect(offers[id]).toContain(got);
      expect(s.w.events).toContainEqual({ type: 'passiveChosen', id, passive: got, random: true });
    }
    expect(s.w.events).toContainEqual({ type: 'intermissionEnded', reason: 'timeout' });
    expect(s.w.events).toContainEqual({ type: 'waveStarted', wave: 4 });
  });

  it('a player who picked keeps their pick; only the others get a random one', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    toIntermission(s);
    const want = s.hero('a').offers[1]!;
    expect(s.w.choosePassive('a', 1)).toBe(true);
    s.hold(PICK_TICKS);
    expect(s.hero('a').passives[want]).toBe(1);
    expect(total(s.hero('a').passives)).toBe(1);
    expect(total(s.hero('b').passives)).toBe(1);
  });
});

describe('picking', () => {
  it('everyone picking ends it early', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    toIntermission(s);
    s.hold(10);
    expect(s.w.choosePassive('a', 0)).toBe(true);
    expect(s.w.events).toContainEqual({
      type: 'passiveChosen',
      id: 'a',
      passive: s.hero('a').offers[0],
      random: false,
    });
    s.tick();
    expect(s.w.waveState).toBe('intermission');
    expect(s.w.choosePassive('b', 2)).toBe(true);
    s.tick();
    expect(s.w.waveState).toBe('spawning');
    expect(s.w.wave).toBe(4);
    expect(s.w.events).toContainEqual({ type: 'intermissionEnded', reason: 'allPicked' });
  });

  it('the passive applies once: a second pick is refused', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    toIntermission(s);
    s.hero('a').offers = ['swift', 'vigor', 'grit'];
    expect(s.w.choosePassive('a', 0)).toBe(true);
    expect(s.w.choosePassive('a', 0)).toBe(false);
    expect(s.w.choosePassive('a', 1)).toBe(false);
    expect(s.hero('a').passives.swift).toBe(1);
    expect(s.hero('a').passives.vigor).toBe(0);
    expect(s.hero('a').speed).toBeCloseTo(TUNING.heroes.ember.speed * 1.08, 9);
  });

  it('a bad index or an unknown player is refused', () => {
    const s = new Sim([['a', 'ember']]);
    toIntermission(s);
    for (const i of [-1, 3, 1.5, NaN, Infinity]) expect(s.w.choosePassive('a', i)).toBe(false);
    expect(s.w.choosePassive('nobody', 0)).toBe(false);
    expect(s.hero('a').picked).toBe(false);
  });

  it('a pick outside the intermission is refused', () => {
    const s = new Sim([['a', 'ember']]);
    s.tick();
    expect(s.w.choosePassive('a', 0)).toBe(false);
    toIntermission(s);
    s.hold(PICK_TICKS);
    expect(s.w.waveState).not.toBe('intermission');
    expect(s.w.choosePassive('a', 0)).toBe(false);
    expect(total(s.hero('a').passives)).toBe(1);
  });

  it('a player leaving during the intermission does not block "all picked"', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    toIntermission(s);
    s.w.removeHero('b');
    expect(s.w.choosePassive('a', 0)).toBe(true);
    s.tick();
    expect(s.w.waveState).toBe('spawning');
  });

  it('a dead player picks; Vigor shows when they are revived', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const b = s.hero('b');
    b.status = 'dead';
    b.prevStatus = 'dead';
    b.hp = 0;
    toIntermission(s);
    b.offers = ['vigor', 'swift', 'grit'];
    expect(s.w.choosePassive('b', 0)).toBe(true);
    expect(b.hp).toBe(0);
    expect(b.maxHp).toBeCloseTo(440, 6);
    s.w.choosePassive('a', 0);
    s.tick();
    // a revives the dead b (everyone standing holds F for 5 s).
    const a = s.hero('a');
    b.x = a.x + 1;
    b.z = a.z;
    s.hold(Math.round(TUNING.revive.deadReviveSec / DT), { a: { revive: true } });
    expect(b.status).toBe('standing');
    expect(b.hp).toBeCloseTo(440 * TUNING.revive.deadReviveHpFrac, 6);
  });
});

describe('heroes are frozen during the intermission', () => {
  it('inputs are ignored: no moving, attacking, casting or R', () => {
    const s = new Sim([['a', 'ember']]);
    toIntermission(s);
    const a = s.hero('a');
    a.crate = 'steroids';
    a.hp = 100;
    const x = a.x;
    s.hold(20, { a: { moveX: 1, attack: true } });
    s.tick({ a: { cast: 'q' } });
    s.tick({ a: { cast: 'r' } });
    expect(a.x).toBe(x);
    expect(s.w.projectiles.count).toBe(0);
    expect(s.w.zones.count).toBe(0);
    expect(a.crate).toBe('steroids');
    expect(a.hp).toBe(100);
  });

  it('a cast sent during the intermission is not saved for after it', () => {
    const s = new Sim([['a', 'ember']]);
    toIntermission(s);
    s.hold(PICK_TICKS - 1);
    s.w.setInput('a', { ...inputOf(s), cast: 'q' }, s.now);
    s.tick();
    s.tick();
    expect(s.w.zones.count).toBe(0);
  });

  it('bleed-out, revive, cooldowns and flak stand still', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
      ['c', 'gale'],
    ]);
    toIntermission(s);
    const a = s.hero('a');
    const b = s.hero('b');
    a.qCd = 3;
    a.flakT = 4;
    b.status = 'downed';
    b.prevStatus = 'downed';
    b.hp = 0;
    b.bleedOut = 12;
    b.reviveProgress = 1;
    b.x = a.x + 1;
    b.z = a.z;
    s.hold(100, { a: { revive: true } });
    expect(b.bleedOut).toBe(12);
    expect(b.reviveProgress).toBe(1);
    expect(b.status).toBe('downed');
    expect(a.qCd).toBe(3);
    expect(a.flakT).toBe(4);
  });

  it('ring drain and regen stand still', () => {
    const t = quietTuning();
    t.ring.drainPerSec = 26;
    t.ring.regenPerSec = 7;
    const s2 = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
      ],
      t,
    );
    toIntermission(s2);
    s2.hero('a').x = 20;
    s2.hero('a').hp = 200;
    s2.hero('b').hp = 200;
    s2.hold(40);
    expect(s2.hero('a').hp).toBe(200);
    expect(s2.hero('b').hp).toBe(200);
  });

  it('zones still run out; the crate timer stands still', () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 10.6;
    const s = new Sim([['a', 'ember']], t);
    toIntermission(s);
    expect(s.now / 1000).toBeLessThan(10.6);
    s.w.zones.spawn({
      ownerId: 'a',
      ownerName: 'a',
      element: 'fire',
      style: 'ranged',
      x: 10,
      z: 5,
      radius: 3,
      durationSec: 1,
      castAtSec: 0,
    });
    s.hold(PICK_TICKS - 1);
    expect(s.w.zones.count).toBe(0);
    expect(s.w.crates.count).toBe(0);
    s.tick();
    expect(s.w.waveState).toBe('spawning');
    s.run(1);
    expect(s.w.crates.count).toBe(1);
  });
});

function inputOf(s: Sim) {
  return {
    seq: s.hero('a').input.seq + 1,
    moveX: 0,
    moveZ: 0,
    aimX: 10,
    aimZ: 5,
    attack: false,
    revive: false,
    cast: 'none' as const,
    qHeld: false,
  };
}
