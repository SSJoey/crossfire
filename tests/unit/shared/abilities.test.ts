import { describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES, heroKit, isHeroId } from '@crossfire/shared/heroes';
import {
  assistRange,
  blinkTarget,
  canCast,
  clampCast,
  damageTaken,
  dashStep,
  healed,
  inStrip,
  meleeHits,
  shieldAbsorb,
  strongestSlow,
  tailwindHit,
} from '@crossfire/shared/rules/abilities';
import { segmentsCross } from '@crossfire/shared/rules/obstacles';
import { TUNING } from '@crossfire/shared/tuning';

const H = TUNING.heroes;
const Z = TUNING.zones;

describe('hero kits match the 1b definition (NOTES.md 2026-11-09)', () => {
  it('the four Phase 1 heroes come first, with their element, style and model (2c adds four)', () => {
    expect([...HERO_IDS].slice(0, 4)).toEqual(['ember', 'bastion', 'tide', 'gale']);
    expect(HEROES.ember).toMatchObject({ element: 'fire', style: 'ranged', model: 'Mage' });
    expect(HEROES.bastion).toMatchObject({ element: 'earth', style: 'melee', model: 'Knight' });
    expect(HEROES.tide).toMatchObject({ element: 'water', style: 'ranged', model: 'Rogue_Hooded' });
    expect(HEROES.gale).toMatchObject({ element: 'air', style: 'melee', model: 'Rogue' });
  });

  it('names every slot', () => {
    expect(HEROES.ember).toMatchObject({
      basicAttack: 'Fire bolt',
      zone: 'Fire zone',
      utility: 'Flame step',
      passive: 'Kindle',
    });
    expect(HEROES.bastion).toMatchObject({
      basicAttack: 'Sword chop',
      zone: 'Quake slam',
      utility: 'Stone skin',
      passive: 'Steadfast',
    });
    expect(HEROES.tide).toMatchObject({
      basicAttack: 'Water bolt',
      zone: 'Tidal pool',
      utility: 'Mending wave',
      passive: 'Undertow',
    });
    expect(HEROES.gale).toMatchObject({
      basicAttack: 'Twin daggers',
      zone: 'Cyclone',
      utility: 'Gust dash',
      passive: 'Tailwind',
    });
  });

  it('keeps the agreed props per model', () => {
    expect(HEROES.ember.props).toEqual(['2H_Staff']);
    expect(HEROES.bastion.props).toEqual(['1H_Sword', 'Round_Shield']);
    expect(HEROES.tide.props).toEqual(['1H_Crossbow']);
    expect(HEROES.gale.props).toEqual(['Knife', 'Knife_Offhand']);
  });

  it('base stats and basic attacks: look-test values with the 2026-11-10 rebalance, moved by the hero rework (H1, 2026-12-02)', () => {
    expect([H.ember.maxHp, H.bastion.maxHp, H.tide.maxHp, H.gale.maxHp]).toEqual([380, 500, 390, 400]);
    for (const id of HERO_IDS) expect(H[id].radius).toBe(0.5);
    expect([H.ember.speed, H.bastion.speed, H.tide.speed, H.gale.speed]).toEqual([5.4, 4.8, 5.4, 6.4]);
    expect(H.ember.bolt).toMatchObject({ damage: 22, intervalSec: 0.55, range: 11, speed: 22 });
    expect(H.tide.bolt).toMatchObject({ damage: 20, intervalSec: 0.6, range: 12.5, speed: 22 });
    expect(H.bastion.melee).toMatchObject({ damage: 29, intervalSec: 0.8, reach: 2.5 });
    expect(H.gale.melee).toMatchObject({ damage: 19, intervalSec: 0.45, reach: 2.2 });
  });

  it('zones: shared size, duration, range and cooldown; distinct effects', () => {
    expect(Z).toMatchObject({ radius: 3, durationSec: 4.2, castRange: 11, cooldownSec: 5 });
    expect(Z.fire).toMatchObject({ dps: 14 });
    expect(Z.earth).toMatchObject({ dps: 6, impactDamage: 30, stunSec: 1 });
    expect(Z.water).toMatchObject({ dps: 6, slowFrac: 0.5 });
    expect(Z.air).toMatchObject({ dps: 6, pullSpeed: 2 });
  });

  it('E utilities and passives', () => {
    expect(H.ember.utility).toMatchObject({ cooldownSec: 8, range: 6 });
    expect(H.ember.passive).toMatchObject({ burnDps: 4, burnSec: 2 });
    expect(H.bastion.utility).toMatchObject({
      cooldownSec: 14,
      durationSec: 4,
      damageTakenMul: 0.4,
      tauntRadius: 6,
      tauntSec: 4,
    });
    expect(H.bastion.passive).toMatchObject({ damageTakenMul: 0.85 });
    expect(H.tide.utility).toMatchObject({ cooldownSec: 16, radius: 6, healFrac: 0.3 });
    expect(H.tide.passive).toMatchObject({ slowFrac: 0.3, slowSec: 1.5 });
    expect(H.gale.utility).toMatchObject({ cooldownSec: 7, distance: 7, durationSec: 0.25, knockback: 3 });
    expect(H.gale.passive).toMatchObject({ every: 4, mult: 2 });
  });

  it('heroKit reads the numbers through a level (always 1 for now)', () => {
    expect(heroKit('gale')).toBe(H.gale);
    expect(heroKit('gale', 1)).toBe(H.gale);
  });

  it('isHeroId accepts only own hero ids', () => {
    for (const id of HERO_IDS) expect(isHeroId(id)).toBe(true);
    for (const bad of [
      '__proto__',
      'constructor',
      'toString',
      'Ember',
      '',
      'Brand',
      1,
      null,
      undefined,
      ['ember'],
      {},
    ])
      expect(isHeroId(bad)).toBe(false);
  });
});

describe('canCast', () => {
  it('needs a standing hero and a finished cooldown', () => {
    expect(canCast('standing', 0)).toBe(true);
    expect(canCast('standing', 0.001)).toBe(false);
    expect(canCast('downed', 0)).toBe(false);
    expect(canCast('dead', 0)).toBe(false);
  });
});

describe('clampCast', () => {
  const out = { x: 0, z: 0 };
  it('a cast beyond range is clamped along the aim direction', () => {
    clampCast(1, 1, 1, 31, 11, out);
    expect(out.x).toBeCloseTo(1);
    expect(out.z).toBeCloseTo(12);
    clampCast(0, 0, 30, 40, 11, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(11);
    expect(out.x / out.z).toBeCloseTo(30 / 40);
  });
  it('exactly at range or closer is unchanged', () => {
    clampCast(0, 0, 0, 11, 11, out);
    expect(out).toEqual({ x: 0, z: 11 });
    clampCast(2, 2, 4, 5, 11, out);
    expect(out).toEqual({ x: 4, z: 5 });
  });
  it('aiming at the hero itself casts on the hero', () => {
    clampCast(3, 4, 3, 4, 11, out);
    expect(out).toEqual({ x: 3, z: 4 });
  });
});

describe('Flame step (blinkTarget)', () => {
  const out = { x: 0, z: 0 };
  it('blinks to the aim point, at most 6 m', () => {
    blinkTarget(5, 0, 8, 0, 6, out);
    expect(out.x).toBeCloseTo(8);
    blinkTarget(5, 0, 20, 0, 6, out);
    expect(out.x).toBeCloseTo(11);
    expect(out.z).toBeCloseTo(0);
  });
  it('stays inside the map and off the hold platform', () => {
    blinkTarget(38, 0, 60, 0, 6, out);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(TUNING.ring.mapRadius);
    blinkTarget(4, 0, -4, 0, 6, out);
    expect(Math.hypot(out.x, out.z)).toBeGreaterThanOrEqual(TUNING.ring.holdRadius - 1e-9);
  });
  it('stops short of the first obstacle on the line (stage 2b.1)', () => {
    const rock = [{ x: 0, z: 10, r: 1, kind: 'rock' as const }];
    blinkTarget(0, 5, 0, 11, 6, out, TUNING.ring, 0.5, rock);
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.z).toBeLessThanOrEqual(8.5 + 1e-6);
    expect(out.z).toBeGreaterThan(8.4);
    // Past the obstacle's side: no stop.
    blinkTarget(3, 5, 3, 11, 6, out, TUNING.ring, 0.5, rock);
    expect(out.z).toBeCloseTo(11, 6);
  });
});

describe('Gust dash (dashStep)', () => {
  it('covers 7 m over 0.25 s, then stops', () => {
    const p = { x: 5, z: 0 };
    const u = H.gale.utility;
    const speed = u.distance / u.durationSec;
    const dt = 1 / TUNING.tickHz;
    for (let i = 0; i < Math.round(u.durationSec / dt); i++) dashStep(p, 0, 1, speed, dt);
    expect(p.x).toBeCloseTo(5);
    expect(p.z).toBeCloseTo(7);
  });
  it('is held inside the map', () => {
    const p = { x: 39, z: 0 };
    dashStep(p, 1, 0, 28, 0.05);
    expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(TUNING.ring.mapRadius + 1e-9);
  });
  it('stops at an obstacle and says so (stage 2b.1)', () => {
    const rock = [{ x: 0, z: 10, r: 1, kind: 'rock' as const }];
    const p = { x: 0, z: 7 };
    expect(dashStep(p, 0, 1, 28, 0.05, TUNING.ring, 0.5, rock)).toBe(false);
    expect(p.z).toBeCloseTo(8.4, 9);
    expect(dashStep(p, 0, 1, 28, 0.05, TUNING.ring, 0.5, rock)).toBe(true);
    expect(p.z).toBeCloseTo(8.5, 6);
    expect(p.z).toBeLessThanOrEqual(8.5 + 1e-9);
  });
});

describe('damageTaken (Steadfast, Stone skin)', () => {
  it('other heroes take full damage', () => {
    expect(damageTaken(10, 'ember', false)).toBe(10);
    expect(damageTaken(10, 'gale', true)).toBe(10);
  });
  it('Bastion takes 15% less always, ×0.34 with Stone skin', () => {
    expect(damageTaken(10, 'bastion', false)).toBeCloseTo(8.5);
    expect(damageTaken(10, 'bastion', true)).toBeCloseTo(3.4);
  });
});

describe('Mending wave (healed)', () => {
  it('heals 30% of max HP, never above max', () => {
    expect(healed(100, 400, 0.3)).toBe(220);
    expect(healed(350, 400, 0.3)).toBe(400);
    expect(healed(400, 400, 0.3)).toBe(400);
  });
});

describe('strongestSlow', () => {
  it('takes the strongest active slow, ignoring expired ones', () => {
    expect(strongestSlow(0.5, 0.2, 0.3, 1.5)).toBe(0.5);
    expect(strongestSlow(0.5, 0, 0.3, 1.5)).toBe(0.3);
    expect(strongestSlow(0, 0, 0, 0)).toBe(0);
    expect(strongestSlow(0.5, 1, 0.3, 0)).toBe(0.5);
  });
});

describe('Tailwind (tailwindHit)', () => {
  it('every 4th hitting swing doubles, then the count restarts', () => {
    const r = { count: 0, mult: 1 };
    const mults: number[] = [];
    for (let i = 0; i < 9; i++) {
      tailwindHit(r.count, 4, 2, r);
      mults.push(r.mult);
    }
    expect(mults).toEqual([1, 1, 1, 2, 1, 1, 1, 2, 1]);
  });
});

describe('meleeHits', () => {
  const out = new Int32Array(16);
  const foe = (x: number, z: number, targetable = true, hp = 10) => ({ x, z, targetable, hp });

  it('hits every risen enemy in reach inside the front arc', () => {
    const enemies = [
      foe(0, 2), // ahead, in reach
      foe(1.5, 1.5), // 45°, in reach
      foe(0, -1), // behind
      foe(0, 3.5), // beyond reach + 0.4 (2.8)
      foe(0, 2.7), // within reach + extra
      foe(0, 1, false), // still rising
      foe(0.2, 1, true, 0), // already dead
    ];
    const n = meleeHits(0, 0, 0, 1, 2.4, enemies, enemies.length, out);
    expect([...out.slice(0, n)].sort()).toEqual([0, 1, 4]);
  });

  it('the arc edge is cos ≥ 0.35', () => {
    const a = Math.acos(0.35);
    const inside = foe(Math.sin(a - 0.02) * 2, Math.cos(a - 0.02) * 2);
    const outside = foe(Math.sin(a + 0.02) * 2, Math.cos(a + 0.02) * 2);
    expect(meleeHits(0, 0, 0, 1, 2.4, [inside, outside], 2, out)).toBe(1);
    expect(out[0]).toBe(0);
  });

  it('an enemy on top of the hero is hit', () => {
    expect(meleeHits(0, 0, 0, 1, 2.4, [foe(0, 0)], 1, out)).toBe(1);
  });
});

describe('stage 2c shared rules (NOTES.md 2026-11-15)', () => {
  describe('inStrip (Charge path, Spike line, Gust knock-aside)', () => {
    // A 6 m strip along +z from the origin, half-width 0.5, for an enemy of radius 0.45.
    const hit = (x: number, z: number) => inStrip(x, z, 0, 1, 6, 0.5, 0.45);
    it('inside along the line, and to the side within half-width + radius', () => {
      expect(hit(0, 3)).toBe(true);
      expect(hit(0.95, 3)).toBe(true);
      expect(hit(-0.95, 3)).toBe(true);
    });
    it('outside past the side, behind the start or past the end (by more than the radius)', () => {
      expect(hit(0.96, 3)).toBe(false);
      expect(hit(0, -0.46)).toBe(false);
      expect(hit(0, 6.46)).toBe(false);
      expect(hit(0, 6.44)).toBe(true);
    });
    it('works along any direction', () => {
      const d = Math.SQRT1_2;
      expect(inStrip(3, 3, d, d, 6, 0.5, 0)).toBe(true);
      expect(inStrip(3, -3, d, d, 6, 0.5, 0)).toBe(false);
    });
  });

  describe('shieldAbsorb (Tidal guard)', () => {
    it('absorbs up to the shield left', () => {
      expect(shieldAbsorb(30, 120)).toBe(30);
      expect(shieldAbsorb(150, 120)).toBe(120);
      expect(shieldAbsorb(10, 0)).toBe(0);
    });
    it('the shield takes the hit after the multipliers: Bastion-style ×0.5 then 40 left in the shield', () => {
      const afterMul = 100 * 0.5;
      const absorbed = shieldAbsorb(afterMul, 40);
      expect(absorbed).toBe(40);
      expect(afterMul - absorbed).toBe(10);
    });
  });

  describe('strongestSlow with Quicksand (a third slot)', () => {
    it('the strongest of zone, bolt and aura wins', () => {
      expect(strongestSlow(0, 0, 0, 0, 0.15)).toBe(0.15);
      expect(strongestSlow(0.5, 1, 0, 0, 0.15)).toBe(0.5);
      expect(strongestSlow(0, 0, 0.3, 1, 0.15)).toBe(0.3);
      expect(strongestSlow(0.1, 1, 0, 0, 0.15)).toBe(0.15);
    });
    it('leaving the third slot out keeps the old answer', () => {
      expect(strongestSlow(0.5, 0.2, 0.3, 1.5)).toBe(0.5);
    });
  });

  describe('assistRange with Farsight', () => {
    it('bolt range × the multiplier, and melee reach × the multiplier plus assistExtra', () => {
      expect(assistRange('zephyr', TUNING, 1.15)).toBeCloseTo(13.5 * 1.15, 9);
      expect(assistRange('brand', TUNING, 1.15)).toBeCloseTo(2.4 * 1.15 + TUNING.melee.assistExtra, 9);
      expect(assistRange('quarry')).toBe(14.5);
    });
  });

  describe('segmentsCross (Wind wall against an enemy bolt)', () => {
    // A wall from (-2.5, 5) to (2.5, 5).
    const wall = [-2.5, 5, 2.5, 5] as const;
    it('a bolt crossing the wall returns its fraction along the bolt', () => {
      expect(segmentsCross(0, 4, 0, 6, ...wall)).toBeCloseTo(0.5, 9);
      expect(segmentsCross(2, 0, 2, 10, ...wall)).toBeCloseTo(0.5, 9);
    });
    it('a bolt past the end, short of the wall or parallel to it: −1', () => {
      expect(segmentsCross(3, 4, 3, 6, ...wall)).toBe(-1);
      expect(segmentsCross(0, 3, 0, 4.9, ...wall)).toBe(-1);
      expect(segmentsCross(-3, 5, 3, 5, ...wall)).toBe(-1);
    });
    it('touching the wall at the bolt end counts', () => {
      expect(segmentsCross(0, 4, 0, 5, ...wall)).toBeCloseTo(1, 9);
    });
  });
});
