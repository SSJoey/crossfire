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
  Array.from({ length: 360 / K.rows.gapStepDeg[row]! }, (_, i) =>
    norm(K.rows.gapStartDeg[row]! + i * K.rows.gapStepDeg[row]!),
  );
/** Round 2 (the smaller Coil): the outer row, and 1.6 m either side of it (the lanes' near edges). */
const R0 = K.rows.radii[0]!;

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
    // Round 2: the walk is short, so 30 enemies would bring the citadel down before the last ones
    // arrive (then they stop): it holds for this test.
    s.w.citadelMaxHp = s.w.citadelHp = 1e7;
    const net = s.m.network!;
    const foes: SimEnemy[] = [];
    const kinds: EnemyKind[] = ['rusher', 'brute', 'shield'];
    for (let i = 0; i < 30; i++) {
      const gate = i % 3;
      const g = s.m.gates[gate]!;
      const k = kinds[i % kinds.length]!;
      // From the gate's inner mouth outward, through its passage (round 2: inward is the rows).
      foes.push(s.foe(g.inX + g.nx * (i / 3), g.inZ + g.nz * (i / 3), k, 4, net.entries[gate]!));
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

  it('round 2: normal speed on The Coil (×1.0; the walk is about as long as the other maps’)', () => {
    expect(K.enemySpeedMul).toBe(1);
  });
});

describe('The Coil 3l: the rows block movement, not shots', () => {
  const a = 30 * RAD;
  const at = (r: number) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });

  it('a hero can’t walk through a row', () => {
    const p = at(R0 - 1.6);
    const s = new SimCoil([['h', 'bastion', p.x, p.z], FAR]);
    s.patch.h = { moveX: Math.cos(a), moveZ: Math.sin(a) };
    s.run(3);
    const h = s.hero('h');
    // Round 2: it may sink into the notch between two touching rocks, but stays well short of the row.
    expect(Math.hypot(h.x, h.z)).toBeLessThan(R0 - 1);
  });

  it('a hero’s bolt flies over a row and hits an enemy on the other side', () => {
    const p = at(R0 - 1.6);
    const q = at(R0 + 2.5);
    const s = new SimCoil([['h', 'ember', p.x, p.z], FAR]);
    const e = s.foe(q.x, q.z, 'rusher', 0, -1, -1, 5000);
    s.patch.h = { aimX: q.x, aimZ: q.z, attack: true };
    s.run(3);
    expect(e.hp).toBeLessThan(5000);
  });

  it('an enemy bolt flies over a row too', () => {
    const p = at(R0 - 1.6);
    const q = at(R0 + 2.5);
    const s = new SimCoil([['h', 'bastion', p.x, p.z], FAR]);
    s.foe(q.x, q.z, 'ranged', 0);
    const hp0 = s.hero('h').hp;
    // The hero pulls it with a hit so it shoots at the hero (it stands still, 4.1 m off).
    (
      s.w as unknown as { damageEnemy(e: SimEnemy, a: number, by: string, o: boolean, p: string): void }
    ).damageEnemy(s.w.enemies.items[0]!, 1, 'h', false, '');
    s.run(2.5);
    expect(s.hero('h').hp).toBeLessThan(hp0);
  });
});

describe('The Coil 3l: a chaser across a row goes through a gap (found in the sim)', () => {
  it('an assassin across the outer row reaches its hero (it pressed against the row for 30 minutes)', () => {
    const a = 91 * RAD;
    const h = { x: Math.cos(a) * K.lanesR[1]!, z: Math.sin(a) * K.lanesR[1]! };
    const s = new SimCoil([['h', 'bastion', h.x, h.z]]);
    const e = s.foe(Math.cos(a) * (R0 + 1.6), Math.sin(a) * (R0 + 1.6), 'assassin', 4);
    let closest = Infinity;
    s.run(15, () => {
      closest = Math.min(closest, Math.hypot(e.x - s.hero('h').x, e.z - s.hero('h').z));
    });
    expect(closest).toBeLessThan(2.5);
  });
});

describe('The Coil 3l: no road, beside a row: in through a gap (found in the sim)', () => {
  it('a revenant with no road just outside the inner row (at −150°, no gap) reaches the citadel', () => {
    const a = -150 * RAD;
    const r = K.rows.radii[2]! + 1.1;
    const s = new SimCoil([FAR]);
    const e = s.foe(Math.cos(a) * r, Math.sin(a) * r, 'revenant', 4);
    s.run(20);
    expect(Math.hypot(e.x, e.z) - HOLD).toBeLessThan(2.5);
  });
});

describe('round 2: a road point across a row (found in the sim: an 8-bot run stalled 30 minutes)', () => {
  it('a brute knocked back into the outer lane, still heading for its middle-lane point, goes round through a gap', () => {
    const s = new SimCoil([FAR]);
    s.w.citadelMaxHp = s.w.citadelHp = 1e7;
    const net = s.m.network!;
    const at = (r: number, deg: number) => {
      for (let i = 0; i < net.x.length; i++)
        if (
          Math.abs(Math.hypot(net.x[i]!, net.z[i]!) - r) < 1e-6 &&
          Math.abs(degOf(net.x[i]!, net.z[i]!) - deg) < 1e-6
        )
          return i;
      throw new Error(`no point at ${r} m, ${deg}°`);
    };
    // As in the stalled run: at 24.6 m, 13°, heading for the middle lane's 20° point from its 10°.
    const a = 13 * RAD;
    const e = s.foe(
      Math.cos(a) * 24.6,
      Math.sin(a) * 24.6,
      'brute',
      2,
      at(K.lanesR[1]!, 20),
      at(K.lanesR[1]!, 10),
    );
    s.run(60);
    expect(Math.hypot(e.x, e.z) - HOLD).toBeLessThan(2.5);
  });
});

describe('The Coil 3l: rejoining stays in the lane', () => {
  it('pulled against the outer row from across it, it rejoins its own lane, not the lane across the row', () => {
    const p = { x: Math.cos(30 * RAD) * (R0 + 1.4), z: Math.sin(30 * RAD) * (R0 + 1.4) };
    const h = { x: Math.cos(30 * RAD) * (R0 - 1.6), z: Math.sin(30 * RAD) * (R0 - 1.6) };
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
