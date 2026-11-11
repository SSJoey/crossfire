import { describe, expect, it } from 'vitest';
import { enemyStats, playerFactor } from '@crossfire/shared/rules/scaling';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { DT, Sim, TICK_MS, input, quietTuning } from './sim1d';

/** Enemy types, telegraph and speed variety (stage 1e.1, NOTES.md 2026-11-11). */
const E = TUNING.enemies;

function live(w: World): SimEnemy[] {
  return w.enemies.items.slice(0, w.enemies.count);
}

/** A World with one idle hero and the given wave table, stepped tick by tick. */
function waveWorld(t: Tuning, heroes = 1) {
  const w = new World({ seed: 5, tuning: t });
  for (let i = 0; i < heroes; i++) w.addHero(`h${i}`, `h${i}`, 'bastion');
  w.start(0);
  let now = 0;
  let seq = 0;
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      now += TICK_MS;
      seq++;
      for (const h of w.heroes.values()) {
        h.hp = h.maxHp;
        w.setInput(h.id, input(seq, { aimX: 0, aimZ: 5 }), now);
      }
      w.step(now);
    }
  };
  return { w, step };
}

describe('enemy types spawn with their own stats × level', () => {
  it('a wave of each type: stats from enemyStats(level, kind), speed × its own factor', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 2, brute: 2, ranged: 2 }];
    const { w, step } = waveWorld(t);
    step(Math.round(3 / DT));
    const es = live(w);
    expect(es).toHaveLength(6);
    for (const e of es) {
      const k = w.t.enemies[e.kind];
      const s = enemyStats(1, k);
      expect(e.maxHp).toBeCloseTo(s.maxHp, 9);
      expect(e.damage).toBeCloseTo(s.damage, 9);
      expect(e.scale).toBeCloseTo(s.scale, 9);
      expect(e.radius).toBeCloseTo(k.radius * (s.scale / k.scale), 9);
      expect(e.speed).toBeCloseTo(s.speed * e.speedVar, 9);
    }
    expect(es.map((e) => e.kind).sort()).toEqual(['brute', 'brute', 'ranged', 'ranged', 'rusher', 'rusher']);
  });

  it('the boss: HP × the player factor, level = the wave', () => {
    const t = quietTuning();
    t.waves.table = [{ boss: 1 }];
    const { w, step } = waveWorld(t, 4);
    step();
    const [b] = live(w);
    expect(b!.kind).toBe('boss');
    expect(b!.maxHp).toBeCloseTo(E.boss.baseHp * playerFactor(4), 9);
  });
});

describe('speed variety (NOTES.md 2026-11-10)', () => {
  function factors(seed: number): number[] {
    const t = quietTuning();
    t.waves.table = [{ rusher: 300 }];
    t.waves.enemyCap = 300;
    t.waves.spawnIntervalSec = DT;
    const w = new World({ seed, tuning: t });
    w.addHero('a', 'a', 'bastion');
    w.start(0);
    for (let i = 1; i <= 310; i++) {
      w.setInput('a', input(i), i * TICK_MS);
      w.step(i * TICK_MS);
    }
    return live(w)
      .sort((a, b) => a.uid - b.uid)
      .map((e) => e.speedVar);
  }

  it('in [0.9, 1.1], covering the range; the same seed gives the same factors', () => {
    const f = factors(3);
    expect(f).toHaveLength(300);
    for (const v of f) {
      expect(v).toBeGreaterThanOrEqual(E.speedVarMin);
      expect(v).toBeLessThanOrEqual(E.speedVarMax);
    }
    expect(Math.min(...f)).toBeLessThan(0.92);
    expect(Math.max(...f)).toBeGreaterThan(1.08);
    expect(factors(3)).toEqual(f);
    expect(factors(4)).not.toEqual(f);
  });

  it('fixed for life', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 3 }];
    const { w, step } = waveWorld(t);
    step(Math.round(4 / DT));
    const before = live(w).map((e) => [e.uid, e.speedVar, e.speed]);
    step(Math.round(3 / DT));
    expect(live(w).map((e) => [e.uid, e.speedVar, e.speed])).toEqual(before);
  });
});

describe('the 2 s spawn telegraph', () => {
  it('telegraph 2 s (untargetable, unhurt, still), then the 0.6 s rise, then moving', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 1 }];
    t.waves.spawnRadiusMin = 6;
    t.waves.spawnRadiusMax = 6;
    t.heroes.ember.aura = { radius: 30, dps: 50 }; // Heat over the whole field
    const s = new Sim([['a', 'ember']], t);
    s.hero('a').x = 0;
    s.hero('a').z = 0;
    s.tick();
    const e = live(s.w)[0]!;
    expect(e.state).toBe('telegraph');
    const x = e.x;
    const z = e.z;
    s.hold(Math.round(2 / DT) - 2, { a: { attack: true, aimX: e.x, aimZ: e.z } });
    expect(e.state).toBe('telegraph');
    expect(e.targetable).toBe(false);
    expect(e.hp).toBe(e.maxHp);
    expect([e.x, e.z]).toEqual([x, z]);
    expect(s.w.waveState).toBe('spawning');
    s.hold(2);
    expect(e.state).toBe('spawning');
    s.run(E.rusher.spawnSec);
    expect(e.state).toBe('moving');
    expect(e.targetable).toBe(true);
  });

  it('telegraphs count toward the enemy cap', () => {
    const t = quietTuning();
    t.waves.table = [{ rusher: 10 }];
    t.waves.enemyCap = 4;
    const { w, step } = waveWorld(t);
    step(Math.round(1.9 / DT));
    expect(w.enemies.count).toBe(4);
    expect(live(w).every((e) => e.state === 'telegraph')).toBe(true);
  });
});

describe('the ranged skeleton (Skeleton Mage)', () => {
  it('walks in to about 9 m and stops; backs off when closer than 6 m', () => {
    const s = new Sim([['a', 'bastion']]);
    const a = s.hero('a');
    a.maxHp = 1e7;
    a.hp = 1e7;
    const e = s.foe(a.x, a.z + 20, 1000, 'ranged');
    e.speed = 2;
    s.run(12);
    const d = Math.hypot(e.x - a.x, e.z - a.z);
    expect(d).toBeGreaterThan(E.ranged.backOffDist);
    expect(d).toBeLessThan(E.ranged.keepDist + 1);
    e.x = a.x;
    e.z = a.z + 3;
    s.run(2);
    expect(Math.hypot(e.x - a.x, e.z - a.z)).toBeGreaterThan(3.5);
  });

  it('casts after its wind-up; the bolt hits the hero it was aimed at for 8', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    const e = s.pin(s.foe(a.x, a.z + 9, 1000, 'ranged'));
    s.tick();
    expect(e.state).toBe('casting');
    s.run(E.ranged.swingWindupSec - DT);
    expect(s.w.enemyBolts.count).toBe(0);
    s.tick();
    expect(s.w.enemyBolts.count).toBe(1);
    const hp = a.hp;
    s.run(1.2);
    expect(hp - a.hp).toBeCloseTo(E.ranged.damage, 6);
    expect(s.w.enemyBolts.count).toBe(0);
  });

  it('a hero who sidesteps is missed; the bolt expires at its range', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    s.pin(s.foe(a.x, a.z + 9, 1000, 'ranged'));
    s.tick();
    s.run(E.ranged.swingWindupSec);
    expect(s.w.enemyBolts.count).toBe(1);
    const hp = a.hp;
    s.hold(Math.round(0.8 / DT), { a: { moveX: 1 } });
    s.run((E.ranged.boltRange - 0.8 * E.ranged.boltSpeed) / E.ranged.boltSpeed + 0.1);
    expect(a.hp).toBe(hp);
    expect(s.w.enemyBolts.count).toBe(0);
  });

  it('flies through downed heroes and hits the standing one behind', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    const a = s.hero('a');
    const b = s.hero('b');
    b.x = 10;
    b.z = 0;
    a.x = 10;
    a.z = 4;
    a.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    s.pin(s.foe(10, 9, 1000, 'ranged'));
    const hp = b.hp;
    s.run(2);
    expect(a.hp).toBe(0);
    expect(hp - b.hp).toBeCloseTo(E.ranged.damage, 6);
  });

  it('an enemy hit: flak and Bulwark reduce it', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.flakT = 100;
    s.pin(s.foe(a.x, a.z + 9, 1000, 'ranged'));
    let hp = a.hp;
    s.run(2);
    expect(hp - a.hp).toBeCloseTo(E.ranged.damage * TUNING.pickups.flak.damageTakenMul, 6);

    const t = quietTuning();
    t.heroes.bastion.aura = { ...TUNING.heroes.bastion.aura };
    const s2 = new Sim(
      [
        ['a', 'ember'],
        ['b', 'bastion'],
      ],
      t,
    );
    const a2 = s2.hero('a');
    const b2 = s2.hero('b');
    b2.x = a2.x + 1;
    b2.z = a2.z - 1;
    s2.pin(s2.foe(a2.x, a2.z + 9, 1000, 'ranged'));
    hp = a2.hp;
    s2.run(2);
    expect(a2.auras & AURA_BITS.bulwark).toBeTruthy();
    expect(hp - a2.hp).toBeCloseTo(E.ranged.damage * TUNING.heroes.bastion.aura.damageTakenMul, 6);
  });

  it('a stun cancels the cast', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    const e = s.pin(s.foe(a.x, a.z + 9, 1000, 'ranged'));
    s.tick();
    expect(e.state).toBe('casting');
    e.stunT = 1;
    s.run(0.8);
    expect(s.w.enemyBolts.count).toBe(0);
  });
});

describe('the brute (Skeleton Warrior)', () => {
  it('swings for 14 every 2.2 s', () => {
    const t = quietTuning();
    const s = new Sim([['a', 'ember']], t);
    const a = s.hero('a');
    s.pin(s.foe(a.x, a.z + 1.2, 1e6, 'brute'));
    const hp = a.hp;
    s.run(5.2);
    // Swings start at 0, 2.2 and 4.4 s; each lands after the wind-up.
    expect(hp - a.hp).toBeCloseTo(3 * E.brute.damage, 6);
  });
});

describe('the boss (scaled-up Skeleton Warrior)', () => {
  it('swings for 25', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    const b = s.pin(s.foe(a.x, a.z + 2.5, 1e6, 'boss'));
    b.slamCd = 100;
    const hp = a.hp;
    s.run(E.boss.swingWindupSec + 0.1);
    expect(hp - a.hp).toBeCloseTo(E.boss.damage, 6);
  });

  it('slam: a 1.2 s wind-up, then 40 to every standing hero within 4 m and a 4 m knockback', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    const a = s.hero('a');
    const far = s.hero('b');
    a.x = 10;
    a.z = 0;
    far.x = 10;
    far.z = 10;
    const b = s.pin(s.foe(10, 3.6, 1e6, 'boss'));
    b.slamCd = 0;
    s.tick();
    expect(b.state).toBe('slamming');
    const hp = a.hp;
    s.run(E.boss.slam.windupSec - 2 * DT);
    expect(a.hp).toBe(hp);
    s.hold(2);
    expect(hp - a.hp).toBeCloseTo(E.boss.slam.damage, 6);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(3.6 + E.boss.slam.knockback, 1);
    expect(far.hp).toBe(far.maxHp);
    expect(b.slamCd).toBeGreaterThan(E.boss.slam.everySec - E.boss.slam.windupSec - 0.2);
  });

  it('a hero who walks out of the ring during the wind-up is not hit', () => {
    const s = new Sim([['a', 'gale']]);
    const a = s.hero('a');
    a.x = 10;
    a.z = 0;
    const b = s.pin(s.foe(10, 3.6, 1e6, 'boss'));
    b.slamCd = 0;
    s.tick();
    expect(b.state).toBe('slamming');
    const hp = a.hp;
    s.hold(Math.round(E.boss.slam.windupSec / DT) + 2, { a: { moveZ: -1 } });
    expect(a.hp).toBe(hp);
  });

  it('summons 6 rushers at 66% and 33% HP, once each; a big hit crossing both fires both', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    const b = s.pin(s.foe(a.x, a.z + 6, 1000, 'boss'));
    b.slamCd = 100;
    b.hp = 700;
    s.tick();
    expect(live(s.w).filter((e) => e.kind === 'rusher')).toHaveLength(0);
    b.hp = 600;
    s.tick();
    expect(live(s.w).filter((e) => e.kind === 'rusher')).toHaveLength(6);
    s.tick();
    expect(live(s.w).filter((e) => e.kind === 'rusher')).toHaveLength(6);
    b.hp = 650;
    s.tick();
    expect(live(s.w).filter((e) => e.kind === 'rusher')).toHaveLength(6);
    b.hp = 300;
    s.tick();
    const r = live(s.w).filter((e) => e.kind === 'rusher');
    expect(r).toHaveLength(12);
    // Summons skip the telegraph but rise, at the boss's level, around the boss.
    for (const e of r) {
      expect(e.state).toBe('spawning');
      expect(e.level).toBe(b.level);
      expect(Math.hypot(e.x - b.x, e.z - b.z)).toBeLessThan(5);
    }

    const s2 = new Sim([['a', 'ember']]);
    const b2 = s2.pin(s2.foe(10, 6, 1000, 'boss'));
    b2.slamCd = 100;
    b2.hp = 100;
    s2.tick();
    expect(live(s2.w).filter((e) => e.kind === 'rusher')).toHaveLength(12);
  });

  it('summons stop at the enemy cap', () => {
    const t = quietTuning();
    t.waves.enemyCap = 5;
    const s = new Sim([['a', 'ember']], t);
    const b = s.pin(s.foe(10, 6, 1000, 'boss'));
    b.slamCd = 100;
    b.hp = 100;
    s.tick();
    expect(s.w.enemies.count).toBe(5);
  });

  it('immune to stun, blind, root and knockback; taunt and slows work', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    const a = s.hero('a');
    const bb = s.hero('b');
    a.x = 15;
    a.z = -10;
    bb.x = 15;
    bb.z = 20;
    const boss = s.foe(15, 0, 1e6, 'boss');
    boss.speed = E.boss.speed;
    boss.slamCd = 100;
    boss.stunT = 5;
    boss.blindT = 5;
    boss.rootT = 5;
    boss.kvx = 20;
    s.run(1);
    expect(boss.z).toBeLessThan(-0.5 * boss.speed);
    expect(Math.abs(boss.x - 15)).toBeLessThan(0.05);
    expect(boss.stunT + boss.blindT + boss.rootT).toBe(0);

    boss.tauntId = 'b';
    boss.tauntT = 3;
    s.tick();
    expect(boss.targetId).toBe('b');

    const z0 = boss.z;
    boss.zoneSlowFrac = 0.5;
    boss.zoneSlowT = 10;
    s.run(1);
    expect(boss.z - z0).toBeCloseTo(boss.speed * 0.5, 1);
  });
});
