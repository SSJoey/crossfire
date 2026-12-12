/**
 * Stage 8 (NOTES.md 2026-12-12, "Stage 8 planning") in the World: the sealed walls stop enemies and
 * not heroes; melee enemies ignore heroes on the far side of a wall; an enemy walks the road to
 * the end; a wave ends 90 s after its last spawn on The Spiral only.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { spiralRoad, spiralWalls } from '@crossfire/shared/rules/spiral';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage, MapId } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import type { SimHero } from '../../../server/src/sim/heroes';
import { World } from '../../../server/src/sim/world';
import { WaveDirector } from '../../../server/src/sim/waves';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const S = TUNING.maps.spiral;

class Sim {
  readonly w: World;
  now = 0;
  private seq = 0;

  constructor(heroes: [string, HeroId, number, number][], citadel = true, map: MapId = 'spiral', t?: Tuning) {
    this.w = new World({ seed: 1, tuning: t ?? citadelPowersOff(quietTuning()) });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, 'waves', citadel, map);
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

  foe(x: number, z: number, kind: EnemyKind = 'rusher', speed = 0, node = -1): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = speed;
    e.hp = 100_000;
    e.maxHp = 100_000;
    e.node = node;
    return e;
  }
}

/** A wall circle and the unit vector pointing out through it from the centre. */
const wall = spiralWalls(TUNING)[120]!;
const wr = Math.hypot(wall.x, wall.z);
const ux = wall.x / wr;
const uz = wall.z / wr;

describe('the sealed walls', () => {
  it('stop an enemy walking into one', () => {
    const s = new Sim([['a', 'bastion', 0, 0]]);
    const e = s.foe(wall.x - ux * 3, wall.z - uz * 3, 'rusher', 0);
    e.kvx = ux * 12;
    e.kvz = uz * 12;
    s.run(1);
    // The knockback carried it at most up to the wall's near face.
    const along = (e.x - wall.x) * ux + (e.z - wall.z) * uz;
    expect(along).toBeLessThan(0.1);
  });

  it('do not stop a hero', () => {
    const s = new Sim([['a', 'bastion', wall.x - ux * 3, wall.z - uz * 3]]);
    s.run(1.2, { a: { moveX: ux, moveZ: uz } });
    const h = s.hero('a');
    const along = (h.x - wall.x) * ux + (h.z - wall.z) * uz;
    expect(along).toBeGreaterThan(1);
  });

  it('do not stop a shot', () => {
    const s = new Sim([['a', 'ember', wall.x - ux * 3, wall.z - uz * 3]]);
    const e = s.foe(wall.x + ux * 4, wall.z + uz * 4, 'rusher', 0);
    e.hp = e.maxHp = 100;
    s.run(2, { a: { aimX: e.x, aimZ: e.z, attack: true } });
    expect(e.hp).toBeLessThan(100);
  });
});

describe('across a wall', () => {
  it('a melee enemy ignores a hero on the far side', () => {
    const s = new Sim([['a', 'bastion', wall.x + ux * 2.5, wall.z + uz * 2.5]]);
    const e = s.foe(wall.x - ux * 2.5, wall.z - uz * 2.5, 'rusher', 0);
    s.run(0.5);
    // The citadel is its target (citadel on), not the hero behind the wall.
    expect(e.targetId).not.toBe('a');
  });

  it('a ranged enemy still takes a hero across the wall (its shots cross)', () => {
    const s = new Sim([['a', 'bastion', wall.x + ux * 1.3, wall.z + uz * 1.3]]);
    const e = s.foe(wall.x - ux * 1.3, wall.z - uz * 1.3, 'ranged', 0);
    s.run(0.5);
    expect(e.targetId).toBe('a');
  });

  it('a hero still strikes and is revived across a wall', () => {
    const s = new Sim([
      ['a', 'bastion', wall.x - ux * 0.9, wall.z - uz * 0.9],
      ['b', 'bastion', wall.x + ux * 0.9, wall.z + uz * 0.9],
    ]);
    s.hero('b').hp = 0;
    s.run(0.2);
    expect(s.hero('b').status).toBe('downed');
    s.run(4);
    expect(s.hero('b').status).toBe('standing');
  });

  it('the same enemy in line of sight takes the hero', () => {
    const s = new Sim([['a', 'bastion', wall.x - ux * 3.5, wall.z - uz * 3.5]]);
    const e = s.foe(wall.x - ux * 2.5, wall.z - uz * 2.5, 'rusher', 0);
    s.run(0.2);
    expect(e.targetId).toBe('a');
  });
});

describe('the road', () => {
  it('walks an enemy from the mouth to the hold point, never through a wall', () => {
    const t = citadelPowersOff(quietTuning());
    const s = new Sim([['a', 'bastion', 0, 0]], false, 'spiral', t);
    const road = spiralRoad(TUNING);
    const net = s.w.layout.network!;
    const e = s.foe(road[0]!.x, road[0]!.z, 'rusher', 6, net.entries[0]!);
    let steps = 0;
    const walls = spiralWalls(TUNING);
    while (steps++ < 1500 && Math.hypot(e.x, e.z) > 6) {
      s.tick();
      for (const w of walls)
        expect(Math.hypot(e.x - w.x, e.z - w.z)).toBeGreaterThanOrEqual(w.r + e.radius - 0.05);
    }
    expect(Math.hypot(e.x, e.z)).toBeLessThanOrEqual(6);
  });
});

describe('the wave limit', () => {
  /** A director with a one-minute wave of a single enemy that never dies. */
  function director(limit: number) {
    const t = quietTuning();
    t.waves.table = [{ rusher: 1 }, { rusher: 1 }];
    const d = new WaveDirector(t, () => 0.5);
    d.start(1, 'waves', 5, limit);
    return d;
  }
  const spawn = () => true;

  it('ends a wave this long after its last spawn even with enemies alive', () => {
    const d = director(10);
    let r = d.step(0.05, 0, 1, 1, spawn);
    expect(r).toBeNull();
    // One alive, all spawned: nothing until the limit.
    for (let i = 0; i < Math.round(9.5 / 0.05); i++) expect(d.step(0.05, 1, 1, 1, spawn)).toBeNull();
    for (let i = 0; i < 20; i++) {
      r = d.step(0.05, 1, 1, 1, spawn);
      if (r === 'cleared') break;
    }
    expect(r).toBe('cleared');
    expect(d.state).toBe('break');
  });

  it('never ends the last wave of a waves run: that one is won by killing the boss', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 1 }];
    const d = new WaveDirector(t, () => 0.5);
    d.start(1, 'waves', 5, 10);
    d.step(0.05, 0, 1, 1, spawn);
    for (let i = 0; i < 1000; i++) expect(d.step(0.05, 1, 1, 1, spawn)).toBeNull();
    expect(d.state).not.toBe('done');
    expect(d.step(0.05, 0, 1, 1, spawn)).toBe('cleared');
    expect(d.state).toBe('done');
  });

  it('is off by default (the other maps wait for the last enemy)', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 1 }, { rusher: 1 }];
    const d = new WaveDirector(t, () => 0.5);
    d.start(1, 'waves');
    d.step(0.05, 0, 1, 1, spawn);
    for (let i = 0; i < 4000; i++) expect(d.step(0.05, 1, 1, 1, spawn)).toBeNull();
  });

  it('the World hands the limit to the director on The Spiral only', () => {
    const on = new Sim([['a', 'bastion', 0, 0]], true, 'spiral');
    expect(on.w.waveLimitSec).toBe(S.waveLimitSec);
    const off = new Sim([['a', 'bastion', 0, 0]], true, 'coil');
    expect(off.w.waveLimitSec).toBe(Infinity);
  });
});
