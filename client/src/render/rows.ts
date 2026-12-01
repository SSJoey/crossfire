import * as THREE from 'three';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';

/**
 * Stage 3l (NOTES.md 2026-12-01, "Stage 3l planning"): The Coil's rock rows, drawn as low rocks
 * (today's rock shape, a dodecahedron) on each barrier circle: one instanced mesh, one draw call.
 * Built again when the layout changes; empty on the other maps.
 */
export class RowsView {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh | null = null;
  private readonly geo = new THREE.DodecahedronGeometry(1, 0);
  private readonly mat: THREE.MeshStandardMaterial;
  private shown: readonly unknown[] | null = null;

  constructor() {
    this.group.name = 'rows';
    this.mat = new THREE.MeshStandardMaterial({
      color: TUNING.client.coil.rock.color,
      roughness: 0.95,
      flatShading: true,
    });
  }

  /** Rocks drawn now (0 off The Coil). */
  get count(): number {
    return this.mesh?.count ?? 0;
  }

  /** The mesh for the graphics tier's shadow switch (it changes with the map). */
  shadowCasters(): THREE.Object3D[] {
    return this.mesh ? [this.mesh] : [];
  }

  setLayout(m: MapLayout): void {
    if (m.barriers === this.shown) return;
    this.shown = m.barriers;
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.dispose();
      this.mesh = null;
    }
    const rows = m.barriers;
    if (rows.length === 0) return;
    const H = TUNING.client.coil.rock.height;
    const mesh = new THREE.InstancedMesh(this.geo, this.mat, rows.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3();
    rows.forEach((o, i) => {
      // A fixed turn and a slight size change per rock, so the row doesn't read as a fence.
      const k = Math.sin(i * 12.9898) * 43758.5453;
      const f = k - Math.floor(k);
      e.set(f * 0.6, f * Math.PI * 2, (1 - f) * 0.5);
      const s = o.r * (1.05 + 0.15 * f);
      sc.set(s, H * (0.8 + 0.4 * f), s);
      m4.compose(pos.set(o.x, sc.y * 0.45, o.z), q.setFromEuler(e), sc);
      mesh.setMatrixAt(i, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'rows-rocks';
    this.mesh = mesh;
    this.group.add(mesh);
  }

  dispose(): void {
    this.mesh?.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}
