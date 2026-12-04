/**
 * Stage H4a on the server: the strongest burn, Meteor's burn, Inferno, Freeze and the boss rule.
 * Heroes stand at (10, 0), (10, 3)… facing +z (sim1d).
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { ENEMY_FX } from '@crossfire/shared/types';
import { enemyFx, type SimEnemy } from '../../../server/src/sim/enemies';
import type { SimHero } from '../../../server/src/sim/heroes';
import { DT, Sim, quietTuning } from './sim1d';

const U = TUNING.ultimates;
const lost = (e: SimEnemy) => e.maxHp - e.hp;
const ult = { cast: 'u' as const };

function l3(s: Sim, id: string): SimHero {
  const h = s.hero(id);
  h.level = 3;
  return h;
}
function one(hero: HeroId, t: Tuning = quietTuning()): { s: Sim; h: SimHero } {
  const s = new Sim([['a', hero]], t);
  return { s, h: l3(s, 'a') };
}
const burn = (e: SimEnemy, dps: number, sec: number, by = 'a') => {
  e.burnDps = dps;
  e.burnT = sec;
  e.burnBy = by;
};

describe('the strongest burn wins', () => {
  it("Kindle (4/s) does not cut a running 10/s burn, and takes over once it's out", () => {
    const { s } = one('ember');
    const e = s.pin(s.foe(10, 4));
    burn(e, 10, 3);
    s.hold(20, { a: { attack: true, aimX: 10, aimZ: 4 } });
    expect(e.burnDps).toBe(10);
    s.hold(Math.round(4 / DT), { a: { attack: true, aimX: 10, aimZ: 4 } });
    expect(e.burnDps).toBeCloseTo(TUNING.heroes.ember.passive.burnDps * TUNING.levels.statMul[2]!, 9);
  });

  it('a stronger burn replaces a weaker one', () => {
    const { s } = one('ember');
    const e = s.pin(s.foe(10, 5));
    burn(e, 4, 2);
    s.tick({ a: { cast: 'u', aimX: 10, aimZ: 5 } });
    s.run(U.meteor.delaySec + 0.1);
    expect(e.burnDps).toBe(U.meteor.burnDps);
  });
});

describe('Meteor', () => {
  it('220 on impact, then 10/s for 4 s, credited to Ember: 260 in all', () => {
    const { s } = one('ember');
    const e = s.pin(s.foe(10, 5));
    s.tick({ a: { cast: 'u', aimX: 10, aimZ: 5 } });
    s.run(U.meteor.delaySec + U.meteor.burnSec + 1);
    expect(lost(e)).toBeCloseTo(260, 4);
    expect(e.burnBy).toBe('a');
    expect(e.burnT).toBe(0);
  });

  it("the burn goes on into a collapsed revenant's remains", () => {
    const { s } = one('ember');
    const e = s.pin(s.foe(10, 5, 216, 'revenant'));
    s.tick({ a: { cast: 'u', aimX: 10, aimZ: 5 } });
    s.run(U.meteor.delaySec + 0.1);
    expect(e.state).toBe('collapsed');
    expect(e.burnDps).toBe(U.meteor.burnDps);
  });
});

describe('Inferno (Brand)', () => {
  it('6 s of 33/s plus the 10/s burn in r 5: 258 in all, nothing outside', () => {
    const { s, h } = one('brand');
    const e = s.pin(s.foe(10, 4.5));
    const far = s.pin(s.foe(10, 6));
    s.tick({ a: ult });
    s.run(U.inferno.durationSec + 2);
    expect(lost(e)).toBeCloseTo(258, 3);
    expect(far.hp).toBe(far.maxHp);
    expect(h.ultT).toBe(0);
    expect(e.burnT).toBe(0);
    expect(e.lastHitBy).toBe('a');
  });

  it('follows Brand', () => {
    const { s, h } = one('brand');
    const e = s.pin(s.foe(-10, 0));
    s.tick({ a: ult });
    expect(e.hp).toBe(e.maxHp);
    h.x = -10;
    h.z = 3;
    s.tick();
    expect(lost(e)).toBeGreaterThan(0);
  });

  it('an enemy that leaves burns until the ultimate ends, no longer', () => {
    const { s, h } = one('brand');
    const e = s.pin(s.foe(10, 3));
    s.tick({ a: ult });
    s.run(1);
    h.x = -10;
    s.run(U.inferno.durationSec - 1.5);
    expect(e.burnT).toBeGreaterThan(0);
    s.run(1);
    expect(e.burnT).toBe(0);
  });

  it('ends when Brand goes down', () => {
    const { s, h } = one('brand');
    s.tick({ a: ult });
    h.hp = 0;
    s.run(0.2);
    expect(h.ultT).toBe(0);
    const e = s.pin(s.foe(10, 3));
    s.run(1);
    expect(e.hp).toBe(e.maxHp);
  });

  it("the ring's damage takes no aggro", () => {
    const s = new Sim([['a', 'brand']]);
    s.w.start(s.now, 'waves', true);
    const h = l3(s, 'a');
    h.x = 12;
    h.z = 0;
    const e = s.pin(s.foe(16.5, 0));
    s.tick({ a: ult });
    s.run(1);
    expect(e.aggroId).toBeNull();
  });

  it('no faster swings and no heal from it', () => {
    const swings = (cast: boolean) => {
      const { s, h } = one('brand');
      s.pin(s.foe(10, 1.5, 1e6));
      if (cast) s.tick({ a: ult });
      else s.tick();
      h.hp = 100;
      let n = 0;
      let seq = h.actSeq;
      for (let i = 0; i < Math.round(4 / DT); i++) {
        s.tick({ a: { attack: true, aimX: 10, aimZ: 1.5 } });
        if (h.actSeq !== seq) n++;
        seq = h.actSeq;
      }
      return { n, hp: h.hp };
    };
    expect(swings(true).n).toBe(swings(false).n);
  });
});

describe('Freeze (Surge)', () => {
  it('80 damage within 7 m, then frozen 6 s; not outside, not the still rising', () => {
    const { s } = one('surge');
    const e = s.foe(10, 6.5);
    e.speed = 2;
    const far = s.foe(10, 8);
    const rising = s.pin(s.foe(11, 2));
    rising.state = 'spawning';
    rising.targetable = false;
    rising.timer = 10;
    s.tick({ a: ult });
    expect(lost(e)).toBeCloseTo(U.freeze.damage, 6);
    expect(far.hp).toBe(far.maxHp);
    expect(rising.hp).toBe(rising.maxHp);
    const z = e.z;
    s.run(5.5);
    expect(e.z).toBeCloseTo(z, 6);
    expect(enemyFx(e) & ENEMY_FX.stunned).toBeTruthy();
    expect(enemyFx(e) & ENEMY_FX.vulnerable).toBeTruthy();
    s.run(1);
    expect(e.z).toBeLessThan(z);
    expect(enemyFx(e) & (ENEMY_FX.stunned | ENEMY_FX.vulnerable)).toBe(0);
  });

  it('cancels a wind-up, an aim and a dash tell', () => {
    const { s } = one('surge');
    const cases = [
      ['rusher', 'winding'],
      ['ranged', 'casting'],
      ['archer', 'aiming'],
      ['assassin', 'lunging'],
    ] as const;
    const foes = cases.map(([kind, state], i) => {
      const e = s.pin(s.foe(12 + i, 3, 10_000, kind));
      e.state = state;
      e.timer = 0.5;
      return e;
    });
    s.tick({ a: ult });
    for (const e of foes) expect(e.state, e.kind).toBe('moving');
  });

  it('+50% damage taken for 6 s, added to Rockfall (+20%), not multiplied', () => {
    const { s } = one('surge');
    const e = s.pin(s.foe(10, 4));
    s.tick({ a: ult });
    burn(e, 10, 1);
    let before = e.hp;
    s.run(1);
    expect(before - e.hp).toBeCloseTo(15, 4);
    e.vulnMul = 1.2;
    e.vulnT = 2;
    burn(e, 10, 1);
    before = e.hp;
    s.run(1);
    expect(before - e.hp).toBeCloseTo(17, 4);
    s.run(5);
    burn(e, 10, 1);
    before = e.hp;
    s.run(1);
    expect(before - e.hp).toBeCloseTo(10, 4);
  });
});

describe('Freeze on the boss', () => {
  const setup = () => {
    const { s, h } = one('surge');
    // In the 7 m, and far enough out that it is still walking while the tests measure it.
    const boss = s.foe(10, 6.8, 100_000, 'boss');
    boss.speed = 1;
    boss.slamCd = 1e9;
    return { s, h, boss };
  };
  const recast = (s: Sim, h: SimHero) => {
    h.uCd = 0;
    s.tick({ a: ult });
  };

  it('frozen 3 s, slowed 50% for the other 3, +50% for all 6', () => {
    const { s, boss } = setup();
    s.tick({ a: ult });
    const z0 = boss.z;
    s.run(2.8);
    expect(boss.z).toBeCloseTo(z0, 6);
    s.run(0.4);
    const z1 = boss.z;
    s.run(1);
    expect(z1 - boss.z).toBeCloseTo(0.5, 2);
    burn(boss, 10, 1);
    const hp = boss.hp;
    s.run(1);
    expect(hp - boss.hp).toBeCloseTo(15, 4);
  });

  it('cancels a slam wind-up', () => {
    const { s, boss } = setup();
    boss.state = 'slamming';
    boss.timer = 1;
    s.tick({ a: ult });
    expect(boss.state).toBe('moving');
  });

  it('cannot be frozen again until 10 s after the freeze ends; still slowed and hurt', () => {
    const { s, h, boss } = setup();
    s.tick({ a: ult });
    s.run(7);
    boss.z = 6.8;
    const hp = boss.hp;
    recast(s, h);
    expect(hp - boss.hp).toBeCloseTo(U.freeze.damage, 6);
    const z = boss.z;
    s.run(1);
    expect(z - boss.z).toBeCloseTo(0.5, 2);
    // 13 s after the first cast: free again.
    s.run(5.2);
    boss.z = 6.8;
    recast(s, h);
    const z2 = boss.z;
    s.run(1);
    expect(boss.z).toBeCloseTo(z2, 6);
  });

  it('stays immune to stun, blind, root and knockback from anything else', () => {
    const { s, boss } = setup();
    boss.stunT = 2;
    boss.blindT = 2;
    boss.rootT = 2;
    s.tick();
    expect([boss.stunT, boss.blindT, boss.rootT]).toEqual([0, 0, 0]);
  });
});
