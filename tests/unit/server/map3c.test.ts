/**
 * Stage 3c: the gate map in the World (NOTES.md 2026-11-21, "Stage 3c planning").
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { inGateSpan, mapLayout, outsideWall, type MapLayout } from '@crossfire/shared/rules/maps';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, GameMode, InputMessage, MapId } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { simulateRun } from '../../../tools/sim/runner';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const G = TUNING.maps.gates;

/** A World on a chosen map: heroes placed by hand, inputs every tick. */
class MapSim {
  readonly w: World;
  readonly m: MapLayout;
  now = 0;
  private seq = 0;
  readonly patch: Record<string, Partial<InputMessage>> = {};

  constructor(
    heroes: [string, HeroId, number, number][],
    t: Tuning = quietTuning(),
    map: MapId = 'gates',
    citadel = false,
    mode: GameMode = 'waves',
  ) {
    this.w = new World({ seed: 1, tuning: citadelPowersOff(t) });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, mode, citadel, map);
    // Stage 3j: a Citadel run has its own (×1.5) layout.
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

  run(seconds: number, each?: () => unknown): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      this.tick();
      if (each?.() === true) return;
    }
  }

  foe(x: number, z: number, kind: EnemyKind = 'rusher', speed?: number, hp = 10_000): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    if (speed !== undefined) e.speed = speed;
    e.hp = hp;
    e.maxHp = hp;
    return e;
  }
}

/** Polar point (degrees, metres). */
function at(deg: number, r: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

/** Records every enemy crossing of the wall line; fails a crossing outside a gate. */
class CrossingWatch {
  private side = new Map<number, boolean>();
  crossings = 0;
  bad: string[] = [];

  constructor(private readonly m: MapLayout) {}

  check(w: World): void {
    for (let i = 0; i < w.enemies.count; i++) {
      const e = w.enemies.items[i]!;
      if (e.hp <= 0 || e.state === 'telegraph') continue;
      const out = outsideWall(this.m, e.x, e.z);
      const was = this.side.get(e.uid);
      if (was !== undefined && was !== out) {
        this.crossings++;
        if (!inGateSpan(this.m, e.x, e.z, -0.05))
          this.bad.push(`${e.kind} #${e.uid} at (${e.x.toFixed(2)}, ${e.z.toFixed(2)})`);
      }
      this.side.set(e.uid, out);
    }
  }
}

describe('the World on map 1 is unchanged', () => {
  it('start() without a map is Open field: its obstacle list is the arena list', () => {
    const w = new World({ seed: 1, tuning: quietTuning() });
    w.addHero('a', 'a', 'ember');
    w.start(0, 'waves', false);
    expect(w.map).toBe('field');
    expect(w.obstacles).toBe(w.t.arena.obstacles);
  });

  it('the same seed gives the same run on field with and without the map argument', () => {
    const run = (withMap: boolean) => {
      const t = structuredClone(TUNING);
      const w = new World({ seed: 5, tuning: t });
      w.addHero('a', 'a', 'bastion');
      if (withMap) w.start(0, 'waves', false, 'field');
      else w.start(0, 'waves', false);
      let now = 0;
      for (let i = 0; i < 20 * 20; i++) {
        now += TICK_MS;
        w.setInput('a', input(i + 1), now);
        w.step(now);
      }
      const pos: number[] = [];
      for (let i = 0; i < w.enemies.count; i++) pos.push(w.enemies.items[i]!.x, w.enemies.items[i]!.z);
      return pos;
    };
    expect(run(true)).toEqual(run(false));
  });
});

describe('Three gates: spawns, crates and starts', () => {
  it('the World uses the gates layout', () => {
    const s = new MapSim([['a', 'ember', 0, 4]]);
    expect(s.w.map).toBe('gates');
    expect(s.w.obstacles).toBe(s.m.obstacles);
  });

  it('every spawn is outside the wall, by a gate, clear of every solid', () => {
    const t = structuredClone(TUNING);
    t.ring.drainPerSec = 0;
    t.enemies.rusher.damage = 0;
    const w = new World({ seed: 3, tuning: t });
    w.addHero('a', 'a', 'bastion');
    w.start(0, 'waves', false, 'gates');
    const m = mapLayout('gates', t);
    const seen = new Set<number>();
    let now = 0;
    for (let i = 0; i < 40 * 20; i++) {
      now += TICK_MS;
      w.setInput('a', input(i + 1), now);
      w.step(now);
      for (let k = 0; k < w.enemies.count; k++) {
        const e = w.enemies.items[k]!;
        if (e.state !== 'telegraph' || seen.has(e.uid)) continue;
        seen.add(e.uid);
        expect(outsideWall(m, e.x, e.z)).toBe(true);
        for (const o of m.obstacles) expect(Math.hypot(e.x - o.x, e.z - o.z)).toBeGreaterThan(o.r + e.radius);
      }
    }
    // At least all of wave 1 (10 rushers at 1 player since the waves × 1.3 was undone, 2026-11-29).
    expect(seen.size).toBeGreaterThanOrEqual(10);
  });

  it('hero starts and crates never sit inside a solid', () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 0.1;
    t.pickups.crateIntervalMinSec = 0.2;
    t.pickups.crateIntervalMaxSec = 0.3;
    const w = new World({ seed: 2, tuning: t });
    for (let i = 0; i < 8; i++) w.addHero(`h${i}`, `h${i}`, 'ember');
    w.start(0, 'waves', false, 'gates');
    const m = mapLayout('gates', t);
    for (const h of w.heroes.values())
      for (const o of m.obstacles) expect(Math.hypot(h.x - o.x, h.z - o.z)).toBeGreaterThan(o.r + h.radius);
    let now = 0;
    let crates = 0;
    for (let i = 0; i < 60 * 20; i++) {
      now += TICK_MS;
      for (const h of w.heroes.values()) w.setInput(h.id, input(i + 1), now);
      w.step(now);
      for (let k = 0; k < w.crates.count; k++) {
        const c = w.crates.items[k]!;
        crates++;
        expect(outsideWall(m, c.x, c.z)).toBe(false);
        for (const o of m.obstacles)
          expect(Math.hypot(c.x - o.x, c.z - o.z)).toBeGreaterThanOrEqual(o.r + t.pickups.grabRadius);
      }
    }
    expect(crates).toBeGreaterThan(0);
  });
});

describe('Three gates: enemies come in only through the gates', () => {
  it('a rusher by each gate, and one between gates, reaches a hero at the centre', () => {
    for (const deg of [90, 210, 330, 30, 150, 270]) {
      const s = new MapSim([['a', 'bastion', 0, 3.6]]);
      const watch = new CrossingWatch(s.m);
      const [x, z] = at(deg, 31);
      const e = s.foe(x, z, 'rusher', 4);
      let reached = false;
      s.run(30, () => {
        watch.check(s.w);
        if (Math.hypot(e.x - s.hero('a').x, e.z - s.hero('a').z) < 2) reached = true;
        return reached;
      });
      expect(reached, `from ${deg}°`).toBe(true);
      expect(watch.bad, `from ${deg}°`).toEqual([]);
      expect(watch.crossings, `from ${deg}°`).toBeGreaterThanOrEqual(1);
    }
  });

  it('the boss comes through a gate too', () => {
    const s = new MapSim([['a', 'bastion', 0, 3.6]]);
    const watch = new CrossingWatch(s.m);
    const [x, z] = at(60, 31);
    const e = s.foe(x, z, 'boss', 4);
    s.run(40, () => {
      watch.check(s.w);
      return !outsideWall(s.m, e.x, e.z) && Math.hypot(e.x, e.z) < 15;
    });
    expect(Math.hypot(e.x, e.z)).toBeLessThan(15);
    expect(watch.bad).toEqual([]);
  });

  it('in Citadel mode they come through the gates to the citadel', () => {
    const t = quietTuning();
    t.enemies.rusher.damage = 10;
    // Stage 3j: the ×1.5 wall (39 m), so the foes start at 46–47 m; the hero stands well off their
    // way (the 5 m threat radius would pull them).
    const s = new MapSim([['a', 'ember', 0, -30]], t, 'gates', true);
    const watch = new CrossingWatch(s.m);
    const foes = [at(100, 46), at(240, 47), at(0, 46)].map(([x, z]) => s.foe(x, z, 'rusher', 4));
    s.run(40, () => watch.check(s.w));
    expect(s.w.citadelHp).toBeLessThan(s.w.citadelMaxHp);
    for (const e of foes) expect(Math.hypot(e.x, e.z)).toBeLessThan(TUNING.ring.holdRadius + 2);
    expect(watch.bad).toEqual([]);
  });

  it("a skeleton mage outside the wall doesn't fire at its target through the wall", () => {
    const s = new MapSim([['a', 'bastion', ...at(0, 22)]]);
    // Just outside the wall, 9 m from the hero but on the far side of it.
    const [x, z] = at(0, 30);
    const e = s.foe(x, z, 'ranged', 0);
    s.run(4);
    expect(s.w.enemyBolts.count).toBe(0);
    expect(e.state).not.toBe('casting');
  });

  it('8 bots over four waves, with knockback near the wall: every crossing is in a gate', () => {
    const watch = new CrossingWatch(mapLayout('gates'));
    const r = simulateRun({
      players: 8,
      seed: 11,
      heroes: ['ember', 'bastion', 'tide', 'gale', 'brand', 'quarry', 'surge', 'zephyr'],
      maxMinutes: 4,
      map: 'gates',
      onTick: (w) => watch.check(w),
    });
    expect(r.wave).toBeGreaterThanOrEqual(3);
    expect(watch.crossings).toBeGreaterThan(50);
    expect(watch.bad).toEqual([]);
  });

  it("a hard knockback toward the wall doesn't carry an enemy through it", () => {
    const s = new MapSim([['a', 'bastion', 0, 3.6]]);
    const watch = new CrossingWatch(s.m);
    for (const deg of [0, 45, 135, 180, 270]) {
      const [x, z] = at(deg, 24);
      const e = s.foe(x, z, 'rusher', 0);
      e.kvx = Math.cos((deg * Math.PI) / 180) * 60;
      e.kvz = Math.sin((deg * Math.PI) / 180) * 60;
    }
    s.run(0.05, () => watch.check(s.w));
    s.run(2, () => watch.check(s.w));
    expect(watch.crossings).toBe(0);
    for (let i = 0; i < s.w.enemies.count; i++) {
      const e = s.w.enemies.items[i]!;
      expect(outsideWall(s.m, e.x, e.z)).toBe(false);
    }
  });
});

describe('Three gates: heroes', () => {
  it('a hero walking at the wall is stopped; through a gate it walks out', () => {
    const [x, z] = at(0, 22);
    const s = new MapSim([['a', 'bastion', x, z]]);
    s.patch.a = { moveX: 1, moveZ: 0 };
    s.run(4);
    expect(outsideWall(s.m, s.hero('a').x, s.hero('a').z)).toBe(false);
    const g = s.m.gates[0]!;
    s.hero('a').x = g.inX;
    s.hero('a').z = g.inZ;
    s.patch.a = { moveX: g.nx, moveZ: g.nz };
    s.run(3);
    expect(outsideWall(s.m, s.hero('a').x, s.hero('a').z)).toBe(true);
  });

  it("the boss slam can't knock a hero through the wall", () => {
    const t = quietTuning();
    const [hx, hz] = at(0, G.apothem - 1.6);
    const s = new MapSim([['a', 'bastion', hx, hz]], t);
    const [bx, bz] = at(0, G.apothem - 4);
    const b = s.foe(bx, bz, 'boss', 0);
    b.slamCd = 0;
    s.run(3);
    expect(outsideWall(s.m, s.hero('a').x, s.hero('a').z)).toBe(false);
  });

  it('a hero bolt at a skeleton behind the wall stops at the wall', () => {
    const [hx, hz] = at(0, 22);
    const s = new MapSim([['a', 'ember', hx, hz]]);
    const [ex, ez] = at(0, 29);
    const e = s.foe(ex, ez, 'rusher', 0, 500);
    s.patch.a = { aimX: ex, aimZ: ez, attack: true };
    s.run(3);
    expect(e.hp).toBe(500);
  });
});

describe('Three gates: every mode runs', () => {
  for (const mode of ['waves', 'endless'] as GameMode[])
    for (const citadel of [false, true])
      it(`${mode}, citadel ${citadel ? 'on' : 'off'}`, () => {
        const r = simulateRun({
          players: 4,
          seed: 2,
          heroes: ['ember', 'bastion', 'tide', 'gale'],
          maxMinutes: 2,
          mode,
          citadel,
          map: 'gates',
        });
        expect(r.wave).toBeGreaterThanOrEqual(2);
        expect(r.kills).toBeGreaterThan(0);
      });
});
