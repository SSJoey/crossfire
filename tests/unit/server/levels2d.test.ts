/**
 * Stage 2d.1: XP, levels and catch-up on the server (NOTES.md 2026-11-16, "Stage 2d planning").
 * Heroes stand at (10, 0), (10, 3), (10, 6)… facing +z (sim1d). `quietTuning` turns XP off so the
 * older tests keep their numbers; these tests turn it back on.
 */
import { describe, expect, it } from 'vitest';
import { heroKit, zoneKit } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { createHero } from '../../../server/src/sim/heroes';
import { DT, Sim, quietTuning } from './sim1d';

const XP = TUNING.xp;

/** A quiet tuning with XP on and easy-to-read thresholds (level 2 at `l2`, level 3 at `l3`). */
function xpTuning(l2 = 1000, l3 = 2000): Tuning {
  const t = quietTuning();
  t.xp = structuredClone(TUNING.xp);
  t.levels.xpToLevel = [0, l2, l3];
  return t;
}
const levelEvents = (s: Sim) => s.w.events.filter((e) => e.type === 'levelUp');

describe('a hero starts at level 1 with no XP', () => {
  it('createHero, and every run start resets the level and XP', () => {
    const h = createHero('a', 'a', 0, 'ember', TUNING);
    expect(h.level).toBe(1);
    expect(h.xp).toBe(0);
    const s = new Sim([['a', 'ember']], xpTuning());
    const a = s.hero('a');
    a.level = 3;
    a.xp = 500;
    s.w.start(0);
    expect(a.level).toBe(1);
    expect(a.xp).toBe(0);
    expect(a.maxHp).toBe(TUNING.heroes.ember.maxHp);
  });

  it('quietTuning gives no XP (older tests keep their numbers)', () => {
    const s = new Sim([['a', 'bastion']]);
    s.pin(s.foe(10, 1.5, 5));
    s.hold(4, { a: { attack: true } });
    expect(s.hero('a').stats.kills).toBe(1);
    expect(s.hero('a').xp).toBe(0);
  });
});

describe('XP sources', () => {
  it('a kill gives XP by the enemy kind, to the last hitter', () => {
    const s = new Sim([['a', 'bastion']], xpTuning());
    s.pin(s.foe(10, 1.5, 5));
    s.hold(4, { a: { attack: true } });
    expect(s.hero('a').xp).toBe(XP.kill.rusher);
    s.run(1);
    s.pin(s.foe(10, 1.5, 5, 'brute'));
    s.hold(20, { a: { attack: true } });
    expect(s.hero('a').xp).toBe(XP.kill.rusher + XP.kill.brute);
    s.run(1);
    s.pin(s.foe(10, 1.5, 5, 'ranged'));
    s.hold(20, { a: { attack: true } });
    expect(s.hero('a').xp).toBe(XP.kill.rusher + XP.kill.brute + XP.kill.ranged);
  });

  it('a combo gives XP to both casters, nobody else', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
        ['c', 'gale'],
      ],
      xpTuning(),
    );
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 8 } });
    s.tick({ b: { cast: 'q', aimX: 10, aimZ: 8 } });
    expect(s.w.combos.count).toBe(1);
    expect(s.hero('a').xp).toBe(XP.combo);
    expect(s.hero('b').xp).toBe(XP.combo);
    expect(s.hero('c').xp).toBe(0);
  });

  it('Mending wave: XP for HP actually restored to teammates, none for its own heal', () => {
    const s = new Sim(
      [
        ['t', 'tide'],
        ['g', 'gale'],
        ['b', 'bastion'],
      ],
      xpTuning(),
    );
    const t = s.hero('t');
    const g = s.hero('g');
    t.hp = 100;
    g.hp = g.maxHp - 50; // healFrac 0.3 × 380 = 114: only 50 is restored
    s.tick({ t: { cast: 'e' } });
    expect(g.hp).toBe(g.maxHp);
    expect(t.hp).toBeGreaterThan(100);
    // Bastion was at full health: nothing restored, nothing earned.
    expect(t.xp).toBeCloseTo(50 * XP.perHealHp, 10);
  });

  it('Healing rain: XP to its caster for HP restored to teammates only', () => {
    const s = new Sim(
      [
        ['s', 'surge'],
        ['g', 'gale'],
      ],
      xpTuning(),
    );
    const sg = s.hero('s');
    const g = s.hero('g');
    sg.hp = 100;
    g.hp = g.maxHp - 2;
    s.tick({ s: { cast: 'q', aimX: 10, aimZ: 3 } });
    s.run(1);
    expect(g.hp).toBe(g.maxHp);
    expect(sg.hp).toBeGreaterThan(100); // inside its own rain
    expect(sg.xp).toBeCloseTo(2 * XP.perHealHp, 6);
    expect(g.xp).toBe(0);
  });

  it('Wellspring: XP to the Tide for regen restored to teammates, not to herself', () => {
    const tu = xpTuning();
    tu.heroes.tide.aura.regenPerSec = TUNING.heroes.tide.aura.regenPerSec;
    const s = new Sim(
      [
        ['t', 'tide'],
        ['g', 'gale'],
      ],
      tu,
    );
    const t = s.hero('t');
    const g = s.hero('g');
    t.hp = 100;
    g.hp = 100;
    s.run(1);
    const r = TUNING.heroes.tide.aura.regenPerSec;
    expect(g.hp).toBeCloseTo(100 + r, 4);
    expect(t.hp).toBeCloseTo(100 + r, 4);
    expect(t.xp).toBeCloseTo(r * XP.perHealHp, 4);
    expect(g.xp).toBe(0);
  });

  it('Wellspring from two Tides is credited to the stronger one only', () => {
    const tu = xpTuning();
    tu.heroes.tide.aura.regenPerSec = TUNING.heroes.tide.aura.regenPerSec;
    const s = new Sim(
      [
        ['t1', 'tide'],
        ['t2', 'tide'],
        ['g', 'gale'],
      ],
      tu,
    );
    s.hero('t2').level = 2;
    s.hero('g').hp = 100;
    s.run(1);
    expect(s.hero('g').hp).toBeCloseTo(100 + heroKit('tide', 2).aura.regenPerSec, 4);
    expect(s.hero('t1').xp).toBe(0);
    expect(s.hero('t2').xp).toBeGreaterThan(0);
  });

  it('a revive gives XP to the reviver', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
      ],
      xpTuning(),
    );
    const a = s.hero('a');
    const b = s.hero('b');
    a.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    b.x = a.x + 1;
    b.z = a.z;
    s.hold(Math.ceil(TUNING.revive.downedReviveSec / DT) + 1, { b: { revive: true } });
    expect(a.status).toBe('standing');
    expect(b.xp).toBe(XP.revive);
    expect(a.xp).toBe(0);
  });

  it('soak: XP for HP Bastion loses while Stone skin is up, none without it', () => {
    const s = new Sim([['b', 'bastion']], xpTuning());
    const b = s.hero('b');
    const e = s.pin(s.foe(10, 1));
    e.damage = 100;
    s.run(1.5);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(b.xp).toBe(0); // hit without Stone skin
    b.hp = b.maxHp;
    s.tick({ b: { cast: 'e' } });
    expect(b.stoneSkinT).toBeGreaterThan(0);
    s.run(2);
    const lost = b.maxHp - b.hp;
    expect(lost).toBeGreaterThan(0);
    expect(b.xp).toBeCloseTo(lost * XP.perSoakHp, 6);
  });

  it('no XP while dead (a bolt still in flight lands after its shooter died)', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
      ],
      xpTuning(),
    );
    const a = s.hero('a');
    s.pin(s.foe(10, 8, 5));
    s.tick({ a: { attack: true, aimX: 10, aimZ: 8 } });
    a.status = 'dead';
    a.prevStatus = 'dead';
    a.hp = 0;
    s.run(1);
    expect(a.stats.kills).toBe(1);
    expect(a.xp).toBe(0);
  });

  it('a downed hero still earns (its zone fuses)', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
      ],
      xpTuning(),
    );
    const a = s.hero('a');
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 8 } });
    a.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    s.tick({ b: { cast: 'q', aimX: 10, aimZ: 8 } });
    expect(a.xp).toBe(XP.combo);
  });
});

describe('levelling up', () => {
  it('reaching a threshold levels up; current HP rises by the max-HP gain (no full heal)', () => {
    const s = new Sim([['a', 'ember']], xpTuning(1, 1000));
    const a = s.hero('a');
    a.hp = 200;
    s.pin(s.foe(10, 6, 5));
    s.hold(20, { a: { attack: true } });
    expect(a.level).toBe(2);
    expect(a.maxHp).toBeCloseTo(460, 6);
    expect(a.hp).toBeCloseTo(260, 6);
  });

  it('emits a levelUp event with the cause', () => {
    const s = new Sim([['a', 'bastion']], xpTuning(1, 1000));
    s.pin(s.foe(10, 1.5, 5));
    let ev: unknown[] = [];
    for (let i = 0; i < 4 && ev.length === 0; i++) {
      s.tick({ a: { attack: true } });
      ev = levelEvents(s);
    }
    expect(ev).toEqual([{ type: 'levelUp', id: 'a', level: 2, cause: 'xp' }]);
  });

  it('XP stops at the level-3 threshold; level 3 is the top', () => {
    const s = new Sim([['a', 'bastion']], xpTuning(1, 2));
    const a = s.hero('a');
    for (let k = 0; k < 4; k++) {
      s.pin(s.foe(10, 1.5, 5, 'brute'));
      s.hold(20, { a: { attack: true } });
    }
    expect(a.level).toBe(3);
    expect(a.xp).toBe(2);
  });

  it('a big grant can skip a level (two level-ups at once)', () => {
    const s = new Sim([['a', 'bastion']], xpTuning(1, 2));
    s.pin(s.foe(10, 1.5, 5, 'brute'));
    s.hold(20, { a: { attack: true } });
    expect(s.hero('a').level).toBe(3);
    expect(s.hero('a').maxHp).toBeCloseTo(heroKit('bastion', 3).maxHp, 6);
  });

  it('levelled numbers in play: bolt damage, Kindle burn', () => {
    const s = new Sim([['a', 'ember']], xpTuning());
    const a = s.hero('a');
    a.level = 2;
    const e = s.pin(s.foe(10, 5));
    s.hold(8, { a: { attack: true, aimX: 10, aimZ: 5 } });
    expect(e.burnDps).toBeCloseTo(heroKit('ember', 2).passive.burnDps, 10);
    expect(e.maxHp - e.hp).toBeGreaterThanOrEqual(heroKit('ember', 2).bolt.damage - 1e-6);
  });

  it('levelled melee swing', () => {
    const s = new Sim([['a', 'bastion']], xpTuning());
    s.hero('a').level = 3;
    const e = s.pin(s.foe(10, 1.5));
    s.tick({ a: { attack: true } });
    expect(e.maxHp - e.hp).toBeCloseTo(heroKit('bastion', 3).melee.damage, 6);
  });

  it('a zone keeps the level its caster had when it was cast', () => {
    const s = new Sim([['a', 'ember']], xpTuning());
    const a = s.hero('a');
    a.level = 2;
    const e = s.pin(s.foe(10, 6));
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 6 } });
    a.level = 1;
    const before = e.hp;
    s.run(1);
    expect(before - e.hp).toBeCloseTo(zoneKit('fire', 2).dps, 0);
    expect(s.w.zones.items[0]!.level).toBe(2);
  });

  it('Rockfall vulnerability by the caster level', () => {
    const s = new Sim([['q', 'quarry']], xpTuning());
    s.hero('q').level = 3;
    const e = s.pin(s.foe(10, 6));
    s.tick({ q: { cast: 'q', aimX: 10, aimZ: 6 } });
    s.tick();
    expect(e.vulnMul).toBeCloseTo(zoneKit('rockfall', 3).damageTakenMul, 10);
  });

  it('the debug hero switch keeps the level and XP', () => {
    const s = new Sim([['a', 'ember']], xpTuning());
    const a = s.hero('a');
    a.level = 2;
    a.xp = 1100;
    s.tick();
    expect(s.w.switchHero('a', 'gale')).toBe(true);
    expect(a.level).toBe(2);
    expect(a.xp).toBe(1100);
    expect(a.maxHp).toBeCloseTo(heroKit('gale', 2).maxHp, 6);
  });
});

describe('catch-up', () => {
  it('two players level together; the lifted one gets the threshold XP', () => {
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'tide'],
      ],
      xpTuning(1, 1000),
    );
    const b = s.hero('b');
    b.hp = 100;
    s.pin(s.foe(10, 1.5, 5));
    s.hold(4, { a: { attack: true } });
    expect(s.hero('a').level).toBe(2);
    expect(b.level).toBe(2);
    expect(b.xp).toBe(1);
    expect(b.maxHp).toBeCloseTo(heroKit('tide', 2).maxHp, 6);
    expect(b.hp).toBeCloseTo(100 + heroKit('tide', 2).maxHp - heroKit('tide', 1).maxHp, 6);
  });

  it('the catch-up event says so', () => {
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'tide'],
      ],
      xpTuning(1, 1000),
    );
    s.pin(s.foe(10, 1.5, 5));
    let ev: unknown[] = [];
    for (let i = 0; i < 4 && ev.length === 0; i++) {
      s.tick({ a: { attack: true } });
      ev = levelEvents(s);
    }
    expect(ev).toEqual([
      { type: 'levelUp', id: 'a', level: 2, cause: 'xp' },
      { type: 'levelUp', id: 'b', level: 2, cause: 'catchUp' },
    ]);
  });

  it('three players: the last is lifted only when the second-to-last gets there', () => {
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'tide'],
        ['c', 'gale'],
      ],
      xpTuning(1, 1000),
    );
    s.pin(s.foe(10, 1.5, 5));
    s.hold(4, { a: { attack: true } });
    expect(s.hero('a').level).toBe(2);
    expect(s.hero('b').level).toBe(1);
    expect(s.hero('c').level).toBe(1);
    // b reaches level 2 with a revive's XP: c is lifted.
    s.hero('b').xp = 0.999;
    s.hero('c').hp = 0;
    s.tick();
    s.hero('b').x = s.hero('c').x + 1;
    s.hero('b').z = s.hero('c').z;
    s.hold(Math.ceil(TUNING.revive.downedReviveSec / DT) + 1, { b: { revive: true } });
    expect(s.hero('b').level).toBe(2);
    expect(s.hero('c').level).toBe(2);
  });

  it('a dead hero is lifted but gains no HP until it stands', () => {
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'tide'],
        ['c', 'gale'],
      ],
      xpTuning(1, 1000),
    );
    const c = s.hero('c');
    c.status = 'dead';
    c.prevStatus = 'dead';
    c.hp = 0;
    s.hero('b').level = 2;
    s.pin(s.foe(10, 1.5, 5));
    s.hold(4, { a: { attack: true } });
    expect(c.level).toBe(2);
    expect(c.hp).toBe(0);
    expect(c.maxHp).toBeCloseTo(heroKit('gale', 2).maxHp, 6);
  });

  it('one player: no catch-up', () => {
    const s = new Sim([['a', 'ember']], xpTuning());
    s.run(1);
    expect(s.hero('a').level).toBe(1);
  });
});

describe('debugLevel (CROSSFIRE_DEBUG only; the room checks the flag)', () => {
  it('one level up with the threshold XP; refused at level 3 and outside a run', () => {
    const s = new Sim([['a', 'ember']], xpTuning(10, 30));
    const a = s.hero('a');
    a.hp = 100;
    expect(s.w.debugLevel('a')).toBe(true);
    expect(a.level).toBe(2);
    expect(a.xp).toBe(10);
    expect(a.hp).toBeCloseTo(160, 6);
    expect(s.w.events).toEqual([{ type: 'levelUp', id: 'a', level: 2, cause: 'debug' }]);
    // Shares the once-per-second debug limit.
    expect(s.w.debugLevel('a')).toBe(false);
    s.run(1.1);
    expect(s.w.debugLevel('a')).toBe(true);
    expect(a.level).toBe(3);
    expect(a.xp).toBe(30);
    s.run(1.1);
    expect(s.w.debugLevel('a')).toBe(false);
    expect(s.w.debugLevel('nobody')).toBe(false);
    s.w.stop();
    expect(s.w.debugLevel('a')).toBe(false);
  });
});
