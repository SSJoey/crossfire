/**
 * Stage 3j: the enemy roads drawn on the ground in Citadel mode (NOTES.md 2026-11-30, "Citadel
 * fixes planned"): a dusty ribbon, one quad per road, each running half a width past its ends so
 * the bends join up. One mesh per layout, built only when the layout changes; none in normal mode.
 */
import * as THREE from 'three';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import { forEachRoad, type PathNetwork } from '@crossfire/shared/rules/paths';
import { TUNING } from '@crossfire/shared/tuning';

/** Two triangles per road (x, y = 0, z per vertex), `width` wide (pure). */
export function roadQuads(net: PathNetwork, width: number): Float32Array {
  let n = 0;
  forEachRoad(net, () => n++);
  const out = new Float32Array(n * 6 * 3);
  const h = width / 2;
  let i = 0;
  const put = (x: number, z: number) => {
    out[i++] = x;
    out[i++] = 0;
    out[i++] = z;
  };
  forEachRoad(net, (ax, az, bx, bz) => {
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const dx = ((bx - ax) / l) * h;
    const dz = ((bz - az) / l) * h;
    // Extended by half a width at each end; the side offset is the direction turned 90°.
    const x0 = ax - dx;
    const z0 = az - dz;
    const x1 = bx + dx;
    const z1 = bz + dz;
    put(x0 - dz, z0 + dx);
    put(x0 + dz, z0 - dx);
    put(x1 + dz, z1 - dx);
    put(x0 - dz, z0 + dx);
    put(x1 + dz, z1 - dx);
    put(x1 - dz, z1 + dx);
  });
  return out;
}

export class RoadView {
  readonly group = new THREE.Group();
  /** How many meshes were built (read by tests). */
  builds = 0;
  private shown: PathNetwork | null = null;
  private mesh: THREE.Mesh | null = null;
  private readonly mat: THREE.MeshBasicMaterial;

  constructor() {
    const R = TUNING.client.citadel.road;
    this.group.name = 'roads';
    this.mat = new THREE.MeshBasicMaterial({
      color: R.color,
      transparent: true,
      opacity: R.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  /** The roads of this layout (none in normal mode). */
  setLayout(m: MapLayout): void {
    if (m.network === this.shown) return;
    this.shown = m.network;
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    if (!m.network) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(roadQuads(m.network, TUNING.client.citadel.road.width), 3),
    );
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.y = TUNING.client.citadel.road.y;
    this.mesh.renderOrder = 1;
    this.group.add(this.mesh);
    this.builds++;
  }

  dispose(): void {
    if (this.mesh) this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
