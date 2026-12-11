import * as THREE from 'three';
import { groundY } from './ground';
import { TUNING } from '@crossfire/shared/tuning';
import type { CameraMode } from './camera';

/**
 * Stage 3l (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" 5): what changes in Overview so units
 * read from far away: the flare ×3, hero colour rings ×2 and glowing, a red dot under each enemy.
 * Close keeps today's look.
 */
export interface OverviewLook {
  flareScale: number;
  ringScale: number;
  ringGlow: boolean;
  enemyDots: boolean;
}

const O = TUNING.client.overview;
const OVERVIEW: Readonly<OverviewLook> = Object.freeze({
  flareScale: O.flareScale,
  ringScale: O.ringScale,
  ringGlow: true,
  enemyDots: true,
});
const CLOSE: Readonly<OverviewLook> = Object.freeze({
  flareScale: 1,
  ringScale: 1,
  ringGlow: false,
  enemyDots: false,
});

export function overviewLook(mode: CameraMode): OverviewLook {
  return { ...(mode === 'overview' ? OVERVIEW : CLOSE) };
}

/**
 * The red dots under the enemies in Overview: one instanced mesh (one draw call) of up to the
 * enemy cap. Each frame: `begin`, an `add` per drawn enemy, then `end`. Nothing is allocated per
 * frame.
 */
export class EnemyDots {
  readonly mesh: THREE.InstancedMesh;
  /** Stage 6b1: the pale outlines round dots on the Plateau's raised ground (a child of `mesh`). */
  readonly outline: THREE.InstancedMesh;
  private n = 0;
  private outlineN = 0;
  private readonly m4 = new THREE.Matrix4();

  constructor(cap: number = TUNING.waves.enemyCap) {
    const D = O.enemyDot;
    const geo = new THREE.CircleGeometry(D.radius, 16);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: D.color,
      transparent: true,
      opacity: D.opacity,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.name = 'enemy-dots';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    const ring = new THREE.RingGeometry(D.radius, D.radius + 0.18, 16).rotateX(-Math.PI / 2);
    this.outline = new THREE.InstancedMesh(
      ring,
      new THREE.MeshBasicMaterial({
        color: TUNING.client.plateau.outlineColor,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false,
      }),
      cap,
    );
    this.outline.name = 'enemy-dot-outlines';
    this.outline.count = 0;
    this.outline.frustumCulled = false;
    this.outline.renderOrder = 2;
    this.mesh.add(this.outline);
  }

  begin(): void {
    this.n = 0;
    this.outlineN = 0;
  }

  add(x: number, z: number): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    const gy = groundY(x, z);
    this.m4.makeTranslation(x, O.enemyDot.y + gy, z);
    this.mesh.setMatrixAt(this.n++, this.m4);
    if (gy > 0.01) this.outline.setMatrixAt(this.outlineN++, this.m4);
  }

  /** Shows what was added (only in Overview). */
  end(show: boolean): void {
    this.mesh.count = this.n;
    this.mesh.visible = show && this.n > 0;
    if (this.n > 0) this.mesh.instanceMatrix.needsUpdate = true;
    this.outline.count = this.outlineN;
    if (this.outlineN > 0) this.outline.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.outline.geometry.dispose();
    (this.outline.material as THREE.Material).dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
