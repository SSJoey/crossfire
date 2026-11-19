import * as THREE from 'three';
import type { NumberKind } from '@crossfire/shared/rules/numbers';
import { TUNING } from '@crossfire/shared/tuning';
import { el } from '../dom';
import { numberClass, numberFrame, NumberPool, type NumberFrame } from '../hud/numbers';

const tmp = new THREE.Vector3();
const frame: NumberFrame = { rise: 0, opacity: 0 };

/**
 * Stage 2h.2: floating damage numbers over the canvas, a fixed pool of DOM labels like the name
 * tags (`render/tags.ts`). Text, colour and size are set once per spawn; each frame only the
 * position and the opacity change.
 */
export class DamageNumbers {
  readonly root: HTMLElement;
  readonly pool: NumberPool;
  private readonly els: HTMLElement[] = [];
  /** Spawned per kind (debug view). */
  readonly counts: Record<NumberKind, number> = { dealt: 0, taken: 0, healed: 0 };
  last = '';

  constructor(
    private readonly camera: THREE.Camera,
    private readonly canvas: HTMLCanvasElement,
  ) {
    const size = TUNING.client.numbers.cap;
    this.pool = new NumberPool(size);
    this.root = el('div', { className: 'tags dmg-nums', attrs: { 'aria-hidden': 'true' } });
    for (let i = 0; i < size; i++) {
      const e = el('div', { className: 'dmg-num' });
      e.hidden = true;
      this.root.append(e);
      this.els.push(e);
    }
  }

  get enabled(): boolean {
    return this.pool.enabled;
  }

  set enabled(on: boolean) {
    this.pool.enabled = on;
    if (!on) this.clear();
  }

  setCap(n: number): void {
    this.pool.setCap(n);
  }

  /** A number at a world point; `now` in seconds. */
  spawn(kind: NumberKind, amount: number, x: number, y: number, z: number, now: number): void {
    const i = this.pool.spawn(kind, amount, x, y, z, now);
    if (i < 0) return;
    const s = this.pool.slots[i]!;
    const e = this.els[i]!;
    e.textContent = s.text;
    e.className = numberClass(kind);
    e.style.fontSize = `${s.px}px`;
    this.counts[kind]++;
    this.last = s.text;
  }

  /** Places every live number (after the camera moved). Returns how many are on screen. */
  update(now: number): number {
    let shown = 0;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    for (let i = 0; i < this.els.length; i++) {
      const s = this.pool.slots[i]!;
      const e = this.els[i]!;
      if (!s.live) {
        if (!e.hidden) e.hidden = true;
        continue;
      }
      if (!numberFrame(now - s.born, frame)) {
        this.pool.expire(i);
        e.hidden = true;
        continue;
      }
      tmp.set(s.x, s.y + frame.rise, s.z).project(this.camera);
      const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
      if (e.hidden === vis) e.hidden = !vis;
      if (!vis) continue;
      shown++;
      const sx = ((tmp.x + 1) / 2) * w;
      const sy = ((1 - tmp.y) / 2) * h;
      e.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      e.style.opacity = frame.opacity.toFixed(2);
    }
    return shown;
  }

  clear(): void {
    this.pool.clear();
    for (const e of this.els) if (!e.hidden) e.hidden = true;
  }
}
