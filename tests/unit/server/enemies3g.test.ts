import { describe, expect, it } from 'vitest';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, Sim, TICK_MS, input, quietTuning } from './sim1d';

/** Stage 3g (NOTES.md 2026-11-29, "Stage 3g planning"): flanking, hunting, formations (fleeing undone). */
const B = TUNING.enemies.behaviour;
const RAD = Math.PI / 180;

function gapDeg(a: number, b: number): number {
  return Math.abs(((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) / RAD;
}

function live(w: World): SimEnemy[] {
  return w.enemies.items.slice(0, w.enemies.count);
}

/** A World with one idle hero, stepped until `n` enemies are on the ground (telegraphs count). */
function spawnWave(seed: number, n: number, map: 'field' | 'gates' = 'field'): World {
  const t = quietTuning();
  t.waves.table = [{ rusher: n }, { rusher: n }];
  t.waves.spawnIntervalSec = DT;
  const w = new World({ seed, tuning: t });
  w.addHero('a', 'a', 'bastion');
  w.start(0, 'waves', false, map);
  let now = 0;
  for (let i = 1; w.enemies.count < n && i < 1000; i++) {
    now += TICK_MS;
    w.setInput('a', input(i), now);
    w.step(now);
  }
  return w;
}

describe('flanking: each wave comes from its 2 or 3 sides', () => {
  it('Open field: spawn i sits within spreadDeg of side i mod k', () => {
    const ks = new Set<number>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const w = spawnWave(seed, 24);
      const k = w.flankCount;
      ks.add(k);
      expect(k === 2 || k === 3).toBe(true);
      const es = live(w).sort((a, b) => a.uid - b.uid);
      es.forEach((e, i) => {
        const side = w.flankSides[i % k]!;
        expect(gapDeg(Math.atan2(e.z, e.x), side)).toBeLessThanOrEqual(B.flank.spreadDeg + 1e-6);
        const r = Math.hypot(e.x, e.z);
        expect(r).toBeGreaterThanOrEqual(w.t.waves.spawnRadiusMin - 1e-6);
        expect(r).toBeLessThanOrEqual(w.t.waves.spawnRadiusMax + 1e-6);
      });
    }
    expect([...ks].sort()).toEqual([2, 3]);
  });

  it('Three gates: spawn i comes from gate i mod k, k distinct gates', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = spawnWave(seed, 18, 'gates');
      const k = w.flankCount;
      const gates = w.flankGates.slice(0, k);
      expect(new Set(gates).size).toBe(k);
      const es = live(w).sort((a, b) => a.uid - b.uid);
      es.forEach((e, i) => {
        const g = w.layout.gates[w.flankGates[i % k]!]!;
        expect(gapDeg(Math.atan2(e.z, e.x), g.angle)).toBeLessThanOrEqual(w.t.maps.gates.spawnArcDeg + 1e-6);
      });
    }
  });

  it('the next wave picks its sides again', () => {
    let changed = false;
    for (const seed of [1, 2, 3, 4]) {
      const t = quietTuning();
      t.waves.table = [{ rusher: 1 }, { rusher: 1 }];
      t.waves.spawnIntervalSec = DT;
      const w = new World({ seed, tuning: t });
      w.addHero('a', 'a', 'bastion');
      w.start(0);
      const first = w.flankSides.slice(0, w.flankCount);
      let now = 0;
      for (let i = 1; i < 200 && w.wave < 2; i++) {
        now += TICK_MS;
        w.setInput('a', input(i), now);
        w.step(now);
        for (const e of live(w)) e.hp = 0; // the wave clears at once
      }
      if (w.flankSides.slice(0, w.flankCount).join() !== first.join()) changed = true;
    }
    expect(changed).toBe(true);
  });
});

describe('hunting the downed', () => {
  /** Heroes: a (downed at 10, 0), b and c standing where asked. Rushers hit for 10. */
  function setup(bAt: [number, number], cAt: [number, number] = [-15, 0], t: Tuning = quietTuning()) {
    t.enemies.rusher.damage = 10;
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'bastion'],
        ['c', 'bastion'],
      ],
      t,
    );
    const a = s.hero('a');
    a.x = 10;
    a.z = 0;
    a.status = 'downed';
    a.hp = 0;
    a.bleedOut = 20;
    a.prevStatus = 'downed';
    const b = s.hero('b');
    b.x = bAt[0];
    b.z = bAt[1];
    const c = s.hero('c');
    c.x = cAt[0];
    c.z = cAt[1];
    return { s, a, b, c };
  }

  it('with nobody reviving, a rusher walks to the body, stands over it and never swings', () => {
    const { s, a, b } = setup([-12, 0]);
    const e = s.foe(15, 0, 1000);
    e.speed = 1.75;
    let swung = false;
    for (let i = 0; i < Math.round(5 / DT); i++) {
      s.tick();
      if (e.state === 'winding') swung = true;
    }
    expect(e.targetId).toBe('a');
    expect(Math.hypot(e.x - a.x, e.z - a.z)).toBeLessThan(w(s).t.enemies.rusher.attackReach + 0.3);
    expect(swung).toBe(false);
    expect(a.status).toBe('downed');
    expect(b.hp).toBe(b.maxHp);
  });

  it('a reviver comes first, before a nearer standing hero', () => {
    const { s } = setup([11.5, 0], [16, 2]);
    const e = s.foe(16, 0, 1000);
    s.tick({ b: { revive: true } });
    expect(e.targetId).toBe('b');
  });

  it('a body beyond the hunt radius: the nearest standing hero as before', () => {
    const { s } = setup([-12, 0], [10 + B.hunt.radius + 3, 4]);
    const e = s.foe(10 + B.hunt.radius + 3, 0, 1000);
    s.tick();
    expect(e.targetId).toBe('c');
  });

  it('a taunt still wins over the hunt', () => {
    const { s } = setup([11.5, 0], [16, 2]);
    const e = s.foe(14, 0, 1000);
    e.tauntId = 'c';
    e.tauntT = 5;
    s.tick({ b: { revive: true } });
    expect(e.targetId).toBe('c');
  });

  it('rangeds ignore an unattended body', () => {
    const { s } = setup([-12, 0], [18, 0]);
    const e = s.foe(14, 0, 1000, 'ranged');
    s.tick();
    expect(e.targetId).toBe('c');
  });

  it('the boss never hunts', () => {
    // c (about 1.8 m) is nearer the boss than the reviver b (2.5 m).
    const { s } = setup([11.5, 0], [15.5, 1]);
    const e = s.foe(14, 0, 1000, 'boss');
    s.tick({ b: { revive: true } });
    expect(e.targetId).toBe('c');
  });

  it('citadel on: the hunt ranks above aggro', () => {
    const t = citadelPowersOff(quietTuning());
    t.enemies.rusher.damage = 10;
    const w = new World({ seed: 1, tuning: t });
    for (const id of ['a', 'b', 'c']) w.addHero(id, id, 'bastion');
    w.start(0, 'waves', true);
    const a = w.heroes.get('a')!;
    Object.assign(a, { x: 10, z: 0, status: 'downed', prevStatus: 'downed', hp: 0, bleedOut: 20 });
    Object.assign(w.heroes.get('b')!, { x: 11.5, z: 0 });
    Object.assign(w.heroes.get('c')!, { x: 16, z: 3 });
    const e = w.enemies.spawn(15, 0, 1, t, 'rusher')!;
    Object.assign(e, { state: 'moving', timer: 0, targetable: true, aggroId: 'c', aggroT: 5 });
    w.setInput('a', input(1), TICK_MS);
    w.setInput('b', input(1, { revive: true, aimX: 11.5, aimZ: 5 }), TICK_MS);
    w.setInput('c', input(1, { aimX: 16, aimZ: 8 }), TICK_MS);
    w.step(TICK_MS);
    expect(e.targetId).toBe('b');
  });
});

function w(s: Sim): World {
  return s.w;
}

describe('formation: rangeds hold behind brutes', () => {
  function setup(brute: [number, number], ranged: [number, number]) {
    const t = quietTuning();
    t.enemies.ranged.damage = 0;
    const s = new Sim([['a', 'bastion']], t);
    s.hero('a').x = 10;
    s.hero('a').z = 0;
    const b = s.pin(s.foe(brute[0], brute[1], 1000, 'brute'));
    const r = s.foe(ranged[0], ranged[1], 1000, 'ranged');
    r.speed = 1.75;
    return { s, b, r };
  }

  it('a brute 6 m from the hero: the ranged ends up 9 m out, beyond the brute', () => {
    const { s, r } = setup([10, 6], [14, 8]);
    s.run(6);
    // Spot: on the line hero → brute at max(9, 6 + 2) = 9 m: (10, 9).
    expect(Math.hypot(r.x - 10, r.z - 9)).toBeLessThan(B.formation.arrive + 0.5);
  });

  it('a brute far out: the ranged waits behind it, out of casting reach', () => {
    const { s, r } = setup([10, 14], [13, 19]);
    let cast = false;
    for (let i = 0; i < Math.round(6 / DT); i++) {
      s.tick();
      if (r.state === 'casting') cast = true;
    }
    expect(cast).toBe(false);
    expect(Math.hypot(r.x - 10, r.z - 16)).toBeLessThan(B.formation.arrive + 0.5);
  });

  it('no brute within the formation radius: today’s keep-distance', () => {
    const { s, r } = setup([10, -25], [14, 8]);
    s.run(6);
    const d = Math.hypot(r.x - 10, r.z);
    expect(d).toBeGreaterThanOrEqual(TUNING.enemies.ranged.backOffDist - 0.1);
    expect(d).toBeLessThanOrEqual(TUNING.enemies.ranged.keepDist + 0.2);
    // Not at the brute-line spot (10, 9) it would take with a brute near.
    expect(Math.hypot(r.x - 10, r.z - 9)).toBeGreaterThan(2);
  });
});
