import * as THREE from 'three';
import { groundY } from './ground';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';
import { reviveIndicator } from '../hud/reviveIndicator';

/**
 * Stage V1b (NOTES.md 2026-12-08): what stands over a downed or dead hero: the combined indicator
 * above the head (a green revive ring of dots inside a red bleed-out arc, with the seconds), a
 * circle of the revive radius on the ground and a pillar of light in the player's colour.
 */

const D = TUNING.client.downed;

export interface DownedLook {
  /** Dots of the revive ring that are lit (0..`dots`). */
  lit: number;
  /** Someone is working on the body now. */
  helping: boolean;
  /** Lit dots shown faded: progress held but paused (only a full death pauses). */
  dim: boolean;
  /** Share of the red arc left (0 = no arc). */
  arc: number;
  /** Seconds of bleed-out left (0 = no number). */
  seconds: number;
  /** The ground circle's and the pillar's opacity. */
  circle: number;
  pillar: number;
}

/** `progress` is the revive progress as a 0..1 share; `helping` and `near` come from `reviveState`. */
export function downedLook(
  status: HeroStatus,
  bleedOut: number,
  progress: number,
  helping: boolean,
  near: boolean,
): DownedLook {
  const ind = reviveIndicator(status, bleedOut, progress);
  const lit = Math.floor(ind.fill * D.dots + 1e-6);
  // A downed hero's progress resets when nobody helps (JCCJ 2026-12-08), so it is never paused.
  const working = helping || (status === 'downed' && ind.fill > 0);
  return {
    lit,
    helping: working,
    dim: lit > 0 && !working,
    arc: ind.drain,
    seconds: ind.seconds,
    circle: near ? D.circle.bright : D.circle.faint,
    pillar: status === 'dead' ? D.pillar.deadOpacity : D.pillar.opacity,
  };
}

/** What `reviveState` reads of each hero. */
export interface ReviveBody {
  status: HeroStatus;
  x: number;
  z: number;
  /** In a Flurry: it cannot revive. */
  flurry: boolean;
}

const state = { near: false, helping: false };

/**
 * For the body `all[i]`, as `stepRevive` decides it: `near`, a standing hero is in the radius;
 * `helping`, one works on it (downed) or every standing hero does (dead). A hero works on the
 * nearest body in the radius. The returned object is reused.
 */
export function reviveState(i: number, all: readonly ReviveBody[]): Readonly<typeof state> {
  const r2 = TUNING.revive.radius ** 2;
  const body = all[i]!;
  let standing = 0;
  let helpers = 0;
  let near = false;
  for (const h of all) {
    if (h.status !== 'standing') continue;
    standing++;
    if ((h.x - body.x) ** 2 + (h.z - body.z) ** 2 > r2) continue;
    near = true;
    if (h.flurry) continue;
    let best = -1;
    let bestD2 = r2;
    for (let j = 0; j < all.length; j++) {
      const b = all[j]!;
      if (b.status === 'standing') continue;
      const d2 = (b.x - h.x) ** 2 + (b.z - h.z) ** 2;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = j;
      }
    }
    if (best === i) helpers++;
  }
  state.near = near;
  state.helping = body.status === 'dead' ? standing > 0 && helpers === standing : helpers > 0;
  return state;
}

/** The parts of `CanvasRenderingContext2D` the indicator uses (unit tests pass a fake). */
export interface IndicatorCtx {
  fillStyle: string | object;
  strokeStyle: string | object;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  clearRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  fill(): void;
  stroke(): void;
  fillText(text: string, x: number, y: number): void;
  strokeText(text: string, x: number, y: number): void;
}

const TAU = Math.PI * 2;
const TOP = -Math.PI / 2;

export function drawIndicator(ctx: IndicatorCtx, k: DownedLook): void {
  const px = D.px;
  const c = px / 2;
  ctx.clearRect(0, 0, px, px);
  // A dark disc behind, so the ring reads on grass and on the pillar.
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(c, c, (D.arcRadius + D.arcWidth) * px, 0, TAU);
  ctx.fillStyle = D.backColor;
  ctx.fill();
  const big = k.helping;
  for (let i = 0; i < D.dots; i++) {
    const a = TOP + (i / D.dots) * TAU;
    const on = i < k.lit;
    ctx.globalAlpha = on ? (k.dim ? D.pausedAlpha : 1) : D.emptyAlpha;
    ctx.fillStyle = on ? D.litColor : D.emptyColor;
    ctx.beginPath();
    ctx.arc(
      c + Math.cos(a) * D.ringRadius * px,
      c + Math.sin(a) * D.ringRadius * px,
      (on && big ? D.dotActiveRadius : D.dotRadius) * px,
      0,
      TAU,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (k.arc > 0) {
    ctx.beginPath();
    ctx.arc(c, c, D.arcRadius * px, TOP, TOP + k.arc * TAU);
    ctx.strokeStyle = D.arcColor;
    ctx.lineWidth = D.arcWidth * px;
    ctx.stroke();
  }
  if (k.seconds > 0) {
    ctx.font = `bold ${Math.round(px * 0.28)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = px * 0.05;
    ctx.strokeStyle = '#000';
    ctx.strokeText(String(k.seconds), c, c);
    ctx.fillStyle = '#fff';
    ctx.fillText(String(k.seconds), c, c);
  }
}

/** A `px` × `px` canvas and its context. */
export interface IndicatorCanvas {
  canvas: object;
  ctx: IndicatorCtx;
}

interface Slot {
  group: THREE.Group;
  circle: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  pillar: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  ring: THREE.Sprite;
  ctx: IndicatorCtx;
  tex: THREE.Texture;
  /** What the canvas shows now, so it is redrawn only on a change. */
  key: number;
}

/** A column that fades to nothing at the top (vertex colours under additive blending). */
function pillarGeometry(): THREE.BufferGeometry {
  const { radius, height } = D.pillar;
  const g = new THREE.CylinderGeometry(radius * 0.7, radius, height, 16, 6, true);
  g.translate(0, height / 2, 0);
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) col.fill(1 - (pos.getY(i) / height) ** 2, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** One set per player, built once. Call `begin`, `place` per body, `end` each frame. */
export class DownedLooks {
  readonly group = new THREE.Group();
  readonly slots: Slot[] = [];
  /** Bodies drawn this frame, and canvas redraws since the page opened. */
  showing = 0;
  redraws = 0;

  constructor(makeCanvas: () => IndicatorCanvas) {
    const r = TUNING.revive.radius;
    const circleGeo = new THREE.RingGeometry(r - D.circle.width, r, 64);
    const pillarGeo = pillarGeometry();
    const flat = { transparent: true, depthWrite: false, toneMapped: false };
    for (let i = 0; i < TUNING.lobby.maxPlayers; i++) {
      const circle = new THREE.Mesh(
        circleGeo,
        new THREE.MeshBasicMaterial({ ...flat, color: D.circle.color }),
      );
      circle.rotation.x = -Math.PI / 2;
      circle.position.y = D.circle.y;
      const pillar = new THREE.Mesh(
        pillarGeo,
        new THREE.MeshBasicMaterial({
          ...flat,
          vertexColors: true,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          fog: false,
        }),
      );
      const { canvas, ctx } = makeCanvas();
      const tex = new THREE.CanvasTexture(canvas as ConstructorParameters<typeof THREE.CanvasTexture>[0]);
      tex.colorSpace = THREE.SRGBColorSpace;
      const ring = new THREE.Sprite(
        new THREE.SpriteMaterial({
          ...flat,
          map: tex,
          depthTest: false,
          fog: false,
          sizeAttenuation: false,
        }),
      );
      ring.renderOrder = 19;
      // Anchored where the name tag is and lifted above it in screen space, so neither camera
      // can put the name over the ring.
      ring.center.set(0.5, -D.lift);
      ring.position.y = TUNING.client.tags.downHeight;
      ring.scale.set(D.screenScale, D.screenScale, 1);
      const group = new THREE.Group();
      group.visible = false;
      group.add(circle, pillar, ring);
      this.group.add(group);
      this.slots.push({ group, circle, pillar, ring, ctx, tex, key: -1 });
    }
  }

  begin(): void {
    this.showing = 0;
  }

  place(x: number, z: number, color: number, k: DownedLook, overview: boolean): void {
    const s = this.slots[this.showing];
    if (!s) return;
    this.showing++;
    s.group.visible = true;
    s.group.position.set(x, groundY(x, z), z);
    s.circle.material.opacity = k.circle;
    s.pillar.material.opacity = k.pillar;
    s.pillar.material.color.setHex(color);
    const wide = overview ? D.pillar.overviewScale : 1;
    s.pillar.scale.set(wide, overview ? D.pillar.overviewHeight : 1, wide);
    const arcStep = Math.ceil(k.arc * D.arcSteps);
    const key =
      (((k.lit * 2 + (k.helping ? 1 : 0)) * 2 + (k.dim ? 1 : 0)) * 1000 + k.seconds) * 1000 + arcStep;
    if (key === s.key) return;
    s.key = key;
    this.redraws++;
    drawIndicator(s.ctx, k);
    s.tex.needsUpdate = true;
  }

  /** Hides the sets not placed this frame. */
  end(): void {
    for (let i = this.showing; i < this.slots.length; i++) this.slots[i]!.group.visible = false;
  }

  clear(): void {
    this.begin();
    this.end();
  }
}
