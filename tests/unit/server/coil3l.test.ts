/**
 * Stage 3l in the World (NOTES.md 2026-12-01, "Stage 3l planning"): on The Coil, enemies walk
 * the lanes and pass the rock rows only at gaps, every one reaches the citadel (no stalls), the
 * rows block heroes but not shots (JCCJ answer 4), rejoining stays in the lane, crates land in all
 * four zones, and the ×1.3 speed stays.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { CITADEL_ID } from '@crossfire/shared/rules/citadel';
import { mapLayout, outsideWall, rowBandOf, type MapLayout } from '@crossfire/shared/rules/maps';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const K = TUNING.maps.coil;
const HOLD = TUNING.ring.holdRadius;
const RAD = Math.PI / 180;
const norm = (a: number) => ((a % 360) + 360) % 360;
const degOf = (x: number, z: number) => norm(Math.atan2(z, x) / RAD);
const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const gapsOf = (row: number) =>
  Array.from({ length: 6 }, (_, i) => norm(K.rows.gapStartDeg[row]! + i * K.rows.gapStepDeg));

class SimCoil {
  readonly w: World;
  readonly m: MapLayout;
  now = 0;
  private seq = 0;
  readonly patch: Record<string, Partial<InputMessage>> = {};

  constructor(heroes: [string, HeroId, number, number][], t: Tuning = quietTuning()) {
    this.w = new World({ seed: 1, tuning: citadelPowersOff(t) });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, 'waves', true, 'coil');
    this.m = mapLayout('coil', this.w.t, true);
    for (const [id, , x, z] of heroes) {
      const h = this.w.heroes.get(id)!;
      h.x = x;
      h.z = z;
    }
  }

  hero(id: string) {
    return this.w.heroes.get(id)!;
  }

  tick(): void {
    this.now += TICK_MS;
    this.seq++;
    for (const h of this.w.heroes.values())
      this.w.setInput(
        h.id,
        input(this.seq, { aimX: h.x, aimZ: h.z + 5, ...(this.patch[h.id] ?? {}) }),
        this.now,
      );
    this.w.step(this.now);
  }

  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      this.tick();
      each?.();
    }
  }

  foe(x: number, z: number, kind: EnemyKind, speed: number, node = -1, prev = -1, hp = 100_000): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = speed;
    e.hp = hp;
    e.maxHp = hp;
    e.node = node;
    e.prev = prev;
    return e;
  }
}

/** A hero in the inner ground at 150°, 10 m out: 5 m from the inner radials (the run needs one standing). */
const FAR: [string, HeroId, number, number] = ['far', 'bastion', -8.66, 5];

describe('The Coil 3l: walking the lanes', () => {
  it('from each gate to the citadel, crossing each row only at a gap', () => {
    for (let gate = 0; gate < 3; gate++) {
      const s = new SimCoil([FAR]);
      const net = s.m.network!;
      const g = s.m.gates[gate]!;
      const e = s.foe(g.inX, g.inZ, 'rusher', 6, net.entries[gate]!);
      let band = rowBandOf(s.m, e.x, e.z);
      const crossings: number[] = [];
      s.run(40, () => {
        expect(e.targetId).toBe(CITADEL_ID);
        const b = rowBandOf(s.m, e.x, e.z);
        if (b !== band) {
          expect(b).toBe(band - 1);
          const row = K.rows.radii.length - band;
          const a = degOf(e.x, e.z);
          // Within the gap's half-width of a gap's angle.
          const off = Math.min(...gapsOf(row).map((q) => angDiff(q, a))) * RAD * K.rows.radii[row]!;
          expect(off).toBeLessThan(K.rows.gapWidth / 2);
          crossings.push(row);
          band = b;
        }
      });
      expect(crossings).toEqual([0, 1, 2]);
      expect(Math.hypot(e.x, e.z) - HOLD).toBeLessThan(1.5);
    }
  });

  it('a whole crowd from all three gates reaches the citadel: no enemy stalls', () => {
    const s = new SimCoil([FAR]);
    const net = s.m.network!;
    const foes: SimEnemy[] = [];
    const kinds: EnemyKind[] = ['rusher', 'brute', 'shield'];
    for (let i = 0; i < 30; i++) {
      const gate = i % 3;
      const g = s.m.gates[gate]!;
      const k = kinds[i % kinds.length]!;
      foes.push(s.foe(g.inX - g.nx * (i / 3), g.inZ - g.nz * (i / 3), k, 4, net.entries[gate]!));
    }
    s.run(90);
    for (const e of foes) expect(Math.hypot(e.x, e.z) - HOLD).toBeLessThan(2.5);
  });

  it('the boss fits every gap: it reaches the citadel too', () => {
    const s = new SimCoil([FAR]);
    const net = s.m.network!;
    const g = s.m.gates[1]!;
    const e = s.foe(g.inX, g.inZ, 'boss', 5, net.entries[1]!);
    s.run(60);
    // The boss stops at its swing reach, a little farther out than the small kinds.
    expect(Math.hypot(e.x, e.z) - HOLD).toBeLessThan(3);
  });

  it('×1.3 speed at spawn stays on The Coil', () => {
    expect(K.enemySpeedMul).toBe(1.3);
  });
});

describe('The Coil 3l: the rows block movement, not shots', () => {
  const a = 30 * RAD;
  const at = (r: number) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });

  it('a hero can’t walk through a row', () => {
    const p = at(36.5);
    const s = new SimCoil([['h', 'bastion', p.x, p.z], FAR]);
    s.patch.h = { moveX: Math.cos(a), moveZ: Math.sin(a) };
    s.run(3);
    const h = s.hero('h');
    expect(Math.hypot(h.x, h.z)).toBeLessThan(39 - K.rows.circleR - h.radius + 0.05);
  });

  it('a hero’s bolt flies over a row and hits an enemy on the other side', () => {
    const p = at(35.5);
    const q = at(42);
    const s = new SimCoil([['h', 'ember', p.x, p.z], FAR]);
    const e = s.foe(q.x, q.z, 'rusher', 0, -1, -1, 5000);
    s.patch.h = { aimX: q.x, aimZ: q.z, attack: true };
    s.run(3);
    expect(e.hp).toBeLessThan(5000);
  });

  it('an enemy bolt flies over a row too', () => {
    const p = at(35.5);
    const q = at(43);
    const s = new SimCoil([['h', 'bastion', p.x, p.z], FAR]);
    s.foe(q.x, q.z, 'ranged', 0);
    const hp0 = s.hero('h').hp;
    // The hero pulls it with a hit so it shoots at the hero (it stands still, 7.5 m off).
    (
      s.w as unknown as { damageEnemy(e: SimEnemy, a: number, by: string, o: boolean, p: string): void }
    ).damageEnemy(s.w.enemies.items[0]!, 1, 'h', false, '');
    s.run(2.5);
    expect(s.hero('h').hp).toBeLessThan(hp0);
  });
});

describe('The Coil 3l: a chaser across a row goes through a gap (found in the sim)', () => {
  it('an assassin across row 39 reaches its hero (it pressed against the row for 30 minutes)', () => {
    const a = 91 * RAD;
    const h = { x: Math.cos(a) * 36, z: Math.sin(a) * 36 };
    const s = new SimCoil([['h', 'bastion', h.x, h.z]]);
    const e = s.foe(Math.cos(a) * 40.6, Math.sin(a) * 40.6, 'assassin', 4);
    let closest = Infinity;
    s.run(15, () => {
      closest = Math.min(closest, Math.hypot(e.x - s.hero('h').x, e.z - s.hero('h').z));
    });
    expect(closest).toBeLessThan(2.5);
  });
});

describe('The Coil 3l: no road, beside a row: in through a gap (found in the sim)', () => {
  it('a revenant with no road just outside row 19 (at −169°, no gap) reaches the citadel', () => {
    const a = -169 * RAD;
    const s = new SimCoil([FAR]);
    const e = s.foe(Math.cos(a) * 20.3, Math.sin(a) * 20.3, 'revenant', 4);
    s.run(20);
    expect(Math.hypot(e.x, e.z) - HOLD).toBeLessThan(2.5);
  });
});

describe('The Coil 3l: rejoining stays in the lane', () => {
  it('pulled against row 39 from across it, it rejoins its own lane (44), not the lane across the row', () => {
    const p = { x: Math.cos(30 * RAD) * 40.4, z: Math.sin(30 * RAD) * 40.4 };
    const h = { x: Math.cos(30 * RAD) * 37.4, z: Math.sin(30 * RAD) * 37.4 };
    const s = new SimCoil([['h', 'bastion', h.x, h.z], FAR]);
    const e = s.foe(p.x, p.z, 'rusher', 0);
    (
      s.w as unknown as { damageEnemy(e: SimEnemy, a: number, by: string, o: boolean, p: string): void }
    ).damageEnemy(e, 1, 'h', false, '');
    s.tick();
    expect(e.targetId).toBe('h');
    s.run(TUNING.citadel.aggroOutSec + 0.3);
    expect(e.targetId).toBe(CITADEL_ID);
    const net = s.m.network!;
    expect(rowBandOf(s.m, net.x[e.prev]!, net.z[e.prev]!)).toBe(3);
  });
});

describe('The Coil 3l: crates in all four zones', () => {
  it('crates land in all four zones, clear of solids, inside the wall', () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 0.5;
    t.pickups.crateIntervalMinSec = 0.5;
    t.pickups.crateIntervalMaxSec = 0.5;
    const s = new SimCoil([FAR], t);
    const zones = [0, 0, 0, 0];
    s.run(120, () => {
      while (s.w.crates.count > 0) {
        const c = s.w.crates.items[0]!;
        const r = Math.hypot(c.x, c.z);
        expect(r).toBeGreaterThanOrEqual(HOLD + K.crate.citadelGap - 1e-6);
        expect(outsideWall(s.m, c.x, c.z)).toBe(false);
        for (const o of s.m.obstacles) expect(Math.hypot(c.x - o.x, c.z - o.z)).toBeGreaterThanOrEqual(o.r);
        zones[rowBandOf(s.m, c.x, c.z)]!++;
        s.w.crates.release(0);
      }
    });
    for (const n of zones) expect(n).toBeGreaterThan(0);
  });
});
