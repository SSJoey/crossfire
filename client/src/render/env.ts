import * as THREE from 'three';
import { isUp } from '@crossfire/shared/rules/plateau';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import type { Obstacle } from '@crossfire/shared/rules/obstacles';
import { TUNING } from '@crossfire/shared/tuning';
import { flagMaterial } from './flag';
import type { Emitter } from './zoneFx';

/**
 * The arena around the hold point (stage 1g.1, look-test layout, NOTES.md 2026-11-12): torches
 * at the ring edge, rocks, a pine forest and the flag. Stage 2b.2: the solid columns and big rocks
 * are drawn from the shared `TUNING.arena.obstacles` (the server blocks on the same list); the
 * rest is decoration you walk over. Static props are merged per material and every flame is one
 * point of a single `THREE.Points`, so the whole arena costs a handful of draw calls.
 */

const E = TUNING.client.env;
const TAU = Math.PI * 2;

/** A small seeded generator (mulberry32): the same arena on every laptop and every reload. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface EnvPoint {
  x: number;
  z: number;
}
/** A solid obstacle from the shared list, with its looks (height, turn, the column's cap tilt). */
export interface EnvObstacle extends Obstacle {
  h: number;
  rotY: number;
  cap: [number, number, number];
}
export interface EnvRock extends EnvPoint {
  /** The size before the per-axis stretch. */
  s: number;
  scale: [number, number, number];
  rot: [number, number, number];
  dark: boolean;
}
export interface EnvTree extends EnvPoint {
  s: number;
  rotY: number;
}
export interface EnvLayout {
  torches: EnvPoint[];
  obstacles: EnvObstacle[];
  rocks: EnvRock[];
  trees: EnvTree[];
}

/** True if a prop of radius `s` at (x, z) is within `gap` of a solid obstacle. */
function nearObstacle(x: number, z: number, s: number, gap: number, obstacles: readonly Obstacle[]): boolean {
  for (const o of obstacles) if (Math.hypot(x - o.x, z - o.z) <= o.r + s + gap) return true;
  return false;
}

/** A pebble re-rolls its spot this many times while it touches a solid obstacle. */
const PEBBLE_TRIES = 20;

/**
 * Where every prop goes, from the seed and the shared obstacle list (pure). Stage 3j: `scale` (the
 * Citadel layout's ×1.5) spreads the torches, pebbles, rocks and trees with the bigger ring.
 */
export function envLayout(
  seed: number = E.seed,
  solid: readonly Obstacle[] = TUNING.arena.obstacles,
  scale = 1,
): EnvLayout {
  const rng = seededRng(seed);
  const rand = (a: number, b: number) => a + rng() * (b - a);
  const ringR = TUNING.ring.radius * scale;

  const torches: EnvPoint[] = [];
  const T = E.torches;
  for (let i = 0; i < T.count; i++) {
    const a = (i / T.count) * TAU + T.angle;
    torches.push({ x: Math.cos(a) * (ringR + T.offset), z: Math.sin(a) * (ringR + T.offset) });
  }

  // The solid obstacles keep their shared spot and size; only their looks come from the seed.
  const obstacles: EnvObstacle[] = solid.map((o) => {
    const A = E.obstacleArt[o.kind];
    return {
      x: o.x,
      z: o.z,
      r: o.r,
      kind: o.kind,
      h: rand(A.hMin, A.hMax),
      rotY: rand(0, 3),
      cap: [rand(-0.1, 0.1), rand(0, 3), rand(-0.1, 0.1)],
    };
  });

  const rocks: EnvRock[] = [];
  const R = E.rocks;
  const total = R.inner.count + R.outer.count;
  for (let i = 0; i < total; i++) {
    const pebble = i < R.inner.count;
    const k = pebble ? R.inner : R.outer;
    const s = rand(k.sMin, k.sMax);
    let x = 0;
    let z = 0;
    // A pebble never sits against a solid obstacle (stage 2b.2); the outer rocks are beyond them.
    for (let tries = 0; tries < PEBBLE_TRIES; tries++) {
      const a = rng() * TAU;
      const r = rand(k.rMin * scale, k.rMax * scale);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      if (!pebble || !nearObstacle(x, z, s, R.inner.clearance, solid)) break;
    }
    rocks.push({
      x,
      z,
      s,
      scale: [s * rand(0.8, 1.4), s * rand(0.5, 0.9), s * rand(0.8, 1.3)],
      rot: [rand(0, 3), rand(0, 3), rand(0, 3)],
      dark: i % 3 === 0,
    });
  }

  const trees: EnvTree[] = [];
  const Tr = E.trees;
  for (let i = 0; i < Tr.count; i++) {
    const a = rng() * TAU;
    const r = rand(Tr.rMin * scale, Tr.rMax * scale);
    trees.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, s: rand(Tr.sMin, Tr.sMax), rotY: rand(0, 3) });
  }
  return { torches, obstacles, rocks, trees };
}

/**
 * Stage 6b1: nothing is scattered on the Plateau's raised ground (the disc and the ramps, with a
 * margin for the prop's size): props are placed at ground level and would sink under it.
 */
function clearRaised(l: EnvLayout): EnvLayout {
  const P = TUNING.maps.plateau;
  const raisedNear = (x: number, z: number, s: number): boolean => {
    const m = s + 1.5;
    if (Math.hypot(x, z) <= P.radius + m) return true;
    return isUp(x, z) || isUp(x + m, z) || isUp(x - m, z) || isUp(x, z + m) || isUp(x, z - m);
  };
  return {
    torches: l.torches.filter((t) => !raisedNear(t.x, t.z, 0.5)),
    obstacles: l.obstacles,
    rocks: l.rocks.filter((r) => !raisedNear(r.x, r.z, r.s)),
    trees: l.trees.filter((t) => !raisedNear(t.x, t.z, t.s * 2)),
  };
}

/**
 * Stage 3c: each map's props. Open field is `envLayout()` exactly. Three gates keeps the same kinds
 * of props on its own seed: its interior columns and rocks, a torch just inside each gate tower,
 * pebbles inside the wall, and outer rocks and trees past the spawn band. No prop sits in the wall
 * band or in front of a gate (re-rolled, then dropped), so the gates stay readable.
 */
export function envLayoutFor(m: MapLayout): EnvLayout {
  // Stage 3j: the Citadel layout's ×1.5 (1 in normal mode).
  const sc = m.ring.radius / TUNING.ring.radius;
  if (!m.wall) {
    const lay = envLayout(E.seed, m.props, sc);
    return m.id === 'plateau' ? clearRaised(lay) : lay;
  }
  const GE = TUNING.client.gatesEnv;
  const G = TUNING.maps.gates;
  const w = m.wall;
  const rng = seededRng(GE.seed);
  const rand = (a: number, b: number) => a + rng() * (b - a);
  const blocked = (x: number, z: number, s: number) => {
    const d = Math.hypot(x, z);
    if (d + s > w.apothem - 1.5 && d - s < w.circumradius + 1.5) return true;
    for (const g of m.gates) {
      const rad = x * g.nx + z * g.nz;
      const lat = Math.abs(x * g.tx + z * g.tz);
      if (rad > w.apothem - 6 && lat < G.gateWidth / 2 + 3 + s) return true;
    }
    return false;
  };

  const torches: EnvPoint[] = [];
  for (const o of m.walls) {
    if (o.kind !== 'tower') continue;
    const d = Math.hypot(o.x, o.z);
    const k = (d - o.r - GE.torchInset) / d;
    torches.push({ x: o.x * k, z: o.z * k });
  }

  const obstacles: EnvObstacle[] = m.props.map((o) => {
    const A = E.obstacleArt[o.kind];
    return {
      x: o.x,
      z: o.z,
      r: o.r,
      kind: o.kind,
      h: rand(A.hMin, A.hMax),
      rotY: rand(0, 3),
      cap: [rand(-0.1, 0.1), rand(0, 3), rand(-0.1, 0.1)],
    };
  });

  const rocks: EnvRock[] = [];
  const R = E.rocks;
  for (let i = 0; i < R.inner.count + R.outer.count; i++) {
    const pebble = i < R.inner.count;
    const k = pebble ? R.inner : R.outer;
    const rMin = (pebble ? k.rMin : GE.outerRMin) * sc;
    const rMax = (pebble ? GE.pebbleRMax : k.rMax) * sc;
    const s = rand(k.sMin, k.sMax);
    let placed = false;
    let x = 0;
    let z = 0;
    for (let tries = 0; tries < GE.tries && !placed; tries++) {
      const a = rng() * TAU;
      const r = rand(rMin, rMax);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      placed = !blocked(x, z, s) && !(pebble && nearObstacle(x, z, s, R.inner.clearance, m.props));
    }
    if (!placed) continue;
    rocks.push({
      x,
      z,
      s,
      scale: [s * rand(0.8, 1.4), s * rand(0.5, 0.9), s * rand(0.8, 1.3)],
      rot: [rand(0, 3), rand(0, 3), rand(0, 3)],
      dark: i % 3 === 0,
    });
  }

  const trees: EnvTree[] = [];
  const Tr = E.trees;
  for (let i = 0; i < Tr.count; i++) {
    const s = rand(Tr.sMin, Tr.sMax);
    for (let tries = 0; tries < GE.tries; tries++) {
      const a = rng() * TAU;
      const r = rand(GE.outerRMin * sc, Tr.rMax * sc);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (blocked(x, z, s)) continue;
      trees.push({ x, z, s, rotY: rand(0, 3) });
      break;
    }
  }
  return { torches, obstacles, rocks, trees };
}

/** A torch flame's size factor (look test): two fast sines, within [0.64, 1.06]. */
export function torchFlicker(t: number, ph: number): number {
  return 0.85 + 0.15 * Math.sin(t * 13 + ph) + 0.06 * Math.sin(t * 29 + ph);
}

/** The ring-edge glow's opacity, breathing between `mid − amp` and `mid + amp`. */
export function edgeGlow(t: number): number {
  const g = E.edgeGlow;
  return g.mid + g.amp * Math.sin(t * g.rate);
}

/** The brazier light's intensity (look test): 20 ± 5 ± 2. */
export function brazierLight(t: number): number {
  const b = E.brazier;
  return b.light + b.lightA * Math.sin(t * 9) + b.lightB * Math.sin(t * 21);
}

/**
 * The flag's sideways offset (m) at `u` across it (0 at the pole, 1 at the free edge) at time `t`.
 * The flag's vertex shader (flag.ts) computes the same.
 */
export function flagWave(u: number, t: number): number {
  const f = E.flag;
  return f.amp * u * Math.sin(f.rate * t + f.ripple * u * f.width);
}

/** Embers rising from the brazier (look test), about `embersPerSec` a second × `scale`. */
export function emitBrazier(p: Emitter, dt: number, scale: number, rng: () => number, cx = 0, cz = 0): void {
  if (!(dt > 0)) return;
  const want = E.brazier.embersPerSec * scale * dt;
  let n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
  const rand = (a: number, b: number) => a + rng() * (b - a);
  while (n-- > 0) {
    p.emit(
      cx + rand(-0.3, 0.3),
      1.4,
      cz + rand(-0.3, 0.3),
      rand(-0.2, 0.2),
      rand(1.5, 2.5),
      rand(-0.2, 0.2),
      rand(0.6, 1.1),
      rng() < 0.5 ? 0xff8a2a : 0xffc060,
      rand(0.2, 0.45),
      -0.3,
      0,
    );
  }
}

const FLAME_VERT = /* glsl */ `
attribute float psize;
attribute vec3 pcolor;
uniform float scale;
varying vec3 vC;
void main() {
  vC = pcolor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = psize * scale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FLAME_FRAG = /* glsl */ `
uniform sampler2D map;
varying vec3 vC;
void main() {
  vec4 t = texture2D(map, gl_PointCoord);
  gl_FragColor = vec4(vC, t.a);
}`;

const TORCH_COLOR = 0xff8a2a;
const BRAZIER_COLOR = 0xff5a10;

/** The built arena: a group to add to the scene, and the per-frame animation. */
export class Environment {
  readonly group = new THREE.Group();
  /** Meshes that cast shadows on Medium and High (the stage turns them off on Low). */
  readonly shadowCasters: THREE.Mesh[] = [];
  /** Props placed (obstacles, caps, rocks, torches, trees, the flag and pole). */
  readonly propCount: number;
  readonly flameCount: number;
  private readonly flames: THREE.Points;
  private readonly flameMat: THREE.ShaderMaterial;
  private readonly flameSize: Float32Array;
  private readonly flameAttr: THREE.BufferAttribute;
  private readonly flameBase: Float32Array;
  private readonly flamePhase: Float32Array;
  private readonly flag: THREE.Mesh;
  private readonly flagTime: { value: number };
  private readonly disposables: { dispose(): void }[] = [];

  constructor(layout: EnvLayout, glow: THREE.Texture | null) {
    const stone = new THREE.MeshStandardMaterial({ color: 0x8b8578, roughness: 0.95, flatShading: true });
    const darkStone = new THREE.MeshStandardMaterial({ color: 0x5e5a52, roughness: 1, flatShading: true });
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 });
    const pineA = new THREE.MeshStandardMaterial({ color: 0x2c4a33, roughness: 1, flatShading: true });
    const pineB = new THREE.MeshStandardMaterial({ color: 0x35553a, roughness: 1, flatShading: true });
    this.disposables.push(stone, darkStone, wood, pineA, pineB);

    const parts: Record<'stone' | 'dark' | 'wood' | 'trunk' | 'pineA' | 'pineB', THREE.BufferGeometry[]> = {
      stone: [],
      dark: [],
      wood: [],
      trunk: [],
      pineA: [],
      pineB: [],
    };
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const eu = new THREE.Euler();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let props = 0;
    // Bakes one placed copy of `geo` into the bucket (non-indexed, so every shape can merge).
    const put = (
      bucket: THREE.BufferGeometry[],
      geo: THREE.BufferGeometry,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
      sx = 1,
      sy = 1,
      sz = 1,
    ) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      m4.compose(pos.set(x, y, z), q.setFromEuler(eu.set(rx, ry, rz)), sc.set(sx, sy, sz));
      g.applyMatrix4(m4);
      bucket.push(g);
      props++;
    };

    // The solid obstacles (stage 2b.2), today's column and rock shapes sized to the collision
    // radius. Columns: a 0.5 m base radius at scale 1. Rocks turn about Y only, so the footprint
    // stays round, and sink a quarter of their height into the ground.
    const rock = new THREE.DodecahedronGeometry(1, 0);
    for (const o of layout.obstacles) {
      const foot = o.r * E.obstacleArt[o.kind].foot;
      if (o.kind === 'column') {
        const k = foot / 0.5;
        put(
          parts.stone,
          new THREE.CylinderGeometry(0.42, 0.5, o.h, 8),
          o.x,
          o.h / 2,
          o.z,
          0,
          o.rotY,
          0,
          k,
          1,
          k,
        );
        put(parts.stone, new THREE.BoxGeometry(1.15, 0.25, 1.15), o.x, o.h + 0.12, o.z, ...o.cap, k, 1, k);
      } else {
        const sy = o.h * 0.8;
        put(parts.dark, rock, o.x, o.h - sy, o.z, 0, o.rotY, 0, foot, sy, foot);
      }
    }
    for (const k of layout.rocks)
      put(k.dark ? parts.dark : parts.stone, rock, k.x, k.s * 0.3, k.z, ...k.rot, ...k.scale);

    const post = new THREE.CylinderGeometry(0.07, 0.1, 1.5, 6);
    const bowl = new THREE.CylinderGeometry(0.2, 0.1, 0.18, 7);
    for (const t of layout.torches) {
      put(parts.wood, post, t.x, 0.75, t.z);
      put(parts.dark, bowl, t.x, 1.55, t.z);
    }
    // The flag pole on the hold platform (look test).
    put(parts.wood, new THREE.CylinderGeometry(0.07, 0.09, 4.2, 8), 0.9, 2.5, -0.6);

    for (const t of layout.trees) {
      const s = t.s;
      put(
        parts.trunk,
        new THREE.CylinderGeometry(0.15 * s, 0.22 * s, 1.2 * s, 6),
        t.x,
        0.6 * s,
        t.z,
        0,
        t.rotY,
      );
      for (let k = 0; k < 3; k++) {
        put(
          k % 2 ? parts.pineB : parts.pineA,
          new THREE.ConeGeometry((1.5 - k * 0.38) * s, 1.8 * s, 7),
          t.x,
          (1.4 + k * 0.95) * s,
          t.z,
          0,
          t.rotY,
        );
      }
    }

    const merged = (name: string, geos: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean) => {
      const geo = mergeGeometries(geos);
      for (const g of geos) g.dispose();
      if (!geo) throw new Error(`env: could not merge ${name}`);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      if (cast) this.shadowCasters.push(mesh);
      this.group.add(mesh);
    };
    merged('env-stone', parts.stone, stone, true);
    merged('env-dark', parts.dark, darkStone, true);
    merged('env-wood', parts.wood, wood, true);
    merged('env-trunk', parts.trunk, wood, false);
    merged('env-pine-a', parts.pineA, pineA, false);
    merged('env-pine-b', parts.pineB, pineB, false);
    for (const g of [rock, post, bowl]) g.dispose();

    // The flag: waves in its vertex shader (flag.ts).
    const F = E.flag;
    const flagGeo = new THREE.PlaneGeometry(F.width, F.height, 14, 6);
    const fm = flagMaterial();
    this.flagTime = fm.time;
    this.disposables.push(flagGeo, fm.material);
    this.flag = new THREE.Mesh(flagGeo, fm.material);
    this.flag.name = 'env-flag';
    this.flag.position.set(0.9 + F.width / 2 + 0.02, 4.05, -0.6);
    this.flag.castShadow = true;
    this.flag.receiveShadow = true;
    this.shadowCasters.push(this.flag);
    this.group.add(this.flag);
    props++;

    // Every flame (the torches and the brazier) as one Points draw call.
    const n = layout.torches.length + 1;
    this.flameCount = n;
    const fpos = new Float32Array(n * 3);
    const fcol = new Float32Array(n * 3);
    this.flameSize = new Float32Array(n);
    this.flameBase = new Float32Array(n);
    this.flamePhase = new Float32Array(n);
    const col = new THREE.Color();
    const frng = seededRng(E.seed + 1);
    for (let i = 0; i < n; i++) {
      const torch = layout.torches[i];
      fpos[i * 3] = torch ? torch.x : 0;
      fpos[i * 3 + 1] = torch ? E.torches.flameY : E.brazier.flameY;
      fpos[i * 3 + 2] = torch ? torch.z : 0;
      col.setHex(torch ? TORCH_COLOR : BRAZIER_COLOR);
      fcol[i * 3] = col.r;
      fcol[i * 3 + 1] = col.g;
      fcol[i * 3 + 2] = col.b;
      this.flameBase[i] = torch ? E.torches.flameScale : E.brazier.flameScale;
      this.flamePhase[i] = frng() * 10;
      this.flameSize[i] = this.flameBase[i]!;
    }
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    fgeo.setAttribute('pcolor', new THREE.BufferAttribute(fcol, 3));
    this.flameAttr = new THREE.BufferAttribute(this.flameSize, 1).setUsage(THREE.DynamicDrawUsage);
    fgeo.setAttribute('psize', this.flameAttr);
    this.flameMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: glow }, scale: { value: 400 } },
      vertexShader: FLAME_VERT,
      fragmentShader: FLAME_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(fgeo, this.flameMat);
    this.flames = new THREE.Points(fgeo, this.flameMat);
    this.flames.name = 'env-flames';
    this.flames.frustumCulled = false;
    this.group.add(this.flames);
    this.propCount = props;
  }

  /**
   * Point size scale so a flame of size S draws as S metres across: the drawing buffer height
   * over 2 · tan(fov / 2).
   */
  setView(bufferHeight: number, fovDeg: number): void {
    const s = bufferHeight / (2 * Math.tan((fovDeg * Math.PI) / 180 / 2));
    (this.flameMat.uniforms.scale as { value: number }).value = s;
  }

  /** Stage 3a: the brazier's flame is out while the citadel stands on the platform. */
  brazierLit = true;

  /** Stage 9: the brazier's flame moves with the hold point (it is the last flame point). */
  setBrazierPos(x: number, z: number): void {
    const a = this.flames.geometry.getAttribute('position') as THREE.BufferAttribute;
    const i = this.flameCount - 1;
    a.setX(i, x);
    a.setZ(i, z);
    a.needsUpdate = true;
  }

  /** Flicker and wave at time `t` (s; it stops while paused). Without bloom the flames draw larger. */
  update(t: number, bloom: boolean): void {
    const mul = bloom ? 1 : E.noBloomFlameMul;
    for (let i = 0; i < this.flameCount; i++) {
      const brazier = i === this.flameCount - 1;
      if (brazier && !this.brazierLit) {
        this.flameSize[i] = 0;
        continue;
      }
      const f = brazier
        ? 1.05 + 0.12 * Math.sin(t * 11) + 0.06 * Math.sin(t * 23)
        : torchFlicker(t, this.flamePhase[i]!);
      this.flameSize[i] = this.flameBase[i]! * f * mul;
    }
    this.flameAttr.needsUpdate = true;
    this.flagTime.value = t;
  }

  setTexture(glow: THREE.Texture): void {
    (this.flameMat.uniforms.map as { value: THREE.Texture | null }).value = glow;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}

export function buildEnvironment(layout: EnvLayout, glow: THREE.Texture | null): Environment {
  return new Environment(layout, glow);
}
