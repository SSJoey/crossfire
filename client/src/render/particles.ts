import * as THREE from 'three';
import { groundY } from './ground';

const VERT = /* glsl */ `
attribute float psize;
attribute float palpha;
attribute vec3 pcolor;
uniform float scale;
varying vec3 vC;
varying float vA;
void main() {
  vC = pcolor;
  vA = palpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = psize * scale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform sampler2D map;
varying vec3 vC;
varying float vA;
void main() {
  vec4 t = texture2D(map, gl_PointCoord);
  gl_FragColor = vec4(vC * 1.5, t.a * vA);
}`;

const tmpColor = new THREE.Color();

/**
 * Combo particles (stage 1c.2, NOTES.md 2026-11-10): one `THREE.Points` over fixed arrays.
 * `emit` writes into a ring buffer and overwrites the oldest particle when full, so nothing is
 * allocated per frame. `cap` (set per graphics tier) limits how many slots are used.
 */
export class Particles {
  readonly points: THREE.Points;
  private readonly size: number;
  private capN: number;
  private head = 0;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly psize: Float32Array;
  private readonly alpha: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly grav: Float32Array;
  private readonly drag: Float32Array;
  private readonly base: Float32Array;
  private readonly geo = new THREE.BufferGeometry();
  private readonly attrs: THREE.BufferAttribute[];
  private readonly mat: THREE.ShaderMaterial;

  /** `size`: the most particles any tier uses. `map`: the glow texture (null in tests). */
  constructor(size: number, map: THREE.Texture | null) {
    this.size = size;
    this.capN = size;
    this.pos = new Float32Array(size * 3);
    this.col = new Float32Array(size * 3);
    this.psize = new Float32Array(size);
    this.alpha = new Float32Array(size);
    this.vel = new Float32Array(size * 3);
    this.life = new Float32Array(size);
    this.maxLife = new Float32Array(size);
    this.grav = new Float32Array(size);
    this.drag = new Float32Array(size);
    this.base = new Float32Array(size);
    const dyn = (a: Float32Array, n: number) =>
      new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    this.attrs = [dyn(this.pos, 3), dyn(this.col, 3), dyn(this.psize, 1), dyn(this.alpha, 1)];
    this.geo.setAttribute('position', this.attrs[0]!);
    this.geo.setAttribute('pcolor', this.attrs[1]!);
    this.geo.setAttribute('psize', this.attrs[2]!);
    this.geo.setAttribute('palpha', this.attrs[3]!);
    this.geo.setDrawRange(0, size);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 400 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  get cap(): number {
    return this.capN;
  }

  /** Slots in use (per graphics tier); particles above a lowered cap are dropped. */
  setCap(n: number): void {
    const c = Math.max(1, Math.min(this.size, Math.floor(n)));
    for (let i = c; i < this.capN; i++) this.kill(i);
    this.capN = c;
    if (this.head >= c) this.head = 0;
    this.geo.setDrawRange(0, c);
    this.markDirty();
  }

  /** The glow sprite each particle draws. */
  setTexture(map: THREE.Texture): void {
    (this.mat.uniforms.map as { value: THREE.Texture | null }).value = map;
  }

  /** Point size scale: half the drawing buffer height (like the look test). */
  setViewHeight(px: number): void {
    (this.mat.uniforms.scale as { value: number }).value = px * 0.5;
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    color: number,
    size: number,
    grav: number,
    drag: number,
  ): void {
    const i = this.head;
    this.head = (this.head + 1) % this.capN;
    const j = i * 3;
    this.pos[j] = x;
    // Stage 6b1: an effect is given its height above the ground under it (the Plateau's top is up).
    this.pos[j + 1] = y + groundY(x, z);
    this.pos[j + 2] = z;
    this.vel[j] = vx;
    this.vel[j + 1] = vy;
    this.vel[j + 2] = vz;
    tmpColor.setHex(color);
    this.col[j] = tmpColor.r;
    this.col[j + 1] = tmpColor.g;
    this.col[j + 2] = tmpColor.b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.base[i] = size;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.alpha[i] = 0;
    this.psize[i] = size;
  }

  update(dt: number): void {
    if (!(dt > 0)) return;
    for (let i = 0; i < this.capN; i++) {
      if (this.life[i]! <= 0) continue;
      const l = this.life[i]! - dt;
      if (l <= 0) {
        this.kill(i);
        continue;
      }
      this.life[i] = l;
      const j = i * 3;
      const k = Math.exp(-this.drag[i]! * dt);
      const vx = this.vel[j]! * k;
      const vz = this.vel[j + 2]! * k;
      const vy = this.vel[j + 1]! * k - this.grav[i]! * dt;
      this.vel[j] = vx;
      this.vel[j + 1] = vy;
      this.vel[j + 2] = vz;
      this.pos[j] = this.pos[j]! + vx * dt;
      let y = this.pos[j + 1]! + vy * dt;
      const floor = groundY(this.pos[j]!, this.pos[j + 2]!) + 0.02;
      if (y < floor) {
        y = floor;
        this.vel[j + 1] = -vy * 0.3;
      }
      this.pos[j + 1] = y;
      this.pos[j + 2] = this.pos[j + 2]! + vz * dt;
      const t = l / this.maxLife[i]!;
      this.alpha[i] = Math.min(1, (1 - t) * 8) * t;
      this.psize[i] = this.base[i]! * (0.6 + 0.4 * t);
    }
    this.markDirty();
  }

  clear(): void {
    for (let i = 0; i < this.size; i++) this.kill(i);
    this.head = 0;
    this.markDirty();
  }

  /** Live particles (tests and the fps overlay). */
  alive(): number {
    let n = 0;
    for (let i = 0; i < this.capN; i++) if (this.life[i]! > 0) n++;
    return n;
  }

  lifeAt(i: number): number {
    return this.life[i]!;
  }

  xAt(i: number): number {
    return this.pos[i * 3]!;
  }

  yAt(i: number): number {
    return this.pos[i * 3 + 1]!;
  }

  alphaAt(i: number): number {
    return this.alpha[i]!;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }

  private kill(i: number): void {
    this.life[i] = 0;
    this.alpha[i] = 0;
    this.psize[i] = 0;
  }

  private markDirty(): void {
    for (const a of this.attrs) a.needsUpdate = true;
  }
}
