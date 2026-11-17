/**
 * Stage 2e.1: ultimates on the server (NOTES.md 2026-11-17, "Stage 2e planning"). Heroes stand at
 * (10, 0), (10, 3), (10, 6)… facing +z (sim1d). `l3` puts a hero at level 3 directly, so these
 * tests don't depend on the XP numbers.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import type { SimHero } from '../../../server/src/sim/heroes';
import { DT, Sim, quietTuning } from './sim1d';

const U = TUNING.ultimates;
const lost = (e: SimEnemy) => e.maxHp - e.hp;
const ult = { cast: 'u' as const };

function l3(s: Sim, id: string): SimHero {
  const h = s.hero(id);
  h.level = 3;
  return h;
}
function one(hero: HeroId, t: Tuning = quietTuning()): { s: Sim; h: SimHero } {
  const s = new Sim([['a', hero]], t);
  return { s, h: l3(s, 'a') };
}
const ultEvents = (s: Sim) => s.w.events.filter((e) => e.type === 'ultCast');

describe('casting an ultimate', () => {
  it('refused below level 3: no effect, no cooldown, no act', () => {
    const s = new Sim([['a', 'quarry']]);
    const e = s.pin(s.foe(10, 5));
    for (const level of [1, 2]) {
      s.hero('a').level = level;
      s.tick({ a: ult });
      expect(e.stunT).toBe(0);
      expect(s.hero('a').uCd).toBe(0);
      expect(s.hero('a').act).not.toBe('u');
    }
  });

  it('at level 3: casts, sets the 90 s cooldown, act u and a ultCast event; then refused until it runs out', () => {
    const { s, h } = one('quarry');
    const e = s.pin(s.foe(10, 5));
    s.tick({ a: ult });
    expect(h.act).toBe('u');
    expect(h.uCd).toBeCloseTo(U.cooldownSec, 6);
    expect(ultEvents(s)).toEqual([{ type: 'ultCast', id: 'a', hero: 'quarry' }]);
    expect(e.stunT).toBeGreaterThan(0);
    e.stunT = 0;
    s.run(10);
    s.tick({ a: ult });
    expect(e.stunT).toBe(0);
    expect(ultEvents(s)).toHaveLength(0);
  });

  it('downed or dead: refused (and not saved for later)', () => {
    const { s, h } = one('quarry');
    const e = s.pin(s.foe(10, 5));
    h.status = 'downed';
    h.prevStatus = 'downed';
    h.hp = 0;
    h.bleedOut = 20;
    s.tick({ a: ult });
    expect(h.uCd).toBe(0);
    h.status = 'standing';
    h.prevStatus = 'standing';
    h.hp = 100;
    s.tick();
    expect(e.stunT).toBe(0);
    expect(h.uCd).toBe(0);
  });

  it('the cooldown ticks in plain sim time in any status, and Mist does not speed it up', () => {
    const t = quietTuning();
    t.heroes.surge.aura.cooldownRateMul = 2;
    const s = new Sim(
      [
        ['a', 'quarry'],
        ['b', 'surge'],
      ],
      t,
    );
    const a = l3(s, 'a');
    s.tick({ a: ult });
    s.run(1);
    expect(a.auras & AURA_BITS.mist).toBeTruthy();
    expect(a.uCd).toBeCloseTo(U.cooldownSec - 1, 4);
    a.status = 'dead';
    a.prevStatus = 'dead';
    a.hp = 0;
    s.run(2);
    expect(a.uCd).toBeCloseTo(U.cooldownSec - 3, 4);
  });

  it('ready the moment a hero reaches level 3: by the debug level-up and by catch-up', () => {
    const s = new Sim([['a', 'quarry']]);
    const e = s.pin(s.foe(10, 5));
    s.w.debugLevel('a');
    s.run(1.1);
    s.w.debugLevel('a');
    expect(s.hero('a').level).toBe(3);
    s.tick({ a: ult });
    expect(e.stunT).toBeGreaterThan(0);

    const c = new Sim([
      ['a', 'ember'],
      ['b', 'quarry'],
    ]);
    c.hero('a').level = 3;
    c.tick();
    expect(c.hero('b').level).toBe(3);
    c.tick({ b: ult });
    expect(c.hero('b').uCd).toBeCloseTo(U.cooldownSec, 6);
  });

  it('a new run resets the cooldown, ends active ultimates and clears the placed ones', () => {
    const { s, h } = one('ember');
    s.tick({ a: { cast: 'u', aimX: 10, aimZ: 5 } });
    expect(s.w.ults.count).toBe(1);
    s.w.start(s.now);
    expect(h.uCd).toBe(0);
    expect(h.ultT).toBe(0);
    expect(s.w.ults.count).toBe(0);
  });

  it('a debug hero switch ends an active ultimate but keeps the cooldown', () => {
    const { s, h } = one('gale');
    s.tick({ a: ult });
    expect(h.ultT).toBeGreaterThan(0);
    expect(s.w.switchHero('a', 'ember')).toBe(true);
    expect(h.ultT).toBe(0);
    expect(h.uCd).toBeGreaterThan(80);
  });
});

describe('Meteor (Ember)', () => {
  it('a mark at the aim (clamped to the cast range), then 140 in r 5 after 1.5 s; nothing outside', () => {
    const { s } = one('ember');
    const near = s.pin(s.foe(10, 8));
    const edge = s.pin(s.foe(10 + U.meteor.radius - 0.1, 5));
    const far = s.pin(s.foe(10, 12));
    s.tick({ a: { cast: 'u', aimX: 10, aimZ: 5 } });
    expect(s.w.ults.count).toBe(1);
    const m = s.w.ults.items[0]!;
    expect(m.kind).toBe('meteor');
    expect(m.x).toBeCloseTo(10, 6);
    expect(m.z).toBeCloseTo(5, 6);
    s.run(U.meteor.delaySec - 0.1);
    expect(near.hp).toBe(near.maxHp);
    s.run(0.2);
    expect(lost(near)).toBeCloseTo(U.meteor.damage, 6);
    expect(lost(edge)).toBeCloseTo(U.meteor.damage, 6);
    expect(far.hp).toBe(far.maxHp);
    expect(near.lastHitBy).toBe('a');
    expect(s.w.ults.count).toBe(0);
  });

  it('the aim is clamped to the cast range', () => {
    const { s } = one('ember');
    s.tick({ a: { cast: 'u', aimX: 10, aimZ: 40 } });
    const m = s.w.ults.items[0]!;
    expect(Math.hypot(m.x - 10, m.z)).toBeCloseTo(TUNING.zones.castRange, 4);
  });

  it('knocks enemies outward; the boss takes the damage but is not moved', () => {
    const { s } = one('ember');
    const e = s.foe(11, 5);
    const boss = s.foe(8, 5, 10_000, 'boss');
    s.tick({ a: { cast: 'u', aimX: 10, aimZ: 5 } });
    s.run(U.meteor.delaySec + 0.5);
    expect(e.x).toBeGreaterThan(11.5);
    expect(lost(boss)).toBeCloseTo(U.meteor.damage, 6);
    expect(boss.x).toBeCloseTo(8, 1);
  });
});

describe('Rampage (Brand)', () => {
  it('6 s of double attack speed', () => {
    const { s } = one('brand');
    const e = s.pin(s.foe(10, 1.5));
    const swing = TUNING.heroes.brand.melee.damage;
    s.tick({ a: { ...ult, attack: true, aimX: 10, aimZ: 1.5 } });
    s.hold(Math.round(4 / DT) - 1, { a: { attack: true, aimX: 10, aimZ: 1.5 } });
    // 4 s at 0.35 s per swing: 12 swings (vs 6 at 0.7 s).
    const swings = lost(e) / (swing * TUNING.levels.statMul[2]!);
    expect(swings).toBeGreaterThanOrEqual(11);
    expect(swings).toBeLessThanOrEqual(13);
    s.run(3);
    const before = lost(e);
    s.hold(Math.round(4 / DT), { a: { attack: true, aimX: 10, aimZ: 1.5 } });
    const after = (lost(e) - before) / (swing * TUNING.levels.statMul[2]!);
    expect(after).toBeGreaterThanOrEqual(5);
    expect(after).toBeLessThanOrEqual(7);
  });

  it('each swing heals Brand a share of the damage it dealt (every enemy hit counts)', () => {
    const { s, h } = one('brand');
    s.pin(s.foe(10, 1.5));
    s.pin(s.foe(10.5, 1.5));
    s.tick({ a: ult });
    h.hp = 100;
    s.tick({ a: { attack: true, aimX: 10, aimZ: 1.5 } });
    const swing = TUNING.heroes.brand.melee.damage * TUNING.levels.statMul[2]!;
    expect(h.hp).toBeCloseTo(100 + 2 * swing * U.rampage.healFrac, 4);
  });

  it('ends after 6 s', () => {
    const { s, h } = one('brand');
    s.tick({ a: ult });
    expect(h.ultT).toBeCloseTo(U.rampage.durationSec - DT, 6);
    s.run(U.rampage.durationSec);
    expect(h.ultT).toBe(0);
  });
});

describe('Fortress (Bastion)', () => {
  function fortress(bulwark: boolean) {
    const t = quietTuning();
    t.enemies.rusher.damage = 10;
    if (bulwark) t.heroes.bastion.aura.damageTakenMul = TUNING.heroes.bastion.aura.damageTakenMul;
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'ember'],
        ['c', 'ember'],
      ],
      t,
    );
    l3(s, 'a');
    // b inside the dome (and Bulwark), c far outside both.
    s.hero('c').z = 14;
    s.pin(s.foe(11, 3));
    s.pin(s.foe(11, 14));
    s.tick({ a: ult });
    const b0 = s.hero('b').hp;
    const c0 = s.hero('c').hp;
    s.run(4);
    return { inside: b0 - s.hero('b').hp, outside: c0 - s.hero('c').hp, s };
  }

  it('a dome fixed at his spot: heroes inside take enemy hits × 0.3 for 5 s', () => {
    const { inside, outside, s } = fortress(false);
    expect(outside).toBeGreaterThan(0);
    expect(inside / outside).toBeCloseTo(U.fortress.damageTakenMul, 6);
    const d = s.w.ults.items[0]!;
    expect(d.kind).toBe('fortress');
    expect(d.x).toBeCloseTo(10, 6);
    expect(d.z).toBeCloseTo(0, 6);
    s.run(1.1);
    expect(s.w.ults.count).toBe(0);
  });

  it('multiplies with Bulwark', () => {
    const { inside, outside } = fortress(true);
    const bulwark = TUNING.heroes.bastion.aura.damageTakenMul;
    expect(inside / outside).toBeCloseTo(U.fortress.damageTakenMul * scaleBulwark(bulwark), 6);
  });
});

/** Bulwark's factor at level 3 (its bonus part scales, NOTES.md 2026-11-16). */
function scaleBulwark(m: number): number {
  return 1 - (1 - m) * TUNING.levels.statMul[2]!;
}

describe('Earthquake (Quarry)', () => {
  it('stuns every risen enemy inside the ring for 2.5 s; not outside it, not telegraphs; the boss is immune', () => {
    const { s } = one('quarry');
    const a = s.pin(s.foe(10, 5));
    const b = s.pin(s.foe(-12, 12));
    const out = s.pin(s.foe(TUNING.ring.radius + 3, 0));
    const tel = s.pin(s.foe(5, 5));
    tel.state = 'telegraph';
    tel.targetable = false;
    tel.timer = 10;
    const boss = s.pin(s.foe(14, 6, 10_000, 'boss'));
    s.tick({ a: ult });
    // The enemy step in the same tick already counts one tick off.
    expect(a.stunT).toBeCloseTo(U.earthquake.stunSec - DT, 6);
    expect(b.stunT).toBeCloseTo(U.earthquake.stunSec - DT, 6);
    expect(out.stunT).toBe(0);
    expect(tel.stunT).toBe(0);
    s.tick();
    expect(boss.stunT).toBe(0);
    expect(a.hp).toBe(a.maxHp);
  });
});

describe('High tide (Tide)', () => {
  function setup(t = quietTuning()) {
    const s = new Sim(
      [
        ['t', 'tide'],
        ['a', 'ember'],
        ['b', 'ember'],
        ['c', 'ember'],
      ],
      t,
    );
    const tide = l3(s, 't');
    const down = (h: SimHero) => {
      h.status = 'downed';
      h.prevStatus = 'downed';
      h.hp = 0;
      h.bleedOut = 20;
    };
    const a = s.hero('a'); // (10, 3): downed, in range
    const b = s.hero('b'); // (10, 6): dead, in range
    const c = s.hero('c'); // (10, 9): downed, out of range (r 8)
    down(a);
    down(c);
    b.status = 'dead';
    b.prevStatus = 'dead';
    b.hp = 0;
    return { s, tide, a, b, c };
  }

  it('stands up downed allies in range at 50% HP; the dead stay dead; out of range stays down', () => {
    const { s, tide, a, b, c } = setup();
    s.tick({ t: ult });
    expect(a.status).toBe('standing');
    expect(a.hp).toBeCloseTo(a.maxHp * TUNING.revive.downedReviveHpFrac, 4);
    expect(b.status).toBe('dead');
    expect(c.status).toBe('downed');
    expect(tide.stats.revives).toBe(1);
  });

  it('heals standing heroes in range (Tide too) by 40% of max HP', () => {
    const { s, tide, c } = setup();
    c.status = 'standing';
    c.prevStatus = 'standing';
    c.z = 4;
    c.hp = 50;
    tide.hp = 100;
    s.tick({ t: ult });
    expect(c.hp).toBeCloseTo(50 + c.maxHp * U.highTide.healFrac, 4);
    expect(tide.hp).toBeCloseTo(100 + tide.maxHp * U.highTide.healFrac, 4);
  });

  it('a stand-up gives revive XP, like holding F', () => {
    const t = quietTuning();
    t.xp = structuredClone(TUNING.xp);
    t.xp.perHealHp = 0;
    const { s, tide } = setup(t);
    tide.xp = 0;
    s.tick({ t: ult });
    expect(tide.xp).toBe(TUNING.xp.revive);
  });
});

describe('Maelstrom (Surge)', () => {
  it('pulls enemies within r 7 to about 1.5 m, 25 damage, root 2.5 s; out of range untouched', () => {
    const { s } = one('surge');
    const e = s.foe(10, 6);
    const far = s.foe(10, 8);
    s.tick({ a: ult });
    expect(lost(e)).toBeCloseTo(U.maelstrom.damage, 6);
    expect(e.rootT).toBeCloseTo(U.maelstrom.rootSec - DT, 6);
    s.run(1.5);
    expect(Math.hypot(e.x - 10, e.z)).toBeLessThan(2.2);
    expect(far.hp).toBe(far.maxHp);
    expect(far.z).toBeCloseTo(8, 6);
  });

  it('the boss takes the damage only: not pulled, not rooted', () => {
    const { s } = one('surge');
    const boss = s.foe(15, 0, 10_000, 'boss');
    s.tick({ a: ult });
    s.tick();
    expect(lost(boss)).toBeCloseTo(U.maelstrom.damage, 6);
    expect(boss.rootT).toBe(0);
    expect(boss.x).toBeCloseTo(15, 1);
  });
});

describe('Hurricane (Gale)', () => {
  it('4 s of 35 dps to enemies within r 3.5, following Gale; nothing outside', () => {
    const { s, h } = one('gale');
    const e = s.pin(s.foe(12, 0));
    const far = s.pin(s.foe(10, 6));
    s.tick({ a: ult });
    s.run(U.hurricane.durationSec + 1);
    expect(lost(e)).toBeCloseTo(U.hurricane.dps * U.hurricane.durationSec, 0);
    expect(far.hp).toBe(far.maxHp);
    expect(h.ultT).toBe(0);
  });

  it('no basic attack while it spins', () => {
    const { s, h } = one('gale');
    const e = s.pin(s.foe(10, 1.5));
    s.tick({ a: ult });
    s.hold(10, { a: { attack: true, aimX: 10, aimZ: 1.5 } });
    expect(h.act).toBe('u');
    expect(lost(e)).toBeCloseTo(U.hurricane.dps * 11 * DT, 4);
  });
});

describe('Jet stream (Zephyr)', () => {
  it('resets Q and E of standing heroes in r 8 (Zephyr too); never ultimates; not out of range or downed', () => {
    const s = new Sim([
      ['z', 'zephyr'],
      ['a', 'ember'],
      ['b', 'ember'],
      ['c', 'quarry'],
    ]);
    const z = l3(s, 'z');
    const a = s.hero('a');
    const b = s.hero('b');
    const c = s.hero('c');
    for (const h of [z, a, b, c]) {
      h.qCd = 4;
      h.eCd = 7;
    }
    c.level = 3;
    c.uCd = 50;
    c.z = 4;
    b.z = 9;
    a.status = 'downed';
    a.prevStatus = 'downed';
    a.hp = 0;
    a.bleedOut = 20;
    s.tick({ z: ult });
    expect(z.qCd).toBe(0);
    expect(z.eCd).toBe(0);
    expect(c.qCd).toBe(0);
    expect(c.eCd).toBe(0);
    expect(c.uCd).toBeCloseTo(50 - DT, 6);
    expect(z.uCd).toBeCloseTo(U.cooldownSec, 6);
    expect(b.qCd).toBeGreaterThan(3);
    expect(a.qCd).toBeGreaterThan(3);
  });
});
