import { el, setText, show } from '../dom';
import type { CitadelBarView, EdgeArrow, PowerChip } from './citadel';

/**
 * Stage 3a (NOTES.md 2026-11-21): the citadel's health bar at the top centre, and the
 * under-attack arrow on the screen edge while it is hit off screen (math in citadel.ts). Stage 3b:
 * the four power chips under the bar (element colour, short name, two pips; dim when off, a ring
 * while the overcharge is ready).
 */
/** The bar (DOM) and the arrow; the game places the arrow each frame. */
export class CitadelBar {
  readonly root: HTMLElement;
  readonly arrow: HTMLElement;
  /** Stage 3b: the "G: <power>" cue (the game appends it to its layer). */
  readonly cue: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly num: HTMLElement;
  private visible = false;
  private shownFrac = -1;
  private shownText = '';
  private arrowOn = false;
  /** Stage 3b: one chip per element, with its two pips; what each shows (tier × 4 + lit×2 + ready). */
  private readonly chipEls: { root: HTMLElement; label: HTMLElement; pips: HTMLElement[] }[] = [];
  private readonly chipShown: number[] = [-1, -1, -1, -1];

  constructor() {
    this.fill = el('div', { className: 'citadel-fill' });
    const track = el('div', { className: 'citadel-track' }, this.fill);
    const name = el('div', { className: 'citadel-name' });
    setText(name, 'Citadel');
    this.num = el('div', { className: 'citadel-num' });
    const row = el('div', { className: 'power-chips' });
    for (const element of ['fire', 'earth', 'water', 'air']) {
      const pips = [el('span', { className: 'pip' }), el('span', { className: 'pip' })];
      const label = el('span', { className: 'chip-label' });
      const root = el('div', { className: `power-chip el-${element}` }, label, ...pips);
      this.chipEls.push({ root, label, pips });
      row.append(root);
    }
    this.root = el('div', { id: 'citadel-bar' }, name, track, this.num, row);
    show(this.root, false);
    this.arrow = el('div', { id: 'citadel-arrow', className: 'citadel-arrow' });
    show(this.arrow, false);
    this.cue = el('div', { id: 'overcharge-cue', attrs: { role: 'status' } });
    show(this.cue, false);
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

  /** Stage 3b: the chips, in element order (null: the citadel is off, and `update` hid the bar). */
  updateChips(chips: readonly PowerChip[] | null): void {
    if (!chips) return;
    for (let i = 0; i < this.chipEls.length; i++) {
      const c = chips[i];
      const e = this.chipEls[i]!;
      if (!c) continue;
      const key = c.tier * 4 + (c.lit ? 2 : 0) + (c.ready ? 1 : 0);
      if (key === this.chipShown[i]) continue;
      this.chipShown[i] = key;
      setText(e.label, c.label);
      e.root.classList.toggle('lit', c.lit);
      e.root.classList.toggle('ready', c.ready);
      e.pips[0]!.classList.toggle('on', c.tier >= 1);
      e.pips[1]!.classList.toggle('on', c.tier >= 2);
    }
  }

  /** Stage 3b: the overcharge cue's text, or null to hide it. */
  setCue(text: string | null): void {
    show(this.cue, text !== null);
    if (text !== null) setText(this.cue, text);
  }

  /**
   * Stage P1b (point 10): the bar flashes red on a hit, with a small shake when `shake` is on
   * (the camera-shake setting). The CSS animation restarts on each call.
   */
  flash(shake: boolean): void {
    const r = this.root;
    r.classList.remove('hit', 'hit-shake');
    void r.offsetWidth;
    r.classList.add('hit');
    if (shake) r.classList.add('hit-shake');
    this.flashes++;
  }

  /** Times the bar flashed (read by the debug view). */
  flashes = 0;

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
