import { describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES, heroKit, zoneKit, type HeroId } from '@crossfire/shared/heroes';
import { HERO_LEVEL_FIELDS, ZONE_LEVEL_FIELDS, type LevelField } from '@crossfire/shared/rules/levels';
import { TUNING } from '@crossfire/shared/tuning';
import { heroCard, passiveLine, type CardSlot } from '../../../client/src/hud/cards';
import { auraLine } from '../../../client/src/hud/auras';

/**
 * Stage 2f.1 (NOTES.md 2026-11-18): the hero card's rows, read from the kit data so the text
 * can't drift from the game.
 */

const LEVELS = [1, 2, 3] as const;

function row(id: HeroId, slot: CardSlot, t = TUNING) {
  const r = heroCard(id, t).rows.find((x) => x.slot === slot);
  if (!r) throw new Error(`no ${slot} row for ${id}`);
  return r;
}

/**
 * The ways a number may be written on a card: as is (0, 1 or 2 decimals; HP is whole since H1), a fraction as a % (0.3 →
 * 30) or a multiplier's bonus as a % (0.85 → 15).
 */
function shown(v: number): string[] {
  const fmt = (x: number, d: number) => String(Math.round(x * 10 ** d + 1e-6) / 10 ** d);
  return [fmt(v, 0), fmt(v, 1), fmt(v, 2), fmt(v * 100, 1), fmt(Math.abs(v - 1) * 100, 1)];
}

function contains(text: string, num: string): boolean {
  const esc = num.replace('.', '\\.');
  return new RegExp(`(?<![\\d.])${esc}(?![\\d])`).test(text);
}

const BLOCK_SLOT: Record<LevelField['block'], CardSlot> = {
  root: 'hp',
  bolt: 'basic',
  melee: 'basic',
  passive: 'passive',
  aura: 'aura',
};

function read(obj: object, f: LevelField): number {
  const block = (f.block === 'root' ? obj : (obj as Record<string, object>)[f.block]) as Record<
    string,
    number
  >;
  return block[f.key]!;
}

describe('hero cards (2f.1)', () => {
  it('one row per slot, in the kit order, with the names from shared/heroes.ts', () => {
    for (const id of HERO_IDS) {
      const c = heroCard(id);
      const d = HEROES[id];
      expect(c.name).toBe(d.name);
      expect(c.rows.map((r) => r.slot)).toEqual(['hp', 'basic', 'q', 'e', 'passive', 'aura', 'u']);
      expect(c.rows.map((r) => r.key)).toEqual(['Health', 'Click', 'Q', 'E', 'Passive', 'Aura', 'Space']);
      expect(c.rows.map((r) => r.name)).toEqual([
        'Health',
        d.basicAttack,
        d.zone,
        d.utility,
        d.passive,
        d.aura,
        d.ultimate,
      ]);
    }
  });

  it('three level values on the scaled rows, none on E and the ultimate', () => {
    for (const id of HERO_IDS) {
      for (const r of heroCard(id).rows) {
        if (r.slot === 'e' || r.slot === 'u') expect(r.values).toBeNull();
        else {
          expect(r.values).toHaveLength(3);
          expect(r.values![0]).not.toBe(r.values![2]);
        }
      }
    }
  });

  it('every scaled number is the kit number at that level', () => {
    for (const id of HERO_IDS) {
      for (const f of HERO_LEVEL_FIELDS[id]) {
        const r = row(id, BLOCK_SLOT[f.block]);
        for (const l of LEVELS) {
          const v = read(heroKit(id, l), f);
          const text = r.values![l - 1]!;
          expect(
            shown(v).some((s) => contains(text, s)),
            `${id} ${f.block}.${f.key} at level ${l}: ${v} in "${text}"`,
          ).toBe(true);
        }
      }
      const zoneId = HEROES[id].zoneId;
      for (const f of ZONE_LEVEL_FIELDS[zoneId]) {
        const r = row(id, 'q');
        for (const l of LEVELS) {
          const v = read(zoneKit(zoneId, l), f);
          const text = r.values![l - 1]!;
          expect(
            shown(v).some((s) => contains(text, s)),
            `${id} zone ${f.key} at level ${l}: ${v} in "${text}"`,
          ).toBe(true);
        }
      }
    }
  });

  it('no empty or broken text', () => {
    for (const id of HERO_IDS) {
      for (const r of heroCard(id).rows) {
        for (const s of [r.what, ...(r.values ?? [])]) {
          expect(s.length).toBeGreaterThan(0);
          expect(s).not.toMatch(/undefined|NaN|Infinity|null/);
        }
      }
    }
  });

  it('HP is shown as a whole number at every level (H1: 390 × 1.15 is 448.5)', () => {
    for (const id of HERO_IDS) for (const v of row(id, 'hp').values!) expect(v, id).toMatch(/^\d+ HP$/);
    expect(row('tide', 'hp').values).toEqual(['390 HP', '449 HP', '507 HP']);
  });

  it('pinned examples', () => {
    expect(row('ember', 'basic')).toEqual({
      slot: 'basic',
      key: 'Click',
      name: 'Fire bolt',
      what: 'every 0.55 s, 11 m range',
      values: ['22 damage', '25.3 damage', '28.6 damage'],
    });
    expect(row('bastion', 'hp').values).toEqual(['500 HP', '575 HP', '650 HP']);
    expect(row('quarry', 'q').values).toEqual([
      '6 dps, enemies take 20% more damage',
      '6.9 dps, enemies take 23% more damage',
      '7.8 dps, enemies take 26% more damage',
    ]);
    expect(row('zephyr', 'u').what).toBe(
      'resets the Q and E cooldowns of allies within 8 m · level 3, every 90 s',
    );
  });

  it('follows the tuning', () => {
    const t = structuredClone(TUNING);
    t.heroes.ember.bolt.damage = 30;
    t.heroes.tide.utility.radius = 7;
    t.ultimates.cooldownSec = 60;
    expect(row('ember', 'basic', t).values).toEqual(['30 damage', '34.5 damage', '39 damage']);
    expect(row('tide', 'e', t).what).toContain('within 7 m');
    expect(row('ember', 'u', t).what).toMatch(/every 60 s$/);
  });
});

describe('the HUD passive and aura lines follow my level (2f.1)', () => {
  it('passive line per level', () => {
    expect(passiveLine('ember')).toBe('Passive: Kindle · bolt hits burn 4/s for 2 s');
    expect(passiveLine('ember', 3)).toBe('Passive: Kindle · bolt hits burn 5.2/s for 2 s');
    expect(passiveLine('gale', 2)).toBe(
      'Passive: Shred · each swing on the same enemy within 3 s adds 11.5% damage, up to 3 stacks',
    );
    for (const id of HERO_IDS) expect(passiveLine(id, 1)).toContain(`Passive: ${HEROES[id].passive} · `);
  });

  it('aura line per level, level 1 by default', () => {
    expect(auraLine('bastion', TUNING, 2)).toBe('Aura: Bulwark · allies within 5 m take 23% less damage');
    expect(auraLine('bastion', TUNING, 3)).toBe('Aura: Bulwark · allies within 5 m take 26% less damage');
    expect(auraLine('ember', TUNING, 2)).toBe(
      'Aura: Kindling · allies within 5 m set enemies burning with their hits (4.6/s for 2 s)',
    );
    for (const id of HERO_IDS) expect(auraLine(id)).toBe(auraLine(id, TUNING, 1));
  });

  it('junk levels read as level 1 or 3', () => {
    expect(passiveLine('ember', 0)).toBe(passiveLine('ember', 1));
    expect(passiveLine('ember', 9)).toBe(passiveLine('ember', 3));
  });
});
