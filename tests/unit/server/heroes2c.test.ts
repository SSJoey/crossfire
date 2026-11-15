/**
 * Stage 2c.1: the four new heroes on the server (NOTES.md 2026-11-15, "Stage 2c planning").
 * Every Q, E, passive and aura doing what the 2c table says. Heroes stand at (10, 0), (10, 3),
 * (10, 6)… facing +z (sim1d), in the open +x sector of the map.
 */
import { describe, expect, it } from 'vitest';
import type { Obstacle } from '@crossfire/shared/rules/obstacles';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { ENEMY_FX } from '@crossfire/shared/types';
import { enemyFx, type SimEnemy } from '../../../server/src/sim/enemies';
import type { World } from '../../../server/src/sim/world';
import { DT, Sim, quietTuning } from './sim1d';

const H = TUNING.heroes;
const Z = TUNING.zones;

function withObstacles(obstacles: Obstacle[], t: Tuning = quietTuning()): Tuning {
  t.arena.obstacles = obstacles;
  return t;
}
const rock = (x: number, z: number, r = 0.6): Obstacle => ({ x, z, r, kind: 'rock' });
const lost = (e: SimEnemy) => e.maxHp - e.hp;
function overlap(w: World, x: number, z: number, radius: number): number {
  let worst = -Infinity;
  for (const o of w.t.arena.obstacles) worst = Math.max(worst, o.r + radius - Math.hypot(x - o.x, z - o.z));
  return worst;
}

describe('Brand (fire, melee)', () => {
  it('Scorch: 24 on cast to enemies inside, which then burn 6/s for 3 s; none outside', () => {
    const s = new Sim([['b', 'brand']]);
    const inside = s.pin(s.foe(10, 5));
    const outside = s.pin(s.foe(10, 9));
    s.tick({ b: { cast: 'q', aimX: 10, aimZ: 5 } });
    expect(s.w.zones.items[0]!.zone).toBe('scorch');
    expect(lost(inside)).toBeGreaterThanOrEqual(Z.scorch.impactDamage);
    expect(lost(inside)).toBeLessThan(Z.scorch.impactDamage + 1);
    expect(inside.burnDps).toBe(Z.scorch.burnDps);
    expect(inside.burnBy).toBe('b');
    expect(outside.hp).toBe(outside.maxHp);
    expect(outside.burnT).toBe(0);
    // The zone (6/s while it lasts) plus the burn (6/s for 3 s): about 24 + 4.2 × 6 + 3 × 6.
    s.run(5);
    expect(lost(inside)).toBeCloseTo(24 + Z.durationSec * 6 + 3 * 6, 0);
  });

  it('Bloodfire: a swing that hits a burning enemy heals Brand 6; a swing on a cold one heals nothing', () => {
    const s = new Sim([['b', 'brand']]);
    const b = s.hero('b');
    const e = s.pin(s.foe(10, 1.5));
    b.hp = 200;
    s.tick({ b: { attack: true, aimX: 10, aimZ: 1.5 } });
    expect(lost(e)).toBeCloseTo(H.brand.melee.damage, 6);
    expect(b.hp).toBe(200);
    s.run(1);
    e.burnT = 10;
    e.burnDps = 0;
    s.tick({ b: { attack: true, aimX: 10, aimZ: 1.5 } });
    expect(b.hp).toBe(200 + H.brand.passive.healPerHit);
  });

  it('Bloodfire never heals above max HP', () => {
    const s = new Sim([['b', 'brand']]);
    const b = s.hero('b');
    const e = s.pin(s.foe(10, 1.5));
    e.burnT = 10;
    b.hp = b.maxHp - 2;
    s.tick({ b: { attack: true, aimX: 10, aimZ: 1.5 } });
    expect(b.hp).toBe(b.maxHp);
  });

  it('Charge: 6 m over 0.3 s through enemies; each one on the path takes 25 and a stun, once', () => {
    const s = new Sim([['b', 'brand']]);
    const b = s.hero('b');
    const a = s.foe(10, 3);
    const side = s.foe(10.8, 5);
    const clear = s.foe(12, 3);
    s.tick({ b: { cast: 'e', aimX: 10, aimZ: 20 } });
    expect(b.eCd).toBeCloseTo(H.brand.utility.cooldownSec, 6);
    s.hold(7);
    expect(b.dashT).toBe(0);
    expect(b.x).toBeCloseTo(10, 6);
    expect(b.z).toBeCloseTo(6, 6);
    for (const e of [a, side]) {
      expect(lost(e)).toBeCloseTo(H.brand.utility.damage, 6);
      expect(e.stunT).toBeGreaterThan(0);
    }
    expect(clear.hp).toBe(clear.maxHp);
    expect(clear.stunT).toBe(0);
  });

  it('Charge stops at an obstacle, and an enemy past it is not hit', () => {
    const s = new Sim([['b', 'brand']], withObstacles([rock(10, 4)]));
    const b = s.hero('b');
    const past = s.foe(10, 5.5);
    s.tick({ b: { cast: 'e', aimX: 10, aimZ: 20 } });
    s.hold(7);
    expect(b.dashT).toBe(0);
    expect(b.z).toBeLessThanOrEqual(4 - 0.6 - b.radius + 1e-6);
    expect(b.z).toBeGreaterThan(2.5);
    expect(past.hp).toBe(past.maxHp);
  });

  it('Charge hurts the boss but never stuns it', () => {
    const s = new Sim([['b', 'brand']]);
    const boss = s.foe(10, 3.5, 10_000, 'boss');
    s.tick({ b: { cast: 'e', aimX: 10, aimZ: 20 } });
    s.hold(7);
    expect(lost(boss)).toBeCloseTo(H.brand.utility.damage, 6);
    expect(boss.stunT).toBe(0);
  });

  it('Fury: allies within 5 m (Brand too) deal ×1.1 with basic attacks: swings and bolts', () => {
    const t = quietTuning();
    t.heroes.brand.aura.basicDamageMul = 1.1;
    t.heroes.ember.passive.burnDps = 0;
    const s = new Sim(
      [
        ['b', 'brand'],
        ['k', 'bastion'],
        ['e', 'ember'],
      ],
      t,
    );
    s.w.setAssist('e', false);
    // Ember 2.8 m from Brand, shooting along +x.
    const ember = s.hero('e');
    ember.x = 12;
    ember.z = 2;
    const nearB = s.pin(s.foe(10, 1.5));
    const nearK = s.pin(s.foe(10, 4.5));
    const target = s.pin(s.foe(15, 2));
    s.tick({
      b: { attack: true, aimX: 10, aimZ: 1.5 },
      k: { attack: true, aimX: 10, aimZ: 4.5 },
      e: { attack: true, aimX: 15, aimZ: 2 },
    });
    s.hold(10);
    expect(lost(nearB)).toBeCloseTo(H.brand.melee.damage * 1.1, 6);
    expect(lost(nearK)).toBeCloseTo(H.bastion.melee.damage * 1.1, 6);
    expect(lost(target)).toBeCloseTo(H.ember.bolt.damage * 1.1, 6);
  });
});

describe('Quarry (earth, ranged)', () => {
  /** No zone damage and no Kindle burn, so only the hit under test counts. */
  function rockfallTuning(mul = Z.rockfall.damageTakenMul): Tuning {
    const t = quietTuning();
    t.zones.rockfall.dps = 0;
    t.zones.fire.dps = 0;
    t.heroes.ember.passive.burnDps = 0;
    t.zones.rockfall.damageTakenMul = mul;
    return t;
  }

  it('Rockfall: an enemy inside takes ×1.2 from a hero bolt; one outside takes the plain damage', () => {
    const s = new Sim(
      [
        ['q', 'quarry'],
        ['e', 'ember'],
      ],
      rockfallTuning(),
    );
    s.w.setAssist('e', false);
    const inside = s.pin(s.foe(10, 9));
    const outside = s.pin(s.foe(16, 9));
    s.tick({ q: { cast: 'q', aimX: 10, aimZ: 9 } });
    expect(s.w.zones.items[0]!.zone).toBe('rockfall');
    expect(inside.vulnT).toBeGreaterThan(0);
    s.tick({ e: { attack: true, aimX: 10, aimZ: 9 } });
    s.hold(12);
    expect(lost(inside)).toBeCloseTo(H.ember.bolt.damage * 1.2, 6);
    s.run(1);
    s.tick({ e: { attack: true, aimX: 16, aimZ: 9 } });
    s.hold(12);
    expect(lost(outside)).toBeCloseTo(H.ember.bolt.damage, 6);
  });

  it('two Rockfalls on one enemy do not stack', () => {
    const s = new Sim(
      [
        ['q', 'quarry'],
        ['e', 'ember'],
        ['r', 'quarry'],
      ],
      rockfallTuning(),
    );
    s.w.setAssist('e', false);
    const e = s.pin(s.foe(10, 9));
    s.tick({ q: { cast: 'q', aimX: 10, aimZ: 9 }, r: { cast: 'q', aimX: 10, aimZ: 9 } });
    expect(s.w.zones.count).toBe(2);
    s.tick({ e: { attack: true, aimX: 10, aimZ: 9 } });
    s.hold(12);
    expect(lost(e)).toBeCloseTo(H.ember.bolt.damage * 1.2, 6);
  });

  it('Rockfall is held 0.2 s after the enemy leaves, then ends', () => {
    const s = new Sim([['q', 'quarry']], rockfallTuning());
    const e = s.foe(10, 9);
    s.tick({ q: { cast: 'q', aimX: 10, aimZ: 9 } });
    e.x = 17;
    s.tick();
    expect(e.vulnT).toBeGreaterThan(0);
    s.hold(4);
    expect(e.vulnT).toBe(0);
  });

  it('Rockfall raises combo damage ×1.2 too (every hero source)', () => {
    function comboDamage(mul: number): number {
      const s = new Sim(
        [
          ['e', 'ember'],
          ['q', 'quarry'],
        ],
        rockfallTuning(mul),
      );
      const e = s.pin(s.foe(10, 8));
      s.tick({ e: { cast: 'q', aimX: 10, aimZ: 8 } });
      s.tick({ q: { cast: 'q', aimX: 10, aimZ: 8 } });
      expect(s.w.combos.count).toBe(1);
      s.hold(3);
      return lost(e);
    }
    const plain = comboDamage(1);
    expect(plain).toBeGreaterThan(0);
    expect(comboDamage(1.2)).toBeCloseTo(plain * 1.2, 6);
  });

  it('Spike line: 9 m along the aim, 30 damage and a 1 s stun, through a column', () => {
    const s = new Sim([['q', 'quarry']], withObstacles([rock(10, 4)]));
    const behind = s.foe(10, 7);
    const far = s.foe(10, 10);
    const wide = s.foe(11.5, 5);
    const back = s.foe(10, -2);
    s.tick({ q: { cast: 'e', aimX: 10, aimZ: 5 } });
    expect(lost(behind)).toBeCloseTo(H.quarry.utility.damage, 6);
    expect(behind.stunT).toBeGreaterThan(H.quarry.utility.stunSec - 2 * DT);
    for (const e of [far, wide, back]) expect(e.hp, `${e.x},${e.z}`).toBe(e.maxHp);
    expect(s.hero('q').eCd).toBeCloseTo(H.quarry.utility.cooldownSec, 6);
  });

  it('Spike line hurts the boss but never stuns it', () => {
    const s = new Sim([['q', 'quarry']]);
    const boss = s.foe(10, 6, 10_000, 'boss');
    s.tick({ q: { cast: 'e', aimX: 10, aimZ: 5 } });
    s.tick();
    expect(lost(boss)).toBeCloseTo(H.quarry.utility.damage, 6);
    expect(boss.stunT).toBe(0);
  });

  /** Fires until `e` has taken `hits` bolts (18 each), then stops. */
  function boltUntil(s: Sim, e: SimEnemy, hits: number): void {
    for (let i = 0; i < 400 && Math.round(lost(e) / H.quarry.bolt.damage) < hits; i++)
      s.tick({ q: { attack: true, aimX: 10, aimZ: 4 } });
  }

  it('Heavy bolts: the 3rd bolt that hits knocks the enemy back 2 m; the first two do not', () => {
    const s = new Sim([['q', 'quarry']]);
    s.w.setAssist('q', false);
    const e = s.foe(10, 4);
    boltUntil(s, e, 2);
    s.run(1);
    expect(e.z).toBeCloseTo(4, 6);
    boltUntil(s, e, 3);
    s.run(2);
    expect(e.z).toBeCloseTo(4 + H.quarry.passive.knockback, 1);
  });

  it('Heavy bolts never move the boss', () => {
    const s = new Sim([['q', 'quarry']]);
    s.w.setAssist('q', false);
    const boss = s.foe(10, 4, 100_000, 'boss');
    boltUntil(s, boss, 3);
    s.run(2);
    expect(boss.z).toBeCloseTo(4, 6);
  });

  it('Quicksand: risen enemies within 4 m of a standing Quarry are 15% slower', () => {
    const t = quietTuning();
    t.heroes.quarry.aura.slowFrac = 0.15;
    const s = new Sim([['q', 'quarry']], t);
    const near = s.foe(13, 0);
    const far = s.foe(10, 9);
    s.tick();
    expect(near.quicksand).toBe(true);
    expect(far.quicksand).toBe(false);
    expect(enemyFx(near) & ENEMY_FX.slowed).toBe(ENEMY_FX.slowed);
    expect(enemyFx(far) & ENEMY_FX.slowed).toBe(0);
  });
});

describe('Surge (water, melee)', () => {
  it('Healing rain: standing heroes inside gain 8 HP/s (anyone, not only Surge); enemies take 4/s', () => {
    const s = new Sim([
      ['s', 'surge'],
      ['e', 'ember'],
      ['d', 'tide'],
    ]);
    const surge = s.hero('s');
    const ember = s.hero('e');
    const down = s.hero('d');
    surge.hp = 100;
    ember.hp = 100;
    const foe = s.pin(s.foe(11, 3));
    s.tick({ s: { cast: 'q', aimX: 10, aimZ: 3 } });
    expect(s.w.zones.items[0]!.zone).toBe('rain');
    down.status = 'downed';
    down.hp = 0;
    down.bleedOut = 1e6;
    s.run(1);
    expect(ember.hp).toBeCloseTo(100 + Z.rain.healPerSec * (1 + DT), 4);
    expect(surge.hp).toBeCloseTo(100 + Z.rain.healPerSec * (1 + DT), 4);
    expect(down.hp).toBe(0);
    expect(lost(foe)).toBeCloseTo(Z.rain.dps * (1 + DT), 4);
  });

  it('Healing rain never heals above max HP', () => {
    const s = new Sim([['s', 'surge']]);
    const surge = s.hero('s');
    surge.hp = surge.maxHp - 1;
    s.tick({ s: { cast: 'q', aimX: 10, aimZ: 2 } });
    s.run(1);
    expect(surge.hp).toBe(surge.maxHp);
  });

  it('Tidal guard: a 120-point shield takes enemy hits before HP, then expires after 5 s', () => {
    const s = new Sim([['s', 'surge']]);
    const surge = s.hero('s');
    s.tick({ s: { cast: 'e' } });
    expect(surge.shield).toBe(H.surge.utility.shield);
    expect(surge.eCd).toBeCloseTo(H.surge.utility.cooldownSec, 6);
    const bolt = (dmg: number) => s.w.enemyBolts.spawn(10, 2, 0, -1, 9, 12, dmg, 0.4);
    bolt(50);
    s.hold(6);
    expect(surge.hp).toBe(surge.maxHp);
    expect(surge.shield).toBe(70);
    bolt(100);
    s.hold(6);
    expect(surge.shield).toBe(0);
    expect(surge.hp).toBe(surge.maxHp - 30);
    s.tick({ s: { cast: 'none' } });
    s.run(5);
    expect(surge.shieldT).toBe(0);
  });

  it('Tidal guard runs out with shield left: the shield is gone', () => {
    const s = new Sim([['s', 'surge']]);
    const surge = s.hero('s');
    s.tick({ s: { cast: 'e' } });
    s.run(H.surge.utility.durationSec + 0.1);
    expect(surge.shield).toBe(0);
    expect(surge.shieldT).toBe(0);
  });

  it('Lifetide: each swing that hits heals Surge 4; a miss heals nothing', () => {
    const s = new Sim([['s', 'surge']]);
    const surge = s.hero('s');
    surge.hp = 200;
    s.tick({ s: { attack: true, aimX: 10, aimZ: 8 } });
    expect(surge.hp).toBe(200);
    s.run(1);
    s.pin(s.foe(10, 1.5));
    s.tick({ s: { attack: true, aimX: 10, aimZ: 1.5 } });
    expect(surge.hp).toBe(200 + H.surge.passive.healPerHit);
  });

  it('Mist: allies within 5 m run Q and E cooldowns ×1.1; not the basic attack or the flare', () => {
    const t = quietTuning();
    t.heroes.surge.aura.cooldownRateMul = 1.1;
    const s = new Sim(
      [
        ['s', 'surge'],
        ['e', 'ember'],
      ],
      t,
    );
    const ember = s.hero('e');
    s.tick({ e: { cast: 'q', aimX: 10, aimZ: 8 } });
    // Flame step to (12, 3): 3.6 m from Surge at (10, 0), still inside Mist.
    s.tick({ e: { cast: 'e', aimX: 12, aimZ: 3 } });
    expect(s.w.flare('e', 0, 0)).toBe(true);
    s.run(1);
    expect(ember.qCd).toBeCloseTo(Z.cooldownSec - 1.1 * (1 + DT), 4);
    expect(ember.eCd).toBeCloseTo(H.ember.utility.cooldownSec - 1.1, 4);
    expect(ember.flareCd).toBeCloseTo(TUNING.flare.cooldownSec - 1, 4);
  });
});

describe('Zephyr (air, ranged)', () => {
  it('Updraft: pushes enemies out from the centre at 3 m/s, to the zone edge', () => {
    const s = new Sim([['z', 'zephyr']]);
    const e = s.foe(10.5, 6);
    s.tick({ z: { cast: 'q', aimX: 10, aimZ: 6 } });
    expect(s.w.zones.items[0]!.zone).toBe('updraft');
    s.run(0.4);
    const d = () => Math.hypot(e.x - 10, e.z - 6);
    expect(d()).toBeCloseTo(0.5 + Z.updraft.pushSpeed * (0.4 + DT), 4);
    s.run(1);
    expect(d()).toBeGreaterThanOrEqual(Z.radius - 1e-6);
    expect(d()).toBeLessThan(Z.radius + 0.2);
  });

  it('Updraft never leaves an enemy inside an obstacle', () => {
    const s = new Sim([['z', 'zephyr']], withObstacles([rock(10, 8, 1)]));
    const e = s.foe(10, 6.5);
    s.tick({ z: { cast: 'q', aimX: 10, aimZ: 6 } });
    for (let i = 0; i < 40; i++) {
      s.tick();
      expect(overlap(s.w, e.x, e.z, e.radius)).toBeLessThanOrEqual(1e-6);
    }
  });

  it('Wind wall: 5 m across the aim, 2.5 m ahead, stops an enemy bolt; gone after 4 s', () => {
    const s = new Sim([['z', 'zephyr']]);
    const z = s.hero('z');
    s.tick({ z: { cast: 'e', aimX: 10, aimZ: 5 } });
    expect(s.w.walls.count).toBe(1);
    const w = s.w.walls.items[0]!;
    expect(Math.min(w.x1, w.x2)).toBeCloseTo(7.5, 6);
    expect(Math.max(w.x1, w.x2)).toBeCloseTo(12.5, 6);
    expect(w.z1).toBeCloseTo(2.5, 6);
    expect(w.z2).toBeCloseTo(2.5, 6);
    expect(z.eCd).toBeCloseTo(H.zephyr.utility.cooldownSec, 6);
    s.w.enemyBolts.spawn(10, 8, 0, -1, 9, 12, 50, 0.4);
    s.run(1.5);
    expect(z.hp).toBe(z.maxHp);
    expect(s.w.enemyBolts.count).toBe(0);
    s.run(H.zephyr.utility.durationSec);
    expect(s.w.walls.count).toBe(0);
    s.w.enemyBolts.spawn(10, 8, 0, -1, 9, 12, 50, 0.4);
    s.run(1.5);
    expect(z.hp).toBe(z.maxHp - 50);
  });

  it('Wind wall does not stop a melee hit', () => {
    const t = quietTuning();
    t.enemies.rusher.damage = 10;
    const s = new Sim([['z', 'zephyr']], t);
    const z = s.hero('z');
    s.tick({ z: { cast: 'e', aimX: 10, aimZ: 5 } });
    const e = s.pin(s.foe(10, 1.1));
    e.speed = 1;
    s.run(2);
    expect(z.hp).toBeLessThan(z.maxHp);
  });

  it('the wall pool holds at most 8', () => {
    const s = new Sim([['z', 'zephyr']]);
    expect(H.zephyr.utility.cap).toBe(8);
    expect(s.w.walls.capacity).toBe(8);
    for (let i = 0; i < 8; i++) expect(s.w.walls.spawn(0, 0, 1, 0, 4)).not.toBeNull();
    expect(s.w.walls.spawn(0, 0, 1, 0, 4)).toBeNull();
  });

  it('Ricochet: a bolt that hits jumps once, at 60%, to the nearest other enemy within 5 m', () => {
    const s = new Sim([['z', 'zephyr']]);
    s.w.setAssist('z', false);
    const a = s.pin(s.foe(10, 5));
    const b = s.pin(s.foe(12, 7));
    const c = s.pin(s.foe(14, 9));
    s.tick({ z: { attack: true, aimX: 10, aimZ: 5 } });
    s.run(1.5);
    expect(lost(a)).toBeCloseTo(H.zephyr.bolt.damage, 6);
    expect(lost(b)).toBeCloseTo(H.zephyr.bolt.damage * H.zephyr.passive.damageFrac, 6);
    expect(c.hp).toBe(c.maxHp);
  });

  it('a ricochet is blocked by a column', () => {
    const s = new Sim([['z', 'zephyr']], withObstacles([rock(11, 6, 0.4)]));
    s.w.setAssist('z', false);
    const a = s.pin(s.foe(10, 5));
    const b = s.pin(s.foe(12, 7));
    s.tick({ z: { attack: true, aimX: 10, aimZ: 5 } });
    s.run(1.5);
    expect(lost(a)).toBeCloseTo(H.zephyr.bolt.damage, 6);
    expect(b.hp).toBe(b.maxHp);
  });

  it('Farsight: allies within 5 m get ×1.15 bolt range (Ember reaches a skeleton 13 m off)', () => {
    function hits(rangeMul: number): boolean {
      const t = quietTuning();
      t.heroes.zephyr.aura.rangeMul = rangeMul;
      t.heroes.ember.passive.burnDps = 0;
      const s = new Sim(
        [
          ['z', 'zephyr'],
          ['e', 'ember'],
        ],
        t,
      );
      s.w.setAssist('e', false);
      const far = s.pin(s.foe(10, 16));
      s.tick({ e: { attack: true, aimX: 10, aimZ: 16 } });
      s.run(1.5);
      return far.hp < far.maxHp;
    }
    expect(hits(1)).toBe(false);
    expect(hits(1.15)).toBe(true);
  });

  it('Farsight: swing reach ×1.15 for melee allies', () => {
    function hits(rangeMul: number): boolean {
      const t = quietTuning();
      t.heroes.zephyr.aura.rangeMul = rangeMul;
      const s = new Sim(
        [
          ['z', 'zephyr'],
          ['k', 'bastion'],
        ],
        t,
      );
      // Bastion at (10, 3): reach 2.4 + 0.4 = 2.8 m; ×1.15 reaches 3.16 m + 0.4.
      const e = s.pin(s.foe(10, 6.1));
      s.tick({ k: { attack: true, aimX: 10, aimZ: 6.1 } });
      return e.hp < e.maxHp;
    }
    expect(hits(1)).toBe(false);
    expect(hits(1.15)).toBe(true);
  });
});

describe('enemy fx bits', () => {
  it('Rockfall shows as vulnerable (32)', () => {
    const s = new Sim([['q', 'quarry']]);
    const e = s.foe(10, 6);
    expect(enemyFx(e) & ENEMY_FX.vulnerable).toBe(0);
    s.tick({ q: { cast: 'q', aimX: 10, aimZ: 6 } });
    expect(enemyFx(e) & ENEMY_FX.vulnerable).toBe(ENEMY_FX.vulnerable);
  });
});
