import * as THREE from 'three';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import { plateauRamps } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';

/**
 * Stage 6a (NOTES.md 2026-12-08, "Plateau planning"): the Plateau's flat placeholder look: the
 * raised ground tinted, with a dark line where each cliff is (the circles' outer side). Drawn
 * flat on the ground; the height comes in 6b. Empty on the other maps.
 */
export class PlateauView {
  readonly group = new THREE.Group();
  private shown = false;
  private readonly ground: THREE.MeshBasicMaterial;
  private readonly edge: THREE.MeshBasicMaterial;

  constructor() {
    const P = TUNING.client.plateau;
    this.group.name = 'plateau';
    const mat = (color: number, opacity: number) =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    this.ground = mat(P.ground, P.groundOpacity);
    this.edge = mat(P.edge, 1);
  }

  setLayout(m: MapLayout): void {
    const on = m.id === 'plateau';
    if (on === this.shown) return;
    this.shown = on;
    if (!on) {
      for (const c of [...this.group.children]) {
        (c as THREE.Mesh).geometry.dispose();
        this.group.remove(c);
      }
      return;
    }
    const P = TUNING.client.plateau;
    const T = TUNING.maps.plateau;
    const flat = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, z: number, y: number) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.renderOrder = 0;
      this.group.add(mesh);
    };
    const disc = (r: number, x: number, z: number) =>
      flat(new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), this.ground, x, z, P.y);
    disc(T.radius, 0, 0);
    for (const r of plateauRamps()) {
      disc(T.rampWidth / 2, r.turn.x, r.turn.z);
      for (const l of [r.along, r.climb]) {
        const geo = new THREE.PlaneGeometry(l.len, T.rampWidth).rotateX(-Math.PI / 2);
        geo.rotateY(-Math.atan2(l.dz, l.dx));
        flat(geo, this.ground, l.x + (l.dx * l.len) / 2, l.z + (l.dz * l.len) / 2, P.y);
      }
    }
    // The cliff line: a dot on each circle's outer side, in one instanced mesh.
    const cliffs = m.obstacles.filter((o) => o.kind === 'cliff');
    const dot = new THREE.CircleGeometry(P.edgeRadius, 8).rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(dot, this.edge, cliffs.length);
    const m4 = new THREE.Matrix4();
    cliffs.forEach((o, i) => mesh.setMatrixAt(i, m4.makeTranslation(o.x, P.y + 0.002, o.z)));
    mesh.instanceMatrix.needsUpdate = true;
    this.group.add(mesh);
  }

  dispose(): void {
    for (const c of this.group.children) (c as THREE.Mesh).geometry.dispose();
    this.ground.dispose();
    this.edge.dispose();
  }
}
