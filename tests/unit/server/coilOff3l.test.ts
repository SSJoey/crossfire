/**
 * The Coil with the citadel off (NOTES.md 2026-12-02, "The Coil with Citadel off", JCCJ):
 * skeletons walk the lanes with Citadel mode's targeting (the 3 m zone, aggro, 3 s out of it,
 * rejoining their lane), then at their road's end go for the nearest standing hero. Nothing
 * attacks the centre; the run ends only on a wipe.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { mapLayout, rowBandOf, type MapLayout } from '@crossfire/shared/rules/maps';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const K = TUNING.maps.coil;
const RAD = Math.PI / 180;
const norm = (a: number) => ((a % 360) + 360) % 360;
const degOf = (x: number, z: number) => norm(Math.atan2(z, x) / RAD);
const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const gapsOf = (row: number) =>
  Array.from({ length: 360 / K.rows.gapStepDeg[row]! }, (_, i) =>
    norm(K.rows.gapStartDeg[row]! + i * K.rows.gapStepDeg[row]!),
  );

class SimOff {
  readonly w: World;
  readonly m: MapLayout;
  now = 0;
  private seq = 0;

  constructor(heroes: [string, HeroId, number, number][], t: Tuning = quietTuning()) {
    this.w = new World({ seed: 1, tuning: t });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, 'waves', false, 'coil');
    this.m = mapLayout('coil', this.w.t, false);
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

/** A hero in the inner ground at 150°, 10 m out, off the inner radials. */
const FAR: [string, HeroId, number, number] = ['far', 'bastion', -8.66, 5];

describe('The Coil with the citadel off', () => {
  it('runs with the citadel off, and spawns walk the gates’ roads', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 6 }];
    const s = new SimOff([FAR], t);
    expect(s.w.citadelOn).toBe(false);
    const net = s.m.network!;
    const seen = new Set<SimEnemy>();
    s.run(4, () => {
      for (let i = 0; i < s.w.enemies.count; i++) {
        const e = s.w.enemies.items[i]!;
        if (seen.has(e) || e.state === 'telegraph') continue;
        seen.add(e);
        expect(net.entries).toContain(e.node);
      }
    });
    expect(seen.size).toBe(6);
  });

  it('a rusher from a gate walks the lanes (each row at a gap), then goes for the hero', () => {
    const s = new SimOff([FAR]);
    const g = s.m.gates[0]!;
    const e = s.foe(g.inX, g.inZ, 'rusher', 6, s.m.network!.entries[0]!);
    let band = rowBandOf(s.m, e.x, e.z);
    const rows: number[] = [];
    let reached = false;
    s.run(40, () => {
      const b = rowBandOf(s.m, e.x, e.z);
      if (b !== band) {
        const row = K.rows.radii.length - band;
        const off =
          Math.min(...gapsOf(row).map((q) => angDiff(q, degOf(e.x, e.z)))) * RAD * K.rows.radii[row]!;
        expect(off).toBeLessThan(K.rows.gapWidth / 2);
        rows.push(row);
        band = b;
      }
      // On the outer and middle lanes it walks its road: no hero target (the road ends at the
      // inner lane's gap, where it turns to the hero).
      if (band >= 2) expect(e.targetId).toBeNull();
      if (Math.hypot(e.x - s.hero('far').x, e.z - s.hero('far').z) < 2) reached = true;
    });
    expect(rows).toEqual([0, 1, 2]);
    expect(reached).toBe(true);
    expect(e.targetId).toBe('far');
  });

  it('a hero within 3 m on a lane pulls it off its road; 3 s out of the zone, it rejoins its lane', () => {
    const L1 = K.lanesR[1]!;
    const a = 120 * RAD;
    const b = a + 2.5 / L1;
    const s = new SimOff([FAR, ['h', 'bastion', Math.cos(b) * L1, Math.sin(b) * L1]]);
    const e = s.foe(Math.cos(a) * L1, Math.sin(a) * L1, 'rusher', 0, 0, -1);
    // A road point in its lane, so it counts as on a road.
    const net = s.m.network!;
    let p = 0;
    for (let i = 0; i < net.x.length; i++)
      if (
        Math.abs(Math.hypot(net.x[i]!, net.z[i]!) - L1) < 1e-6 &&
        Math.abs(degOf(net.x[i]!, net.z[i]!) - 130) < 1e-6
      )
        p = i;
    e.node = p;
    s.tick();
    expect(e.targetId).toBe('h');
    s.hero('h').x = 0;
    s.hero('h').z = -9;
    s.run(TUNING.citadel.aggroOutSec + 0.3);
    expect(e.targetId).toBeNull();
    expect(rowBandOf(s.m, net.x[e.prev]!, net.z[e.prev]!)).toBe(rowBandOf(s.m, e.x, e.z));
  });

  it('a ranged walking its road casts at nothing', () => {
    const s = new SimOff([FAR]);
    const g = s.m.gates[1]!;
    const e = s.foe(g.inX, g.inZ, 'ranged', 4, s.m.network!.entries[1]!);
    s.run(12, () => {
      if (e.targetId === null) expect(e.state).toBe('moving');
    });
    expect(s.w.enemyBolts.count === 0 || e.targetId !== null).toBe(true);
  });

  it('no citadel: nothing to fall; the run ends only on a wipe', () => {
    const s = new SimOff([FAR]);
    expect(s.w.citadelHp).toBe(0);
    s.run(2);
    expect(s.w.result).toBeNull();
  });
});
