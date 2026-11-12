import * as THREE from 'three';
import { el, setText } from '../dom';
import { cssColor } from '../hud/colors';

const tmp = new THREE.Vector3();

interface Tag {
  e: HTMLElement;
  color: number;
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
      const e = el('div', { className });
      e.hidden = true;
      this.root.append(e);
      this.tags.push({ e, color: -1 });
    }
  }

  begin(): void {
    this.used = 0;
    this.shown = 0;
  }

  /** One tag at a world point; `dim` greys it (a dropped or dead player). */
  place(x: number, y: number, z: number, name: string, color: number, dim: boolean): void {
    const t = this.tags[this.used];
    if (!t) return;
    this.used++;
    tmp.set(x, y, z).project(this.camera);
    const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
    if (t.e.hidden === vis) t.e.hidden = !vis;
    if (!vis) return;
    this.shown++;
    setText(t.e, name);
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
