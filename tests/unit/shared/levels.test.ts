/**
 * Stage 2d.1: hero levels 1 to 3 (NOTES.md 2026-11-16, "Stage 2d planning"). Amounts scale by the
 * level factor; multipliers and fractions scale their bonus part; radii, durations, ranges,
 * cooldowns, speeds, counts and every E stay at level 1.
 */
import { describe, expect, it } from 'vitest';
import { HERO_IDS, heroKit, zoneKit, ZONE_IDS } from '@crossfire/shared/heroes';
import {
  catchUp,
  clampLevel,
  HERO_LEVEL_FIELDS,
  levelForXp,
  levelMul,
  scaleBonus,
  xpCap,
  ZONE_LEVEL_FIELDS,
} from '@crossfire/shared/rules/levels';
import { TUNING } from '@crossfire/shared/tuning';

const H = TUNING.heroes;
const Z = TUNING.zones;

describe('level starting values (NOTES.md 2026-11-16)', () => {
  it('3 levels at ×1, ×1.15 and ×1.3; XP to reach them is cumulative and rising', () => {
    expect(TUNING.levels.max).toBe(3);
    expect(TUNING.levels.statMul).toEqual([1, 1.15, 1.3]);
    const x = TUNING.levels.xpToLevel;
    expect(x).toHaveLength(3);
    expect(x[0]).toBe(0);
    expect(x[1]!).toBeGreaterThan(0);
    expect(x[2]!).toBeGreaterThan(x[1]!);
  });

  it('XP per source: kills by kind, a combo to each caster, healing and soak per HP, a revive', () => {
    const xp = TUNING.xp;
    expect(xp.kill.rusher).toBeGreaterThan(0);
    expect(xp.kill.ranged).toBeGreaterThan(xp.kill.rusher);
    expect(xp.kill.brute).toBeGreaterThan(xp.kill.ranged);
    expect(xp.kill.boss).toBeGreaterThan(xp.kill.brute);
    expect(xp.combo).toBeGreaterThan(0);
    expect(xp.perHealHp).toBeGreaterThan(0);
    expect(xp.revive).toBeGreaterThan(0);
    expect(xp.perSoakHp).toBeGreaterThan(0);
  });
});

describe('levelMul, clampLevel, scaleBonus', () => {
  it('the factor per level, clamped to 1..3 and floored; junk is level 1', () => {
    expect(levelMul(1)).toBe(1);
    expect(levelMul(2)).toBe(1.15);
    expect(levelMul(3)).toBe(1.3);
    expect(clampLevel(0)).toBe(1);
    expect(clampLevel(-4)).toBe(1);
    expect(clampLevel(2.9)).toBe(2);
    expect(clampLevel(7)).toBe(3);
    expect(clampLevel(NaN)).toBe(1);
    expect(levelMul(9)).toBe(1.3);
  });

  it('scales the bonus part of a multiplier (the 2d planning examples)', () => {
    // Bulwark 0.85 → 0.8275 → 0.805
    expect(scaleBonus(0.85, 1.15)).toBeCloseTo(0.8275, 10);
    expect(scaleBonus(0.85, 1.3)).toBeCloseTo(0.805, 10);
    // Mist 1.2 → 1.23 → 1.26 (H2)
    expect(scaleBonus(1.2, 1.15)).toBeCloseTo(1.23, 10);
    expect(scaleBonus(1.2, 1.3)).toBeCloseTo(1.26, 10);
    // The old Fury 1.10 → 1.115 → 1.13
    expect(scaleBonus(1.1, 1.15)).toBeCloseTo(1.115, 10);
    expect(scaleBonus(1.1, 1.3)).toBeCloseTo(1.13, 10);
    // The old Tailwind 2 → 2.15 → 2.3
    expect(scaleBonus(2, 1.15)).toBeCloseTo(2.15, 10);
    expect(scaleBonus(1, 1.3)).toBe(1);
  });
});

/** Reads `kit.block.key` (or `kit.key` for the root block). */
function read(kit: object, block: string, key: string): number {
  const b = block === 'root' ? kit : (kit as Record<string, Record<string, number>>)[block]!;
  return (b as Record<string, number>)[key]!;
}

describe('heroKit by level', () => {
  it('level 1 is the tuning kit itself', () => {
    for (const id of HERO_IDS) expect(heroKit(id, 1)).toBe(H[id]);
  });

  it('pins the scaled fields per hero (health, basic, passive, aura)', () => {
    const f = (id: keyof typeof HERO_LEVEL_FIELDS) =>
      HERO_LEVEL_FIELDS[id].map((x) => `${x.block}.${x.key}:${x.kind}`);
    expect(f('ember')).toEqual([
      'root.maxHp:amount',
      'bolt.damage:amount',
      'passive.burnDps:amount',
      'aura.dps:amount',
    ]);
    expect(f('bastion')).toEqual([
      'root.maxHp:amount',
      'melee.damage:amount',
      'passive.reflectFrac:amount',
      'aura.damageTakenMul:bonus',
    ]);
    expect(f('tide')).toEqual([
      'root.maxHp:amount',
      'bolt.damage:amount',
      'passive.damageDealtMul:bonus',
      'aura.regenPerSec:amount',
    ]);
    expect(f('gale')).toEqual([
      'root.maxHp:amount',
      'melee.damage:amount',
      'passive.perStack:amount',
      'aura.attackRateMul:bonus',
    ]);
    expect(f('brand')).toEqual([
      'root.maxHp:amount',
      'melee.damage:amount',
      'passive.healPerHit:amount',
      'aura.burningBonus:amount',
      'aura.otherBonus:amount',
    ]);
    expect(f('quarry')).toEqual([
      'root.maxHp:amount',
      'bolt.damage:amount',
      'passive.splashFrac:amount',
      'aura.xpBonus:amount',
    ]);
    expect(f('surge')).toEqual([
      'root.maxHp:amount',
      'melee.damage:amount',
      'passive.healPerHit:amount',
      'aura.cooldownRateMul:bonus',
    ]);
    expect(f('zephyr')).toEqual([
      'root.maxHp:amount',
      'bolt.damage:amount',
      'passive.damageFrac:amount',
      'aura.pierceFrac:amount',
    ]);
  });

  it.each(HERO_IDS)('%s: listed fields scale at levels 2 and 3, everything else stays', (id) => {
    const base = H[id] as unknown as Record<string, unknown>;
    const fields = HERO_LEVEL_FIELDS[id];
    for (const level of [2, 3]) {
      const f = levelMul(level);
      const kit = heroKit(id, level) as unknown as Record<string, unknown>;
      expect(kit).not.toBe(base);
      for (const x of fields) {
        const b = read(base, x.block, x.key);
        const want = x.kind === 'amount' ? b * f : scaleBonus(b, f);
        expect(read(kit, x.block, x.key), `${id} L${level} ${x.block}.${x.key}`).toBeCloseTo(want, 10);
      }
      // Every other number is untouched, the E block included.
      expect(kit.utility).toEqual(base.utility);
      for (const block of Object.keys(base)) {
        const bv = base[block];
        if (typeof bv === 'number') {
          if (!fields.some((x) => x.block === 'root' && x.key === block)) expect(kit[block]).toBe(bv);
          continue;
        }
        for (const [key, v] of Object.entries(bv as Record<string, number>)) {
          if (fields.some((x) => x.block === block && x.key === key)) continue;
          expect(read(kit, block, key), `${id} ${block}.${key}`).toBe(v);
        }
      }
    }
  });

  it('the examples: Ember 380 → 437 → 494 HP; Bulwark ×0.77 at level 2; Prospector 32.5% at level 3', () => {
    expect(heroKit('ember', 2).maxHp).toBeCloseTo(437, 10);
    expect(heroKit('ember', 3).maxHp).toBeCloseTo(494, 10);
    expect(heroKit('bastion', 2).aura.damageTakenMul).toBeCloseTo(0.77, 10);
    expect(heroKit('quarry', 3).aura.xpBonus).toBeCloseTo(0.325, 10);
  });

  it('precomputed: the same object every call (no per-tick allocation); junk levels clamp', () => {
    expect(heroKit('gale', 2)).toBe(heroKit('gale', 2));
    expect(heroKit('gale', 3)).toBe(heroKit('gale', 3));
    expect(heroKit('gale', 3)).not.toBe(heroKit('gale', 2));
    expect(heroKit('gale', 9)).toBe(heroKit('gale', 3));
    expect(heroKit('gale', 0)).toBe(H.gale);
  });

  it('a test tuning gets its own scaled kits', () => {
    const t = structuredClone(TUNING);
    t.heroes.ember.bolt.damage = 100;
    expect(heroKit('ember', 2, t).bolt.damage).toBeCloseTo(115, 10);
    expect(heroKit('ember', 2).bolt.damage).toBeCloseTo(H.ember.bolt.damage * 1.15, 10);
  });

  it('the base kit is never changed', () => {
    const before = structuredClone(H);
    for (const id of HERO_IDS) heroKit(id, 3);
    expect(H).toEqual(before);
  });
});

describe('zoneKit by level (the caster level at cast)', () => {
  it('pins the scaled fields per zone', () => {
    const f = (id: keyof typeof ZONE_LEVEL_FIELDS) => ZONE_LEVEL_FIELDS[id].map((x) => `${x.key}:${x.kind}`);
    expect(f('fire')).toEqual(['dps:amount']);
    expect(f('earth')).toEqual(['dps:amount', 'impactDamage:amount']);
    expect(f('water')).toEqual(['dps:amount', 'impactDamage:amount']);
    expect(f('air')).toEqual(['dps:amount']);
    expect(f('flashpoint')).toEqual([
      'dps:amount',
      'impactDamage:amount',
      'burnDps:amount',
      'burstDamage:amount',
    ]);
    expect(f('rockfall')).toEqual(['dps:amount', 'damageTakenMul:bonus']);
    expect(f('rain')).toEqual(['dps:amount', 'healPerSec:amount']);
    expect(f('storm')).toEqual(['strikeDamage:amount']);
  });

  it.each(ZONE_IDS)('%s: listed fields scale, the rest (stuns, speeds, holds) stays', (id) => {
    const base = Z[id] as unknown as Record<string, number>;
    expect(zoneKit(id, 1)).toBe(Z[id]);
    for (const level of [2, 3]) {
      const f = levelMul(level);
      const k = zoneKit(id, level) as unknown as Record<string, number>;
      expect(zoneKit(id, level)).toBe(zoneKit(id, level));
      for (const [key, v] of Object.entries(base)) {
        const field = ZONE_LEVEL_FIELDS[id].find((x) => x.key === key);
        const want = !field ? v : field.kind === 'amount' ? v * f : scaleBonus(v, f);
        expect(k[key], `${id} L${level} ${key}`).toBeCloseTo(want, 10);
      }
    }
  });

  it('Rockfall ×1.2 → ×1.23 → ×1.26', () => {
    expect(zoneKit('rockfall', 2).damageTakenMul).toBeCloseTo(1.23, 10);
    expect(zoneKit('rockfall', 3).damageTakenMul).toBeCloseTo(1.26, 10);
  });
});

describe('levelForXp and xpCap', () => {
  it('the highest level whose threshold is reached', () => {
    const [, l2, l3] = TUNING.levels.xpToLevel as [number, number, number];
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(l2 - 0.01)).toBe(1);
    expect(levelForXp(l2)).toBe(2);
    expect(levelForXp(l3 - 0.01)).toBe(2);
    expect(levelForXp(l3)).toBe(3);
    expect(levelForXp(l3 * 10)).toBe(3);
    expect(levelForXp(NaN)).toBe(1);
    expect(xpCap()).toBe(l3);
  });
});

describe('catchUp (the last player is lifted when the second-to-last reaches a level)', () => {
  it('one player: never', () => {
    expect(catchUp([1])).toBeNull();
    expect(catchUp([])).toBeNull();
  });

  it('two players level together', () => {
    expect(catchUp([2, 1])).toEqual({ index: 1, level: 2 });
    expect(catchUp([1, 3])).toEqual({ index: 0, level: 3 });
    expect(catchUp([2, 2])).toBeNull();
  });

  it('three or more: only when the last is alone below the second-to-last', () => {
    expect(catchUp([1, 1, 2])).toBeNull();
    expect(catchUp([2, 1, 2])).toEqual({ index: 1, level: 2 });
    expect(catchUp([3, 1, 2])).toEqual({ index: 1, level: 2 });
    expect(catchUp([3, 2, 3])).toEqual({ index: 1, level: 3 });
    expect(catchUp([1, 3, 3])).toEqual({ index: 0, level: 3 });
    expect(catchUp([3, 3, 3])).toBeNull();
  });

  it('eight players', () => {
    expect(catchUp([2, 2, 2, 2, 2, 2, 2, 1])).toEqual({ index: 7, level: 2 });
    expect(catchUp([2, 2, 2, 2, 2, 2, 1, 1])).toBeNull();
    expect(catchUp([3, 3, 3, 3, 3, 3, 2, 3])).toEqual({ index: 6, level: 3 });
  });
});
