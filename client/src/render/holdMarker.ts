/**
 * Stage 9 (NOTES.md 2026-12-13, "Stage 9 planning"): the marker on the ground at the announced
 * next hold site: a soft disc with a pulsing ring, shown from the announcement until the hold
 * point moves there. One mesh pair, made once.
 */
import * as THREE from 'three';
import { TUNING } from '@crossfire/shared/tuning';

const H = TUNING.client.citadel.holdMarker;

export class HoldMarker {
  readonly group = new THREE.Group();
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly disc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    const mat = () =>
      new THREE.MeshBasicMaterial({
        color: H.color,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        toneMapped: false,
      });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(H.radius - 0.35, H.radius, 48), mat());
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(H.radius - 0.35, 48), mat());
    for (const m of [this.ring, this.disc]) {
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 2;
    }
    this.group.add(this.disc, this.ring);
    this.group.visible = false;
    this.group.name = 'holdMarker';
  }

  /** Shows the marker at (x, z) on the ground height `y`, pulsing with `timeSec`; `on` false hides it. */
  update(on: boolean, x: number, z: number, y: number, timeSec: number): void {
    this.group.visible = on;
    if (!on) return;
    this.group.position.set(x, y + H.y, z);
    const k = 0.5 + 0.5 * Math.sin((timeSec / H.pulseSec) * Math.PI * 2);
    this.ring.material.opacity = 0.35 + 0.55 * k;
    this.disc.material.opacity = 0.08 + 0.12 * k;
    this.ring.scale.setScalar(1 + 0.06 * k);
  }
}
