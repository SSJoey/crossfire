import { el, setText } from '../dom';
import type { HeroView, PlayerView, SyncMap } from '../net/state';
import { cssColor } from './colors';
import { pipText } from './levels';
import { newTeamRows, teamRows, type TeamStatus } from './team';

const ME_CLASS: Record<TeamStatus, string> = {
  standing: 'me standing',
  downed: 'me downed',
  dead: 'me dead',
  reconnecting: 'me reconnecting',
};

interface RowEls {
  li: HTMLLIElement;
  dot: HTMLElement;
  name: HTMLElement;
  hero: HTMLElement;
  fill: HTMLElement;
  status: HTMLElement;
  /** Stage 2a.2: health % and the crate held. */
  pctEl: HTMLElement;
  crate: HTMLElement;
  /** Stage 2d.2: the level pips. */
  lv: HTMLElement;
  /** Last values drawn (-1 / '' = none), so a patch writes only what changed. */
  color: number;
  pct: number;
  cls: string;
}

/** The team panel on the left of the game view (stage 1f.2): pooled rows, text only. */
export class TeamPanel {
  readonly root = el('ul', { id: 'team-panel', className: 'hud panel team' });
  private readonly rows = newTeamRows();
  private readonly els: RowEls[] = [];
  count = 0;

  constructor() {
    for (let i = 0; i < this.rows.length; i++) {
      const dot = el('i', { className: 'dot' });
      const name = el('span', { className: 'nm' });
      const hero = el('span', { className: 'hr' });
      const fill = el('i');
      const status = el('span', { className: 'st' });
      const pctEl = el('span', { className: 'pct' });
      const crate = el('span', { className: 'cr' });
      const lv = el('span', { className: 'lv' });
      const li = el(
        'li',
        {},
        dot,
        name,
        lv,
        crate,
        hero,
        el('div', { className: 'hpbar' }, fill),
        pctEl,
        status,
      );
      li.hidden = true;
      this.root.append(li);
      this.els.push({ li, dot, name, hero, fill, status, pctEl, crate, lv, color: -1, pct: -1, cls: '' });
    }
  }

  update(players: SyncMap<PlayerView>, heroes: SyncMap<HeroView>, myId: string): void {
    const n = teamRows(players, heroes, myId, this.rows);
    this.count = n;
    for (let i = 0; i < this.els.length; i++) {
      const e = this.els[i]!;
      if (i >= n) {
        e.li.hidden = true;
        continue;
      }
      const r = this.rows[i]!;
      e.li.hidden = false;
      const cls = r.me ? ME_CLASS[r.status] : r.status;
      if (e.cls !== cls) {
        e.cls = cls;
        e.li.className = cls;
      }
      if (e.color !== r.color) {
        e.color = r.color;
        e.dot.style.background = cssColor(r.color);
      }
      setText(e.name, r.name);
      setText(e.hero, r.hero);
      setText(e.status, r.statusText);
      setText(e.pctEl, r.hpText);
      setText(e.crate, r.crate);
      setText(e.lv, r.level > 0 ? pipText(r.level) : '');
      const pct = Math.round(r.hpFrac * 100);
      if (e.pct !== pct) {
        e.pct = pct;
        e.fill.style.width = `${pct}%`;
      }
    }
  }
}
