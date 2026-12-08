import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { ENEMY_FX, type InputMessage } from '@crossfire/shared/types';
import { enemyFx, enemySlow, type SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { auraOff } from '../helpers';

const TICK_MS = 1000 / TUNING.tickHz;
const DT = 1 / TUNING.tickHz;
const C = TUNING.combos;
/** Where every test fuses its zones (8 m from heroes at (10, 0); inside the 11 m cast range). */
const CX = 10;
const CZ = 8;

/** No waves, harmless minions and no auras (1d.3), so each test controls every enemy. */
function quietTuning(): Tuning {
  const t = structuredClone(TUNING);
  t.waves.table = [];
  t.enemies.rusher.damage = 0;
  t.ring.regenPerSec = 0;
  t.ring.drainPerSec = 0;
  return auraOff(t);
}

function input(seq: number, patch: Partial<InputMessage> = {}): InputMessage {
  return {
    seq,
    moveX: 0,
    moveZ: 0,
    aimX: 10,
    aimZ: 5,
    attack: false,
    cast: 'none',
    qHeld: false,
    ...patch,
  };
}

const Q_HERE: Partial<InputMessage> = { cast: 'q', aimX: CX, aimZ: CZ };

class Sim {
  readonly w: World;
  now = 0;
  private seq = 0;
  private readonly pins: [SimEnemy, number, number][] = [];

  constructor(heroes: [string, HeroId][], t = quietTuning()) {
    this.w = new World({ seed: 1, tuning: t });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0);
    for (const h of this.w.heroes.values()) {
      h.x = 10;
      h.z = 0;
      h.facing = 0;
    }
  }

  hero(id: string) {
    return this.w.heroes.get(id)!;
  }

  /** One tick; `patches` gives some heroes their input (the others get fresh empty inputs). */
  tick(patches: Record<string, Partial<InputMessage>> = {}): void {
    this.now += TICK_MS;
    this.seq++;
    for (const h of this.w.heroes.values()) {
      this.w.setInput(
        h.id,
        input(this.seq, { aimX: h.x, aimZ: h.z + 5, ...(patches[h.id] ?? {}) }),
        this.now,
      );
    }
    this.w.step(this.now);
    for (const [e, x, z] of this.pins) {
      e.x = x;
      e.z = z;
      e.kvx = 0;
      e.kvz = 0;
    }
  }

  run(seconds: number): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) this.tick();
  }

  /** `a` casts at the fuse point, then `b` on the next tick. */
  fuse(a = 'a', b = 'b'): void {
    this.tick({ [a]: Q_HERE });
    this.tick({ [b]: Q_HERE });
  }

  pin(e: SimEnemy): SimEnemy {
    this.pins.push([e, e.x, e.z]);
    return e;
  }

  /** A risen, motionless minion at (x, z). */
  foe(x: number, z: number, hp = 10_000): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = 0;
    e.hp = hp;
    e.maxHp = hp;
    return e;
  }

  combo(i = 0) {
    return this.w.combos.items[i]!;
  }
}

const dist = (e: SimEnemy, x: number, z: number) => Math.hypot(e.x - x, e.z - z);

describe('all ten pairs fire with their fixed shape', () => {
  const cases: [HeroId, HeroId, string, string][] = [
    ['ember', 'tide', 'steam', 'burst'],
    ['bastion', 'ember', 'magma', 'zone'],
    ['gale', 'ember', 'firestorm', 'zone'],
    ['bastion', 'tide', 'mud', 'zone'],
    ['gale', 'tide', 'squall', 'line'],
    ['gale', 'bastion', 'dustDevil', 'zone'],
    // The signatures (C1): the same element twice, a 5 s zone, ids and shape only.
    ['ember', 'ember', 'conflagration', 'zone'],
    ['bastion', 'bastion', 'landslide', 'zone'],
    ['tide', 'tide', 'deluge', 'zone'],
    ['gale', 'gale', 'hurricaneCombo', 'zone'],
  ];
  for (const [ha, hb, kind, shape] of cases) {
    it(`${ha} + ${hb} = ${kind} (${shape})`, () => {
      const s = new Sim([
        ['a', ha],
        ['b', hb],
      ]);
      s.fuse();
      expect(s.w.combos.count).toBe(1);
      expect(s.combo().kind).toBe(kind);
      expect(s.combo().shape).toBe(shape);
      expect(s.combo().nameA).toBe('a');
      expect(s.combo().nameB).toBe('b');
      expect(s.combo().x).toBeCloseTo(CX);
      expect(s.combo().z).toBeCloseTo(CZ);
    });
  }

  it('the fuse tick emits one comboFired event with both names', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    s.tick({ a: Q_HERE });
    expect(s.w.events.filter((e) => e.type === 'comboFired')).toEqual([]);
    s.tick({ b: Q_HERE });
    expect(s.w.events.filter((e) => e.type === 'comboFired')).toEqual([
      { type: 'comboFired', combo: 'steam', shape: 'burst', names: ['a', 'b'] },
    ]);
  });

  it('the line points from the hold point out through the fuse centre', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'tide'],
    ]);
    s.fuse();
    const d = Math.hypot(CX, CZ);
    expect(s.combo().dirX).toBeCloseTo(CX / d);
    expect(s.combo().dirZ).toBeCloseTo(CZ / d);
  });

  it('combos age out: line 3.6 s, burst 0.9 s, zone 5 s', () => {
    for (const [ha, hb, life] of [
      ['gale', 'tide', C.line.lifeSec],
      ['ember', 'tide', C.burst.lifeSec],
      ['bastion', 'ember', C.zone.lifeSec],
    ] as const) {
      const s = new Sim([
        ['a', ha],
        ['b', hb],
      ]);
      s.fuse();
      s.run(life - 0.1);
      expect(s.w.combos.count, ha + hb).toBe(1);
      s.run(0.2);
      expect(s.w.combos.count, ha + hb).toBe(0);
    }
  });
});

describe('combo effects', () => {
  it('Steam burst blinds: no walking, no swings, and a wind-up is cancelled', () => {
    const t = quietTuning();
    t.enemies.rusher.damage = 6;
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
        ['c', 'bastion'],
      ],
      t,
    );
    const c = s.hero('c');
    c.x = CX + 1; // the walker's target, 1 m from the swinger
    c.z = CZ + 1;
    // 4 m out from the centre (outside both 3 m source zones), 2.6 m from c.
    const d = Math.hypot(CX, CZ);
    const walker = s.foe(CX + (4 * CX) / d, CZ + (4 * CZ) / d);
    walker.speed = 2;
    const swinger = s.foe(CX + 1, CZ); // 1 m from c: in reach, and inside the line
    swinger.state = 'winding';
    swinger.timer = 0.3;
    swinger.swingCd = TUNING.enemies.rusher.swingIntervalSec;
    s.fuse();
    expect(s.combo().kind).toBe('steam');
    const w0 = { x: walker.x, z: walker.z };
    s.run(2);
    expect(walker.blindT).toBeGreaterThan(0);
    // The burst's ring reaches 4 m out after about 0.3 s, so the walker covers under 0.6 m before it is blind.
    expect(Math.hypot(walker.x - w0.x, walker.z - w0.z)).toBeLessThan(0.6);
    expect(swinger.state).toBe('moving');
    expect(c.hp).toBe(c.maxHp);
  });

  it('Mud roots: no walking, but swings still land', () => {
    const t = quietTuning();
    t.enemies.rusher.damage = 6;
    // Stage H3: Tidal pool's own push (on its cast) would carry the walker out of the mud.
    t.zones.water.pushDistance = 0;
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'tide'],
        ['c', 'gale'],
      ],
      t,
    );
    const c = s.hero('c');
    c.x = CX + 1;
    c.z = CZ;
    const walker = s.foe(CX - 2, CZ); // 3 m from c, inside the 5.2 m disc
    walker.speed = 2;
    const swinger = s.foe(CX + 1, CZ + 1); // 1 m from c
    s.fuse();
    expect(s.combo().kind).toBe('mud');
    const w0 = { x: walker.x, z: walker.z };
    s.run(3); // Quake slam's 1 s stun runs out inside this
    expect(walker.rootT).toBeGreaterThan(0);
    expect(Math.hypot(walker.x - w0.x, walker.z - w0.z)).toBeLessThan(0.01);
    expect(swinger.rootT).toBeGreaterThan(0);
    expect(c.hp).toBeLessThan(c.maxHp);
  });

  it('Squall blasts enemies away from the centre', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'tide'],
    ]);
    const d = Math.hypot(CX, CZ);
    const e = s.foe(CX + (2 * CX) / d, CZ + (2 * CZ) / d); // on the line's axis
    s.fuse();
    expect(s.combo().kind).toBe('squall');
    expect(s.combo().shape).toBe('line');
    s.run(1);
    expect(dist(e, CX, CZ)).toBeGreaterThan(4);
  });

  it('Dust devil drags enemies in', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'bastion'],
    ]);
    const e = s.foe(CX + 4, CZ); // outside Cyclone and Quake slam (3 m)
    s.fuse();
    expect(s.combo().kind).toBe('dustDevil');
    s.run(1);
    expect(dist(e, CX, CZ)).toBeLessThan(2.5);
  });

  it('Magma burns 24 per second', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'ember'],
    ]);
    const e = s.pin(s.foe(CX + 4.5, CZ)); // outside the source zones, inside the disc
    s.fuse();
    s.run(2);
    // The fuse tick + 40 ticks.
    expect(10_000 - e.hp).toBeCloseTo(C.dps.magma * 2.05, 1);
  });

  it('Firestorm deals 22 per second and drifts toward the nearest enemy at 2.6 m/s', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'ember'],
    ]);
    const e = s.pin(s.foe(CX + 4.5, CZ));
    s.fuse();
    expect(s.combo().kind).toBe('firestorm');
    s.run(1);
    expect(s.combo().x - CX).toBeCloseTo(C.zone.stormSpeed * 1.05, 1);
    expect(s.combo().z).toBeCloseTo(CZ);
    expect(10_000 - e.hp).toBeCloseTo(C.dps.firestorm * 1.05, 0);
  });

  it('Firestorm stops drifting once it is on top of its enemy', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'ember'],
    ]);
    s.pin(s.foe(CX + 2, CZ));
    s.fuse();
    s.run(3);
    expect(Math.abs(s.combo().x - (CX + 2))).toBeLessThan(0.5);
  });

  it('the Steam burst hits each enemy once: 65 damage in total', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const e = s.pin(s.foe(CX + 4, CZ));
    s.fuse();
    s.run(1);
    expect(C.burst.damage).toBe(65);
    expect(10_000 - e.hp).toBeCloseTo(65, 5);
  });

  it('combos skip enemies that are still rising', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'ember'],
    ]);
    const e = s.foe(CX + 4.5, CZ);
    e.state = 'spawning';
    e.targetable = false;
    e.timer = 100;
    s.fuse();
    s.run(2);
    expect(e.hp).toBe(10_000);
  });

  it('combo kills count as kills', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'ember'],
    ]);
    s.foe(CX + 4.5, CZ, 20);
    s.fuse();
    s.run(1);
    expect(s.w.kills).toBe(1);
  });
});

describe('the 1.6 s window', () => {
  for (const [ticks, fused] of [
    [32, true],
    [33, false],
  ] as const) {
    it(`the second zone ${ticks} ticks (${ticks * DT} s) after the first: ${fused ? 'fuses' : 'no combo'}`, () => {
      const s = new Sim([
        ['a', 'ember'],
        ['b', 'tide'],
      ]);
      s.tick({ a: Q_HERE });
      for (let i = 0; i < ticks - 1; i++) s.tick();
      s.tick({ b: Q_HERE });
      expect(s.w.combos.count).toBe(fused ? 1 : 0);
    });
  }
});

describe('who can fuse', () => {
  it('two same-element zones from different players fuse into the signature (two Embers)', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    s.fuse();
    expect(s.w.combos.count).toBe(1);
    expect(s.combo().kind).toBe('conflagration');
    expect(s.combo().shape).toBe('zone');
  });

  it("Tidal pool's push still runs on the cast, before the zone can fuse (accepted, C1)", () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const e = s.foe(CX + 1.5, CZ); // inside Tide's 3 m pool
    s.tick({ a: Q_HERE });
    s.tick({ b: Q_HERE });
    expect(s.combo().kind).toBe('steam');
    expect(Math.hypot(e.kvx, e.kvz)).toBeGreaterThan(0);
  });

  it('a player cannot combo with themselves (fire, debug-switch to Tide, water)', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    s.tick({ a: Q_HERE });
    expect(s.w.switchHero('a', 'tide')).toBe(true);
    s.hero('a').qCd = 0; // the 5 s cooldown would otherwise block this; the rule is what's tested
    s.tick({ a: Q_HERE });
    expect(s.w.zones.count).toBe(2);
    expect(s.w.combos.count).toBe(0);
  });

  it('fused zones fade out in 0.3 s and never fuse again', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
      ['c', 'bastion'],
    ]);
    s.fuse();
    for (let i = 0; i < s.w.zones.count; i++) {
      expect(s.w.zones.items[i]!.fused).toBe(true);
      expect(s.w.zones.items[i]!.remaining).toBeLessThanOrEqual(C.fusedFadeSec);
    }
    s.tick({ c: Q_HERE }); // earth on top of fresh fire and water
    expect(s.w.combos.count).toBe(1);
    s.run(C.fusedFadeSec);
    expect(s.w.zones.count).toBe(1); // only c's Quake slam is left
    expect(s.w.zones.items[0]!.ownerId).toBe('c');
    expect(s.w.zones.items[0]!.fused).toBe(false);
  });

  it('three zones overlapping in one tick fuse one combo, not two', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
      ['c', 'gale'],
      ['d', 'bastion'],
    ]);
    s.tick({ a: Q_HERE, b: Q_HERE, c: Q_HERE });
    expect(s.w.combos.count).toBe(1);
    expect(s.combo().kind).toBe('steam'); // hero order: b fuses with a; c finds no free partner
    // c's Cyclone is still a normal zone and fuses with a later cast.
    s.tick({ d: Q_HERE });
    expect(s.w.combos.count).toBe(2);
    const second = s.combo(1);
    expect(second.kind).toBe('dustDevil');
    expect([second.nameA, second.nameB]).toEqual(['c', 'd']);
  });

  it('a new zone fuses with the oldest of two eligible zones', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
      ['c', 'tide'],
    ]);
    const far = { cast: 'q', aimX: CX + 6.5, aimZ: CZ } as const; // 6.5 m from a's zone: too far to fuse
    s.tick({ a: Q_HERE });
    s.tick({ b: far });
    expect(s.w.combos.count).toBe(0);
    s.tick({ c: { cast: 'q', aimX: CX + 3.25, aimZ: CZ } }); // 3.25 m from both: both are eligible
    expect(s.w.combos.count).toBe(1);
    expect(s.combo().nameA).toBe('a');
    const bZone = s.w.zones.items.slice(0, s.w.zones.count).find((z) => z.ownerId === 'b')!;
    expect(bZone.fused).toBe(false);
  });

  it('a full combo pool leaves the zones unfused', () => {
    const t = quietTuning();
    t.combos.cap = 1;
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'tide'],
        ['c', 'gale'],
        ['d', 'bastion'],
      ],
      t,
    );
    s.fuse('a', 'b');
    s.tick({ c: { cast: 'q', aimX: CX, aimZ: -CZ } });
    s.tick({ d: { cast: 'q', aimX: CX, aimZ: -CZ } });
    expect(s.w.combos.count).toBe(1);
    const unfused = s.w.zones.items
      .slice(0, s.w.zones.count)
      .filter((z) => z.ownerId === 'c' || z.ownerId === 'd');
    expect(unfused.length).toBe(2);
    for (const z of unfused) {
      expect(z.fused).toBe(false);
      expect(z.remaining).toBeGreaterThan(C.fusedFadeSec);
    }
  });
});

describe('a combo involving a player who disconnects', () => {
  it("a leaver's zone still fuses within its window, under the leaver's name", () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    s.tick({ a: Q_HERE });
    s.w.removeHero('a');
    s.tick({ b: Q_HERE });
    expect(s.w.combos.count).toBe(1);
    expect(s.combo().nameA).toBe('a');
    expect(s.combo().nameB).toBe('b');
  });

  it('a running combo plays out after one of its players leaves', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'ember'],
    ]);
    const e = s.pin(s.foe(CX + 4.5, CZ));
    s.fuse();
    s.w.removeHero('b');
    s.run(1);
    expect(s.w.combos.count).toBe(1);
    expect(10_000 - e.hp).toBeCloseTo(C.dps.magma * 1.05, 1);
  });

  it('a new run clears every combo', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    s.fuse();
    s.w.start(s.now);
    expect(s.w.combos.count).toBe(0);
  });
});

describe('the cross-element numbers (C2)', () => {
  it('pins the per-second rates', () => {
    expect(C.dps).toEqual({
      magma: 24,
      firestorm: 22,
      mud: 12,
      squall: 26,
      dustDevil: 19,
      conflagration: 28,
      landslide: 12,
      deluge: 11,
      hurricaneCombo: 25,
    });
  });

  it('Mud deals 12 per second and roots', () => {
    const t = quietTuning();
    t.zones.water.pushDistance = 0;
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'tide'],
      ],
      t,
    );
    const e = s.pin(s.foe(CX + 4.5, CZ));
    s.fuse();
    expect(s.combo().kind).toBe('mud');
    s.run(2);
    expect(10_000 - e.hp).toBeCloseTo(C.dps.mud * 2.05, 1);
    expect(e.rootT).toBeGreaterThan(0);
  });

  it('Dust devil deals 19 per second', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'bastion'],
    ]);
    const e = s.foe(CX + 4, CZ);
    s.fuse();
    expect(s.combo().kind).toBe('dustDevil');
    const hp0 = e.hp;
    s.run(0.5);
    // Pulled toward the centre meanwhile, but still inside the disc the whole time.
    expect(hp0 - e.hp).toBeCloseTo(C.dps.dustDevil * 0.5, 0);
  });
});

/** An enemy in a ring at radius 4.5 around the fuse centre, `deg` degrees round (outside the 3 m source zones). */
function onRing(s: Sim, deg: number, hp = 10_000): SimEnemy {
  const a = (deg * Math.PI) / 180;
  return s.pin(s.foe(CX + 4.5 * Math.cos(a), CZ + 4.5 * Math.sin(a), hp));
}

describe('Conflagration: deaths burst (Flashpoint rule, one code path)', () => {
  const FP = TUNING.zones.flashpoint;

  it('uses Flashpoint numbers: 15 damage within 2 m, 3 deep, 6 a second', () => {
    expect([FP.burstDamage, FP.burstRadius, FP.maxDepth, FP.burstsPerSec]).toEqual([15, 2, 3, 6]);
  });

  it('an enemy that dies inside bursts: a neighbour within 2 m takes 15 more than one that is not', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    onRing(s, 0, 10); // dies of the zone's damage
    const near = onRing(s, 19.2); // 1.5 m from the dying one
    const far = onRing(s, 180 + 19.2); // same radius, the far side
    s.fuse();
    expect(s.combo().kind).toBe('conflagration');
    s.run(1.5);
    expect(s.w.kills).toBe(1);
    expect(far.hp - near.hp).toBeCloseTo(FP.burstDamage, 5);
  });

  it('chains at most 3 deep', () => {
    const t = quietTuning();
    t.combos.dps.conflagration = 1; // so only the first foe, with almost no HP, dies of the zone
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'ember'],
      ],
      t,
    );
    const chain = [0, 19.2, 38.4, 57.6, 76.8].map((d, i) => onRing(s, d, i === 0 ? 0.01 : 15));
    s.fuse();
    s.run(1);
    expect(chain.map((e) => e.hp <= 0)).toEqual([true, true, true, true, false]);
    expect(s.w.kills).toBe(4);
  });

  it('at most 6 bursts a second per combo', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    // Eight enemies die in one tick, all within 2 m of the witness.
    for (let i = 0; i < 8; i++) onRing(s, 90 + i * 1.5, 0.01);
    const witness = onRing(s, 90 + 4 * 1.5 + 0.1);
    const control = onRing(s, 270);
    s.fuse();
    s.run(0.5);
    expect(s.w.kills).toBe(8);
    expect(control.hp - witness.hp).toBeCloseTo(6 * FP.burstDamage, 5);
  });

  it('a death outside the disc does not burst', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    const dying = s.pin(s.foe(CX + 7, CZ, 0.01));
    const near = s.pin(s.foe(CX + 8, CZ));
    s.fuse();
    s.run(0.5);
    dying.hp = 0;
    s.run(0.5);
    expect(near.hp).toBe(10_000);
  });
});

describe('Landslide: stun 2 s once, +30% damage taken like Rockfall', () => {
  type Dmg = { damageEnemy(e: SimEnemy, amount: number, by: string): void };
  const hit = (s: Sim, e: SimEnemy, amount: number) => (s.w as unknown as Dmg).damageEnemy(e, amount, 'a');

  it('stuns for 2 s on entering, once, and deals 12 a second', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'bastion'],
    ]);
    const e = s.pin(s.foe(CX + 4.5, CZ));
    s.fuse();
    expect(s.combo().kind).toBe('landslide');
    expect(e.stunT).toBeGreaterThan(TUNING.combos.landslide.stunSec - 0.1);
    expect(e.stunT).toBeLessThanOrEqual(TUNING.combos.landslide.stunSec);
    s.run(2.2);
    expect(e.stunT).toBe(0);
    s.run(1);
    expect(e.stunT).toBe(0); // not stunned again by the same combo
    // 12 a second, not raised by its own +30%.
    expect(10_000 - e.hp).toBeCloseTo(C.dps.landslide * 3.25, 0);
  });

  it('+30% damage taken while inside, held 0.2 s after leaving, then gone', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'bastion'],
    ]);
    const e = s.foe(CX + 4.5, CZ);
    s.fuse();
    s.run(0.2);
    const hp0 = e.hp;
    hit(s, e, 100);
    expect(hp0 - e.hp).toBeCloseTo(130, 5);
    e.x = CX + 20;
    s.tick();
    s.tick();
    const hp1 = e.hp;
    hit(s, e, 100);
    expect(hp1 - e.hp).toBeCloseTo(130, 5); // still held
    s.run(0.4);
    const hp2 = e.hp;
    hit(s, e, 100);
    expect(hp2 - e.hp).toBeCloseTo(100, 5);
  });

  it('sets the vulnerable bit while the bonus holds, for the weak-point mark (V1c)', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'bastion'],
    ]);
    const e = s.foe(CX + 4.5, CZ);
    expect(enemyFx(e) & ENEMY_FX.vulnerable).toBe(0);
    s.fuse();
    s.run(0.2);
    expect(enemyFx(e) & ENEMY_FX.vulnerable).toBe(ENEMY_FX.vulnerable);
    e.x = CX + 20;
    s.run(0.6);
    expect(enemyFx(e) & ENEMY_FX.vulnerable).toBe(0);
  });

  it('adds to Rockfall and Freeze (no cap, no multiplying)', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'bastion'],
    ]);
    const e = s.pin(s.foe(CX + 4.5, CZ));
    s.fuse();
    s.tick();
    e.vulnT = 5;
    e.vulnMul = 1.2;
    e.freezeVulnT = 5;
    e.freezeBonus = 0.5;
    const hp0 = e.hp;
    hit(s, e, 100);
    expect(hp0 - e.hp).toBeCloseTo(100 * (1 + 0.3 + 0.2 + 0.5), 5);
  });

  it('the boss ignores the stun but takes damage and the bonus', () => {
    const s = new Sim([
      ['a', 'bastion'],
      ['b', 'bastion'],
    ]);
    const boss = s.pin(s.foe(CX + 4.5, CZ));
    boss.kind = 'boss';
    s.fuse();
    s.run(1);
    expect(boss.stunT).toBe(0);
    expect(boss.hp).toBeLessThan(10_000);
    const hp0 = boss.hp;
    hit(s, boss, 100);
    expect(hp0 - boss.hp).toBeCloseTo(130, 5);
  });
});

describe('Deluge: slows 50%, heals allies inside 12 HP/s', () => {
  it('slows enemies inside by 50%, never replacing a stronger slow', () => {
    const s = new Sim([
      ['a', 'tide'],
      ['b', 'tide'],
    ]);
    const e = s.foe(CX + 4.5, CZ);
    const other = s.foe(CX - 4.5, CZ);
    other.wallSlowFrac = 0.7;
    other.wallSlowT = 10;
    s.fuse();
    expect(s.combo().kind).toBe('deluge');
    s.tick();
    expect(enemySlow(e)).toBeCloseTo(0.5, 5);
    expect(enemySlow(other)).toBeCloseTo(0.7, 5);
    e.x = CX + 20; // leaves: held 0.2 s, then gone
    s.run(0.5);
    expect(enemySlow(e)).toBe(0);
  });

  it('deals 11 a second', () => {
    const s = new Sim([
      ['a', 'tide'],
      ['b', 'tide'],
    ]);
    const e = s.pin(s.foe(CX + 4.5, CZ));
    s.fuse();
    s.run(2);
    expect(10_000 - e.hp).toBeCloseTo(C.dps.deluge * 2.05, 1);
  });

  it('heals standing heroes inside 12 a second, and nobody downed or outside', () => {
    const s = new Sim([
      ['a', 'tide'],
      ['b', 'tide'],
      ['c', 'bastion'],
      ['d', 'bastion'],
      ['e', 'bastion'],
    ]);
    const inside = s.hero('c');
    const downed = s.hero('d');
    const outside = s.hero('e');
    inside.x = CX - 1;
    inside.z = CZ;
    downed.x = CX + 1;
    downed.z = CZ;
    outside.x = CX + 9;
    outside.z = CZ;
    for (const h of [inside, downed, outside]) h.hp = h.maxHp - 100;
    downed.status = 'downed';
    s.fuse();
    const before = [inside.hp, downed.hp, outside.hp];
    s.run(1);
    expect(inside.hp - before[0]!).toBeCloseTo(TUNING.combos.deluge.healPerSec * 1.0, 0);
    expect(downed.hp).toBe(before[1]);
    expect(outside.hp).toBe(before[2]);
  });
});

describe('Hurricane: pulls, then throws everything out when it ends', () => {
  it('pulls enemies in and deals 25 a second', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'gale'],
    ]);
    const e = s.foe(CX + 4.5, CZ);
    s.fuse();
    expect(s.combo().kind).toBe('hurricaneCombo');
    s.run(1);
    expect(dist(e, CX, CZ)).toBeLessThan(3);
  });

  it('throws enemies out by the throw distance on the tick it ends', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'gale'],
    ]);
    const e = s.foe(CX + 1, CZ);
    s.fuse();
    s.run(C.zone.lifeSec - 0.3);
    expect(s.w.combos.count).toBe(1);
    const near = dist(e, CX, CZ);
    expect(near).toBeLessThan(2);
    s.run(1.5);
    expect(s.w.combos.count).toBe(0);
    expect(dist(e, CX, CZ)).toBeGreaterThan(near + TUNING.combos.hurricane.throwDistance * 0.5);
  });

  it('does not throw the boss', () => {
    const s = new Sim([
      ['a', 'gale'],
      ['b', 'gale'],
    ]);
    const boss = s.foe(CX + 1, CZ);
    boss.kind = 'boss';
    s.fuse();
    s.run(C.zone.lifeSec + 1);
    expect(Math.hypot(boss.kvx, boss.kvz)).toBe(0);
  });
});
