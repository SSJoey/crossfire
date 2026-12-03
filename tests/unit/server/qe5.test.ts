import { FX, decodeFx } from '@crossfire/shared/rules/fx';
import { describe, expect, it } from 'vitest';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { DT, Sim } from './sim1d';

/** Stage H3: the new Qs and Es in a stepped World. Heroes stand at (10, 3i), facing +z. */
const lost = (e: SimEnemy, hp = 10_000) => hp - e.hp;
const Q = (x: number, z: number) => ({ cast: 'q' as const, aimX: x, aimZ: z });
const E = (x: number, z: number) => ({ cast: 'e' as const, aimX: x, aimZ: z });
const fxOf = (s: Sim, kind: number) => decodeFx(s.w.fx).filter((f) => f.kind === kind);

describe('Tidal pool', () => {
  it('30 on the cast and a 6 m push directly away from Tide, then 3 dps and no slow', () => {
    const s = new Sim([['t', 'tide']]);
    const f = s.foe(10, 6);
    f.speed = 0;
    s.tick({ t: Q(10, 6) });
    expect(lost(f)).toBeGreaterThanOrEqual(30);
    expect(lost(f)).toBeLessThan(30.5);
    s.run(2);
    expect(f.x).toBeCloseTo(10, 6);
    expect(f.z).toBeCloseTo(12, 1);
    expect(f.wallSlowT).toBe(0);
  });
  it('the push event carries the zone centre and where Tide stood (stage H3v)', () => {
    const s = new Sim([['t', 'tide']]);
    s.tick({ t: Q(10, 6) });
    expect(fxOf(s, FX.push).map((f) => f.p)).toEqual([[10, 6, 10, 0]]);
  });
  it('the boss takes the damage and is not pushed', () => {
    const s = new Sim([['t', 'tide']]);
    const b = s.foe(10, 6, 10_000, 'boss');
    b.speed = 0;
    s.tick({ t: Q(10, 6) });
    s.run(1);
    expect(b.z).toBeCloseTo(6, 6);
    expect(lost(b)).toBeGreaterThan(30);
  });
  it('an enemy standing on Tide is pushed along her facing', () => {
    const s = new Sim([['t', 'tide']]);
    const f = s.foe(10, 0);
    s.tick({ t: Q(10, 0) });
    s.run(1);
    expect(f.z).toBeGreaterThan(5);
  });
});

describe('Cyclone', () => {
  it('9 dps', () => {
    const s = new Sim([['g', 'gale']]);
    const f = s.pin(s.foe(10, 6));
    s.tick({ g: Q(10, 6) });
    s.run(5);
    expect(lost(f)).toBeCloseTo(37.8, 0);
  });
});

describe('Flashpoint', () => {
  const cast = () => {
    const s = new Sim([['b', 'brand']]);
    s.tick({ b: Q(10, 8) });
    return s;
  };
  it('an enemy that dies inside bursts for 15 within 2 m, credited to Brand', () => {
    const s = cast();
    const weak = s.pin(s.foe(10, 8, 0.1));
    const near = s.pin(s.foe(11.5, 8));
    const far = s.pin(s.foe(14.5, 8));
    s.tick();
    expect(weak.hp).toBe(0);
    // Its own zone tick plus one burst.
    expect(lost(near)).toBeCloseTo(15 + 6 * DT, 6);
    expect(lost(far)).toBe(0);
    expect(near.lastHitBy).toBe('b');
    expect(fxOf(s, FX.burst)).toHaveLength(1);
  });
  it('a death outside the zone does not burst', () => {
    const s = cast();
    const weak = s.pin(s.foe(20, 8, 0.1));
    weak.burnT = 1;
    weak.burnDps = 10;
    const near = s.pin(s.foe(21, 8));
    s.tick();
    expect(weak.hp).toBe(0);
    expect(lost(near)).toBe(0);
  });
  it('bursts chain at most 3 deep', () => {
    const s = cast();
    // A line 1.8 m apart: the first dies to the zone, each next one only to a burst.
    const line = [0, 1, 2, 3, 4].map((i) => s.pin(s.foe(7.2 + 1.4 * i, 8, i === 0 ? 0.1 : 10)));
    for (const [i, e] of line.entries()) if (i > 0) e.hp = 10;
    line[0]!.z = 8;
    s.tick();
    expect(line.map((e) => e.hp <= 0)).toEqual([true, true, true, true, false]);
    expect(fxOf(s, FX.burst)).toHaveLength(3);
  });
  it('at most 6 bursts in a second per cast', () => {
    const s = cast();
    for (let i = 0; i < 10; i++) s.pin(s.foe(10 + (i % 5) * 0.1, 8 + Math.floor(i / 5) * 0.1, 0.1));
    s.tick();
    expect(fxOf(s, FX.burst)).toHaveLength(6);
  });
  it("a revenant's collapse is not a death", () => {
    const s = cast();
    const r = s.pin(s.foe(10, 8, 0.1, 'revenant'));
    s.tick();
    expect(r.state).toBe('collapsed');
    expect(fxOf(s, FX.burst)).toHaveLength(0);
  });
});

describe('Storm cell', () => {
  it('a lone enemy takes all 6 strikes, 51 in all, and is not pushed', () => {
    const s = new Sim([['z', 'zephyr']]);
    const f = s.foe(11, 8);
    f.speed = 0;
    s.tick({ z: Q(10, 8) });
    s.run(5);
    expect(lost(f)).toBeCloseTo(51, 6);
    expect(f.x).toBeCloseTo(11, 6);
  });
  it('the first strike comes at 0.7 s and arcs to up to 2 within 2 m for half', () => {
    const s = new Sim([['z', 'zephyr']]);
    const es = [0, 1, 2, 3].map((i) => s.pin(s.foe(10 + i * 0.5, 8)));
    s.tick({ z: Q(10, 8) });
    s.hold(12);
    expect(es.reduce((n, e) => n + lost(e), 0)).toBe(0);
    s.tick();
    const hits = es
      .map((e) => lost(e))
      .filter((v) => v > 0)
      .sort((a, b) => b - a);
    expect(hits).toEqual([8.5, 4.25, 4.25]);
  });
  it('never the same target twice in a row while another is inside', () => {
    const s = new Sim([['z', 'zephyr']]);
    // Further apart than an arc reaches, both inside the zone.
    const a = s.pin(s.foe(7.5, 8));
    const b = s.pin(s.foe(12.5, 8));
    s.tick({ z: Q(10, 8) });
    s.run(5);
    expect(lost(a)).toBeCloseTo(25.5, 6);
    expect(lost(b)).toBeCloseTo(25.5, 6);
  });
});

describe('Flame step and its trail', () => {
  it('leaves a 2 s strip that sets enemies burning with Kindle', () => {
    const s = new Sim([['e', 'ember']]);
    const near = s.pin(s.foe(10.9, 3));
    const off = s.pin(s.foe(12.5, 3));
    s.tick({ e: E(10, 6) });
    expect(s.hero('e').z).toBeCloseTo(6, 6);
    expect(near.burnT).toBeGreaterThan(1.9);
    expect(near.burnDps).toBe(4);
    expect(near.burnBy).toBe('e');
    expect(off.burnT).toBe(0);
    expect(fxOf(s, FX.trail)).toHaveLength(1);
    s.run(1.5);
    const late = s.pin(s.foe(10, 3));
    s.tick();
    expect(late.burnT).toBeGreaterThan(1.9);
    s.run(1);
    const after = s.pin(s.foe(10, 3));
    s.tick();
    expect(after.burnT).toBe(0);
  });
});

describe('Wind wall', () => {
  // Zephyr at (10, 0) facing +z: the wall lies across z = 2.5.
  const walled = () => {
    const s = new Sim([['z', 'zephyr']]);
    s.tick({ z: E(10, 9) });
    expect(s.w.walls.count).toBe(1);
    return s;
  };
  const shoot = (s: Sim, f: SimEnemy) => {
    for (let i = 0; i < 40 && lost(f) === 0; i++) s.tick({ z: { attack: true, aimX: 10, aimZ: 9 } });
    return lost(f);
  };
  it('an allied bolt through it deals +25%, once even through two walls', () => {
    const s = walled();
    s.w.walls.spawn(7.5, 3.5, 12.5, 3.5, 4);
    const f = s.pin(s.foe(10, 6));
    expect(shoot(s, f)).toBeCloseTo(18.5 * 1.25, 6);
  });
  it('the bonus adds to Rockfall (rule 3)', () => {
    const s = walled();
    const f = s.pin(s.foe(10, 6));
    f.vulnT = 5;
    f.vulnMul = 1.2;
    expect(shoot(s, f)).toBeCloseTo(18.5 * 1.45, 6);
  });
  it('a bolt that does not cross it is unchanged', () => {
    const s = new Sim([['z', 'zephyr']]);
    const f = s.pin(s.foe(10, 6));
    expect(shoot(s, f)).toBeCloseTo(18.5, 6);
  });
  it('an enemy walking through it is slowed 40% for 1.5 s, the boss too', () => {
    for (const kind of ['rusher', 'boss'] as const) {
      const s = walled();
      const f = s.foe(10, 3, 10_000, kind);
      f.speed = 3;
      f.slamCd = 100;
      // Back off, so the boss's reach doesn't stop it short of the wall.
      s.hero('z').z = -6;
      s.run(0.5);
      expect(f.z, kind).toBeLessThan(2.5);
      expect(f.wallSlowFrac).toBe(0.4);
      expect(f.wallSlowT).toBeGreaterThan(1);
    }
  });
});
