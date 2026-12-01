/**
 * Stage 3k in the World (NOTES.md 2026-11-30, "Stage 3k map design, The Coil" and "Stage 3k
 * planning"): enemies spawn outside The Coil's gates, walk the network to the citadel (junctions,
 * one loopback at most, no U-turns), +30% speed on The Coil only, rejoin an inward road after
 * aggro. Stage 3l replaced the spirals with lanes; the crates' zones are in coil3l.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { CITADEL_ID } from '@crossfire/shared/rules/citadel';
import { mapLayout, outsideWall, type MapLayout } from '@crossfire/shared/rules/maps';
import { nearestRoad } from '@crossfire/shared/rules/paths';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage, MapId } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const K = TUNING.maps.coil;
const R = TUNING.ring.holdRadius;
const E = TUNING.enemies;

class SimCoil {
  readonly w: World;
  readonly m: MapLayout;
  now = 0;
  private seq = 0;

  constructor(
    heroes: [string, HeroId, number, number][],
    t: Tuning = quietTuning(),
    map: MapId = 'coil',
    citadel = true,
  ) {
    this.w = new World({ seed: 1, tuning: citadelPowersOff(t) });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, 'waves', citadel, map);
    this.m = mapLayout(map, this.w.t, citadel);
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
      this.w.setInput(h.id, input(this.seq, { aimX: h.x, aimZ: h.z + 5 } as Partial<InputMessage>), this.now);
    this.w.step(this.now);
  }

  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      this.tick();
      each?.();
    }
  }

  /** A risen enemy at (x, z) heading for road node `node`, coming from `prev`. */
  foe(x: number, z: number, kind: EnemyKind, speed: number, node = -1, prev = -1): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = speed;
    e.hp = 100_000;
    e.maxHp = 100_000;
    e.node = node;
    e.prev = prev;
    return e;
  }
}

/**
 * A hero in the inner ring, off every road (the run needs one standing). Stage 3l: at 150°, 10 m
 * out, 5 m from the inner radials (outside the 3 m zone of anything walking them).
 */
const FAR: [string, HeroId, number, number] = ['far', 'bastion', -8.66, 5];

describe('The Coil: spawns and speed', () => {
  it('spawns outside the wave’s gates, on their roads, at The Coil’s speed (×1.3 in 3k; ×1.0 since 3l round 2)', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 9, ranged: 3 }];
    const s = new SimCoil([FAR], t);
    const net = s.m.network!;
    const seen = new Set<SimEnemy>();
    s.run(5, () => {
      for (let i = 0; i < s.w.enemies.count; i++) {
        const e = s.w.enemies.items[i]!;
        if (seen.has(e)) continue;
        seen.add(e);
        const d = Math.hypot(e.x, e.z);
        expect(d).toBeGreaterThanOrEqual(s.m.spawnMin - 1e-6);
        expect(d).toBeLessThanOrEqual(s.m.spawnMax + 1e-6);
        expect(outsideWall(s.m, e.x, e.z)).toBe(true);
        expect(net.entries).toContain(e.node);
        expect(e.speed / e.speedVar).toBeCloseTo(E[e.kind].speed * K.enemySpeedMul, 6);
      }
    });
    expect(seen.size).toBe(12);
  });

  it('the boss gets The Coil’s speed too', () => {
    const t = quietTuning();
    t.waves.table = [{ boss: 1 }];
    const s = new SimCoil([FAR], t);
    s.run(1);
    const b = s.w.enemies.items.slice(0, s.w.enemies.count).find((e) => e.kind === 'boss')!;
    expect(b.speed / b.speedVar).toBeCloseTo(E.boss.speed * K.enemySpeedMul, 6);
  });

  it('only on The Coil: Three gates in Citadel mode keeps its speeds', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 3 }];
    const s = new SimCoil([FAR], t, 'gates');
    s.run(1);
    for (let i = 0; i < s.w.enemies.count; i++) {
      const e = s.w.enemies.items[i]!;
      expect(e.speed / e.speedVar).toBeCloseTo(E[e.kind].speed, 6);
    }
  });

  it('The Coil runs with the citadel off too (2026-12-02, JCCJ)', () => {
    const s = new SimCoil([FAR], quietTuning(), 'coil', false);
    expect(s.w.citadelOn).toBe(false);
    expect(s.w.citadelHp).toBe(0);
  });
});

describe('The Coil: walking the network', () => {
  it('from each gate through the wall, along the roads, to the citadel; at most one loopback', () => {
    for (let gate = 0; gate < 3; gate++) {
      const s = new SimCoil([FAR]);
      const net = s.m.network!;
      const g = s.m.gates[gate]!;
      const e = s.foe(g.nx * (s.m.spawnMin + 1), g.nz * (s.m.spawnMin + 1), 'rusher', 6, net.entries[gate]!);
      let outward = 0;
      let wasUsed = false;
      s.run(120, () => {
        expect(e.targetId).toBe(CITADEL_ID);
        if (e.loopback && !wasUsed) outward++;
        wasUsed = e.loopback;
      });
      expect(outward).toBeLessThanOrEqual(1);
      expect(Math.hypot(e.x, e.z) - R).toBeLessThan(1.5);
      expect(e.node).toBe(-1);
    }
  });

  it('it follows the road: never more than 2.5 m off the nearest road between rows 39 and 19 (3l)', () => {
    const s = new SimCoil([FAR]);
    const net = s.m.network!;
    const e = s.foe(net.x[net.entries[1]!]!, net.z[net.entries[1]!]!, 'rusher', 6, net.entries[1]!);
    let worst = 0;
    s.run(90, () => {
      const r = Math.hypot(e.x, e.z);
      if (r > K.rows.radii[0]! || r < K.rows.radii[2]!) return;
      const q = nearestRoad(net, e.x, e.z);
      const a = net.from[q]!;
      const b = net.to[q]!;
      const dx = net.x[b]! - net.x[a]!;
      const dz = net.z[b]! - net.z[a]!;
      const l2 = dx * dx + dz * dz;
      const u = Math.max(0, Math.min(1, ((e.x - net.x[a]!) * dx + (e.z - net.z[a]!) * dz) / l2));
      worst = Math.max(worst, Math.hypot(net.x[a]! + dx * u - e.x, net.z[a]! + dz * u - e.z));
    });
    expect(worst).toBeLessThan(2.5);
  });

  it('a ranged on an inner radial (3l) still holds about 9 m from the surface', () => {
    const s = new SimCoil([FAR]);
    const net = s.m.network!;
    // Lane 24's point at 0°, where the radial through row 19's gap leads to the citadel.
    let p24 = -1;
    for (let i = 0; i < net.x.length; i++)
      if (Math.abs(net.x[i]! - K.lanesR[2]!) < 1e-6 && Math.abs(net.z[i]!) < 1e-6) p24 = i;
    expect(p24).toBeGreaterThanOrEqual(0);
    const e = s.foe(net.x[p24]!, net.z[p24]!, 'ranged', 4, -1, p24);
    s.run(20);
    const surface = Math.hypot(e.x, e.z) - R;
    expect(surface).toBeGreaterThan(7.5);
    expect(surface).toBeLessThan(10);
    expect(s.w.citadelHp).toBeLessThan(s.w.citadelMaxHp);
  });

  it('after aggro it rejoins the nearest inward road, and carries on to the citadel', () => {
    const s = new SimCoil([FAR]);
    const net = s.m.network!;
    // A point on lane 44 (3k's loop road) at 150° (between gates 90 and 210); the hero 2.5 m
    // inside it, on the same side of row 39 (3l).
    const a = (150 * Math.PI) / 180;
    const px = Math.cos(a) * K.lanesR[0]!;
    const pz = Math.sin(a) * K.lanesR[0]!;
    s.w.addHero('h', 'h', 'bastion');
    // Round 2: the lane is a 3.2 m corridor, so the hero stands 2.5 m along it instead.
    const b = a - 2.5 / K.lanesR[0]!;
    s.hero('h').x = Math.cos(b) * K.lanesR[0]!;
    s.hero('h').z = Math.sin(b) * K.lanesR[0]!;
    const e = s.foe(px, pz, 'rusher', 6, -1);
    s.run(1);
    expect(e.targetId).toBe('h');
    s.hero('h').x = 0;
    s.hero('h').z = -10;
    const ex = e.x;
    const ez = e.z;
    s.tick();
    expect(e.targetId).toBe(CITADEL_ID);
    const q = nearestRoad(net, ex, ez, K.rows.radii);
    expect(e.node).toBe(net.to[q]);
    expect(e.prev).toBe(net.from[q]);
    expect(net.d[e.node]).toBeLessThan(net.d[e.prev]!);
    expect(e.loopback).toBe(false);
  });
});

describe('The Coil: no formation while a ranged walks its road (found in the sim)', () => {
  it('a brute walking another road is no anchor: the ranged reaches its own road point', () => {
    const s = new SimCoil([FAR]);
    const net = s.m.network!;
    // The loop at 40° and 50°: the ranged heads for 30° (clockwise), the brute for 60° (the other way).
    const loopAt = (deg: number) => {
      for (let i = 0; i < net.x.length; i++) {
        const r = Math.hypot(net.x[i]!, net.z[i]!);
        const a = ((((Math.atan2(net.z[i]!, net.x[i]!) * 180) / Math.PI) % 360) + 360) % 360;
        if (Math.abs(r - K.lanesR[0]!) < 1e-6 && Math.abs(a - deg) < 1e-6) return i;
      }
      throw new Error(`no loop point at ${deg}°`);
    };
    const p40 = loopAt(40);
    const p50 = loopAt(50);
    const p30 = loopAt(30);
    const p60 = loopAt(60);
    const r = s.foe(net.x[p40]!, net.z[p40]!, 'ranged', 3, p30, p40);
    s.foe(net.x[p50]!, net.z[p50]!, 'brute', 1, p60, p50);
    let reached = false;
    s.run(8, () => {
      if (Math.hypot(r.x - net.x[p30]!, r.z - net.z[p30]!) <= TUNING.citadel.paths.advanceDist + 0.3)
        reached = true;
    });
    expect(reached).toBe(true);
  });

  it('a ranged ahead of a brute on the same road walks on (the gate jam)', () => {
    const s = new SimCoil([FAR]);
    const net = s.m.network!;
    const g = s.m.gates[0]!;
    const entry = net.entries[0]!;
    const next = net.next[entry]![0]!;
    // Round 2: the gate opens onto the outer lane. The ranged on the lane at gate 90°, a brute
    // 1.2 m behind it in the gate's passage: the ranged walks on along the lane.
    const L0 = K.lanesR[0]!;
    const r = s.foe(g.nx * L0, g.nz * L0, 'ranged', 2, next, entry);
    s.foe(g.nx * (L0 + 1.2), g.nz * (L0 + 1.2), 'brute', 1.5, next, entry);
    s.run(4);
    expect(Math.hypot(r.x - g.nx * L0, r.z - g.nz * L0)).toBeGreaterThan(2.5);
  });
});

describe('The Coil: traffic', () => {
  it('counts the enemies walking each link once per tick', () => {
    const s = new SimCoil([FAR]);
    const net = s.m.network!;
    // Three foes walking the same loop road toward the same point, standing still.
    let road = -1;
    for (let r = 0; r < net.from.length && road < 0; r++)
      if (
        net.cls[r] === 0 &&
        Math.abs(Math.hypot(net.x[net.from[r]!]!, net.z[net.from[r]!]!) - K.lanesR[0]!) < 0.1
      )
        road = r;
    const a = net.from[road]!;
    const b = net.to[road]!;
    for (let i = 0; i < 3; i++) s.foe(net.x[a]!, net.z[a]!, 'rusher', 0, b, a);
    s.tick();
    expect(s.w.traffic[net.link[road]!]).toBe(3);
  });
});
