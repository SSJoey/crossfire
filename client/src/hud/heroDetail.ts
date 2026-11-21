import { ELEMENT_COLOR, HEROES, type HeroId } from '@crossfire/shared/heroes';
import { el, setText } from '../dom';
import { heroCard } from './cards';
import { citadelCardLine } from './citadel';
import { cssColor } from './colors';
import { DETAIL_HEADER, detailTable } from './detailTable';
import { STAT_KEYS, STAT_LABEL, statBars } from './statBars';

interface StatRow {
  row: HTMLElement;
  fill: HTMLElement;
  value: HTMLElement;
}

/**
 * The pick screen's detail panel (stage 2f.2, NOTES.md 2026-11-18): the preview, the hero's name
 * and a Lv 1 / Lv 2 / Lv 3 table built from the 2f.1 card rows, so the panel, the card and the
 * HUD can't disagree. All text goes in with textContent.
 */

export const PICK_HINT = 'Click a hero to pick it';

export class HeroDetail {
  readonly root: HTMLElement;
  private readonly name = el('div', { className: 'dn' });
  private readonly sub = el('div', { className: 'hs' });
  /** Stage 3b: "Citadel: <power>". */
  private readonly citadel = el('div', { id: 'hero-citadel', className: 'hc' });
  private readonly hint = el('div', { className: 'hint', text: PICK_HINT });
  private readonly body = el('tbody');
  /** Hero stat bars (NOTES.md 2026-11-19): built once, `set` changes only widths and texts. */
  private readonly stats = el('div', { id: 'hero-stats', className: 'stats' });
  private readonly statRows: StatRow[] = [];
  private shown: HeroId | null = null;

  constructor(preview: HTMLCanvasElement) {
    const head = el('thead', {}, el('tr', {}, ...DETAIL_HEADER.map((h) => el('th', { text: h }))));
    for (const key of STAT_KEYS) {
      const fill = el('div', { className: 'fill' });
      const value = el('span', { className: 'sv' });
      const label = el('span', { className: 'sl' });
      const row = el(
        'div',
        { className: 'stat', attrs: { 'data-stat': key, role: 'img' } },
        label,
        el('div', { className: 'track' }, fill),
        value,
      );
      this.stats.append(row);
      this.statRows.push({ row, fill, value });
      setText(label, STAT_LABEL[key]);
    }
    this.root = el(
      'div',
      { id: 'hero-detail', className: 'hero-detail dim' },
      el('div', { className: 'pv' }, preview),
      el(
        'div',
        { className: 'info' },
        this.name,
        this.sub,
        this.citadel,
        this.hint,
        this.stats,
        el('table', { className: 'kit' }, head, this.body),
      ),
    );
  }

  /** Shows a hero; `picked` is false until the player clicks a card in this lobby. */
  set(id: HeroId, picked: boolean): void {
    this.root.classList.toggle('dim', !picked);
    this.hint.hidden = picked;
    if (this.shown === id) return;
    this.shown = id;
    const t = detailTable(heroCard(id));
    this.root.style.setProperty('--el', cssColor(ELEMENT_COLOR[HEROES[id].element]));
    setText(this.name, t.name);
    setText(this.sub, t.sub);
    setText(this.citadel, citadelCardLine(id));
    statBars(id).forEach((b, i) => {
      const r = this.statRows[i]!;
      r.fill.style.width = `${(b.frac * 100).toFixed(1)}%`;
      setText(r.value, b.text);
      r.row.setAttribute('aria-label', `${b.label} ${b.text}`);
    });
    this.body.replaceChildren(
      ...t.rows.map((r) => {
        const label = el(
          'td',
          { className: 'ab' },
          el('span', { className: 'key', text: r.key }),
          r.key === r.name ? null : el('span', { className: 'an', text: r.name }),
          el('div', { className: 'what', text: r.what }),
        );
        return r.span
          ? el(
              'tr',
              { className: 'span' },
              label,
              el('td', { className: 'all', text: 'every level', attrs: { colspan: '3' } }),
            )
          : el('tr', {}, label, ...r.values.map((v) => el('td', { className: 'lv', text: v })));
      }),
    );
  }
}
