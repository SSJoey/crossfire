/**
 * Stage 2h.1: damage numbers on the server (JCCJ, NOTES.md 2026-11-18, "Stage 2h planning").
 * Each player gets only their own: what they deal (over each enemy hit), what they take, and what
 * they heal (over the healed hero, to the healer only). Single hits go out at once; per-tick
 * amounts are summed per viewer per target over 0.4 s. The full hit after multipliers shows
 * (overkill too); heals show only what was restored; shield absorbs, revives and level-ups don't.
 */
import { describe, expect, it } from 'vitest';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { InputMessage } from '@crossfire/shared/types';
import { NumberLedger } from '../../../server/src/sim/numbers';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { DT, Sim, quietTuning } from './sim1d';

const H = TUNING.heroes;
const Z = TUNING.zones;
/** Ticks in one 0.4 s window. */
const WIN = Math.round(TUNING.numbers.windowSec / DT);

type Kind = 'dealt' | 'taken' | 'healed';
interface Entry {
  viewer: string;
  kind: Kind;
  target: number | string;
  amount: number;
}

/** Ticks `n` times and returns every number flushed, in order. */
function collect(s: Sim, n: number, patches: Record<string, Partial<InputMessage>> = {}): Entry[] {
  const all: Entry[] = [];
  for (let i = 0; i < n; i++) {
    s.tick(patches);
    all.push(...drain(s));
  }
  return all;
}

/** The numbers flushed by the last tick. */
function drain(s: Sim): Entry[] {
  const all: Entry[] = [];
  for (const [viewer, o] of s.w.numbers.out) {
    for (let k = 0; k < o.d.length; k += 2)
      all.push({ viewer, kind: 'dealt', target: o.d[k]!, amount: o.d[k + 1]! });
    if (o.t > 0) all.push({ viewer, kind: 'taken', target: viewer, amount: o.t });
    for (let k = 0; k < o.h.length; k += 2)
      all.push({ viewer, kind: 'healed', target: o.h[k]!, amount: o.h[k + 1] as number });
  }
  return all;
}

const lost = (e: SimEnemy) => e.maxHp - e.hp;
const of = (all: Entry[], viewer: string, kind?: Kind) =>
  all.filter((x) => x.viewer === viewer && (kind === undefined || x.kind === kind));

describe('NumberLedger', () => {
  it('an instant amount goes out on the next flush, rounded', () => {
    const l = new NumberLedger(TUNING);
    l.dealt('a', 7, 23.6, true);
    l.flush(0);
    expect(l.out.get('a')!.d).toEqual([7, 24]);
    l.flush(0.05);
    expect(l.out.size).toBe(0);
  });

  it('summed amounts wait for the window; under 0.5 they carry into the next one', () => {
    const l = new NumberLedger(TUNING);
    let t = 0;
    const seen: number[] = [];
    for (let i = 0; i < 3 * WIN; i++) {
      t += DT;
      l.taken('a', 0.05, false); // 1 per second: 0.4 per window
      l.flush(t);
      const o = l.out.get('a');
      if (o) seen.push(o.t);
    }
    // 0.4 at the first window is too small, so it carries: 0.8 shows as 1 at the second.
    expect(seen).toEqual([1]);
  });

  it("an instant amount under 0.5 joins that target's window", () => {
    const l = new NumberLedger(TUNING);
    l.dealt('a', 3, 0.3, true);
    l.dealt('a', 3, 0.3, true);
    const seen: { tick: number; d: number[] }[] = [];
    for (let i = 0; i <= WIN + 1; i++) {
      l.flush(i * DT);
      const o = l.out.get('a');
      if (o) seen.push({ tick: i, d: [...o.d] });
    }
    // Nothing at once; 0.6 together when the window started at tick 0 ends.
    expect(seen).toEqual([{ tick: WIN, d: [3, 1] }]);
  });

  it('heals keep the healed hero; junk amounts are ignored; clear drops everything', () => {
    const l = new NumberLedger(TUNING);
    l.healed('t', 'a', 15, true);
    l.healed('t', 'a', Number.NaN, true);
    l.dealt('t', 1, -4, true);
    l.flush(0);
    expect(l.out.get('t')!.h).toEqual(['a', 15]);
    expect(l.out.get('t')!.d).toEqual([]);
    l.taken('t', 0.3, false);
    l.clear();
    for (let i = 1; i <= 3 * WIN; i++) l.flush(i * DT);
    expect(l.out.size).toBe(0);
  });
});

describe('dealt: over each enemy hit, to the hero who hit it', () => {
  it('a basic attack bolt: one number at once, the full hit, to its owner only', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'bastion'],
    ]);
    const e = s.pin(s.foe(10, 5));
    const all = collect(s, Math.round(1 / DT), { a: { attack: true, aimX: 10, aimZ: 5 } });
    const mine = of(all, 'a', 'dealt').filter((x) => x.target === e.uid);
    expect(mine.length).toBeGreaterThan(0);
    // Every hit shows whole; together they match the HP the enemy lost.
    expect(mine.reduce((n, x) => n + x.amount, 0)).toBeCloseTo(lost(e), -1);
    expect(of(all, 'b')).toEqual([]);
  });

  it('an area hit on 3 enemies: 3 numbers in the cast tick, one over each', () => {
    const s = new Sim([['b', 'brand']]);
    const foes = [s.pin(s.foe(10, 5)), s.pin(s.foe(10.5, 5)), s.pin(s.foe(9.5, 5))];
    const all = collect(s, 1, { b: { cast: 'q', aimX: 10, aimZ: 5 } });
    const d = of(all, 'b', 'dealt');
    expect(d.map((x) => x.target).sort()).toEqual(foes.map((e) => e.uid).sort());
    for (const x of d) expect(x.amount).toBe(Z.flashpoint.impactDamage);
  });

  it('an overkill shows the full hit', () => {
    const s = new Sim([['b', 'brand']]);
    const e = s.pin(s.foe(10, 5, 5));
    const all = collect(s, 1, { b: { cast: 'q', aimX: 10, aimZ: 5 } });
    expect(e.hp).toBe(0);
    expect(of(all, 'b', 'dealt')).toEqual([
      { viewer: 'b', kind: 'dealt', target: e.uid, amount: Z.flashpoint.impactDamage },
    ]);
  });

  it("Rockfall's multiplier is in the number", () => {
    const s = new Sim([['b', 'brand']]);
    const e = s.pin(s.foe(10, 5));
    e.vulnT = 10;
    e.vulnMul = 1.5;
    const all = collect(s, 1, { b: { cast: 'q', aimX: 10, aimZ: 5 } });
    expect(of(all, 'b', 'dealt')[0]!.amount).toBe(Math.round(Z.flashpoint.impactDamage * 1.5));
  });

  it('a burn is summed: 3 numbers in 1.2 s, not 24', () => {
    const s = new Sim([['a', 'ember']]);
    const e = s.pin(s.foe(30, 0));
    e.burnT = 10;
    e.burnDps = 6;
    e.burnBy = 'a';
    const all = collect(s, 3 * WIN);
    const d = of(all, 'a', 'dealt');
    expect(d.length).toBe(3);
    for (const x of d) expect(x).toEqual({ viewer: 'a', kind: 'dealt', target: e.uid, amount: 2 });
  });

  it('nothing for an enemy that is already dead', () => {
    const s = new Sim([['b', 'brand']]);
    const e = s.pin(s.foe(10, 5));
    e.hp = 0;
    const all = collect(s, 1, { b: { cast: 'q', aimX: 10, aimZ: 5 } });
    expect(of(all, 'b', 'dealt').filter((x) => x.target === e.uid)).toEqual([]);
  });
});

describe('combos: both partners see the damage', () => {
  it('magma (Bastion + Ember): both get numbers over the enemy once the zones have faded', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'ember'],
    ]);
    for (const h of s.w.heroes.values()) {
      h.x = 10;
      h.z = 0;
    }
    const e = s.pin(s.foe(10, 8));
    const q = { cast: 'q' as const, aimX: 10, aimZ: 8 };
    s.tick({ a: q });
    s.tick({ b: q });
    expect(s.w.combos.count).toBe(1);
    s.run(TUNING.combos.fusedFadeSec + 0.5);
    const all = collect(s, 3 * WIN);
    for (const v of ['a', 'b']) {
      const d = of(all, v, 'dealt').filter((x) => x.target === e.uid);
      expect(d.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('taken: to the hero hit, after multipliers and the shield', () => {
  it('an enemy bolt: the HP lost, at once', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    s.w.enemyBolts.spawn(10, 2, 0, -1, 9, 12, 40, 0.4);
    const all = collect(s, 6);
    expect(of(all, 'a', 'taken')).toEqual([
      { viewer: 'a', kind: 'taken', target: 'a', amount: Math.round(a.maxHp - a.hp) },
    ]);
  });

  it('Tidal guard: a hit fully absorbed shows nothing; the rest of a bigger one shows', () => {
    const s = new Sim([['s', 'surge']]);
    s.tick({ s: { cast: 'e' } });
    const bolt = (dmg: number) => s.w.enemyBolts.spawn(10, 2, 0, -1, 9, 12, dmg, 0.4);
    bolt(50);
    expect(of(collect(s, 6), 's', 'taken')).toEqual([]);
    bolt(100);
    expect(of(collect(s, 6), 's', 'taken')).toEqual([
      { viewer: 's', kind: 'taken', target: 's', amount: 100 - (H.surge.utility.shield - 50) },
    ]);
  });

  it('ring drain is summed: one number per window', () => {
    const t: Tuning = quietTuning();
    t.ring.drainPerSec = 26;
    const s = new Sim([['a', 'bastion']], t);
    const a = s.hero('a');
    a.x = 25;
    a.z = 0;
    const all = collect(s, 3 * WIN);
    const tk = of(all, 'a', 'taken');
    expect(tk.length).toBe(3);
    for (const x of tk) expect(x.amount).toBe(Math.round(26 * TUNING.numbers.windowSec));
  });
});

describe('healed: to the healer, over the healed hero', () => {
  it('ring regen heals me, summed', () => {
    const t: Tuning = quietTuning();
    t.ring.regenPerSec = 10;
    const s = new Sim([['a', 'bastion']], t);
    const a = s.hero('a');
    a.x = 5;
    a.z = 0;
    a.hp = 100;
    const h = of(collect(s, 2 * WIN), 'a', 'healed');
    expect(h).toEqual([
      { viewer: 'a', kind: 'healed', target: 'a', amount: 4 },
      { viewer: 'a', kind: 'healed', target: 'a', amount: 4 },
    ]);
  });

  it('Tide E on an ally: the Tide sees it over the ally; the ally sees nothing', () => {
    const s = new Sim([
      ['t', 'tide'],
      ['a', 'ember'],
    ]);
    const a = s.hero('a');
    a.hp = 100;
    const all = collect(s, 1, { t: { cast: 'e' } });
    expect(of(all, 't', 'healed')).toEqual([
      { viewer: 't', kind: 'healed', target: 'a', amount: Math.round(a.hp - 100) },
    ]);
    expect(of(all, 'a')).toEqual([]);
  });

  it('a heal at full HP shows nothing', () => {
    const s = new Sim([
      ['t', 'tide'],
      ['a', 'ember'],
    ]);
    expect(of(collect(s, 1, { t: { cast: 'e' } }), 't', 'healed')).toEqual([]);
  });

  it('Bloodfire heals Brand: a number over Brand, to Brand', () => {
    const s = new Sim([['b', 'brand']]);
    const b = s.hero('b');
    const e = s.pin(s.foe(10, 1.5));
    e.burnT = 10;
    e.burnDps = 0;
    b.hp = 200;
    const all = collect(s, 1, { b: { attack: true, aimX: 10, aimZ: 1.5 } });
    expect(of(all, 'b', 'healed')).toEqual([
      { viewer: 'b', kind: 'healed', target: 'b', amount: H.brand.passive.healPerHit },
    ]);
  });

  it('Steroids: what was restored, capped at max HP', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.hp = a.maxHp - 10;
    a.crate = 'steroids';
    expect(of(collect(s, 1, { a: { cast: 'r' } }), 'a', 'healed')).toEqual([
      { viewer: 'a', kind: 'healed', target: 'a', amount: 10 },
    ]);
  });
});

describe('not shown', () => {
  it('the HP gained on a level-up', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.hp = 100;
    expect(s.w.debugLevel('a')).toBe(true);
    s.tick();
    expect(a.hp).toBeGreaterThan(100);
    // debugLevel acted between ticks; nothing at all is flushed.
    expect(drain(s)).toEqual([]);
  });

  it('a revive', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'bastion'],
    ]);
    const a = s.hero('a');
    const b = s.hero('b');
    b.x = 10;
    b.z = 1;
    a.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    const all = collect(s, Math.round((TUNING.revive.downedReviveSec + 0.5) / DT), { b: { revive: true } });
    expect(a.status).toBe('standing');
    expect(all.filter((x) => x.kind === 'healed')).toEqual([]);
  });
});

describe('the run', () => {
  it('stop and start drop anything pending', () => {
    const s = new Sim([['a', 'ember']]);
    const e = s.pin(s.foe(30, 0));
    e.burnT = 10;
    e.burnDps = 6;
    e.burnBy = 'a';
    s.hold(WIN - 1);
    s.w.stop();
    s.w.start(s.now);
    e.burnT = 0;
    expect(collect(s, 2 * WIN)).toEqual([]);
  });

  it('a hero who left gets nothing more', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'bastion'],
    ]);
    const e = s.pin(s.foe(30, 0));
    e.burnT = 10;
    e.burnDps = 6;
    e.burnBy = 'a';
    s.hold(2);
    s.w.removeHero('a');
    expect(collect(s, 2 * WIN).filter((x) => x.viewer === 'a')).toEqual([]);
  });
});
