import * as THREE from 'three';
import { TUNING } from '@crossfire/shared/tuning';
import { flatAround, groundVersion, groundY, stepNormal } from './ground';

export { flatAround } from './ground';

/**
 * Stage 6b2 (NOTES.md "Stage 6b2 planning"): the two-level edge of a hit area. A zone's, combo's,
 * ultimate's, lob mark's, aura's or Q preview's fill stays flat at its centre's height (decided in
 * 6b); its edge here follows the drawn ground, and where it crosses a cliff or a ramp's side it
 * drops straight down, `faceOut` m out from the face. Built only where the path is not flat: the
 * owner keeps its old flat edge everywhere else. Allocation-free once a buffer exists.
 */

const E = TUNING.client.plateau.edge;
/** Floats per quad: two triangles of three (x, y, z) vertices. */
const QUAD = 18;

/** A built edge: triangles in world coordinates, and the vertical strips (x, z, low y, high y). */
export class EdgeBuf {
  readonly pos = new Float32Array((E.maxSamples + 3 * E.maxSteps + 8) * QUAD);
  floats = 0;
  readonly step = new Float32Array(E.maxSteps * 4);
  steps = 0;
}

// The path being walked: a circle, or a lane's rectangle (centre, along axis, half sizes).
let kind: 'circle' | 'lane' = 'circle';
let pcx = 0;
let pcz = 0;
let pr = 0;
let pdx = 0;
let pdz = 1;
let band = 0;
/** A point on the path and its inward normal (towards the band's inner side). */
const pt = { x: 0, z: 0, nx: 0, nz: 0 };
const fn = { x: 0, z: 0 };
let lo = 0;
let hi = 0;

/** The circle's point at arc length `u`. */
function circleAt(u: number): void {
  const a = u / pr;
  const c = Math.cos(a);
  const s = Math.sin(a);
  pt.x = pcx + c * pr;
  pt.z = pcz + s * pr;
  pt.nx = -c;
  pt.nz = -s;
}

// The lane's corners in (across, along): (−w, −l) → (w, −l) → (w, l) → (−w, l) → back.
const cs = new Float64Array(4);
const ct = new Float64Array(4);

/** The lane's side `side` (0..3) at `f` (0..1) along it. Across = (dz, −dx). */
function laneAt(side: number, f: number): void {
  const s0 = cs[side]!;
  const t0 = ct[side]!;
  const s1 = cs[(side + 1) % 4]!;
  const t1 = ct[(side + 1) % 4]!;
  const s = s0 + (s1 - s0) * f;
  const t = t0 + (t1 - t0) * f;
  pt.x = pcx + pdz * s + pdx * t;
  pt.z = pcz - pdx * s + pdz * t;
  // Inward: towards the rectangle's middle, square to this side.
  const ns = side === 1 ? -1 : side === 3 ? 1 : 0;
  const nt = side === 0 ? 1 : side === 2 ? -1 : 0;
  pt.nx = pdz * ns + pdx * nt;
  pt.nz = -pdx * ns + pdz * nt;
}

function quad(
  b: EdgeBuf,
  ax: number,
  ay: number,
  az: number,
  anx: number,
  anz: number,
  bx: number,
  by: number,
  bz: number,
  bnx: number,
  bnz: number,
): void {
  if (b.floats + QUAD > b.pos.length) return;
  const p = b.pos;
  let i = b.floats;
  const aix = ax + anx * band;
  const aiz = az + anz * band;
  const bix = bx + bnx * band;
  const biz = bz + bnz * band;
  // (a outer, a inner, b outer), (b outer, a inner, b inner)
  p[i++] = ax;
  p[i++] = ay;
  p[i++] = az;
  p[i++] = aix;
  p[i++] = ay;
  p[i++] = aiz;
  p[i++] = bx;
  p[i++] = by;
  p[i++] = bz;
  p[i++] = bx;
  p[i++] = by;
  p[i++] = bz;
  p[i++] = aix;
  p[i++] = ay;
  p[i++] = aiz;
  p[i++] = bix;
  p[i++] = by;
  p[i++] = biz;
  b.floats = i;
}

function at(i: number, n: number, side: number, total: number): void {
  if (kind === 'circle') circleAt((total * i) / n);
  else laneAt(side, i / n);
}

/** Walks one piece of the path (`n` steps), writing quads and strips. */
function walk(b: EdgeBuf, n: number, side: number, total: number): void {
  at(0, n, side, total);
  let x0 = pt.x;
  let z0 = pt.z;
  let nx0 = pt.nx;
  let nz0 = pt.nz;
  let h0 = groundY(x0, z0);
  lo = Math.min(lo, h0);
  hi = Math.max(hi, h0);
  for (let i = 1; i <= n; i++) {
    at(i, n, side, total);
    const x1 = pt.x;
    const z1 = pt.z;
    const nx1 = pt.nx;
    const nz1 = pt.nz;
    const h1 = groundY(x1, z1);
    lo = Math.min(lo, h1);
    hi = Math.max(hi, h1);
    if (Math.abs(h1 - h0) > E.jump && b.steps < E.maxSteps) {
      // Bisect the chord for the step: [a, c] closes on it.
      let a = 0;
      let c = 1;
      for (let k = 0; k < 14; k++) {
        const m = (a + c) / 2;
        const hm = groundY(x0 + (x1 - x0) * m, z0 + (z1 - z0) * m);
        if (Math.abs(hm - h0) <= Math.abs(hm - h1)) a = m;
        else c = m;
      }
      const hA = groundY(x0 + (x1 - x0) * a, z0 + (z1 - z0) * a);
      const hB = groundY(x0 + (x1 - x0) * c, z0 + (z1 - z0) * c);
      const m = (a + c) / 2;
      const cx = x0 + (x1 - x0) * m;
      const cz = z0 + (z1 - z0) * m;
      stepNormal(cx, cz, fn);
      const qx = cx + fn.x * E.faceOut;
      const qz = cz + fn.z * E.faceOut;
      const qnx = nx0 + (nx1 - nx0) * m;
      const qnz = nz0 + (nz1 - nz0) * m;
      const yA = hA + E.lift;
      const yB = hB + E.lift;
      quad(b, x0, h0 + E.lift, z0, nx0, nz0, qx, yA, qz, qnx, qnz);
      quad(b, qx, yA, qz, qnx, qnz, qx, yB, qz, qnx, qnz);
      quad(b, qx, yB, qz, qnx, qnz, x1, h1 + E.lift, z1, nx1, nz1);
      const k = b.steps * 4;
      b.step[k] = qx;
      b.step[k + 1] = qz;
      b.step[k + 2] = Math.min(yA, yB);
      b.step[k + 3] = Math.max(yA, yB);
      b.steps++;
    } else {
      quad(b, x0, h0 + E.lift, z0, nx0, nz0, x1, h1 + E.lift, z1, nx1, nz1);
    }
    x0 = x1;
    z0 = z1;
    nx0 = nx1;
    nz0 = nz1;
    h0 = h1;
  }
}

function begin(b: EdgeBuf, w: number): void {
  b.floats = 0;
  b.steps = 0;
  band = w;
  lo = Infinity;
  hi = -Infinity;
}

/** Ends a walk: false (and nothing built) when the path was one height after all. */
function finish(b: EdgeBuf): boolean {
  if (b.steps === 0 && hi - lo < 1e-3) {
    b.floats = 0;
    return false;
  }
  return true;
}

/**
 * The edge of a circle at (cx, cz), outer radius `r`, a band `w` m wide inside it. False (nothing
 * built) when the ground under it is one height: the owner's flat edge is enough.
 */
export function edgeCircle(cx: number, cz: number, r: number, w: number, b: EdgeBuf): boolean {
  begin(b, w);
  if (r <= 0 || flatAround(cx, cz, r)) return false;
  kind = 'circle';
  pcx = cx;
  pcz = cz;
  pr = r;
  const len = Math.PI * 2 * r;
  const n = Math.max(8, Math.ceil(len / Math.max(E.step, len / E.maxSamples)));
  walk(b, n, 0, len);
  return finish(b);
}

/**
 * The edge of a lane: a rectangle centred at (cx, cz), its length along (dirX, dirZ), half width
 * `hw` and half length `hl`, a band `w` m wide inside it.
 */
export function edgeLane(
  cx: number,
  cz: number,
  dirX: number,
  dirZ: number,
  hw: number,
  hl: number,
  w: number,
  b: EdgeBuf,
): boolean {
  begin(b, w);
  if (flatAround(cx, cz, Math.hypot(hw, hl))) return false;
  kind = 'lane';
  pcx = cx;
  pcz = cz;
  pdx = dirX;
  pdz = dirZ;
  cs[0] = cs[3] = -hw;
  cs[1] = cs[2] = hw;
  ct[0] = ct[1] = -hl;
  ct[2] = ct[3] = hl;
  const step = Math.max(E.step, (4 * (hw + hl)) / E.maxSamples);
  for (let side = 0; side < 4; side++) {
    const len = side % 2 === 0 ? 2 * hw : 2 * hl;
    walk(b, Math.max(1, Math.ceil(len / step)), side, len);
  }
  return finish(b);
}

const shown = new Set<TerrainEdge>();

/** Debug: the terrain edges drawn this frame (visible all the way up). */
export function terrainEdgesShown(): number {
  let n = 0;
  for (const t of shown) {
    let o: THREE.Object3D | null = t.mesh;
    let vis = true;
    while (o) {
      if (!o.visible) {
        vis = false;
        break;
      }
      o = o.parent;
    }
    if (vis && t.mesh.parent) n++;
  }
  return n;
}

/**
 * One owner's two-level edge: a mesh to add next to its flat edge. Each frame call `circle` or
 * `lane` with the parent's world position; when it returns true, hide the flat edge.
 */
export class TerrainEdge {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** Bumped at each rebuild (for the tests). */
  version = 0;
  private buf: EdgeBuf | null = null;
  private attr: THREE.BufferAttribute | null = null;
  private drawn = false;
  // The last request, so a still edge isn't rebuilt.
  private k0 = NaN;
  private k1 = NaN;
  private k2 = NaN;
  private k3 = NaN;
  private k4 = NaN;
  private k5 = NaN;
  private kv = -1;

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh.name = 'terrainEdge';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    shown.add(this);
  }

  /** Takes the flat edge's colour, opacity and blending. */
  copy(m: THREE.MeshBasicMaterial): this {
    const t = this.mesh.material;
    t.color.copy(m.color);
    t.opacity = m.opacity;
    if (t.blending !== m.blending) {
      t.blending = m.blending;
      t.needsUpdate = true;
    }
    return this;
  }

  /** A circle's edge; `px, py, pz` = the parent's world position. True when drawn. */
  circle(cx: number, cz: number, r: number, w: number, px: number, py: number, pz: number): boolean {
    if (this.same(cx, cz, r, w, 0, 0)) return this.place(px, py, pz);
    if (flatAround(cx, cz, r)) return this.done(false, px, py, pz);
    return this.done(edgeCircle(cx, cz, r, w, this.need()), px, py, pz);
  }

  /** A lane's edge (see `edgeLane`); `px, py, pz` = the parent's world position. True when drawn. */
  lane(
    cx: number,
    cz: number,
    dirX: number,
    dirZ: number,
    hw: number,
    hl: number,
    w: number,
    px: number,
    py: number,
    pz: number,
  ): boolean {
    // dir as an angle, the lane's sizes in one number: enough to tell a change.
    if (this.same(cx, cz, Math.atan2(dirX, dirZ), w, hw, hl + 1000)) return this.place(px, py, pz);
    if (flatAround(cx, cz, Math.hypot(hw, hl))) return this.done(false, px, py, pz);
    return this.done(edgeLane(cx, cz, dirX, dirZ, hw, hl, w, this.need()), px, py, pz);
  }

  hide(): void {
    this.mesh.visible = false;
  }

  private same(a: number, b: number, c: number, d: number, e: number, f: number): boolean {
    const v = groundVersion();
    const eps = 1e-4;
    if (
      v === this.kv &&
      Math.abs(a - this.k0) < eps &&
      Math.abs(b - this.k1) < eps &&
      Math.abs(c - this.k2) < eps &&
      Math.abs(d - this.k3) < eps &&
      Math.abs(e - this.k4) < eps &&
      Math.abs(f - this.k5) < eps
    ) {
      return true;
    }
    this.kv = v;
    this.k0 = a;
    this.k1 = b;
    this.k2 = c;
    this.k3 = d;
    this.k4 = e;
    this.k5 = f;
    return false;
  }

  private need(): EdgeBuf {
    if (!this.buf) {
      this.buf = new EdgeBuf();
      this.attr = new THREE.BufferAttribute(this.buf.pos, 3);
      this.attr.setUsage(THREE.DynamicDrawUsage);
      this.mesh.geometry.setAttribute('position', this.attr);
    }
    return this.buf;
  }

  private done(drawn: boolean, px: number, py: number, pz: number): boolean {
    this.drawn = drawn;
    if (drawn && this.buf && this.attr) {
      this.mesh.geometry.setDrawRange(0, this.buf.floats / 3);
      this.attr.needsUpdate = true;
      this.version++;
    }
    return this.place(px, py, pz);
  }

  private place(px: number, py: number, pz: number): boolean {
    this.mesh.visible = this.drawn;
    // The vertices are world positions: cancel the parent's.
    this.mesh.position.set(-px, -py, -pz);
    return this.drawn;
  }
}
