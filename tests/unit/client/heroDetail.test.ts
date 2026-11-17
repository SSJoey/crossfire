import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { heroCard } from '../../../client/src/hud/cards';
import { detailTable } from '../../../client/src/hud/detailTable';

/**
 * Stage 2f.2 (NOTES.md 2026-11-18): the pick screen's detail panel is a Lv 1 / Lv 2 / Lv 3 table
 * built straight from the 2f.1 card rows, so it can't disagree with the card or the HUD.
 */

describe('hero detail table (2f.2)', () => {
  it('has the level header', () => {
    expect(detailTable(heroCard('ember')).header).toEqual(['', 'Lv 1', 'Lv 2', 'Lv 3']);
  });

  it('has the 7 card rows in card order, for every hero', () => {
    for (const id of HERO_IDS) {
      const card = heroCard(id);
      const t = detailTable(card);
      expect(t.rows.map((r) => r.slot)).toEqual(card.rows.map((r) => r.slot));
      expect(t.rows).toHaveLength(7);
      expect(t.name).toBe(card.name);
      expect(t.sub).toBe(card.sub);
    }
  });

  it('copies key, name and what from the card, and its three values on scaled rows', () => {
    for (const id of HERO_IDS) {
      const card = heroCard(id);
      detailTable(card).rows.forEach((r, i) => {
        const c = card.rows[i]!;
        expect(r.key).toBe(c.key);
        expect(r.name).toBe(c.name);
        expect(r.what).toBe(c.what);
        if (c.values === null) {
          expect(r.span, `${id} ${c.slot}`).toBe(true);
          expect(r.values).toEqual([]);
        } else {
          expect(r.span, `${id} ${c.slot}`).toBe(false);
          expect(r.values).toEqual([...c.values]);
          expect(r.values).toHaveLength(3);
        }
      });
    }
  });

  it('spans E and the ultimate only', () => {
    for (const id of HERO_IDS) {
      const spanned = detailTable(heroCard(id))
        .rows.filter((r) => r.span)
        .map((r) => r.slot);
      expect(spanned).toEqual(['e', 'u']);
    }
  });

  it('follows the tuning it is given', () => {
    const t = structuredClone(TUNING);
    t.heroes.ember.maxHp = 999;
    const hp = detailTable(heroCard('ember', t)).rows.find((r) => r.slot === 'hp')!;
    expect(hp.values[0]).toBe('999 HP');
  });
});
