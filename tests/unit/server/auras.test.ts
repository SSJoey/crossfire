import { HERO_IDS } from '@crossfire/shared/heroes';
import { describe, expect, it } from 'vitest';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { AURA_BITS, ENEMY_FX } from '@crossfire/shared/types';
import { enemyFx } from '../../../server/src/sim/enemies';
import type { WorldEvent } from '../../../server/src/sim/world';
import { DT, Sim, quietTuning } from './sim1d';

const P = TUNING.pickups;

/** The quiet tuning with the four auras back at their starting values. */
function auraTuning(): Tuning {
  const t = quietTuning();
  for (const id of HERO_IDS) {
    (t.heroes[id] as { aura: unknown }).aura = structuredClone(TUNING.heroes[id].aura);
  }
  return t;
}

/** Basic attacks after `n` ticks of holding the click, at an exact average `interval` (first on tick 1). */
function attacksAfter(n: number, interval: number): number {
  let k = 0;
  while (k * interval <= (n - 1) * DT + 1e-9) k++;
  return k;
}

/** Gun shots after `k` ticks of holding the click (same as tests/unit/server/pickups.test.ts). */
function gunShotsAfter(k: number): number {
  let n = 0;
  for (let i = 0; i * P.gun.intervalSec <= (k - 1) * DT + 1e-9; i++) n++;
  return Math.min(n, P.gun.shots);
}

describe('the quiet test tuning switches auras off', () => {
  it('so older tests keep their exact numbers', () => {
    const t = quietTuning();
    expect(t.heroes.ember.aura.radius).toBe(0);
    expect(t.heroes.bastion.aura.damageTakenMul).toBe(1);
    expect(t.heroes.tide.aura.regenPerSec).toBe(0);
    expect(t.heroes.gale.aura.attackRateMul).toBe(1);
  });
});

describe('which auras a hero is under (World)', () => {
  it('heroes within 5 m get the bits; the owner too, except Bulwark and Kindling (H2: allies only)', () => {
    // Placed at (10, 0), (10, 3), (10, 6), (10, 9).
    const s = new Sim(
      [
        ['e', 'ember'],
        ['b', 'bastion'],
        ['t', 'tide'],
        ['g', 'gale'],
      ],
      auraTuning(),
    );
    s.tick();
    const B = AURA_BITS.bulwark;
    const W = AURA_BITS.wellspring;
    const G = AURA_BITS.gust;
    const K = AURA_BITS.kindling;
    expect(s.hero('e').auras).toBe(B); // Tide is 6 m away, Gale 9 m
    expect(s.hero('b').auras).toBe(W | K); // Ember 3 m, Tide 3 m; not his own Bulwark; Gale is 6 m away
    expect(s.hero('t').auras).toBe(B | W | G); // Ember is 6 m away
    expect(s.hero('g').auras).toBe(W | G); // Bastion is 6 m away
  });

  it('a downed Bastion gives no Bulwark', () => {
    const s = new Sim(
      [
        ['e', 'ember'],
        ['b', 'bastion'],
      ],
      auraTuning(),
    );
    s.tick();
    expect(s.hero('e').auras).toBe(AURA_BITS.bulwark);
    s.hero('b').hp = 0;
    s.tick();
    expect(s.hero('b').status).toBe('downed');
    expect(s.hero('e').auras).toBe(0);
  });

  it('a downed ally gets no Wellspring and gains no HP', () => {
    const s = new Sim(
      [
        ['t', 'tide'],
        ['e', 'ember'],
      ],
      auraTuning(),
    );
    const e = s.hero('e');
    e.hp = 0;
    s.tick();
    expect(e.status).toBe('downed');
    s.run(1);
    expect(e.auras).toBe(0);
    expect(e.hp).toBe(0);
  });
});

describe('Bulwark in the World', () => {
  it('an Ember next to a Bastion takes 20% less from a minion swing', () => {
    const t = auraTuning();
    t.enemies.rusher.damage = 10;
    const s = new Sim(
      [
        ['e', 'ember'],
        ['b', 'bastion'],
      ],
      t,
    );
    const foe = s.pin(s.foe(10, -1));
    foe.damage = 10;
    s.run(1); // one swing lands after the 0.42 s wind-up
    expect(s.hero('e').hp).toBeCloseTo(380 - 8, 6);
  });

  it('the ring drain is not reduced by Bulwark', () => {
    const t = auraTuning();
    t.ring.drainPerSec = 26;
    const s = new Sim(
      [
        ['b', 'bastion'],
        ['e', 'ember'],
      ],
      t,
    );
    const b = s.hero('b');
    const e = s.hero('e');
    b.x = e.x = TUNING.ring.radius + 2;
    s.run(1);
    expect(e.auras & AURA_BITS.bulwark).toBe(AURA_BITS.bulwark);
    expect(e.hp).toBeCloseTo(380 - 26, 6);
    // Bastion himself has no Bulwark and takes the whole drain too.
    expect(b.hp).toBeCloseTo(500 - 26, 6);
  });
});

describe('Wellspring in the World', () => {
  it('outside the ring the drain is softened to 21 HP/s', () => {
    const t = auraTuning();
    t.ring.drainPerSec = 26;
    const s = new Sim([['t', 'tide']], t);
    const h = s.hero('t');
    h.x = TUNING.ring.radius + 2;
    s.run(1);
    expect(h.hp).toBeCloseTo(390 - 21, 6);
  });

  it('inside the ring it adds to the regen', () => {
    const t = auraTuning();
    t.ring.regenPerSec = 7;
    const s = new Sim(
      [
        ['t', 'tide'],
        ['e', 'ember'],
      ],
      t,
    );
    s.hero('e').hp = 100;
    s.run(1);
    expect(s.hero('e').hp).toBeCloseTo(112, 6);
  });
});

// 2026-12-04: Ember's aura damages enemies again, alongside Kindling.
describe("the damage in Ember's aura (World)", () => {
  const dps = TUNING.heroes.ember.aura.dps;

  it('an enemy within 5 m of Ember takes 3 dmg/s; one just outside takes nothing', () => {
    const s = new Sim([['e', 'ember']], auraTuning());
    const near = s.pin(s.foe(10, -4.9));
    const far = s.pin(s.foe(10, -5.2));
    s.run(1);
    expect(dps).toBe(3);
    expect(near.hp).toBeCloseTo(10_000 - 3, 6);
    expect(far.hp).toBe(10_000);
  });

  it('adds to a burn: 3 + 4 = 7 dmg/s', () => {
    const s = new Sim([['e', 'ember']], auraTuning());
    const foe = s.pin(s.foe(10, -3));
    foe.burnT = 1;
    foe.burnDps = TUNING.heroes.ember.passive.burnDps;
    s.run(1);
    expect(foe.hp).toBeCloseTo(10_000 - 7, 6);
  });

  it('two Embers count once per target', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'ember'],
      ],
      auraTuning(),
    );
    const foe = s.pin(s.foe(11, 1.5)); // within 5 m of both (10, 0) and (10, 3)
    s.run(1);
    expect(foe.hp).toBeCloseTo(10_000 - 3, 6);
  });

  it('grows with the level, and the highest level counts and gets the credit', () => {
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'ember'],
      ],
      auraTuning(),
    );
    s.hero('b').level = 3;
    const foe = s.pin(s.foe(11, 1.5));
    // One tick: the catch-up rule raises the other Ember from the next one.
    s.tick();
    expect(foe.hp).toBeCloseTo(10_000 - 3.9 * DT, 6);
    expect(foe.lastHitBy).toBe('b');
  });

  it('skips rising enemies', () => {
    const s = new Sim([['e', 'ember']], auraTuning());
    const foe = s.w.enemies.spawn(10, -3, 1, s.w.t)!;
    const hp = foe.hp;
    s.tick();
    expect(foe.targetable).toBe(false);
    expect(foe.hp).toBe(hp);
  });

  it('a downed Ember does no damage', () => {
    const s = new Sim(
      [
        ['e', 'ember'],
        ['t', 'tide'],
      ],
      auraTuning(),
    );
    s.hero('e').hp = 0;
    const foe = s.pin(s.foe(10, -3));
    s.run(1);
    expect(foe.hp).toBe(10_000);
  });

  it('kills count, and enemies inside are marked as heated (the burning glow)', () => {
    const s = new Sim([['e', 'ember']], auraTuning());
    const foe = s.pin(s.foe(10, -3, 0.1));
    const far = s.pin(s.foe(10, -8));
    s.tick();
    expect(far.heated).toBe(false);
    expect(foe.hp).toBeLessThanOrEqual(0);
    expect(s.w.kills).toBe(1);
    const near = s.pin(s.foe(10, -2));
    s.tick();
    expect(near.heated).toBe(true);
    expect(near.burnT).toBe(0); // not "burning" for Bloodfire or Kindled fury
    expect(enemyFx(near) & ENEMY_FX.burning).toBe(ENEMY_FX.burning);
  });
});

describe('Gust in the World', () => {
  const TICKS = 180;

  it('Gale alone is under her own Gust: swings average 0.45 s ÷ 1.15', () => {
    const s = new Sim([['g', 'gale']], auraTuning());
    const before = s.hero('g').actSeq;
    s.hold(TICKS, { g: { attack: true } });
    const swings = (s.hero('g').actSeq - before + 256) % 256;
    expect(swings).toBe(attacksAfter(TICKS, 0.45 / 1.15));
    expect(swings).toBeGreaterThan(attacksAfter(TICKS, 0.45));
  });

  it('without Gust Gale swings every 0.45 s', () => {
    const s = new Sim([['g', 'gale']]);
    const before = s.hero('g').actSeq;
    s.hold(TICKS, { g: { attack: true } });
    expect((s.hero('g').actSeq - before + 256) % 256).toBe(attacksAfter(TICKS, 0.45));
  });

  it('an Ember next to Gale shoots every 0.55 s ÷ 1.15', () => {
    const s = new Sim(
      [
        ['e', 'ember'],
        ['g', 'gale'],
      ],
      auraTuning(),
    );
    const before = s.hero('e').actSeq;
    s.hold(TICKS, { e: { attack: true } });
    expect((s.hero('e').actSeq - before + 256) % 256).toBe(attacksAfter(TICKS, 0.55 / 1.15));
  });

  it('does not speed up the gun', () => {
    const s = new Sim([['g', 'gale']], auraTuning());
    const g = s.hero('g');
    g.crate = 'gun';
    g.armed = 'gun';
    g.ammo = P.gun.shots;
    s.hold(40, { g: { attack: true } });
    expect(P.gun.shots - g.ammo).toBe(gunShotsAfter(40));
  });
});

describe('basic attacks carry their leftover time (NOTES.md 2026-11-11)', () => {
  it("a 0.545 s interval is an exact average, not rounded up to 0.55 s (Tide's old one, set in a test tuning since H1)", () => {
    const t = quietTuning();
    t.heroes.tide.bolt.intervalSec = 0.545;
    const s = new Sim([['t', 'tide']], t);
    const n = 1100;
    let swings = 0;
    let prev = s.hero('t').actSeq;
    for (let i = 0; i < n; i++) {
      s.tick({ t: { attack: true } });
      const a = s.hero('t').actSeq;
      if (a !== prev) swings++;
      prev = a;
    }
    expect(swings).toBe(attacksAfter(n, 0.545));
    expect(swings).toBeGreaterThan(attacksAfter(n, 0.55));
  });

  it('a fresh click after a pause in clicking fires at once, and carries nothing from the idle time', () => {
    const s = new Sim([['e', 'ember']]);
    const e = s.hero('e');
    const a0 = e.actSeq;
    s.tick({ e: { attack: true } });
    expect(e.actSeq).toBe(a0 + 1);
    s.hold(40); // idle 2 s
    expect(e.attackCd).toBe(0);
    s.tick({ e: { attack: true } });
    expect(e.actSeq).toBe(a0 + 2);
    expect(e.attackCd).toBeCloseTo(0.55, 9);
  });
});

describe('no intermission any more (1d.3)', () => {
  it('after wave 3 comes the normal 5 s break and wave 4', () => {
    const t = auraTuning();
    // Empty waves (stage 1e: the quiet tuning's table is empty, so give it five).
    t.waves.table = [{}, {}, {}, {}, {}];
    // Stage 9: the hold point's move after wave 3 adds a longer break; this checks the plain one.
    t.movingHold.everyWaves = 0;
    const s = new Sim([['a', 'ember']], t);
    const seen: WorldEvent[] = [];
    let clearedAt = -1;
    let startedAt = -1;
    for (let i = 0; i < 4000 && startedAt < 0; i++) {
      s.tick();
      seen.push(...s.w.events);
      if (s.w.events.some((e) => e.type === 'waveCleared' && e.wave === 3)) clearedAt = i;
      if (s.w.events.some((e) => e.type === 'waveStarted' && e.wave === 4)) startedAt = i;
      expect(['spawning', 'break']).toContain(s.w.waveState);
    }
    expect(clearedAt).toBeGreaterThan(0);
    expect((startedAt - clearedAt) * DT).toBeCloseTo(TUNING.waves.breakSec, 6);
    expect(
      seen.some(
        (e) => (e.type as string).startsWith('intermission') || (e.type as string) === 'passiveChosen',
      ),
    ).toBe(false);
  });
});
