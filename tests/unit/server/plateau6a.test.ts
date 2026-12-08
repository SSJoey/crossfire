/**
 * Stage 6a in the World (NOTES.md 2026-12-08, "Plateau planning"): pushes and pulls drop enemies
 * off the Plateau, which stuns them; walking and jostling never do; ranged things cross a cliff,
 * touch does not.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { isUp } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import type { SimHero } from '../../../server/src/sim/heroes';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const P = TUNING.maps.plateau;
/** The cliff due south-east of the middle has no ramp: the edge is at (0, 16) on +z. */
const EDGE = P.radius;

class Sim {
  readonly w: World;
  now = 0;
  private seq = 0;

  constructor(heroes: [string, HeroId, number, number][], citadel = true) {
    this.w = new World({ seed: 1, tuning: citadelPowersOff(quietTuning()) });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, 'waves', citadel, 'plateau');
    for (const [id, , x, z] of heroes) {
      const h = this.hero(id);
      h.x = x;
      h.z = z;
    }
  }

  hero(id: string): SimHero {
    return this.w.heroes.get(id)!;
  }

  tick(inputs: Record<string, Partial<InputMessage>> = {}): void {
    this.now += TICK_MS;
    this.seq++;
    for (const h of this.w.heroes.values())
      this.w.setInput(h.id, input(this.seq, { aimX: h.x, aimZ: h.z + 5, ...inputs[h.id] }), this.now);
    this.w.step(this.now);
  }

  run(seconds: number, inputs: Record<string, Partial<InputMessage>> = {}): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) this.tick(inputs);
  }

  foe(x: number, z: number, kind: EnemyKind = 'rusher', speed = 0): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = speed;
    e.hp = 100_000;
    e.maxHp = 100_000;
    e.node = -1;
    return e;
  }
}

describe('falling', () => {
  it('a knockback over the edge stuns for 3 s', () => {
    const s = new Sim([['a', 'ember', 0, 5]]);
    const e = s.foe(0, EDGE - 0.2);
    e.kvz = 10;
    s.run(0.2);
    expect(isUp(e.x, e.z)).toBe(false);
    expect(e.stunT).toBeGreaterThan(P.fallStunSec - 0.3);
  });

  it('walking and jostling never push one off', () => {
    const s = new Sim([['a', 'ember', 0, 21]]);
    const pack = [0, 1, 2, 3, 4].map((i) => s.foe(i * 0.1, EDGE - 0.1, 'rusher', 3));
    s.run(1);
    for (const e of pack) expect(isUp(e.x, e.z)).toBe(true);
  });

  it('the boss never falls', () => {
    const s = new Sim([['a', 'ember', 0, 5]]);
    const e = s.foe(0, EDGE - 0.2, 'boss');
    e.kvz = 20;
    s.run(0.3);
    expect(isUp(e.x, e.z)).toBe(true);
  });

  it('a knockback from below never lifts one up', () => {
    const s = new Sim([['a', 'ember', 0, 21]]);
    const e = s.foe(0, EDGE + 0.6);
    e.kvz = -20;
    s.run(0.3);
    expect(isUp(e.x, e.z)).toBe(false);
  });

  it("a Cyclone's pull drops one", () => {
    const s = new Sim([['a', 'gale', 0, 14]]);
    const e = s.foe(0, EDGE - 0.1);
    s.tick({ a: { cast: 'q', aimX: 0, aimZ: EDGE + 2 } });
    s.run(1);
    expect(isUp(e.x, e.z)).toBe(false);
    expect(e.stunT).toBeGreaterThan(0);
  });

  /** A magnet armed with R (as `crates3d` does), then one click on `e`. */
  function pull(s: Sim, e: SimEnemy): void {
    s.tick();
    s.hero('a').crate = 'magnet';
    s.tick({ a: { cast: 'r' } });
    expect(s.hero('a').armed).toBe('magnet');
    s.tick({ a: { attack: true, aimX: e.x, aimZ: e.z } });
  }

  it('a magnet drags one down but never up', () => {
    const down = new Sim([['a', 'ember', 0, 20]]);
    const e = down.foe(0, EDGE - 1);
    pull(down, e);
    down.run(0.6);
    expect(isUp(e.x, e.z)).toBe(false);
    expect(e.stunT).toBeGreaterThan(1.5);

    const up = new Sim([['a', 'ember', 0, 12]]);
    const f = up.foe(0, EDGE + 2);
    pull(up, f);
    up.run(0.6);
    expect(isUp(f.x, f.z)).toBe(false);
  });

  it('a fallen enemy walks back up by a ramp to the citadel', () => {
    const s = new Sim([['a', 'ember', 0, -3]]);
    const e = s.foe(0, EDGE + 2, 'rusher', 4);
    s.run(30);
    expect(isUp(e.x, e.z)).toBe(true);
    expect(Math.hypot(e.x, e.z)).toBeLessThan(6);
  });

  it('a hero drops off with no stun and no damage', () => {
    const s = new Sim([['a', 'ember', 0, EDGE - 0.5]]);
    const hp = s.hero('a').hp;
    s.run(0.5, { a: { moveZ: 1 } });
    expect(isUp(s.hero('a').x, s.hero('a').z)).toBe(false);
    expect(s.hero('a').hp).toBeGreaterThanOrEqual(hp);
  });

  it("the boss's slam throws a hero off the edge", () => {
    const s = new Sim([['a', 'bastion', 0, EDGE - 0.5]]);
    const e = s.foe(0, EDGE - 2.5, 'boss');
    e.state = 'slamming';
    e.timer = DT;
    s.tick();
    expect(isUp(s.hero('a').x, s.hero('a').z)).toBe(false);
  });
});

describe('across the cliff', () => {
  it('a skeleton below cannot swing at a hero on the edge', () => {
    const s = new Sim([['a', 'bastion', 0, EDGE - 0.1]]);
    const e = s.foe(0, EDGE + 0.5);
    e.aggroId = 'a';
    e.aggroT = 6;
    const hp = s.hero('a').hp;
    s.run(2);
    expect(s.hero('a').hp).toBe(hp);
  });

  it('a melee hero cannot swing at a skeleton below', () => {
    const s = new Sim([['a', 'bastion', 0, EDGE - 0.1]]);
    const e = s.foe(0, EDGE + 0.6);
    s.run(1.5, { a: { attack: true, aimX: e.x, aimZ: e.z } });
    expect(e.hp).toBe(e.maxHp);
  });

  it('a bolt crosses it', () => {
    const s = new Sim([['a', 'ember', 0, EDGE - 1]]);
    const e = s.foe(0, EDGE + 4);
    s.run(1.5, { a: { attack: true, aimX: e.x, aimZ: e.z } });
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('the 3 m pull stops at it', () => {
    const s = new Sim([['a', 'ember', 0, EDGE - 0.2]]);
    const e = s.foe(0, EDGE + 1);
    s.tick();
    expect(e.aggroId).toBeNull();
  });

  it('no revive across it', () => {
    const s = new Sim([
      ['a', 'ember', 0, EDGE - 0.2],
      ['b', 'tide', 0, EDGE + 1],
    ]);
    const b = s.hero('b');
    b.hp = 0;
    s.run(5);
    expect(b.status).toBe('downed');
    expect(b.reviveProgress).toBe(0);
  });

  it('no crate pick-up across it', () => {
    const s = new Sim([['a', 'ember', 0, EDGE - 0.1]]);
    s.w.crates.spawn('gun', 0, EDGE + 0.8);
    s.run(0.3);
    expect(s.hero('a').crate).toBe('');
  });
});

describe('with the citadel off', () => {
  it('spawns walk their road and climb to the hero', () => {
    const s = new Sim([['a', 'bastion', 3, 3]], false);
    const net = s.w.layout.network!;
    const entry = net.entries[0]!;
    const e = s.foe(net.x[entry]!, net.z[entry]!, 'rusher', 4);
    e.node = entry;
    s.run(30);
    expect(isUp(e.x, e.z)).toBe(true);
    expect(Math.hypot(e.x - 3, e.z - 3)).toBeLessThan(4);
  });
});

describe('never stuck against a cliff (found in the first sims)', () => {
  it('a ranged kind in reach of the citadel still takes the ramp to get closer', () => {
    for (const kind of ['priest', 'ranged', 'mortarMage'] as EnemyKind[]) {
      const s = new Sim([['a', 'ember', 0, 3]]);
      const e = s.foe(-10.32, -19.52, kind, 4);
      s.run(25);
      expect(isUp(e.x, e.z), kind).toBe(true);
    }
  });

  it('a skeleton and a hero either side of a foot find each other', () => {
    const s = new Sim([['a', 'bastion', -10.49, 15]]);
    const e = s.foe(-9.01, 16.26, 'brute', 4);
    e.aggroId = 'a';
    e.aggroT = 600;
    const hp = s.hero('a').hp;
    s.run(8);
    expect(s.hero('a').hp).toBeLessThan(hp);
  });
});

describe('the last Mortar Mage', () => {
  it('walks in by the ramp from inside its usual standoff', () => {
    const s = new Sim([['a', 'ember', 3.6, -4]]);
    const e = s.foe(17.47, 4.36, 'mortarMage', 3);
    // Still holding the road point it left (as the sim left it).
    const net = s.w.layout.network!;
    e.node = net.entries[1]! + 3;
    e.prev = net.entries[1]! + 2;
    // The wave has spawned everything and this is what's left.
    const waves = (s.w as unknown as { waves: { spawned: number; total: number } }).waves;
    waves.spawned = waves.total;
    s.run(20);
    expect(Math.hypot(e.x, e.z)).toBeLessThan(15);
  });
});
