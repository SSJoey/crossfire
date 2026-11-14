/**
 * Stage 2b.1: map v2 on the server (NOTES.md 2026-11-14, "Stage 2b planning"). Bolts, gun shots
 * and enemy bolts are blocked by obstacles; shells, zones and combos are not. Units slide around
 * them and are never left inside one.
 */
import { describe, expect, it } from 'vitest';
import type { Obstacle } from '@crossfire/shared/rules/obstacles';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import type { World } from '../../../server/src/sim/world';
import { DT, Sim, quietTuning } from './sim1d';

const E = TUNING.enemies;

/** The quiet test tuning with one rock (and nothing else) in the way. */
function withObstacles(obstacles: Obstacle[], t: Tuning = quietTuning()): Tuning {
  t.arena.obstacles = obstacles;
  return t;
}
const rock = (x: number, z: number, r = 1): Obstacle => ({ x, z, r, kind: 'rock' });

/** How deep `e` sits inside the nearest obstacle (≤ 0: clear of every one). */
function overlap(w: World, x: number, z: number, radius: number): number {
  let worst = -Infinity;
  for (const o of w.t.arena.obstacles) worst = Math.max(worst, o.r + radius - Math.hypot(x - o.x, z - o.z));
  return worst;
}
function enemiesClear(w: World): void {
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i]!;
    expect(overlap(w, e.x, e.z, e.radius)).toBeLessThanOrEqual(1e-6);
  }
}
/** A walking enemy (sim1d's `foe` stands still). */
function walker(s: Sim, x: number, z: number, kind: SimEnemy['kind'] = 'rusher'): SimEnemy {
  const e = s.foe(x, z, 1e6, kind);
  e.speed = s.w.t.enemies[kind].speed;
  return e;
}

describe('obstacles block bolts', () => {
  it('a hero bolt stops at a rock and never reaches the skeleton behind it', () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(10, 5)]));
    const e = s.pin(s.foe(10, 9));
    for (let i = 0; i < 40; i++) {
      s.tick({ a: { attack: true, aimX: 10, aimZ: 9 } });
      for (let j = 0; j < s.w.projectiles.count; j++)
        expect(s.w.projectiles.items[j]!.z).toBeLessThanOrEqual(5 + 1e-6);
    }
    expect(e.hp).toBe(e.maxHp);
  });

  it('without the rock the same bolts hit (control)', () => {
    const s = new Sim([['a', 'ember']], withObstacles([]));
    const e = s.pin(s.foe(10, 9));
    s.hold(40, { a: { attack: true, aimX: 10, aimZ: 9 } });
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('a skeleton in front of the rock is still hit by the bolt that reaches the rock', () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(10, 5)]));
    const e = s.pin(s.foe(10, 3.8));
    s.hold(20, { a: { attack: true, aimX: 10, aimZ: 3.8 } });
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('a 46 m/s gun shot is blocked (it moves 2.3 m a tick, so a segment test)', () => {
    const s = new Sim([['a', 'tide']], withObstacles([rock(10, 6, 0.6)]));
    s.w.setAssist('a', false);
    const a = s.hero('a');
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    s.tick();
    const e = s.pin(s.foe(10, 12));
    s.hold(40, { a: { attack: true, aimX: 10, aimZ: 12 } });
    expect(e.hp).toBe(e.maxHp);
  });

  it("an enemy bolt is blocked: a skeleton mage can't hit a hero behind a rock", () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(10, 4.5)]));
    const a = s.hero('a');
    s.pin(s.foe(10, 9, 1000, 'ranged'));
    const hp = a.hp;
    s.run(4);
    expect(a.hp).toBe(hp);
  });
});

describe('shells, zones and combos pass obstacles', () => {
  it('a mortar shell hits a skeleton behind a rock', () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(10, 5)]));
    const e = s.pin(s.foe(10, 9));
    const a = s.hero('a');
    a.crate = 'mortar';
    s.tick({ a: { cast: 'r' } });
    s.tick({ a: { attack: true, aimX: 10, aimZ: 9 } });
    s.run(3);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('a Q zone cast past a rock still works on the far side', () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(10, 5)]));
    const e = s.pin(s.foe(10, 8));
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 8 } });
    s.run(1);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('two zones behind a rock still fuse into a combo that hits', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
      ],
      withObstacles([rock(10, 5)]),
    );
    const e = s.pin(s.foe(10, 8));
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 8 }, b: { cast: 'q', aimX: 10, aimZ: 8 } });
    expect(s.w.combos.count).toBeGreaterThanOrEqual(1);
    s.run(1);
    expect(e.hp).toBeLessThan(e.maxHp);
  });
});

describe('units get around obstacles', () => {
  for (const kind of ['rusher', 'boss'] as const) {
    it(`a ${kind} walking dead-centre at a rock gets round it to the hero (no deadlock)`, () => {
      const s = new Sim([['a', 'bastion']], withObstacles([rock(10, 6, 1.4)]));
      const a = s.hero('a');
      const e = walker(s, 10, 13, kind);
      e.slamCd = 1e9; // reaching is the test, not the slam
      let best = Infinity;
      for (let i = 0; i < Math.round(15 / DT); i++) {
        s.tick();
        a.x = 10;
        a.z = 0;
        best = Math.min(best, Math.hypot(e.x - a.x, e.z - a.z));
        expect(overlap(s.w, e.x, e.z, e.radius)).toBeLessThanOrEqual(1e-6);
      }
      expect(best).toBeLessThanOrEqual(E[kind].attackReach * e.scale + 0.05);
    });
  }

  it('a hero walking into a rock slides past it (the server uses the hero radius)', () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(10, 4)]));
    const a = s.hero('a');
    for (let i = 0; i < 60; i++) {
      s.tick({ a: { moveX: 0.15, moveZ: 1 } });
      expect(overlap(s.w, a.x, a.z, a.radius)).toBeLessThanOrEqual(1e-6);
    }
    expect(a.z).toBeGreaterThan(5);
  });

  it('a Gust dash ends at a rock', () => {
    const s = new Sim([['a', 'gale']], withObstacles([rock(10, 3)]));
    const a = s.hero('a');
    s.tick({ a: { cast: 'e', aimX: 10, aimZ: 10 } });
    s.tick();
    expect(a.dashT).toBe(0);
    expect(a.z).toBeLessThanOrEqual(3 - 1 - a.radius + 1e-6);
  });

  it('a Flame step stops before a rock', () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(10, 3)]));
    const a = s.hero('a');
    s.tick({ a: { cast: 'e', aimX: 10, aimZ: 5 } });
    expect(a.z).toBeLessThanOrEqual(3 - 1 - a.radius + 1e-6);
    expect(overlap(s.w, a.x, a.z, a.radius)).toBeLessThanOrEqual(1e-6);
  });
});

describe('nothing is left inside an obstacle', () => {
  it('after a hard knockback into a rock', () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(14, 0, 1.4)]));
    const e = s.foe(11.5, 0);
    e.kvx = 60;
    for (let i = 0; i < 20; i++) {
      s.tick();
      enemiesClear(s.w);
    }
  });

  it('after an air zone pulls a skeleton across a rock', () => {
    const s = new Sim([['a', 'gale']], withObstacles([rock(10, 6.2, 0.8)]));
    s.foe(10, 4.4);
    s.tick({ a: { cast: 'q', aimX: 10, aimZ: 7.2 } });
    for (let i = 0; i < 40; i++) {
      s.tick();
      enemiesClear(s.w);
    }
  });

  it('after the boss summons rushers next to a rock', () => {
    const s = new Sim([['a', 'ember']], withObstacles([rock(14, 2.6, 1.6)]));
    const a = s.hero('a');
    a.x = -10;
    a.z = 0;
    const b = s.foe(14, 0, 1e6, 'boss');
    b.slamCd = 1e9;
    b.summonsPending = 12;
    s.tick();
    expect(s.w.enemies.count).toBeGreaterThan(1);
    enemiesClear(s.w);
  });

  it("the boss slam can't knock a hero into a rock or onto the hold platform", () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'ember'],
      ],
      withObstacles([rock(10, 5)]),
    );
    const a = s.hero('a');
    const c = s.hero('b');
    a.x = 10;
    a.z = 2;
    c.x = 3.2;
    c.z = 0;
    const boss1 = s.pin(s.foe(10, -0.5, 1e6, 'boss'));
    const boss2 = s.pin(s.foe(5.8, 0, 1e6, 'boss'));
    boss1.slamCd = 0;
    boss2.slamCd = 0;
    const hp = a.hp;
    // Checked on the slam's own tick: the next tick's hero step would push them out anyway.
    for (let i = 0; i < 60 && a.hp === hp; i++) s.tick();
    expect(a.hp).toBeLessThan(hp);
    expect(c.hp).toBeLessThan(hp);
    expect(overlap(s.w, a.x, a.z, a.radius)).toBeLessThanOrEqual(1e-6);
    expect(Math.hypot(c.x, c.z)).toBeGreaterThanOrEqual(TUNING.ring.holdRadius - 1e-6);
  });
});

describe('the bigger map: spawns and crates', () => {
  it('enemies rise 27–32 m from the hold point', () => {
    expect(TUNING.waves.spawnRadiusMin).toBe(27);
    expect(TUNING.waves.spawnRadiusMax).toBe(32);
    const t = quietTuning();
    t.waves.table = [{ rusher: 30 }];
    const s = new Sim([['a', 'ember']], t);
    s.run(3);
    expect(s.w.enemies.count).toBeGreaterThan(10);
    for (let i = 0; i < s.w.enemies.count; i++) {
      const e = s.w.enemies.items[i]!;
      if (e.state !== 'telegraph') continue;
      const d = Math.hypot(e.x, e.z);
      expect(d).toBeGreaterThanOrEqual(27 - 1e-9);
      expect(d).toBeLessThanOrEqual(32 + 1e-9);
    }
  });

  it('a crate never lands in an obstacle (re-rolled, at most 8 tries)', () => {
    expect(TUNING.arena.crateRerollTries).toBe(8);
    // Four big rocks sitting on the crate band, covering much of it.
    const R = TUNING.ring.radius + 3;
    const t = withObstacles([rock(R, 0, 5), rock(-R, 0, 5), rock(0, R, 5), rock(0, -R, 5)]);
    t.pickups.firstCrateSec = 0.1;
    t.pickups.crateIntervalMinSec = 0.1;
    t.pickups.crateIntervalMaxSec = 0.1;
    const s = new Sim([['a', 'ember']], t);
    let seen = 0;
    for (let i = 0; i < 400; i++) {
      s.tick();
      for (let j = 0; j < s.w.crates.count; j++) {
        const c = s.w.crates.items[j]!;
        expect(overlap(s.w, c.x, c.z, t.pickups.grabRadius)).toBeLessThanOrEqual(1e-6);
        seen++;
      }
      s.w.crates.clear();
    }
    expect(seen).toBeGreaterThan(50);
  });
});
