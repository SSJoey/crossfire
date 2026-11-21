import { el, setText, show } from '../dom';
import type { CitadelBarView, EdgeArrow } from './citadel';

/**
 * Stage 3a (NOTES.md 2026-11-21): the citadel's health bar at the top centre, and the
 * under-attack arrow on the screen edge while it is hit off screen (math in citadel.ts).
 */
/** The bar (DOM) and the arrow; the game places the arrow each frame. */
export class CitadelBar {
  readonly root: HTMLElement;
  readonly arrow: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly num: HTMLElement;
  private visible = false;
  private shownFrac = -1;
  private shownText = '';
  private arrowOn = false;

  constructor() {
    this.fill = el('div', { className: 'citadel-fill' });
    const track = el('div', { className: 'citadel-track' }, this.fill);
    const name = el('div', { className: 'citadel-name' });
    setText(name, 'Citadel');
    this.num = el('div', { className: 'citadel-num' });
    this.root = el('div', { id: 'citadel-bar' }, name, track, this.num);
    show(this.root, false);
    this.arrow = el('div', { id: 'citadel-arrow', className: 'citadel-arrow' });
    show(this.arrow, false);
  }

  update(v: CitadelBarView | null): void {
    const on = v !== null;
    if (on !== this.visible) {
      this.visible = on;
      show(this.root, on);
    }
    if (!v) return;
    if (Math.abs(v.frac - this.shownFrac) >= 0.001) {
      this.shownFrac = v.frac;
      this.fill.style.transform = `scaleX(${v.frac.toFixed(4)})`;
      this.root.classList.toggle('low', v.frac < 0.25);
    }
    if (v.text !== this.shownText) {
      this.shownText = v.text;
      setText(this.num, v.text);
    }
  }

  placeArrow(a: EdgeArrow | null): void {
    const on = a !== null;
    if (on !== this.arrowOn) {
      this.arrowOn = on;
      show(this.arrow, on);
    }
    if (a)
      this.arrow.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px) rotate(${a.angle.toFixed(3)}rad)`;
  }
}
