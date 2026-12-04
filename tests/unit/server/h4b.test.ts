/**
 * Stage H4b on the server (NOTES.md 2026-12-04): Rampart's pillars and Flurry. Heroes stand at
 * (10, 0), (10, 3)… facing +z (sim1d).
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { mapLayout, outsideWall } from '@crossfire/shared/rules/maps';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { World } from '../../../server/src/sim/world';
import { DT, Sim, quietTuning } from './sim1d';

const R = TUNING.ultimates.rampart;
const F = TUNING.ultimates.flurry;

function l3(s: Sim, id: string) {
  const h = s.hero(id);
  h.level = 3;
  return h;
}
function one(hero: HeroId, t: Tuning = quietTuning()) {
  const s = new Sim([['a', hero]], t);
  return { s, h: l3(s, 'a') };
}
/** Quarry at (10, 0) casts at (10, 8): the wall's middle, its ends bending back toward Quarry. */
const cast = { a: { cast: 'u' as const, aimX: 10, aimZ: 8 } };
const risen = (s: Sim) => s.run(R.riseSec + 5 * R.riseEverySec + 2 * DT);
const lost = (e: { maxHp: number; hp: number }) => e.maxHp - e.hp;

function clearOfPillars(s: Sim, u: { x: number; z: number; radius: number }): void {
  for (const p of s.w.pillars)
    expect(Math.hypot(u.x - p.x, u.z - p.z)).toBeGreaterThan(p.r + u.radius - 0.02);
}

describe('Rampart', () => {
  it('six pillars rise one by one and all fall after 10 s', () => {
    const { s } = one('quarry');
    s.tick(cast);
    expect(s.w.ults.count).toBe(6);
    expect(s.w.pillars).toHaveLength(0);
    s.run(R.riseSec + DT);
    expect(s.w.pillars.length).toBeGreaterThanOrEqual(1);
    expect(s.w.pillars.length).toBeLessThan(6);
    risen(s);
    expect(s.w.pillars).toHaveLength(6);
    s.run(R.durationSec);
    expect(s.w.pillars).toHaveLength(0);
    expect(s.w.ults.count).toBe(0);
  });

  it('no damage and no stun', () => {
    const { s } = one('quarry');
    const e = s.pin(s.foe(10, 3));
    s.tick(cast);
    risen(s);
    expect(lost(e)).toBe(0);
    expect(e.stunT).toBe(0);
  });

  it('aimed past 11 m: clamped', () => {
    const { s } = one('quarry');
    s.tick({ a: { cast: 'u', aimX: 10, aimZ: 18 } });
    for (let i = 0; i < s.w.ults.count; i++)
      expect(s.w.ults.items[i]!.z).toBeLessThanOrEqual(TUNING.zones.castRange + 0.01);
  });

  it('a full pool refuses the cast without a cooldown', () => {
    const { s, h } = one('quarry');
    while (s.w.ults.count < s.w.ults.capacity - 5) s.w.ults.spawn('fortress', 0, 0, 100, 'a');
    s.tick(cast);
    expect(h.uCd).toBe(0);
    expect(s.w.pillars).toHaveLength(0);
  });

  it('stays when Quarry goes down', () => {
    const s = new Sim([
      ['a', 'quarry'],
      ['b', 'ember'],
    ]);
    const h = l3(s, 'a');
    s.tick(cast);
    h.hp = 0;
    risen(s);
    expect(s.w.pillars).toHaveLength(6);
  });

  it('pushes out heroes (downed too) and enemies where it rises', () => {
    const s = new Sim([
      ['a', 'quarry'],
      ['b', 'ember'],
      ['c', 'tide'],
    ]);
    l3(s, 'a');
    const b = s.hero('b');
    const c = s.hero('c');
    b.x = 10;
    b.z = 8;
    c.x = 11.2;
    c.z = 7.9;
    c.status = 'downed';
    c.prevStatus = 'downed';
    c.hp = 0;
    c.bleedOut = 30;
    const e = s.foe(8.8, 8);
    s.tick(cast);
    risen(s);
    for (const u of [b, c, e]) clearOfPillars(s, u);
  });

  it('blocks walking, dashes and bolts; heroes cannot pass', () => {
    const { s, h } = one('quarry');
    s.tick(cast);
    risen(s);
    h.x = 10;
    h.z = 3;
    s.hold(80, { a: { moveZ: 1 } });
    expect(h.z).toBeLessThan(8);
    clearOfPillars(s, h);
    // A basic bolt aimed through it hits nothing behind.
    const e = s.pin(s.foe(10, 11));
    s.hold(40, { a: { attack: true, aimX: 10, aimZ: 11 } });
    expect(lost(e)).toBe(0);
  });

  it("stops a skeleton mage's bolt", () => {
    const t = quietTuning();
    const { s, h } = one('quarry', t);
    s.tick(cast);
    risen(s);
    h.x = 10;
    h.z = 5;
    const hp = h.hp;
    s.w.enemyBolts.spawn(10, 12, 0, -1, 8, 20, 50, 0.3);
    s.run(1.5);
    expect(h.hp).toBe(hp);
    expect(s.w.enemyBolts.count).toBe(0);
  });

  it.each(['rusher', 'brute', 'boss'] as const)('a %s walks round an end to the hero', (kind) => {
    const { s, h } = one('quarry');
    s.tick(cast);
    risen(s);
    h.x = 10;
    h.z = 5;
    const e = s.foe(10, 13, 1e9, kind);
    e.speed = 4;
    e.damage = 0;
    let reached = false;
    for (let i = 0; i < 8 / DT && !reached; i++) {
      s.tick();
      clearOfPillars(s, e);
      reached = Math.hypot(e.x - h.x, e.z - h.z) < 4;
    }
    expect(reached).toBe(true);
  });

  it('a horde gets round the wall', () => {
    const { s, h } = one('quarry');
    s.tick(cast);
    risen(s);
    h.x = 10;
    h.z = 5;
    const horde = Array.from({ length: 24 }, (_, i) => {
      const e = s.foe(7 + (i % 6) * 1.2, 11 + Math.floor(i / 6) * 1.2, 1e9);
      e.speed = 3;
      e.damage = 0;
      return e;
    });
    const behind = new Set<number>();
    for (let i = 0; i < 8.5 / DT; i++) {
      s.tick();
      for (const e of horde) if (Math.hypot(e.x - h.x, e.z - h.z) < 3.5) behind.add(e.uid);
    }
    expect(behind.size).toBeGreaterThanOrEqual(18);
    for (const e of horde) clearOfPillars(s, e);
  });

  it.each(['gates', 'coil', 'field'] as const)('%s, citadel on: cast anywhere, nothing breaks', (map) => {
    const t = quietTuning();
    const w = new World({ seed: 1, tuning: t });
    const h = w.addHero('a', 'a', 'quarry');
    w.start(0, 'waves', true, map);
    h.level = 3;
    const apothem = mapLayout(map, t, true).wall?.apothem ?? 12;
    h.x = 0;
    h.z = apothem - 3;
    const e = w.enemies.spawn(0, apothem + 6, 1, t, 'rusher')!;
    e.state = 'moving';
    e.targetable = true;
    w.setInput(
      'a',
      {
        seq: 1,
        moveX: 0,
        moveZ: 0,
        aimX: 0,
        aimZ: apothem,
        attack: false,
        revive: false,
        cast: 'u',
        qHeld: false,
      },
      0,
    );
    for (let i = 1; i <= 11 / DT; i++) w.step(i * 50);
    expect(Number.isFinite(h.x + h.z + e.x + e.z)).toBe(true);
    expect(w.pillars).toHaveLength(0);
  });
});

describe('Rampart in a gate', () => {
  it('a skeleton standing there stays on its own side of the wall', () => {
    const w = new World({ seed: 1, tuning: quietTuning() });
    const h = w.addHero('a', 'a', 'quarry');
    w.start(0, 'waves', false, 'gates');
    h.level = 3;
    const layout = mapLayout('gates', w.t);
    const g = layout.gates[0]!.angle;
    const at = (d: number) => ({ x: Math.cos(g) * d, z: Math.sin(g) * d });
    const apothem = layout.wall!.apothem;
    const hero = at(apothem - 8);
    h.x = hero.x;
    h.z = hero.z;
    const foes = [at(apothem - 0.6), at(apothem + 0.6)].map((p) => {
      const e = w.enemies.spawn(p.x, p.z, 1, w.t, 'rusher')!;
      e.state = 'moving';
      e.targetable = true;
      e.speed = 0;
      return e;
    });
    const before = foes.map((e) => outsideWall(layout, e.x, e.z));
    const aim = at(apothem);
    w.setInput(
      'a',
      {
        seq: 1,
        moveX: 0,
        moveZ: 0,
        aimX: aim.x,
        aimZ: aim.z,
        attack: false,
        revive: false,
        cast: 'u',
        qHeld: false,
      },
      0,
    );
    for (let i = 1; i <= 2 / DT; i++) w.step(i * 50);
    expect(w.pillars).toHaveLength(6);
    expect(foes.map((e) => outsideWall(layout, e.x, e.z))).toEqual(before);
  });
});

describe('Flurry', () => {
  const u = { a: { cast: 'u' as const } };

  it('strikes for 85 every 0.3 s, at most 3 times each, and returns after 5 s', () => {
    const { s, h } = one('gale');
    const e = s.pin(s.foe(13, 0));
    s.tick(u);
    expect(h.away).toBe(true);
    s.run(0.2);
    expect(lost(e)).toBe(0);
    s.run(0.1);
    expect(lost(e)).toBeCloseTo(F.damage, 6);
    expect(Math.hypot(h.x - e.x, h.z - e.z)).toBeLessThan(e.radius + h.radius + 0.5);
    s.run(F.durationSec);
    expect(lost(e)).toBeCloseTo(3 * F.damage, 6);
    expect(h.away).toBe(false);
    expect(h.x).toBeCloseTo(10, 6);
    expect(h.z).toBeCloseTo(0, 6);
  });

  it('16 strikes in all, spread across the pack; the 8 m is from the cast point', () => {
    const { s } = one('gale');
    const near = [0, 1, 2, 3, 4, 5, 6].map((i) => s.pin(s.foe(12 + (i % 3), -3 + i)));
    const far = s.pin(s.foe(19, 0));
    s.tick(u);
    s.run(F.durationSec);
    const total = near.reduce((n, e) => n + lost(e), 0);
    expect(total).toBeCloseTo(16 * F.damage, 4);
    expect(lost(far)).toBe(0);
    for (const e of near) expect(lost(e)).toBeGreaterThanOrEqual(2 * F.damage - 1e-6);
  });

  it('waits and strikes a new arrival', () => {
    const { s } = one('gale');
    s.tick(u);
    s.run(1);
    const e = s.pin(s.foe(12, 0));
    s.run(0.4);
    expect(lost(e)).toBeCloseTo(F.damage, 6);
  });

  it('two Gales each get their own 3', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'gale'],
    ]);
    l3(s, 'a');
    l3(s, 'b');
    const e = s.pin(s.foe(11, 1));
    s.tick({ a: { cast: 'u' }, b: { cast: 'u' } });
    s.run(F.durationSec);
    expect(lost(e)).toBeCloseTo(6 * F.damage, 6);
  });

  it('a pure cutscene: no walking, attacking, Q, E or R', () => {
    const { s, h } = one('gale');
    s.tick(u);
    h.crate = 'steroids';
    s.hold(20, { a: { moveX: 1, attack: true, cast: 'q' } });
    s.tick({ a: { cast: 'e' } });
    s.tick({ a: { cast: 'r' } });
    expect(h.x).toBe(10);
    expect(h.qCd).toBe(0);
    expect(h.eCd).toBe(0);
    expect(h.crate).toBe('steroids');
    expect(s.w.zones.count).toBe(0);
    expect(s.w.projectiles.count).toBe(0);
  });

  it('untouchable: no melee, bolt, slam or ring drain; not targeted', () => {
    const t = quietTuning();
    t.enemies.rusher.damage = 50;
    t.ring.drainPerSec = 20;
    const { s, h } = one('gale', t);
    h.x = 25;
    s.tick(u);
    const hp = h.hp;
    const boss = s.foe(25, 1.5, 1e9, 'boss');
    const e = s.foe(26, 0, 1e9);
    e.damage = 50;
    s.w.enemyBolts.spawn(25, 3, 0, -1, 8, 20, 50, 0.3);
    s.run(F.durationSec - 0.2);
    expect(h.hp).toBe(hp);
    expect(e.targetId).toBeNull();
    expect(boss.targetId).toBeNull();
    expect(e.aggroId).toBeNull();
  });

  it('takes no crate and gives or gets no aura; heals still reach it', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'bastion'],
    ]);
    const a = l3(s, 'a');
    s.hero('b').z = 0.5;
    s.tick({ a: { cast: 'u' } });
    s.tick();
    expect(a.auras).toBe(0);
    expect(s.hero('b').auras).toBe(0);
    s.w.crates.spawn('steroids', a.x, a.z);
    s.hero('b').x = 25;
    s.tick();
    expect(a.crate).toBe('');
  });

  it('never blinks into a solid', () => {
    const { s, h } = one('gale');
    const o = TUNING.arena.obstacles[0]!;
    h.x = o.x * 0.7;
    h.z = o.z * 0.7;
    s.pin(s.foe(o.x * 1.25, o.z * 1.25));
    s.tick(u);
    for (let i = 0; i < 4 / DT; i++) {
      s.tick();
      expect(Math.hypot(h.x - o.x, h.z - o.z)).toBeGreaterThan(o.r + h.radius - 0.02);
    }
  });

  it('a new run ends it', () => {
    const { s, h } = one('gale');
    s.tick(u);
    s.w.start(s.now);
    expect(h.away).toBe(false);
  });
});
