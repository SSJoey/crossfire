import { TUNING } from '@crossfire/shared/tuning';
import { el, setText, show } from '../dom';
import { BOSS_NAME, type BossBarView } from './boss';

/** The boss bar at the top of the screen (DOM; the name is fixed text). */
export class BossBar {
  readonly root: HTMLElement;
  private readonly fill: HTMLElement;
  private shownFrac = -1;
  private visible = false;

  constructor() {
    this.fill = el('div', { className: 'boss-fill' });
    const track = el('div', { className: 'boss-track' }, this.fill);
    for (const t of TUNING.enemies.boss.summon.atHpFrac) {
      const tick = el('div', { className: 'boss-tick' });
      tick.style.left = `${(t * 100).toFixed(1)}%`;
      track.append(tick);
    }
    const name = el('div', { className: 'boss-name' });
    setText(name, BOSS_NAME);
    this.root = el('div', { id: 'boss-bar' }, name, track);
    show(this.root, false);
  }

  update(v: BossBarView | null): void {
    const on = v !== null;
    if (on !== this.visible) {
      this.visible = on;
      show(this.root, on);
    }
    if (!v || Math.abs(v.frac - this.shownFrac) < 0.001) return;
    this.shownFrac = v.frac;
    this.fill.style.transform = `scaleX(${v.frac.toFixed(4)})`;
  }
}
