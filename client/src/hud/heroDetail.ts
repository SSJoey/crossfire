import { ELEMENT_COLOR, HEROES, type HeroId } from '@crossfire/shared/heroes';
import { el, setText } from '../dom';
import { heroCard } from './cards';
import { cssColor } from './colors';
import { DETAIL_HEADER, detailTable } from './detailTable';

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
  private readonly hint = el('div', { className: 'hint', text: PICK_HINT });
  private readonly body = el('tbody');
  private shown: HeroId | null = null;

  constructor(preview: HTMLCanvasElement) {
    const head = el('thead', {}, el('tr', {}, ...DETAIL_HEADER.map((h) => el('th', { text: h }))));
    this.root = el(
      'div',
      { id: 'hero-detail', className: 'hero-detail dim' },
      el('div', { className: 'pv' }, preview),
      el(
        'div',
        { className: 'info' },
        this.name,
        this.sub,
        this.hint,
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
