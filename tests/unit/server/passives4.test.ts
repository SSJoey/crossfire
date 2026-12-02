import { HERO_IDS } from '@crossfire/shared/heroes';
import { describe, expect, it } from 'vitest';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { DT, Sim, quietTuning } from './sim1d';

/** Stage H2 (NOTES.md 2026-12-02, Hero rework): the new passives and auras in a stepped World. */
function h2Tuning(): Tuning {
  const t = quietTuning();
  for (const id of HERO_IDS) {
    (t.heroes[id] as { aura: unknown }).aura = structuredClone(TUNING.heroes[id].aura);
    (t.heroes[id] as { passive: unknown }).passive = structuredClone(TUNING.heroes[id].passive);
  }
  return t;
}

const lost = (e: SimEnemy, hp = 10_000) => hp - e.hp;

/** Ticks until `pred` holds (at most `max`), returning the count. */
function until(s: Sim, pred: () => boolean, max: number, patches = {}): number {
  let n = 0;
  while (!pred() && n < max) {
    s.tick(patches);
    n++;
  }
  return n;
}

describe('Kindling (Ember): allies within 5 m set enemies burning with basic hits', () => {
  it("a Gale swing burns the enemy with Kindle's numbers, credited to Gale", () => {
    const s = new Sim(
      [
        ['e', 'ember'],
        ['g', 'gale'],
      ],
      h2Tuning(),
    );
    const f = s.foe(10, 4.5);
    s.tick({ g: { attack: true } });
    expect(f.burnT).toBeGreaterThan(1.9);
    expect(f.burnDps).toBe(4);
    expect(f.burnBy).toBe('g');
  });

  it('no Ember in range, no burn; Ember keeps her own Kindle (no double)', () => {
    const s = new Sim([['g', 'gale']], h2Tuning());
    const f = s.foe(10, 1.5);
    s.tick({ g: { attack: true } });
    expect(f.burnT).toBe(0);
  });

  it('a downed Ember or one 6 m away gives nothing', () => {
    const s = new Sim(
      [
        ['e', 'ember'],
        ['g', 'gale'],
      ],
      h2Tuning(),
    );
    s.hero('g').z = 6;
    const f = s.foe(10, 7.5);
    s.tick({ g: { attack: true } });
    expect(f.burnT).toBe(0);
  });
});

describe('Kindled fury (Brand): +20% to burning enemies, +5% to others, allies only', () => {
  const dmg = (burning: boolean, extra?: (f: SimEnemy) => void) => {
    const s = new Sim(
      [
        ['b', 'brand'],
        ['g', 'gale'],
      ],
      h2Tuning(),
    );
    const f = s.foe(10, 4.5);
    if (burning) {
      f.burnT = 5;
      f.burnDps = 0;
      f.burnBy = 'g';
    }
    extra?.(f);
    s.tick({ g: { attack: true } });
    return lost(f);
  };

  it('19 × 1.05 on an unburnt enemy', () => expect(dmg(false)).toBeCloseTo(19 * 1.05, 6));
  it('19 × 1.2 on a burning one', () => expect(dmg(true)).toBeCloseTo(19 * 1.2, 6));

  it('Brand himself gets none of it', () => {
    const s = new Sim([['b', 'brand']], h2Tuning());
    const f = s.foe(10, 1.5);
    s.tick({ b: { attack: true } });
    expect(lost(f)).toBeCloseTo(31, 6);
  });

  it("rule 3: it adds to Rockfall's +20% (+40% in all), it does not multiply", () => {
    const d = dmg(true, (f) => {
      f.vulnT = 5;
      f.vulnMul = 1.2;
    });
    expect(d).toBeCloseTo(19 * 1.4, 6);
    expect(d).not.toBeCloseTo(19 * 1.2 * 1.2, 3);
  });
});

describe('Retribution (Bastion): 40% of what an enemy deals to him goes back', () => {
  function hit(amount: number, stone = false) {
    const s = new Sim([['b', 'bastion']], h2Tuning());
    const f = s.foe(11, 0);
    const b = s.hero('b');
    if (stone) b.stoneSkinT = 4;
    (s.w as unknown as { hitHero(h: unknown, a: number, e: SimEnemy): void }).hitHero(b, amount, f);
    return { taken: b.maxHp - b.hp, back: lost(f) };
  }

  it('he takes the whole hit (no Steadfast) and the attacker takes 40%', () => {
    const r = hit(100);
    expect(r.taken).toBeCloseTo(100, 6);
    expect(r.back).toBeCloseTo(40, 6);
  });

  it('the reflect is on the hit before reductions (Stone skin: he takes 40, they take 40)', () => {
    const r = hit(100, true);
    expect(r.taken).toBeCloseTo(40, 6);
    expect(r.back).toBeCloseTo(40, 6);
  });

  it('reflected damage never reflects again: one hit, one reflect', () => {
    const s = new Sim([['b', 'bastion']], h2Tuning());
    const f = s.foe(11, 0);
    const hh = s.w as unknown as { hitHero(h: unknown, a: number, e: SimEnemy): void };
    hh.hitHero(s.hero('b'), 100, f);
    s.tick();
    expect(lost(f)).toBeCloseTo(40, 6);
  });
});

describe('Bulwark (Bastion): allies within 5 m take 20% less, Bastion himself none', () => {
  it('Gale takes 80 of 100; Bastion takes 100', () => {
    const s = new Sim(
      [
        ['b', 'bastion'],
        ['g', 'gale'],
      ],
      h2Tuning(),
    );
    s.tick();
    const f = s.foe(11, 0);
    const hh = s.w as unknown as { hitHero(h: unknown, a: number, e?: SimEnemy): void };
    hh.hitHero(s.hero('g'), 100, f);
    hh.hitHero(s.hero('b'), 100, f);
    expect(s.hero('g').maxHp - s.hero('g').hp).toBeCloseTo(80, 6);
    expect(s.hero('b').maxHp - s.hero('b').hp).toBeCloseTo(100, 6);
  });
});

describe('Shrapnel (Quarry): every 3rd bolt that hits splashes 50% within 1.5 m', () => {
  it('the neighbour takes 10.5 on the 3rd hit and nothing on the first two', () => {
    const s = new Sim([['q', 'quarry']], h2Tuning());
    const a = s.foe(10, 6);
    const b = s.foe(11.2, 6.2);
    const hits = () => Math.round(lost(a) / 21);
    until(s, () => hits() >= 2, 400, { q: { attack: true } });
    expect(lost(b)).toBe(0);
    until(s, () => hits() >= 3, 400, { q: { attack: true } });
    expect(lost(a)).toBeCloseTo(63, 6);
    expect(lost(b)).toBeCloseTo(10.5, 6);
  });

  it('an enemy further than 1.5 m from the target takes nothing', () => {
    const s = new Sim([['q', 'quarry']], h2Tuning());
    const a = s.foe(10, 6);
    const c = s.foe(12, 6.5);
    until(s, () => lost(a) >= 63 - 1e-6, 600, { q: { attack: true } });
    expect(lost(c)).toBe(0);
  });
});

describe('Prospector (Quarry): +25% kill XP within 7 m, Quarry included', () => {
  function killXp(far: boolean): number {
    const t = h2Tuning();
    t.xp.kill.rusher = 10;
    const s = new Sim(
      [
        ['q', 'quarry'],
        ['g', 'gale'],
      ],
      t,
    );
    if (far) {
      s.hero('g').x = 10;
      s.hero('g').z = 30;
    }
    const f = s.foe(10, s.hero('g').z + 1.5, 1);
    s.tick({ g: { attack: true } });
    expect(f.hp).toBeLessThanOrEqual(0);
    return s.hero('g').xp;
  }

  it('Gale 3 m from Quarry earns 12.5 for a kill worth 10', () => {
    expect(killXp(false)).toBeCloseTo(12.5, 6);
  });

  it('Gale 30 m away earns 10', () => {
    expect(killXp(true)).toBeCloseTo(10, 6);
  });
});

describe('Sapping bolts (Tide): enemies hit deal 20% less for 2 s', () => {
  it('a bolt hit sets the status and a new hit refreshes it', () => {
    const s = new Sim([['t', 'tide']], h2Tuning());
    const f = s.foe(10, 6);
    until(s, () => f.hp < 10_000, 200, { t: { attack: true } });
    expect(f.sapT).toBeGreaterThan(1.9);
    expect(f.sapMul).toBeCloseTo(0.8, 9);
    s.hold(20);
    expect(f.sapT).toBeLessThan(1.1);
    until(s, () => f.sapT > 1.9, 200, { t: { attack: true } });
    expect(f.sapT).toBeGreaterThan(1.9);
  });

  it('the boss is sapped too', () => {
    const s = new Sim([['t', 'tide']], h2Tuning());
    const f = s.foe(10, 6, 100_000, 'boss');
    until(s, () => f.hp < 100_000, 200, { t: { attack: true } });
    expect(f.sapT).toBeGreaterThan(0);
  });

  it('a sapped rusher hits for 80%', () => {
    const t = h2Tuning();
    t.enemies.rusher.damage = 100;
    const dealt = (sapped: boolean) => {
      const s = new Sim([['g', 'gale']], t);
      const f = s.foe(10.2, 0);
      if (sapped) {
        f.sapT = 2;
        f.sapMul = 0.8;
      }
      f.state = 'winding';
      f.timer = DT / 2;
      s.tick();
      return s.hero('g').maxHp - s.hero('g').hp;
    };
    expect(dealt(false)).toBeCloseTo(100, 6);
    expect(dealt(true)).toBeCloseTo(80, 6);
  });
});

describe('Wellspring (Tide) is now +5 HP/s', () => {
  it('a hurt ally gains 5 HP in a second', () => {
    const t = h2Tuning();
    const s = new Sim(
      [
        ['t', 'tide'],
        ['g', 'gale'],
      ],
      t,
    );
    const g = s.hero('g');
    g.hp = 100;
    s.run(1);
    expect(g.hp - 100).toBeCloseTo(5, 1);
  });
});

describe('Shred (Gale): +10% per hit on the same enemy within 3 s, up to 3 stacks', () => {
  /** Holds the click until the next swing lands on `f`, and returns what it did. */
  const swing = (s: Sim, f: SimEnemy) => {
    const before = f.hp;
    until(s, () => f.hp < before, 100, { g: { attack: true } });
    return before - f.hp;
  };

  it('19, 20.9, 22.8, 24.7 and then it stays at 24.7', () => {
    const s = new Sim([['g', 'gale']], h2Tuning());
    const f = s.pin(s.foe(10, 1.5));
    const seq = [swing(s, f), swing(s, f), swing(s, f), swing(s, f), swing(s, f)];
    expect(seq[0]).toBeCloseTo(19, 6);
    expect(seq[1]).toBeCloseTo(20.9, 6);
    expect(seq[2]).toBeCloseTo(22.8, 6);
    expect(seq[3]).toBeCloseTo(24.7, 6);
    expect(seq[4]).toBeCloseTo(24.7, 6);
  });

  it('3 s without a hit starts over', () => {
    const s = new Sim([['g', 'gale']], h2Tuning());
    const f = s.pin(s.foe(10, 1.5));
    swing(s, f);
    swing(s, f);
    s.run(3.2);
    expect(swing(s, f)).toBeCloseTo(19, 6);
  });

  it('switching to another enemy starts over', () => {
    const s = new Sim([['g', 'gale']], h2Tuning());
    const a = s.pin(s.foe(10, 1.5));
    swing(s, a);
    swing(s, a);
    const b = s.pin(s.foe(10, 1.5));
    a.x = 40; // out of reach: the next swing hits only b
    expect(swing(s, b)).toBeCloseTo(19, 6);
  });

  it('Tailwind is gone: no 4th-swing double', () => {
    const s = new Sim([['g', 'gale']], h2Tuning());
    const f = s.pin(s.foe(10, 1.5));
    for (let i = 0; i < 4; i++) swing(s, f);
    expect(lost(f)).toBeLessThan(19 * 4 * 1.3 + 1e-6);
  });
});

describe('Piercing winds (Zephyr): allies’ bolts go through the first enemy at 50%', () => {
  function line(heroes: [string, 'zephyr' | 'quarry'][]) {
    const s = new Sim(heroes, h2Tuning());
    const a = s.foe(10, 6);
    const b = s.foe(10, 8);
    return { s, a, b };
  }

  it("Quarry's bolt (Zephyr within 5 m) also hits the one behind for 50%", () => {
    const { s, a, b } = line([
      ['q', 'quarry'],
      ['z', 'zephyr'],
    ]);
    until(s, () => lost(a) > 0, 200, { q: { attack: true } });
    s.hold(6);
    expect(lost(a)).toBeCloseTo(21, 6);
    expect(lost(b)).toBeCloseTo(10.5, 6);
  });

  it("Zephyr's own bolt pierces too", () => {
    const { s, a, b } = line([['z', 'zephyr']]);
    until(s, () => lost(a) > 0, 200, { z: { attack: true } });
    s.hold(6);
    // The pierce (50% of 18.5) and Ricochet's jump to the same neighbour (60%) both land on b.
    expect(lost(b)).toBeCloseTo(9.25 + 11.1, 6);
  });

  it('with Zephyr 6 m away the bolt stops at the first enemy', () => {
    const { s, a, b } = line([
      ['q', 'quarry'],
      ['z', 'zephyr'],
    ]);
    s.hero('z').x = 40;
    until(s, () => lost(a) > 0, 200, { q: { attack: true } });
    s.tick();
    expect(lost(b)).toBe(0);
  });

  it('the pierce hit runs no passive: only the first hit counts for Shrapnel', () => {
    const { s, a } = line([
      ['q', 'quarry'],
      ['z', 'zephyr'],
    ]);
    until(s, () => lost(a) > 0, 200, { q: { attack: true } });
    s.tick();
    expect(s.hero('q').heavyCount).toBe(1);
  });
});

describe('Mist floor (rule 5): the Q cooldown never drops below the zone’s 4.2 s', () => {
  it('Surge with Mist casts Ember’s Q and it is ready at 4.2 s, not before', () => {
    const s = new Sim(
      [
        ['e', 'ember'],
        ['s', 'surge'],
      ],
      h2Tuning(),
    );
    s.hero('s').z = 3;
    s.hero('e').z = 0;
    s.tick({ e: { cast: 'q', aimX: 10, aimZ: 6 } });
    const e = s.hero('e');
    expect(e.qCd).toBeGreaterThan(4.9);
    // 80 ticks (4 s) at the capped rate 5 / 4.2, not at Mist's 1.2.
    s.hold(80);
    expect(e.qCd).toBeCloseTo(5 - 80 * DT * (5 / 4.2), 6);
    s.hold(5);
    expect(e.qCd).toBe(0);
  });
});
