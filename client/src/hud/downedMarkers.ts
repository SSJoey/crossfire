import { el, setText, show } from '../dom';
import type { EdgeArrow } from './citadel';
import { cssColor } from './colors';

/**
 * Stage P1b (point 11, JCCJ 2026-12-06): a screen-edge marker for each downed teammate whose body
 * is off screen: an arrow in the player's colour toward the body, with the seconds left (the same
 * number as the team list). A pool of eight, placed by the game each frame.
 */
interface MarkerEls {
  root: HTMLElement;
  arrow: HTMLElement;
  sec: HTMLElement;
  on: boolean;
  color: number;
  secs: number;
}

export class DownedMarkers {
  readonly els: MarkerEls[] = [];
  /** How many markers are shown now (read by the debug view). */
  shown = 0;

  constructor(size = 8) {
    for (let i = 0; i < size; i++) {
      const arrow = el('i', { className: 'dm-arrow' });
      const sec = el('span', { className: 'dm-sec' });
      const root = el('div', { className: 'downed-marker' }, arrow, sec);
      show(root, false);
      this.els.push({ root, arrow, sec, on: false, color: -1, secs: -1 });
    }
  }

  /** The elements, for the game to append to its layer. */
  get roots(): HTMLElement[] {
    return this.els.map((e) => e.root);
  }

  /** Places marker `i` (null hides it); `color` is the player's colour, `secs` the bleed-out left. */
  place(i: number, a: EdgeArrow | null, color: number, secs: number): void {
    const e = this.els[i];
    if (!e) return;
    const on = a !== null;
    if (on !== e.on) {
      e.on = on;
      show(e.root, on);
    }
    if (!a) return;
    if (e.color !== color) {
      e.color = color;
      e.root.style.setProperty('--c', cssColor(color));
    }
    if (e.secs !== secs) {
      e.secs = secs;
      setText(e.sec, `${secs}`);
    }
    e.root.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`;
    e.arrow.style.transform = `rotate(${a.angle.toFixed(3)}rad)`;
  }

  /** Hides the markers from `from` on, and counts the shown ones. */
  hideFrom(from: number): void {
    for (let i = from; i < this.els.length; i++) this.place(i, null, 0, 0);
    this.shown = Math.min(from, this.els.length);
  }
}
