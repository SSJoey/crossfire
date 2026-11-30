/**
 * Stage 3b: the citadel powers and the overcharge in the World (NOTES.md 2026-11-21, "Stage 3b
 * planning"). Enemies sit in the +x sector (no arena obstacle there); heroes stand just south of
 * the citadel, out of every enemy's way.
 */
import { describe, expect, it } from 'vitest';
import { elementIndex, type Element, type HeroId } from '@crossfire/shared/heroes';
import { CITADEL_ID, tierOf } from '@crossfire/shared/rules/citadel';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { CastId, EnemyKind, GameMode, InputMessage } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World, type WorldEvent } from '../../../server/src/sim/world';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const R = TUNING.ring.holdRadius;
const P = TUNING.citadel.powers;
const O = TUNING.citadel.overcharge;
const fi = (el: Element) => elementIndex(el);

/** A spot `gap` m off the citadel's wall to the south (−z). */
const SOUTH = (gap = 1, dx = 0): [number, number] => [dx, -(R + gap)];

class Sim3b {
  readonly w: World;
  now = 0;
  private seq = 0;
  readonly patch: Record<string, Partial<InputMessage>> = {};
  private readonly once = new Map<string, Partial<InputMessage>>();
  /** Every event of every tick so far. */
  readonly events: WorldEvent[] = [];

  constructor(
    heroes: [string, HeroId, number, number][],
    t: Tuning = quietTuning(),
    citadel = true,
    mode: GameMode = 'waves',
  ) {
    // Stage 3j: no wave-end repair, so the power sums hold (an empty wave table clears at once).
    t.citadel.repairFrac = 0;
    this.w = new World({ seed: 1, tuning: t });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, mode, citadel);
    for (const [id, , x, z] of heroes) {
      const h = this.w.heroes.get(id)!;
      h.x = x;
      h.z = z;
    }
  }

  hero(id: string) {
    return this.w.heroes.get(id)!;
  }

  /** G (or another cast) for one tick. */
  press(id: string, cast: CastId = 'g'): void {
    this.once.set(id, { cast });
  }

  tick(): void {
    this.now += TICK_MS;
    this.seq++;
    for (const h of this.w.heroes.values()) {
      this.w.setInput(
        h.id,
        input(this.seq, {
          aimX: h.x,
          aimZ: h.z - 5,
          ...(this.patch[h.id] ?? {}),
          ...(this.once.get(h.id) ?? {}),
        }),
        this.now,
      );
      this.once.delete(h.id);
    }
    this.w.step(this.now);
    this.events.push(...this.w.events);
  }

  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      this.tick();
      each?.();
    }
  }

  /** A risen enemy at (x, z) that stays put (speed 0). */
  foe(x: number, z = 0, kind: EnemyKind = 'rusher', hp = 10_000, speed = 0): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = speed;
    e.hp = hp;
    e.maxHp = hp;
    return e;
  }

  tier(el: Element): number {
    return tierOf(this.w.citadelTiers, el);
  }
}

function hitting(dmg = 10): Tuning {
  const t = quietTuning();
  t.enemies.rusher.damage = dmg;
  return t;
}

describe('tiers in the World', () => {
  it('count the standing heroes of each element; synced as one byte', () => {
    const s = new Sim3b([
      ['e', 'ember', ...SOUTH(1, -1)],
      ['b', 'brand', ...SOUTH(1, 1)],
      ['t', 'tide', ...SOUTH(1, 0)],
    ]);
    s.tick();
    expect(s.tier('fire')).toBe(2);
    expect(s.tier('water')).toBe(1);
    expect(s.tier('earth')).toBe(0);
    expect(s.tier('air')).toBe(0);
  });

  it('change in the tick a hero goes down, and in the tick one stands up', () => {
    const s = new Sim3b([
      ['e', 'ember', ...SOUTH(1, -1)],
      ['b', 'brand', ...SOUTH(1, 0)],
      ['t', 'tide', ...SOUTH(1, 1)],
    ]);
    s.tick();
    expect(s.tier('fire')).toBe(2);
    s.hero('b').hp = 0;
    s.tick();
    expect(s.hero('b').status).toBe('downed');
    expect(s.tier('fire')).toBe(1);
    s.patch.t = { revive: true };
    let stoodTier = -1;
    s.run(TUNING.revive.downedReviveSec + 0.5, () => {
      if (stoodTier < 0 && s.hero('b').status === 'standing') stoodTier = s.tier('fire');
    });
    expect(stoodTier).toBe(2);
  });

  it('citadel off: no tiers, no powers', () => {
    const s = new Sim3b([['e', 'ember', ...SOUTH(1)]], quietTuning(), false);
    s.foe(R + 5);
    s.run(2);
    expect(s.w.citadelTiers).toBe(0);
    expect(s.w.projectiles.count).toBe(0);
  });
});

describe('Firebolts', () => {
  it('a real bolt from the wall at an enemy attacking the citadel, once a second; it burns', () => {
    const s = new Sim3b([['e', 'ember', ...SOUTH(1)]]);
    const foe = s.foe(R + 5);
    s.run(0.9);
    expect(foe.targetId).toBe(CITADEL_ID);
    expect(foe.hp).toBe(10_000);
    s.run(0.5);
    expect(foe.hp).toBeLessThanOrEqual(10_000 - P.fire.damage);
    expect(foe.burnT).toBeGreaterThan(0);
    expect(foe.burnDps).toBe(P.fire.burnDps);
    expect(foe.burnBy).toBe('');
    // One bolt a second: about 2 by 2.4 s.
    const before = foe.hp;
    s.run(1);
    expect(before - foe.hp).toBeGreaterThanOrEqual(P.fire.damage);
  });

  it('credits nobody: no kill credit, no last hitter, no aggro', () => {
    const s = new Sim3b([['e', 'ember', ...SOUTH(1)]]);
    const foe = s.foe(R + 4, 0, 'rusher', 15);
    s.run(1.5);
    expect(foe.hp).toBe(0);
    expect(s.w.kills).toBe(1);
    expect(s.hero('e').stats.kills).toBe(0);
    expect(foe.lastHitBy).toBe('');
    expect(foe.aggroId).toBeNull();
  });

  it('ignores enemies not attacking the citadel or further than 10 m from the wall', () => {
    const s = new Sim3b([['e', 'ember', ...SOUTH(1)]]);
    const far = s.foe(R + P.fire.range + 1.5);
    s.run(2);
    expect(far.hp).toBe(10_000);
    expect(s.w.projectiles.count).toBe(0);
  });

  it('tier 2: two targets a second', () => {
    // Stage 3j: the heroes stand 4 m off the wall, out of the foes' 5 m threat radius.
    const s = new Sim3b([
      ['e', 'ember', ...SOUTH(4, -1)],
      ['b', 'brand', ...SOUTH(4, 1)],
    ]);
    const a = s.foe(R + 3, 0);
    const b = s.foe(R + 5, 1.5);
    const c = s.foe(R + 8, -1.5);
    s.run(1.4);
    expect(a.hp).toBeLessThan(10_000);
    expect(b.hp).toBeLessThan(10_000);
    expect(c.hp).toBe(10_000);
  });

  it('a full bolt pool fires nothing and does not throw', () => {
    const s = new Sim3b([['e', 'ember', ...SOUTH(1)]]);
    s.foe(R + 4);
    const pool = s.w.projectiles;
    while (pool.count < pool.capacity) pool.spawn('x', 'ember', 0, -30, 0, -1, 0, 1e9, 0, 0.1);
    expect(() => s.run(1.5)).not.toThrow();
    expect(pool.count).toBe(pool.capacity);
  });
});

describe('Stone ward', () => {
  function wardRun(heroes: [string, HeroId][]) {
    const s = new Sim3b(
      heroes.map(([id, h], i) => [id, h, ...SOUTH(1, i * 1.2 - 0.6)] as [string, HeroId, number, number]),
      hitting(10),
    );
    // Stage 3j: from the north, so it never comes within 5 m of the heroes south of the wall.
    const foe = s.foe(0, R + 4, 'rusher', 10_000, TUNING.enemies.rusher.speed);
    s.run(6);
    return { s, foe };
  }

  it('tier 1: each hit on the citadel × 0.80; the attacker is slowed 30%', () => {
    const { s, foe } = wardRun([['q', 'quarry']]);
    expect(s.w.citadelHits).toBeGreaterThan(0);
    expect(s.w.citadelDmgTotal / s.w.citadelHits).toBeCloseTo(10 * 0.8, 5);
    expect(foe.wardSlowT).toBeGreaterThan(0);
    expect(foe.wardSlowFrac).toBe(P.earth.slowFrac);
  });

  it('tier 2: × 0.65', () => {
    const { s } = wardRun([
      ['q', 'quarry'],
      ['b', 'bastion'],
    ]);
    expect(s.w.citadelDmgTotal / s.w.citadelHits).toBeCloseTo(10 * 0.65, 5);
  });

  it('off: hits land in full', () => {
    const { s, foe } = wardRun([['e', 'ember']]);
    expect(s.w.citadelDmgTotal / s.w.citadelHits).toBeCloseTo(10, 5);
    expect(foe.wardSlowT).toBe(0);
  });
});

describe('Spring', () => {
  it('repairs 4 HP/s and heals standing heroes within 4 m of the wall 4 HP/s; not beyond', () => {
    const s = new Sim3b([
      ['t', 'tide', ...SOUTH(1)],
      ['far', 'ember', ...SOUTH(P.water.radius + 1)],
    ]);
    s.w.citadelHp = 1000;
    s.hero('t').hp = 100;
    s.hero('far').hp = 100;
    s.run(1);
    expect(s.w.citadelHp).toBeCloseTo(1000 + P.water.repairPerSec[0]!, 5);
    expect(s.hero('t').hp).toBeCloseTo(100 + P.water.healPerSec[0]!, 5);
    expect(s.hero('far').hp).toBe(100);
  });

  it('tier 2 doubles both; never above max', () => {
    const s = new Sim3b([
      ['t', 'tide', ...SOUTH(1, -1)],
      ['u', 'surge', ...SOUTH(1, 1)],
    ]);
    s.w.citadelHp = 1000;
    s.hero('t').hp = 100;
    s.run(1);
    expect(s.w.citadelHp).toBeCloseTo(1000 + P.water.repairPerSec[1]!, 5);
    expect(s.hero('t').hp).toBeCloseTo(100 + P.water.healPerSec[1]!, 5);
    s.w.citadelHp = s.w.citadelMaxHp - 1;
    s.run(1);
    expect(s.w.citadelHp).toBe(s.w.citadelMaxHp);
  });

  it('a hit that brings it to 0 ends the run: the repair never lifts it back', () => {
    const s = new Sim3b([['t', 'tide', ...SOUTH(1)]], hitting(5000));
    s.w.citadelHp = 5;
    // Stage 3j: north of the wall, out of Tide's 5 m threat radius.
    s.foe(0, R + 1, 'rusher', 10_000, TUNING.enemies.rusher.speed);
    s.run(3);
    expect(s.w.result).toBe('fell');
    expect(s.w.citadelHp).toBe(0);
  });
});

describe('Gale pulse', () => {
  it('every 20 s at tier 1: enemies within 4 m of the wall are pushed out about 4 m; not beyond', () => {
    const s = new Sim3b([['g', 'gale', ...SOUTH(1)]]);
    const near = s.foe(R + 2);
    const far = s.foe(R + P.air.radius + 1.5, 2);
    s.run(19.9);
    expect(near.x).toBeCloseTo(R + 2, 1);
    s.run(1.5);
    expect(near.x).toBeGreaterThan(R + 2 + P.air.knockback - 0.5);
    expect(far.x).toBeCloseTo(R + P.air.radius + 1.5, 1);
    expect(s.w.galePulses).toBe(1);
  });

  it('every 12 s at tier 2, on a fixed schedule even on empty ground', () => {
    const s = new Sim3b([
      ['g', 'gale', ...SOUTH(1, -1)],
      ['z', 'zephyr', ...SOUTH(1, 1)],
    ]);
    s.run(24.05);
    expect(s.w.galePulses).toBe(2);
  });

  it('the boss is not pushed', () => {
    const s = new Sim3b([['g', 'gale', ...SOUTH(1)]]);
    const boss = s.foe(R + 2.5, 0, 'boss');
    s.run(20.5);
    expect(boss.x).toBeCloseTo(R + 2.5, 1);
  });
});

describe('the overcharge (G)', () => {
  it('Ember: a ring of fire 0–3 m off the wall for 5 s at 15 dps; nobody gets credit', () => {
    const s = new Sim3b([['e', 'ember', ...SOUTH(1)]]);
    s.w.t.citadel.powers.fire.damage = 0; // keep Firebolts out of the sums
    s.w.t.citadel.powers.fire.burnDps = 0;
    // Stage 3j: north of the wall, out of Ember's 5 m threat radius (so no aggro at all).
    const inside = s.foe(0, R + 2);
    const outside = s.foe(2, R + O.fire.width + 1.5);
    s.press('e');
    s.tick();
    expect(s.w.ocCd[fi('fire')]).toBeCloseTo(O.cooldownSec, 1);
    expect(s.w.fireRingT).toBeGreaterThan(O.fire.durationSec - 0.1);
    s.run(6);
    expect(10_000 - inside.hp).toBeCloseTo(O.fire.dps * O.fire.durationSec, 0);
    expect(outside.hp).toBe(10_000);
    expect(inside.aggroId).toBeNull();
    expect(s.w.fireRingT).toBe(0);
    expect(s.events.filter((e) => e.type === 'overcharge')).toEqual([
      { type: 'overcharge', id: 'e', element: 'fire' },
    ]);
  });

  it('Earth: roots every enemy within 6 m for 2 s; the boss stays unrooted', () => {
    const s = new Sim3b([['b', 'bastion', ...SOUTH(1)]]);
    const near = s.foe(R + 5);
    const far = s.foe(R + O.earth.radius + 1.5, 2);
    const boss = s.foe(R + 3, -2, 'boss');
    s.press('b');
    s.tick();
    expect(near.rootT).toBeGreaterThan(O.earth.rootSec - 0.1);
    expect(far.rootT).toBe(0);
    expect(boss.rootT).toBe(0);
  });

  it('Water: repairs 15% at once (capped) and heals heroes within 4 m by 25% of their max HP', () => {
    const s = new Sim3b([
      ['t', 'tide', ...SOUTH(1)],
      ['far', 'ember', ...SOUTH(O.water.radius + 1)],
    ]);
    s.w.t.citadel.powers.water.repairPerSec = [0, 0];
    s.w.t.citadel.powers.water.healPerSec = [0, 0];
    s.w.citadelHp = 1000;
    s.hero('t').hp = 100;
    s.hero('far').hp = 100;
    s.press('t');
    s.tick();
    expect(s.w.citadelHp).toBeCloseTo(1000 + O.water.repairFrac * s.w.citadelMaxHp, 5);
    expect(s.hero('t').hp).toBeCloseTo(100 + O.water.healFrac * s.hero('t').maxHp, 5);
    expect(s.hero('far').hp).toBe(100);
    const s2 = new Sim3b([['t', 'tide', ...SOUTH(1)]]);
    s2.w.citadelHp = s2.w.citadelMaxHp - 10;
    s2.press('t');
    s2.tick();
    expect(s2.w.citadelHp).toBe(s2.w.citadelMaxHp);
  });

  it('Air: an 8 m pulse at once (6 m knockback); the passive timer is untouched', () => {
    const s = new Sim3b([['g', 'gale', ...SOUTH(1)]]);
    const near = s.foe(R + 7);
    const far = s.foe(R + O.air.radius + 1.5, 2);
    const boss = s.foe(R + 3, -2, 'boss');
    s.press('g');
    s.run(1.5);
    expect(near.x).toBeGreaterThan(R + 7 + O.air.knockback - 0.5);
    expect(far.x).toBeCloseTo(R + O.air.radius + 1.5, 1);
    expect(boss.x).toBeCloseTo(R + 3, 1);
    expect(s.w.galePulses).toBe(0);
    s.run(19);
    expect(s.w.galePulses).toBe(1);
  });

  it('the cooldown is shared by the heroes of one element, and not with other elements', () => {
    const s = new Sim3b([
      ['e', 'ember', ...SOUTH(1, -1)],
      ['b', 'brand', ...SOUTH(1, 0)],
      ['q', 'quarry', ...SOUTH(1, 1)],
    ]);
    s.press('e');
    s.tick();
    const cd = s.w.ocCd[fi('fire')]!;
    expect(cd).toBeGreaterThan(0);
    s.press('b');
    s.tick();
    expect(s.w.ocCd[fi('fire')]).toBeLessThan(cd);
    expect(s.w.ocCounts[fi('fire')]).toBe(1);
    s.press('q');
    s.tick();
    expect(s.w.ocCounts[fi('earth')]).toBe(1);
    // Ready again after 45 s.
    s.run(O.cooldownSec);
    expect(s.w.ocCd[fi('fire')]).toBe(0);
    s.press('b');
    s.tick();
    expect(s.w.ocCounts[fi('fire')]).toBe(2);
  });

  it('refused out of range, downed, or with the citadel off', () => {
    const s = new Sim3b([
      ['e', 'ember', ...SOUTH(O.range + 0.5)],
      ['t', 'tide', ...SOUTH(1)],
    ]);
    s.press('e');
    s.tick();
    expect(s.w.ocCd[fi('fire')]).toBe(0);
    s.hero('t').hp = 0;
    s.tick();
    s.press('t');
    s.tick();
    expect(s.w.ocCd[fi('water')]).toBe(0);
    const off = new Sim3b([['e', 'ember', ...SOUTH(1)]], quietTuning(), false);
    off.press('e');
    off.tick();
    expect(off.w.ocCd[fi('fire')]).toBe(0);
    expect(off.w.ocCounts[fi('fire')]).toBe(0);
  });

  it('the cooldown runs in any state, with nobody of that element standing', () => {
    const s = new Sim3b([
      ['e', 'ember', ...SOUTH(1)],
      ['t', 'tide', ...SOUTH(1, 1)],
    ]);
    s.press('e');
    s.tick();
    s.hero('e').hp = 0;
    s.run(10);
    expect(s.w.ocCd[fi('fire')]).toBeCloseTo(O.cooldownSec - 10 - DT, 1);
  });

  it('never fuses: a ring of fire beside a hero water zone makes no combo', () => {
    const s = new Sim3b([
      ['e', 'ember', ...SOUTH(1)],
      ['t', 'tide', ...SOUTH(1, 1)],
    ]);
    s.press('e');
    s.tick();
    s.patch.t = { aimX: R + 2, aimZ: 0 };
    s.press('t', 'q');
    s.run(1);
    expect(s.w.zones.count).toBeGreaterThan(0);
    expect(s.w.combos.count).toBe(0);
  });
});
