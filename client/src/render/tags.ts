import * as THREE from 'three';
import { el, setText } from '../dom';
import { cssColor } from '../hud/colors';
import { pipText } from '../hud/levels';

const tmp = new THREE.Vector3();

interface Tag {
  e: HTMLElement;
  /** The name and (stage 2d.2) the level pips, as separate spans. */
  nm: HTMLElement;
  pips: HTMLElement;
  color: number;
  /** Last level drawn (0 = no pips: a flare). */
  level: number;
}

/**
 * Floating name tags over the canvas (stage 1f.2): a fixed pool of DOM labels, placed each
 * frame from world positions. Names are set as text only. Call `begin`, `place` per tag, `end`.
 */
export class NameTags {
  readonly root: HTMLElement;
  private readonly tags: Tag[] = [];
  private used = 0;
  /** Tags placed and on screen in the last frame (debug view). */
  shown = 0;

  constructor(
    private readonly camera: THREE.Camera,
    private readonly canvas: HTMLCanvasElement,
    size: number,
    className: string,
  ) {
    this.root = el('div', { className: 'tags' });
    for (let i = 0; i < size; i++) {
      const nm = el('span', { className: 'nm' });
      const pips = el('span', { className: 'pips' });
      pips.hidden = true;
      const e = el('div', { className }, nm, pips);
      e.hidden = true;
      this.root.append(e);
      this.tags.push({ e, nm, pips, color: -1, level: 0 });
    }
  }

  begin(): void {
    this.used = 0;
    this.shown = 0;
  }

  /**
   * One tag at a world point; `dim` greys it (a dropped or dead player). `level` > 0 adds the
   * gold level pips (stage 2d.2); flares pass none.
   */
  place(x: number, y: number, z: number, name: string, color: number, dim: boolean, level = 0): void {
    const t = this.tags[this.used];
    if (!t) return;
    this.used++;
    tmp.set(x, y, z).project(this.camera);
    const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
    if (t.e.hidden === vis) t.e.hidden = !vis;
    if (!vis) return;
    this.shown++;
    setText(t.nm, name);
    if (t.level !== level) {
      t.level = level;
      t.pips.hidden = level <= 0;
      if (level > 0) setText(t.pips, pipText(level));
    }
    if (t.color !== color) {
      t.color = color;
      t.e.style.setProperty('--pc', cssColor(color));
    }
    t.e.classList.toggle('dim', dim);
    const sx = ((tmp.x + 1) / 2) * this.canvas.clientWidth;
    const sy = ((1 - tmp.y) / 2) * this.canvas.clientHeight;
    t.e.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
  }

  /** Hides the tags not placed this frame. */
  end(): void {
    for (let i = this.used; i < this.tags.length; i++) {
      const t = this.tags[i]!;
      if (!t.e.hidden) t.e.hidden = true;
    }
  }

  hideAll(): void {
    this.begin();
    this.end();
  }
}
