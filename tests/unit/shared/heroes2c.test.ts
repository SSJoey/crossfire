/**
 * Stage 2c.1: the four new heroes in the shared tables (NOTES.md 2026-11-15, "Stage 2c planning"
 * and "Slice 2c.1 planning").
 */
import { describe, expect, it } from 'vitest';
import {
  dashKit,
  HERO_IDS,
  HERO_RADIUS,
  HEROES,
  heroKit,
  isHeroId,
  ZONE_IDS,
} from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';

const H = TUNING.heroes;

describe('eight heroes', () => {
  it('has the eight ids in order', () => {
    expect(HERO_IDS).toEqual(['ember', 'bastion', 'tide', 'gale', 'brand', 'quarry', 'surge', 'zephyr']);
  });

  it('the new four as the 2c plan set them: element, style, body', () => {
    const row = (id: (typeof HERO_IDS)[number]) => [HEROES[id].element, HEROES[id].style, HEROES[id].model];
    expect(row('brand')).toEqual(['fire', 'melee', 'Barbarian']);
    expect(row('quarry')).toEqual(['earth', 'ranged', 'Rogue']);
    expect(row('surge')).toEqual(['water', 'melee', 'Knight']);
    expect(row('zephyr')).toEqual(['air', 'ranged', 'Mage']);
  });

  it('one ranged and one melee hero per element', () => {
    for (const el of ['fire', 'earth', 'water', 'air'] as const) {
      const styles = HERO_IDS.filter((id) => HEROES[id].element === el).map((id) => HEROES[id].style);
      expect(styles.sort(), el).toEqual(['melee', 'ranged']);
    }
  });

  it('no two heroes share both a body and an element', () => {
    const looks = HERO_IDS.map((id) => `${HEROES[id].model}/${HEROES[id].element}`);
    expect(new Set(looks).size).toBe(8);
  });

  it('names the new kits as the plan does', () => {
    const names = (id: (typeof HERO_IDS)[number]) => {
      const d = HEROES[id];
      return [d.name, d.basicAttack, d.zone, d.utility, d.passive, d.aura];
    };
    expect(names('brand')).toEqual([
      'Brand',
      'Axe chop',
      'Flashpoint',
      'Charge',
      'Bloodfire',
      'Kindled fury',
    ]);
    expect(names('quarry')).toEqual([
      'Quarry',
      'Stone bolt',
      'Rockfall',
      'Spike line',
      'Shrapnel',
      'Prospector',
    ]);
    expect(names('surge')).toEqual([
      'Surge',
      'Axe cleave',
      'Healing rain',
      'Tidal guard',
      'Lifetide',
      'Mist',
    ]);
    expect(names('zephyr')).toEqual([
      'Zephyr',
      'Wind bolt',
      'Storm cell',
      'Wind wall',
      'Ricochet',
      'Piercing winds',
    ]);
  });

  it('every hero shares HERO_RADIUS', () => {
    for (const id of HERO_IDS) expect(heroKit(id).radius, id).toBe(HERO_RADIUS);
  });

  it('every kit has its number blocks: a bolt xor a melee swing, utility, passive and aura', () => {
    for (const id of HERO_IDS) {
      const k = heroKit(id);
      expect('bolt' in k !== 'melee' in k, id).toBe(true);
      expect('bolt' in k, id).toBe(HEROES[id].style === 'ranged');
      expect(k.utility.cooldownSec, id).toBeGreaterThan(0);
      expect(k.passive, id).toBeTypeOf('object');
      expect(k.aura.radius, id).toBeGreaterThan(0);
      expect(k.maxHp, id).toBeGreaterThan(0);
    }
  });

  it('the new kits carry the 2c table numbers', () => {
    expect([
      H.brand.maxHp,
      H.brand.speed,
      H.brand.melee.damage,
      H.brand.melee.intervalSec,
      H.brand.melee.reach,
    ]).toEqual([475, 5.2, 31, 0.7, 2.4]);
    expect([
      H.quarry.maxHp,
      H.quarry.speed,
      H.quarry.bolt.damage,
      H.quarry.bolt.intervalSec,
      H.quarry.bolt.range,
    ]).toEqual([410, 5.6, 21, 0.6, 14.5]);
    expect([
      H.surge.maxHp,
      H.surge.speed,
      H.surge.melee.damage,
      H.surge.melee.intervalSec,
      H.surge.melee.reach,
    ]).toEqual([460, 5.0, 30, 0.8, 2.8]);
    expect([
      H.zephyr.maxHp,
      H.zephyr.speed,
      H.zephyr.bolt.damage,
      H.zephyr.bolt.intervalSec,
      H.zephyr.bolt.range,
    ]).toEqual([375, 5.8, 18.5, 0.5, 13.5]);
    expect(H.brand.utility).toMatchObject({
      cooldownSec: 9,
      distance: 6,
      durationSec: 0.3,
      damage: 25,
      stunSec: 0.5,
    });
    expect(H.quarry.utility).toMatchObject({
      cooldownSec: 10,
      length: 9,
      width: 1.2,
      damage: 30,
      stunSec: 1,
    });
    expect(H.surge.utility).toMatchObject({ cooldownSec: 14, shield: 120, durationSec: 5 });
    expect(H.zephyr.utility).toMatchObject({ cooldownSec: 12, length: 5, ahead: 2.5, durationSec: 4 });
    expect(H.quarry.aura.radius).toBe(7); // Prospector (H2); Quicksand was 4
  });
});

// Stage 2c.2: one model file per hero, so two heroes on one body don't collide on a file name.
describe('model files', () => {
  it('each hero has its own .glb file', () => {
    const files = HERO_IDS.map((id) => HEROES[id].file);
    expect(new Set(files).size).toBe(HERO_IDS.length);
    for (const f of files) expect(f).toMatch(/^[A-Za-z_]+\.glb$/);
  });

  it('the Phase 1 heroes keep their file names; the new four get their own', () => {
    expect(HERO_IDS.map((id) => HEROES[id].file)).toEqual([
      'Mage.glb',
      'Knight.glb',
      'Rogue_Hooded.glb',
      'Rogue.glb',
      'Barbarian.glb',
      'Rogue_Quarry.glb',
      'Knight_Surge.glb',
      'Mage_Zephyr.glb',
    ]);
  });
});

describe('zone ids', () => {
  it('each hero has its own zone id, and each id has a TUNING.zones block', () => {
    const ids = HERO_IDS.map((id) => HEROES[id].zoneId);
    expect(new Set(ids).size).toBe(8);
    for (const z of ids) {
      expect(ZONE_IDS).toContain(z);
      expect(TUNING.zones[z], z).toBeTypeOf('object');
    }
  });

  it('the first four keep the element zones and their numbers', () => {
    expect(HERO_IDS.slice(0, 4).map((id) => HEROES[id].zoneId)).toEqual(['fire', 'earth', 'water', 'air']);
    expect(TUNING.zones.fire.dps).toBe(14);
    expect(TUNING.zones.earth).toEqual({ dps: 6, impactDamage: 30, stunSec: 1 });
  });

  it('the new zones carry the 2c numbers', () => {
    const Z = TUNING.zones;
    expect(Z.flashpoint).toMatchObject({ dps: 6, impactDamage: 24, burnDps: 6, burnSec: 3 });
    expect(Z.rockfall).toMatchObject({ dps: 6, damageTakenMul: 1.2, holdSec: 0.2 });
    expect(Z.rain).toMatchObject({ dps: 4, healPerSec: 8 });
    expect(Z.storm).toMatchObject({ intervalSec: 0.7, strikeDamage: 8.5 });
  });
});

describe('every hero is playable (stage 2c.3: the gate is gone)', () => {
  it('the shared module no longer exports a playable list', async () => {
    const mod = (await import('@crossfire/shared/heroes')) as Record<string, unknown>;
    expect(mod.PLAYABLE_HERO_IDS).toBeUndefined();
    expect(mod.isPlayableHeroId).toBeUndefined();
  });

  it('isHeroId knows all eight and refuses junk', () => {
    for (const id of HERO_IDS) expect(isHeroId(id), id).toBe(true);
    expect(isHeroId('__proto__')).toBe(false);
    expect(isHeroId(3)).toBe(false);
  });

  it('tints from the 2c.3 answers: pale Zephyr, blue Surge, sandy Quarry, untinted Brand', () => {
    expect(HEROES.zephyr.tint).toBe(0xe4ecff);
    expect(HEROES.surge.tint).toBe(0x8fb4ff);
    expect(HEROES.quarry.tint).toBe(0xe8d0a0);
    expect(HEROES.brand.tint).toBeNull();
  });
});

describe('dashKit', () => {
  it('Gale and Brand dash; nobody else', () => {
    expect(dashKit('gale')).toMatchObject({ distance: 7, durationSec: 0.25, pathWidth: 1 });
    expect(dashKit('brand')).toMatchObject({ distance: 6, durationSec: 0.3, pathWidth: 1 });
    for (const id of HERO_IDS) if (id !== 'gale' && id !== 'brand') expect(dashKit(id), id).toBeNull();
  });
});
