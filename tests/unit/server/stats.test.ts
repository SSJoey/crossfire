/**
 * Stage 1f: per-player stats for the end screen (kills, combos, revives, downs).
 * A kill goes to the last hero whose damage touched the enemy (NOTES.md 2026-11-12).
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { DT, Sim, quietTuning } from './sim1d';

const C = TUNING.combos;

describe('kill credit, by damage source', () => {
  it('a bolt kill goes to the shooter', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    s.pin(s.foe(10, 6, 5));
    s.hold(20, { a: { attack: true } });
    expect(s.w.kills).toBe(1);
    expect(s.hero('a').stats.kills).toBe(1);
    expect(s.hero('b').stats.kills).toBe(0);
  });

  it('a melee kill goes to the swinger', () => {
    const s = new Sim([['a', 'bastion']]);
    s.pin(s.foe(10, 1.5, 5));
    s.hold(4, { a: { attack: true } });
    expect(s.hero('a').stats.kills).toBe(1);
  });

  it('a zone kill goes to its owner (Tidal pool, and Quake slam on impact)', () => {
    const s = new Sim([
      ['a', 'tide'],
      ['b', 'bastion'],
    ]);
    s.pin(s.foe(10, 8, 0.1));
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 8 } });
    s.hold(2);
    expect(s.hero('a').stats.kills).toBe(1);

    s.pin(s.foe(-10, 8, 1));
    s.hero('b').x = -10;
    s.hero('b').z = 0;
    s.tick({ b: { cast: 'q', aimX: -10, aimZ: 8 } });
    expect(s.hero('b').stats.kills).toBe(1);
  });

  it('a Kindle burn kill goes to the bolt owner', () => {
    const s = new Sim([['a', 'ember']]);
    const k = TUNING.heroes.ember.passive;
    // The bolt leaves it alive; the burn finishes it.
    s.pin(s.foe(10, 6, TUNING.heroes.ember.bolt.damage + k.burnDps * 0.5));
    s.tick({ a: { attack: true } });
    s.hold(40);
    expect(s.w.kills).toBe(1);
    expect(s.hero('a').stats.kills).toBe(1);
  });

  it('a Heat kill goes to the Ember', () => {
    const t = quietTuning();
    t.heroes.ember.aura.dps = 3;
    const s = new Sim(
      [
        ['a', 'tide'],
        ['b', 'ember'],
      ],
      t,
    );
    // b stands at (10, 3); the foe is 1 m from it.
    s.pin(s.foe(11, 3, 0.1));
    s.hold(2);
    expect(s.hero('b').stats.kills).toBe(1);
    expect(s.hero('a').stats.kills).toBe(0);
  });

  it('a combo kill goes to the newer caster', () => {
    // Ember (ranged) + Bastion (melee): Magma, a zone shape.
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'bastion'],
    ]);
    s.hero('b').z = 0;
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 8 } });
    s.tick({ b: { cast: 'q', aimX: 10, aimZ: 8 } });
    expect(s.w.combos.count).toBe(1);
    // After the source zones fade, only the combo deals damage.
    s.run(C.fusedFadeSec + 0.2);
    expect(s.w.zones.count).toBe(0);
    s.pin(s.foe(10, 8, 0.1));
    s.hold(2);
    expect(s.hero('b').stats.kills).toBe(1);
    expect(s.hero('a').stats.kills).toBe(0);
  });

  it('a mortar kill goes to the player who marked it', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const a = s.hero('a');
    a.crate = 'mortar';
    s.tick({ a: { cast: 'r' } });
    s.pin(s.foe(20, 5, 1));
    s.tick({ a: { attack: true, aimX: 20, aimZ: 5 } });
    s.run(2);
    expect(s.hero('a').stats.kills).toBe(1);
  });

  it('player kills add up to the team kills', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'bastion'],
      ['c', 'tide'],
    ]);
    for (let i = 0; i < 6; i++) s.pin(s.foe(10 + (i % 3) - 1, 2 + i, 30));
    s.hold(200, { a: { attack: true }, b: { attack: true }, c: { attack: true } });
    const sum = ['a', 'b', 'c'].reduce((n, id) => n + s.hero(id).stats.kills, 0);
    expect(s.w.kills).toBeGreaterThan(0);
    expect(sum).toBe(s.w.kills);
  });
});

describe('combos, downs and revives', () => {
  it('a combo counts once for each of its two casters', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
      ['c', 'gale'],
    ]);
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 8 } });
    s.tick({ b: { cast: 'q', aimX: 10, aimZ: 8 } });
    expect(s.w.combos.count).toBe(1);
    expect(s.hero('a').stats.combos).toBe(1);
    expect(s.hero('b').stats.combos).toBe(1);
    expect(s.hero('c').stats.combos).toBe(0);
  });

  it('each down counts; a downed revive counts for the reviver', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
      ['c', 'gale'],
    ]);
    const a = s.hero('a');
    a.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    expect(a.stats.downs).toBe(1);
    const b = s.hero('b');
    b.x = a.x + 1;
    b.z = a.z;
    s.run(1);
    expect(a.status).toBe('downed'); // nobody held F yet
    s.hold(Math.ceil(TUNING.revive.downedReviveSec / DT) + 1, { b: { revive: true } });
    expect(a.status).toBe('standing');
    expect(b.stats.revives).toBe(1);
    expect(s.hero('c').stats.revives).toBe(0);
    a.hp = 0;
    s.tick();
    expect(a.stats.downs).toBe(2);
  });

  it('a full-death revive counts for every helper', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
      ['c', 'gale'],
    ]);
    const a = s.hero('a');
    a.hp = 0;
    s.tick();
    s.run(TUNING.revive.bleedOutSec + DT);
    expect(a.status).toBe('dead');
    for (const id of ['b', 'c']) {
      s.hero(id).x = a.x + 0.5;
      s.hero(id).z = a.z;
    }
    s.hold(Math.ceil(TUNING.revive.deadReviveSec / DT) + 1, {
      b: { revive: true },
      c: { revive: true },
    });
    expect(a.status).toBe('standing');
    expect(s.hero('b').stats.revives).toBe(1);
    expect(s.hero('c').stats.revives).toBe(1);
    expect(a.stats.downs).toBe(1);
  });
});

describe('the stats rows', () => {
  it('playerStats lists every hero, including one who left, and a new run starts at zero', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    s.pin(s.foe(10, 6, 5));
    s.hold(20, { a: { attack: true } });
    s.w.removeHero('a');
    const rows = s.w.playerStats();
    expect(rows.map((r) => r.name).sort()).toEqual(['a', 'b']);
    expect(rows.find((r) => r.name === 'a')).toMatchObject({ hero: 'ember', kills: 1, left: true });
    expect(rows.find((r) => r.name === 'b')).toMatchObject({
      hero: 'tide',
      left: false,
      kills: 0,
      combos: 0,
      revives: 0,
      downs: 0,
    });
    s.w.start(s.now);
    expect(s.w.playerStats()).toEqual([
      { name: 'b', hero: 'tide', color: 0, kills: 0, combos: 0, revives: 0, downs: 0, left: false },
    ]);
  });
});
