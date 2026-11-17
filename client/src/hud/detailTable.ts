import type { CardSlot, HeroCard } from './cards';

/**
 * The pick screen's Lv 1 / Lv 2 / Lv 3 table (stage 2f.2), built from the 2f.1 card rows so the
 * detail panel, the card and the HUD can't disagree. Pure: no DOM.
 */

export interface DetailRow {
  slot: CardSlot;
  key: string;
  name: string;
  what: string;
  /** The text at levels 1 to 3, or [] when the row doesn't scale. */
  values: string[];
  /** One cell across the three level columns (E and the ultimate). */
  span: boolean;
}

export interface DetailTable {
  name: string;
  sub: string;
  header: readonly string[];
  rows: DetailRow[];
}

export const DETAIL_HEADER = ['', 'Lv 1', 'Lv 2', 'Lv 3'] as const;

/** The detail panel's table for a card (pure). */
export function detailTable(card: HeroCard): DetailTable {
  return {
    name: card.name,
    sub: card.sub,
    header: DETAIL_HEADER,
    rows: card.rows.map((r) => ({
      slot: r.slot,
      key: r.key,
      name: r.name,
      what: r.what,
      values: r.values ? [...r.values] : [],
      span: r.values === null,
    })),
  };
}
