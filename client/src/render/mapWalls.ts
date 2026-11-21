import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';

const W = TUNING.client.walls;

/** One drawn piece of the wall: a straight piece along an edge, or a gate tower. */
export interface WallPiece {
  kind: 'wall' | 'tower';
  x: number;
  z: number;
  /** Turn about Y that lays the model's x axis along the edge. */
  rotY: number;
  /** The piece's length along the edge (a tower: its collider's diameter). */
  len: number;
}

/**
 * Stage 3c (NOTES.md 2026-11-21, "Stage 3c planning"): where the wall's pieces go, from the shared
 * layout (pure). Every edge without a gate gets the fewest straight pieces no longer than
 * `maxPieceLen`, end to end; a gate edge gets only its two towers, so the 4 m gap stays open, as
 * the colliders are. Open field has none.
 */
export function wallPieces(m: MapLayout): WallPiece[] {
  const w = m.wall;
  if (!w) return [];
  const out: WallPiece[] = [];
  const edge = 2 * w.apothem * Math.tan(w.step / 2);
  const n = Math.ceil(edge / W.maxPieceLen);
  const len = edge / n;
  for (let k = 0; k < w.sides; k++) {
    const a = w.offset + k * w.step;
    const nx = Math.cos(a);
    const nz = Math.sin(a);
    const tx = -nz;
    const tz = nx;
    const rotY = Math.atan2(-tz, tx);
    const gate = m.gates.some(
      (g) => Math.abs(Math.atan2(Math.sin(g.angle - a), Math.cos(g.angle - a))) < w.step / 4,
    );
    if (gate) continue;
    for (let i = 0; i < n; i++) {
      const s = -edge / 2 + len * (i + 0.5);
      out.push({ kind: 'wall', x: nx * w.apothem + tx * s, z: nz * w.apothem + tz * s, rotY, len });
    }
  }
  for (const o of m.walls)
    if (o.kind === 'tower')
      out.push({ kind: 'tower', x: o.x, z: o.z, rotY: Math.atan2(o.x, o.z), len: o.r * 2 });
  return out;
}

/**
 * The slimmed models store positions, normals and UVs quantized (normalized 16-bit integers, with
 * the scale on the node). Baking a placement into those would clamp every vertex to ±1, so each
 * attribute becomes plain floats first.
 */
function toFloat(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as THREE.BufferAttribute;
    if (a.array instanceof Float32Array && !a.normalized) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++)
      for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  return g;
}

/**
 * The drawn wall: every piece of a kind baked into one merged mesh per source material, so the
 * whole wall is a few draw calls. Built again when the map changes; hidden on Open field.
 */
export class WallsView {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.Mesh[] = [];
  private count = 0;

  constructor(private readonly models: { wall: THREE.Group; tower: THREE.Group }) {
    this.group.name = 'walls';
  }

  /** Pieces drawn now (0 on Open field). */
  get pieces(): number {
    return this.count;
  }

  /** Meshes for the graphics tier's shadow switch (they change with the map). */
  shadowCasters(): THREE.Object3D[] {
    return this.meshes;
  }

  /** Builds the wall for this map (or clears it). */
  setLayout(m: MapLayout): void {
    this.clear();
    const pieces = wallPieces(m);
    this.count = pieces.length;
    if (pieces.length === 0) return;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (const kind of ['wall', 'tower'] as const) {
      const src = kind === 'wall' ? this.models.wall : this.models.tower;
      src.updateMatrixWorld(true);
      // One bucket of geometries per material in the source model.
      const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
      for (const p of pieces) {
        if (p.kind !== kind) continue;
        if (kind === 'wall') sc.set(p.len / 2, W.heightScale, W.depthScale);
        else sc.setScalar(W.towerScale);
        m4.compose(pos.set(p.x, 0, p.z), q.setFromAxisAngle(up, p.rotY), sc);
        src.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mat = mesh.material as THREE.Material;
          const g = toFloat(mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone());
          g.applyMatrix4(mesh.matrixWorld);
          g.applyMatrix4(m4);
          let b = buckets.get(mat);
          if (!b) buckets.set(mat, (b = []));
          b.push(g);
        });
      }
      for (const [mat, geos] of buckets) {
        const geo = mergeGeometries(geos);
        for (const g of geos) g.dispose();
        if (!geo) throw new Error(`walls: could not merge the ${kind} pieces`);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = `walls-${kind}`;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.meshes.push(mesh);
        this.group.add(mesh);
      }
    }
  }

  private clear(): void {
    for (const m of this.meshes) {
      this.group.remove(m);
      m.geometry.dispose();
    }
    this.meshes.length = 0;
    this.count = 0;
  }

  dispose(): void {
    this.clear();
  }
}
