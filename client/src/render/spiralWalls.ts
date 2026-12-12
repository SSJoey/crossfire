import * as THREE from 'three';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';

/**
 * Stage 8 (NOTES.md 2026-12-12, "Stage 8 planning"): The Spiral's sealed walls, drawn as a run of
 * stone on each wall circle: one instanced mesh, one draw call. They stop enemies only (heroes,
 * shots and zones cross them), so they are low. Built again when the layout changes; empty on the
 * other maps.
 */
export class SpiralWallsView {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh | null = null;
  private readonly geo = new THREE.CylinderGeometry(1, 1.1, 1, 7);
  private readonly mat: THREE.MeshStandardMaterial;
  private shown: readonly unknown[] | null = null;

  constructor() {
    this.group.name = 'spiralWalls';
    this.mat = new THREE.MeshStandardMaterial({
      color: TUNING.client.spiral.wall.color,
      roughness: 0.95,
      flatShading: true,
    });
  }

  /** Wall pieces drawn now (0 off The Spiral). */
  get count(): number {
    return this.mesh?.count ?? 0;
  }

  /** The mesh for the graphics tier's shadow switch (it changes with the map). */
  shadowCasters(): THREE.Object3D[] {
    return this.mesh ? [this.mesh] : [];
  }

  setLayout(m: MapLayout): void {
    if (m.enemySolids === this.shown) return;
    this.shown = m.enemySolids ?? null;
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.dispose();
      this.mesh = null;
    }
    const walls = (m.enemySolids ?? []).filter((o) => o.kind === 'sealed');
    if (walls.length === 0) return;
    const H = TUNING.client.spiral.wall.height;
    const mesh = new THREE.InstancedMesh(this.geo, this.mat, walls.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3();
    walls.forEach((o, i) => {
      // A slight height change per piece, so the run doesn't read as a fence.
      const k = Math.sin(i * 12.9898) * 43758.5453;
      const f = k - Math.floor(k);
      sc.set(o.r * 1.15, H * (0.85 + 0.3 * f), o.r * 1.15);
      mesh.setMatrixAt(i, m4.compose(pos.set(o.x, sc.y / 2, o.z), q, sc));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.mesh = mesh;
  }

  dispose(): void {
    if (this.mesh) this.mesh.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}
