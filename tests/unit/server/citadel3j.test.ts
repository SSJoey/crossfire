/**
 * Stage 3j in the World (NOTES.md 2026-11-30, "Citadel fixes planned"): roads, the threat radius,
 * rejoining a road after aggro, the repair at a wave's end and the longer break. Citadel mode
 * only; normal mode is checked in normal3j.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { CITADEL_ID } from '@crossfire/shared/rules/citadel';
import { mapLayout, type MapLayout } from '@crossfire/shared/rules/maps';
import { nearestOnNetwork, routeFrom } from '@crossfire/shared/rules/paths';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage, MapId } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const C = TUNING.citadel;
const P = C.paths;
const R = TUNING.ring.holdRadius;
const RAD = Math.PI / 180;

/** A World with the citadel on, on a chosen map: heroes placed by hand, inputs every tick. */
class Sim3j {
  readonly w: World;
  readonly m: MapLayout;
  now = 0;
  private seq = 0;
  readonly patch: Record<string, Partial<InputMessage>> = {};

  constructor(
    heroes: [string, HeroId, number, number][],
    t: Tuning = quietTuning(),
    map: MapId = 'field',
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

  /** A risen enemy at (x, z), on road node `node` (−1: none); `speed` 0 keeps it in place. */
  foe(x: number, z: number, kind: EnemyKind = 'rusher', speed?: number, node = -1, hp = 10_000): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    if (speed !== undefined) e.speed = speed;
    e.hp = hp;
    e.maxHp = hp;
    e.node = node;
    return e;
  }

  /** Road `side`'s nodes, from its start to the surface. */
  route(side: number): number[] {
    const net = this.m.network!;
    return routeFrom(net, net.entries[side]!);
  }

  at(node: number): { x: number; z: number } {
    const net = this.m.network!;
    return { x: net.x[node]!, z: net.z[node]! };
  }
}

/** A hero far from road 0 (the 90° side), the one the tests walk (the run needs one standing). */
const FAR: [string, HeroId, number, number] = ['far', 'bastion', 0, -12];

/** The closest an enemy came to (x, z) over a run. */
function closest(s: Sim3j, e: SimEnemy, seconds: number, x: number, z: number): number {
  let best = Infinity;
  s.run(seconds, () => {
    best = Math.min(best, Math.hypot(e.x - x, e.z - z));
  });
  return best;
}

describe('enemies walk the road', () => {
  it('Open field: a rusher on road 0 passes every bend, then reaches the citadel', () => {
    const s = new Sim3j([FAR]);
    const r = s.route(0);
    const start = s.at(r[0]!);
    const e = s.foe(start.x, start.z, 'rusher', 4, r[0]!);
    const best = r.slice(1, -1).map(() => Infinity);
    s.run(40, () => {
      r.slice(1, -1).forEach((n, k) => {
        const p = s.at(n);
        best[k] = Math.min(best[k]!, Math.hypot(e.x - p.x, e.z - p.z));
      });
      expect(e.targetId).toBe(CITADEL_ID);
    });
    for (const b of best) expect(b).toBeLessThanOrEqual(P.advanceDist + 0.3);
    expect(Math.hypot(e.x, e.z) - R).toBeLessThan(1.5);
    expect(e.node).toBe(-1);
  });

  it('the boss follows a road too', () => {
    const s = new Sim3j([FAR]);
    const r = s.route(0);
    const start = s.at(r[0]!);
    const e = s.foe(start.x, start.z, 'boss', 4, r[0]!);
    const bend = s.at(r[1]!);
    expect(closest(s, e, 12, bend.x, bend.z)).toBeLessThanOrEqual(P.advanceDist + 0.5);
  });

  it('a ranged skeleton walks the road and still holds about 9 m from the surface', () => {
    const s = new Sim3j([FAR]);
    const r = s.route(0);
    const start = s.at(r[0]!);
    const e = s.foe(start.x, start.z, 'ranged', 4, r[0]!);
    const bend = s.at(r[1]!);
    expect(closest(s, e, 30, bend.x, bend.z)).toBeLessThanOrEqual(P.advanceDist + 0.3);
    const surface = Math.hypot(e.x, e.z) - R;
    expect(surface).toBeGreaterThan(7.5);
    expect(surface).toBeLessThan(10);
    expect(s.w.citadelHp).toBeLessThan(s.w.citadelMaxHp);
  });

  it('Three gates: through the gate, then the road inside it', () => {
    const s = new Sim3j([FAR], quietTuning(), 'gates');
    const r = s.route(0);
    const g = s.m.gates[0]!;
    const e = s.foe(g.nx * 46, g.nz * 46, 'rusher', 4, r[0]!);
    // The template's 27 m bend, turned to the gate.
    const p = P.template.find((q) => q.r === 27)!;
    const a = g.angle + p.deg * RAD;
    expect(closest(s, e, 30, Math.cos(a) * 27, Math.sin(a) * 27)).toBeLessThanOrEqual(P.advanceDist + 0.3);
  });

  it('an enemy placed with no road (node −1) walks straight in, as before 3j', () => {
    const s = new Sim3j([FAR]);
    const e = s.foe(9, 0, 'rusher', 4);
    let last = Math.hypot(e.x, e.z);
    let grew = false;
    s.run(6, () => {
      const d = Math.hypot(e.x, e.z);
      if (d > last + 0.02) grew = true;
      last = d;
    });
    expect(grew).toBe(false);
  });
});

describe('spawns sit at the road mouths of the wave’s sides', () => {
  it('Open field: 2 or 3 of the 3 sides; each spawn within 2 m of its side’s mouth, on that road', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 12 }];
    const s = new Sim3j([FAR], t);
    const net = s.m.network!;
    expect(s.w.flankCount).toBeGreaterThanOrEqual(2);
    expect(s.w.flankCount).toBeLessThanOrEqual(3);
    const used = new Set(s.w.flankGates.slice(0, s.w.flankCount));
    const seen = new Set<SimEnemy>();
    s.run(5, () => {
      for (let i = 0; i < s.w.enemies.count; i++) {
        const e = s.w.enemies.items[i]!;
        if (e.state !== 'telegraph' || seen.has(e)) continue;
        seen.add(e);
        const side = net.entries.findIndex(
          (n) => Math.hypot(e.x - net.x[n]!, e.z - net.z[n]!) <= P.mouthJitter + 1e-6,
        );
        expect(side).toBeGreaterThanOrEqual(0);
        expect(used.has(side)).toBe(true);
        expect(e.node).toBe(net.entries[side]);
      }
    });
    expect(seen.size).toBe(12);
  });

  it('Three gates: outside the wave’s gates, on their roads', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 12 }];
    const s = new Sim3j([FAR], t, 'gates');
    const net = s.m.network!;
    const seen = new Set<SimEnemy>();
    s.run(5, () => {
      for (let i = 0; i < s.w.enemies.count; i++) {
        const e = s.w.enemies.items[i]!;
        if (e.state !== 'telegraph' || seen.has(e)) continue;
        seen.add(e);
        const d = Math.hypot(e.x, e.z);
        expect(d).toBeGreaterThanOrEqual(s.m.spawnMin - 1e-6);
        expect(d).toBeLessThanOrEqual(s.m.spawnMax + 1e-6);
        expect(net.entries).toContain(e.node);
      }
    });
    expect(seen.size).toBe(12);
  });
});

describe('the threat radius (5 m; 3 m since 3l) replaces "in the way"', () => {
  it('a standing hero within the edge gap pulls the enemy, behind it too; beyond, no', () => {
    const near = new Sim3j([['h', 'bastion', 10 + 0.45 + 0.5 + C.threatGap - 0.1, 0], FAR]);
    const a = near.foe(10, 0, 'rusher', 0);
    near.tick();
    expect(a.targetId).toBe('h');
    expect(a.aggroId).toBe('h');
    expect(a.aggroT).toBeGreaterThan(C.aggroSec - 0.1);
    const far = new Sim3j([['h', 'bastion', 10 + 0.45 + 0.5 + C.threatGap + 0.2, 0], FAR]);
    const b = far.foe(10, 0, 'rusher', 0);
    far.tick();
    expect(b.targetId).toBe(CITADEL_ID);
  });

  it('the aggro is renewed while in range, and holds out to the leash once out of it (3l: 10 m, for up to 3 s)', () => {
    const s = new Sim3j([['h', 'bastion', 13, 0], FAR]);
    const e = s.foe(10, 0, 'rusher', 0);
    s.run(3);
    expect(e.targetId).toBe('h');
    expect(e.aggroT).toBeGreaterThan(C.aggroSec - 0.1);
    // Out of the threat, inside the leash: the timer runs down, the target stays.
    s.hero('h').x = 10 + C.aggroLeash - 1;
    s.run(1);
    expect(e.targetId).toBe('h');
    expect(e.aggroT).toBeLessThan(C.aggroSec - 0.9);
    // Past the leash: back to the citadel.
    s.hero('h').x = 10 + C.aggroLeash + 0.5;
    s.tick();
    expect(e.targetId).toBe(CITADEL_ID);
  });

  it('the bone priest is exempt', () => {
    const s = new Sim3j([['h', 'bastion', 12, 0], FAR]);
    const e = s.foe(10, 0, 'priest', 0);
    s.tick();
    expect(e.targetId).toBe(CITADEL_ID);
  });

  it('a taunt still beats the threat', () => {
    const s = new Sim3j([['h', 'bastion', 12, 0], ['b', 'bastion', 10, 8], FAR]);
    const e = s.foe(10, 0, 'rusher', 0);
    e.tauntId = 'b';
    e.tauntT = 4;
    s.tick();
    expect(e.targetId).toBe('b');
  });

  it('hunting the downed still ranks above the threat', () => {
    const s = new Sim3j([['h', 'bastion', 13, 0], ['d', 'ember', 10, 3], FAR]);
    const d = s.hero('d');
    d.status = 'downed';
    d.hp = 0;
    d.bleedOut = 30;
    const e = s.foe(10, 0, 'rusher', 0);
    s.tick();
    expect(e.targetId).toBe('d');
  });
});

describe('rejoining the road when aggro ends', () => {
  it('heads for the far end of the nearest road, then carries on to the citadel', () => {
    const s = new Sim3j([FAR]);
    const net = s.m.network!;
    const r = s.route(0);
    const p = s.at(r[2]!);
    // A hero 3 m off the road's bend pulls the enemy off it (4 m before 3l's 3 m zone).
    s.w.addHero('h', 'h', 'bastion');
    s.hero('h').x = p.x + 3;
    s.hero('h').z = p.z;
    const e = s.foe(p.x, p.z, 'rusher', 4, r[3]!);
    s.run(2);
    expect(e.targetId).toBe('h');
    // The hero leaves: past the leash, the enemy goes back to the road.
    s.hero('h').x = 40;
    s.hero('h').z = -30;
    const px = e.x;
    const pz = e.z;
    s.tick();
    expect(e.targetId).toBe(CITADEL_ID);
    expect(e.node).toBe(nearestOnNetwork(net, px, pz));
    expect(e.node).not.toBe(-1);
    s.run(25);
    expect(Math.hypot(e.x, e.z) - R).toBeLessThan(1.5);
  });
});

describe('the citadel between waves', () => {
  it('a wave’s end repairs 5% of max health (10% in 3j), on the event too; none with the citadel off', () => {
    const t = quietTuning();
    t.waves.table = [{}, {}];
    for (const on of [true, false]) {
      const s = new Sim3j([FAR], t, 'field', on);
      if (on) s.w.citadelHp = 1000;
      let repair: number | undefined | null = null;
      s.run(1, () => {
        for (const ev of s.w.events)
          if (ev.type === 'waveCleared' && repair === null) repair = ev.citadelRepair;
      });
      expect(repair).toBe(on ? 100 : undefined);
      if (on) expect(s.w.citadelHp).toBe(1100);
    }
  });

  it('the repair stops at max health', () => {
    const t = quietTuning();
    t.waves.table = [{}, {}];
    const s = new Sim3j([FAR], t);
    s.w.citadelHp = s.w.citadelMaxHp - 50;
    let repair: number | undefined;
    s.run(1, () => {
      for (const ev of s.w.events) if (ev.type === 'waveCleared') repair ??= ev.citadelRepair;
    });
    expect(repair).toBe(50);
    expect(s.w.citadelHp).toBe(s.w.citadelMaxHp);
  });

  it('the break is 6 s with the citadel on, 2 s with it off', () => {
    const t = quietTuning();
    t.waves.table = [{}, {}, {}];
    for (const on of [true, false]) {
      const s = new Sim3j([FAR], t, 'field', on);
      let cleared = -1;
      let started = -1;
      let tick = 0;
      s.run(10, () => {
        tick++;
        for (const ev of s.w.events) {
          if (ev.type === 'waveCleared' && cleared < 0) cleared = tick;
          if (ev.type === 'waveStarted' && started < 0 && cleared >= 0) started = tick;
        }
      });
      expect((started - cleared) * DT).toBeCloseTo(on ? C.breakSec : TUNING.waves.breakSec, 0);
    }
  });
});

describe('the gate jam (found in the sim; fixed in both modes, JCCJ 2026-11-30)', () => {
  for (const citadel of [true, false]) {
    it(`a ranged in a gate's passage walks on in, past a brute still outside (citadel ${citadel ? 'on' : 'off'})`, () => {
      const s = new Sim3j([['h', 'bastion', 0, -20]], quietTuning(), 'gates', citadel);
      const ap = s.m.wall!.apothem;
      s.foe(0, ap + 2, 'brute', 0);
      const r = s.foe(0, ap - 0.4, 'ranged', 3);
      s.run(1);
      expect(Math.hypot(r.x, r.z)).toBeLessThan(ap - 2);
    });
  }
});
