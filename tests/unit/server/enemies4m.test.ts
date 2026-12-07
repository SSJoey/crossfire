import { describe, expect, it } from 'vitest';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { lobDamage } from '@crossfire/shared/rules/enemies4m';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import type { World } from '../../../server/src/sim/world';
import { DT, Sim, quietTuning } from './sim1d';

/** Stage M1 (NOTES.md 2026-12-03, "The Mortar Mage"): the artillery enemy in the World. */
const M = TUNING.enemies.mortarMage;
const L = M.lob;

/** Ember a at (10, 0) (the Sim's own spot), Bastion b far off at (-40, 0). */
function setup(t: Tuning = quietTuning()): Sim {
  const s = new Sim(
    [
      ['a', 'ember'],
      ['b', 'bastion'],
    ],
    t,
  );
  Object.assign(s.hero('a'), { x: 10, z: 0 });
  Object.assign(s.hero('b'), { x: -40, z: 0 });
  return s;
}

/** A Mortar Mage at (x, 0) that can walk (the Sim's foes are motionless). */
function mortar(s: Sim, x: number, z = 0, hp = 10_000): SimEnemy {
  const e = s.foe(x, z, hp, 'mortarMage');
  e.speed = M.speed;
  return e;
}

const lobs = (s: Sim) => s.w.lobs;

/** Three motionless far-off rusher bodies: with 4 alive the last-enemies walk-in does not apply. */
function crowd(s: Sim): void {
  for (let i = 0; i < 3; i++) s.foe(60, 20 + i);
}

describe('standoff', () => {
  it('walks in to 16 m from the nearest standing hero and holds', () => {
    const s = setup();
    crowd(s);
    const e = mortar(s, 50);
    s.run(30);
    expect(e.x - 10).toBeGreaterThan(15.5);
    expect(e.x - 10).toBeLessThan(16.5);
  });

  it('backs off inside 12 m, and holds between 12 and 16', () => {
    const s = setup();
    crowd(s);
    const e = mortar(s, 20);
    s.run(6);
    expect(e.x).toBeGreaterThan(21);
    const s2 = setup();
    crowd(s2);
    const f = mortar(s2, 24);
    s2.run(6);
    expect(f.x).toBeCloseTo(24, 1);
  });

  it('the cast and 1.5 s after are at 25% speed', () => {
    const s = setup();
    crowd(s);
    const e = mortar(s, 10 + 17.9);
    s.tick();
    expect(e.state).toBe('casting');
    const x0 = e.x;
    s.run(0.5 + L.slowAfterSec - 0.1);
    expect(x0 - e.x).toBeGreaterThan(1.5 * 0.25 * 1.6 * 0.8);
    expect(x0 - e.x).toBeLessThan(2.0 * 0.25 * 1.6 * 1.2);
    // Then at full speed again: 1.6 m a second until it is 16 m out.
    const x1 = e.x;
    s.run(0.5);
    expect(x1 - e.x).toBeLessThan(1.6 * 0.5 + 1e-6);
    expect(x1 - e.x).toBeGreaterThan(0.1);
  });
});

describe('the cast and the mark', () => {
  it('locks the spot when the cast starts and places a mark when it ends', () => {
    const s = setup();
    const a = s.hero('a');
    const e = mortar(s, 25);
    s.tick();
    expect(e.state).toBe('casting');
    expect(e.swingCd).toBeCloseTo(M.swingIntervalSec, 1);
    a.x = 14;
    s.run(M.swingWindupSec);
    expect(lobs(s).count).toBe(1);
    const m = lobs(s).items[0]!;
    expect(m.kind).toBe('lob');
    expect(m.x).toBe(10);
    expect(m.z).toBe(0);
    expect(m.remaining).toBeGreaterThan(L.delaySec - 0.2);
    expect(m.remaining).toBeLessThanOrEqual(L.delaySec);
  });

  it('a hero who stepped out of the disc is not hit; one who stayed takes the level-stepped hit', () => {
    const s = setup();
    const a = s.hero('a');
    const b = s.hero('b');
    const e = mortar(s, 25);
    Object.assign(b, { x: 10, z: 1 });
    e.level = 4;
    s.tick();
    b.x = 14;
    s.run(M.swingWindupSec + L.delaySec + 0.2);
    expect(b.hp).toBe(b.maxHp);
    expect(a.hp).toBeCloseTo(a.maxHp - lobDamage(4), 3);
    expect(lobDamage(4)).toBeCloseTo(22 * 1.15);
    expect(lobs(s).count).toBe(0);
  });

  it('every standing hero within 2.5 m is hit (through hitHero: Bastion keeps his reductions)', () => {
    const s = setup();
    const a = s.hero('a');
    const b = s.hero('b');
    Object.assign(b, { x: 11.5, z: 0 });
    mortar(s, 25);
    s.run(M.swingWindupSec + L.delaySec + 0.2);
    expect(a.hp).toBeCloseTo(a.maxHp - lobDamage(1), 3);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(b.hp).toBeGreaterThanOrEqual(b.maxHp - lobDamage(1));
  });

  it('downed heroes are never targeted and never hit', () => {
    const s = setup();
    const a = s.hero('a');
    const b = s.hero('b');
    Object.assign(b, { x: 11, z: 0, status: 'downed', prevStatus: 'downed', hp: 0, bleedOut: 99 });
    // a is the only standing hero: the spot is a's, and b is inside it but untouched.
    mortar(s, 25);
    s.run(M.swingWindupSec + L.delaySec + 0.2);
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(b.hp).toBe(0);
    expect(b.status).toBe('downed');
  });

  it('with only downed heroes in reach there is no cast', () => {
    const s = setup();
    Object.assign(s.hero('a'), { status: 'downed', prevStatus: 'downed', hp: 0, bleedOut: 99 });
    const e = mortar(s, 25);
    s.run(1);
    expect(e.state).not.toBe('casting');
    expect(lobs(s).count).toBe(0);
  });

  it('a standing hero reviving a downed one can be hit', () => {
    const s = setup();
    const a = s.hero('a');
    const b = s.hero('b');
    Object.assign(b, { x: 11, z: 0, status: 'downed', prevStatus: 'downed', hp: 0, bleedOut: 99 });
    mortar(s, 25);
    s.run(M.swingWindupSec + L.delaySec + 0.2);
    expect(a.hp).toBeLessThan(a.maxHp);
  });

  it('it never hurts enemies', () => {
    const s = setup();
    const r = s.foe(10, 0.5, 500);
    mortar(s, 25);
    s.run(M.swingWindupSec + L.delaySec + 0.2);
    expect(r.hp).toBe(500);
  });

  it('beyond its 18 m reach it does not cast', () => {
    const s = setup();
    const e = mortar(s, 10 + 19);
    s.tick();
    expect(e.state).toBe('moving');
  });

  it('casts again after 5 s', () => {
    const s = setup();
    const e = mortar(s, 10 + 16);
    s.run(M.swingIntervalSec - 0.1);
    expect(e.state).toBe('moving');
    s.run(0.3);
    expect(e.state).toBe('casting');
  });
});

describe('it arcs over everything', () => {
  it('a mark behind a solid obstacle still lands', () => {
    const s = setup();
    const o = TUNING.arena.obstacles[0]!;
    const a = s.hero('a');
    // a stands just beyond the obstacle as seen from the caster, who stands on the far side.
    const d = Math.hypot(o.x, o.z) || 1;
    const ux = o.x / d;
    const uz = o.z / d;
    Object.assign(a, { x: o.x + ux * (o.r + 1.5), z: o.z + uz * (o.r + 1.5) });
    const e = mortar(s, o.x - ux * 8, o.z - uz * 8);
    e.lobSlowT = 0;
    s.run(M.swingWindupSec + L.delaySec + 0.2);
    expect(a.hp).toBeLessThan(a.maxHp);
  });

  it('a Fortress dome does not stop it (it is a mark, not a bolt) but its damage factor applies', () => {
    const s = setup();
    const a = s.hero('a');
    s.w.ults.spawn('fortress', 10, 0, 30, 'a');
    mortar(s, 25);
    s.run(M.swingWindupSec + L.delaySec + 0.2);
    expect(a.hp).toBeCloseTo(a.maxHp - lobDamage(1) * TUNING.ultimates.fortress.damageTakenMul, 3);
  });
});

describe('disruption', () => {
  it.each([
    ['stun', 'stunT'],
    ['blind', 'blindT'],
    ['freeze', 'freezeT'],
  ] as const)('a %s during the cast cancels it, and the cooldown still runs', (_n, field) => {
    const s = setup();
    const e = mortar(s, 25);
    s.tick();
    expect(e.state).toBe('casting');
    e[field] = 1;
    s.run(M.swingWindupSec + 0.3);
    expect(lobs(s).count).toBe(0);
    expect(e.state).not.toBe('casting');
    expect(e.swingCd).toBeGreaterThan(M.swingIntervalSec - 1.5);
  });

  it('a root does not cancel it', () => {
    const s = setup();
    const e = mortar(s, 25);
    s.tick();
    e.rootT = 5;
    s.run(M.swingWindupSec + 0.1);
    expect(lobs(s).count).toBe(1);
  });

  it('a mark already placed lands after its caster dies', () => {
    const s = setup();
    const a = s.hero('a');
    const e = mortar(s, 25, 0, 50);
    s.run(M.swingWindupSec + 0.1);
    expect(lobs(s).count).toBe(1);
    (
      s.w as unknown as { damageEnemy(e: SimEnemy, a: number, by: string, o: boolean, p: string): void }
    ).damageEnemy(e, 1000, 'a', false, '');
    s.run(L.delaySec);
    expect(a.hp).toBeLessThan(a.maxHp);
  });
});

describe('no stacked marks, and the pool', () => {
  it('a second caster never places within 2.5 m of a live mark', () => {
    const s = setup();
    const b = s.hero('b');
    Object.assign(b, { x: 10, z: 9 });
    mortar(s, 25, 0);
    s.run(M.swingWindupSec + 0.05);
    expect(lobs(s).count).toBe(1);
    mortar(s, 25, 1);
    s.run(M.swingWindupSec + 0.05);
    const w: World = s.w;
    expect(lobs(s).count).toBe(2);
    const [m1, m2] = [lobs(s).items[0]!, lobs(s).items[1]!];
    expect(Math.hypot(m1.x - m2.x, m1.z - m2.z)).toBeGreaterThanOrEqual(L.markGap);
    expect(w.lobs.count).toBe(2);
  });

  it('a full pool refuses the cast without starting the cooldown', () => {
    const s = setup();
    for (let i = 0; i < L.poolCap; i++) lobs(s).spawn('lob', 500, 500, 99, 'x');
    const e = mortar(s, 25);
    s.run(1);
    expect(e.state).not.toBe('casting');
    expect(e.swingCd).toBeLessThanOrEqual(1e-9);
    expect(lobs(s).count).toBe(L.poolCap);
  });
});

describe('the last enemies', () => {
  it('with 3 or fewer alive it walks in to 8 m and keeps lobbing', () => {
    const s = setup();
    const e = mortar(s, 30);
    s.run(40);
    expect(e.x - 10).toBeGreaterThan(7.5);
    expect(e.x - 10).toBeLessThan(8.6);
  });

  it('with 4 alive it holds at 16 m', () => {
    const s = setup();
    const e = mortar(s, 30);
    s.foe(60, 20);
    s.foe(60, 21);
    s.foe(60, 22);
    s.run(40);
    expect(e.x - 10).toBeGreaterThan(15.5);
  });
});

describe('Citadel mode', () => {
  it('its lob never targets the citadel: no hero in reach, no cast', () => {
    const t = quietTuning();
    const s = setup(t);
    s.w.start(0, 'waves', true);
    const a = s.hero('a');
    Object.assign(a, { x: -60, z: 0 });
    const e = mortar(s, 25);
    s.run(2);
    expect(e.state).not.toBe('casting');
    expect(lobs(s).count).toBe(0);
  });
});

describe('the pool clears with a new run', () => {
  it('start() empties the lob marks', () => {
    const s = setup();
    lobs(s).spawn('lob', 1, 1, 9, 'x');
    s.w.start(0);
    expect(lobs(s).count).toBe(0);
    expect(DT).toBeGreaterThan(0);
  });
});
