import { describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES, heroKit, zoneKit, type HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { heroStats, STAT_KEYS, statBars } from '../../../client/src/hud/statBars';

/**
 * Hero stat bars (JCCJ, NOTES.md 2026-11-19): Health, Damage, Range, Area and Speed at level 1,
 * computed from the kit, scaled from the weakest of the 8 heroes (a short bar) to the strongest.
 */

function expected(id: HeroId, t: Tuning = TUNING): Record<string, number> {
  const k = heroKit(id, 1, t) as unknown as Record<string, unknown> & { maxHp: number; speed: number };
  const atk = (k.bolt ?? k.melee) as { damage: number; intervalSec: number; range?: number; reach?: number };
  const z = zoneKit(HEROES[id].zoneId, 1, t) as unknown as Record<string, number | undefined>;
  return {
    health: k.maxHp,
    damage: atk.damage / atk.intervalSec,
    range: atk.range ?? atk.reach!,
    area: z.dps! * t.zones.durationSec + (z.impactDamage ?? 0) + (z.burnDps ?? 0) * (z.burnSec ?? 0),
    speed: k.speed,
  };
}

const MIN = TUNING.client.statBars.minFrac;

describe('hero stat bars', () => {
  it('five stats, in order; the starting minimum bar is 15%', () => {
    expect(STAT_KEYS).toEqual(['health', 'damage', 'range', 'area', 'speed']);
    expect(MIN).toBe(0.15);
    for (const id of HERO_IDS) expect(statBars(id).map((r) => r.key)).toEqual(STAT_KEYS);
  });

  it('the values are the kit formulas at level 1, for all 8 heroes', () => {
    for (const id of HERO_IDS) {
      const s = heroStats(id);
      const e = expected(id);
      for (const key of STAT_KEYS) expect(s[key], `${id} ${key}`).toBeCloseTo(e[key]!, 9);
    }
  });

  it('the weakest hero gets the minimum bar, the strongest a full one, the rest in order', () => {
    for (const key of STAT_KEYS) {
      const vals = HERO_IDS.map((id) => heroStats(id)[key]);
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      for (const id of HERO_IDS) {
        const v = heroStats(id)[key];
        const f = statBars(id).find((r) => r.key === key)!.frac;
        if (v === lo) expect(f, `${id} ${key}`).toBeCloseTo(MIN, 9);
        if (v === hi) expect(f, `${id} ${key}`).toBeCloseTo(1, 9);
        expect(f).toBeGreaterThanOrEqual(MIN - 1e-9);
        expect(f).toBeLessThanOrEqual(1 + 1e-9);
        expect(f).toBeCloseTo(MIN + ((1 - MIN) * (v - lo)) / (hi - lo), 9);
      }
    }
  });

  it('labels and value texts', () => {
    const gale = statBars('gale');
    expect(gale.map((r) => r.label)).toEqual(['Health', 'Damage', 'Range', 'Area', 'Speed']);
    for (const id of HERO_IDS) {
      const [hp, dmg, rng, area, spd] = statBars(id).map((r) => r.text);
      expect(hp).toMatch(/^\d+$/);
      expect(dmg).toMatch(/^\d+(\.\d)?\/s$/);
      expect(rng).toMatch(/^\d+(\.\d)? m$/);
      expect(area).toMatch(/^\d+(\.\d)? per zone$/);
      expect(spd).toMatch(/^\d+(\.\d)? m\/s$/);
    }
    // Pinned examples from today's tuning.
    expect(statBars('ember').map((r) => r.text)).toEqual([
      '400',
      '36.4/s',
      '12 m',
      '58.8 per zone',
      '5.4 m/s',
    ]);
  });

  it('all equal: every bar full', () => {
    const t = structuredClone(TUNING);
    for (const id of HERO_IDS) t.heroes[id].speed = 5;
    for (const id of HERO_IDS) expect(statBars(id, t).find((r) => r.key === 'speed')!.frac).toBe(1);
  });

  it('follows the tuning, cached per tuning object', () => {
    const t = structuredClone(TUNING);
    t.heroes.gale.speed = 99;
    expect(statBars('gale', t).find((r) => r.key === 'speed')!.text).toBe('99 m/s');
    expect(statBars('gale', t).find((r) => r.key === 'speed')!.frac).toBe(1);
    expect(statBars('gale', t)).toBe(statBars('gale', t));
    expect(statBars('gale').find((r) => r.key === 'speed')!.text).toBe('6.8 m/s');
  });
});
