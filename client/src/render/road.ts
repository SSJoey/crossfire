/**
 * Stage 3j: the enemy roads drawn on the ground in Citadel mode (NOTES.md 2026-11-30, "Citadel
 * fixes planned"): a dusty ribbon, one quad per road, each running half a width past its ends so
 * the bends join up. One mesh per layout, built only when the layout changes; none in normal mode.
 * Stage 3k: The Coil's roads in shades ("the dark road", "the light road"), so its layout has
 * three meshes: the plain roads (connectors included), the dark ones, the light ones. Stage 3l:
 * lane 34 is dark, lane 24 light, and The Coil's roads are drawn 1.6 m wide.
 */
import { groundY } from './ground';
import * as THREE from 'three';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import { ROAD_DARK, ROAD_LIGHT, type PathNetwork } from '@crossfire/shared/rules/paths';
import { TUNING } from '@crossfire/shared/tuning';

/**
 * Two triangles per road (x, y = 0, z per vertex), `width` wide (pure). Stage 3k: with `only`,
 * the roads of that drawing class alone; a road and its reverse are drawn once (the first).
 */
export function roadQuads(net: PathNetwork, width: number, only = -1): Float32Array {
  const keep: number[] = [];
  for (let r = 0; r < net.from.length; r++) {
    if (only >= 0 && net.cls[r] !== only) continue;
    // A two-way road is drawn once: skip the reverse of an earlier road.
    const back = net.roadsOut[net.to[r]!]!.find((q) => net.to[q] === net.from[r]);
    if (back !== undefined && back < r) continue;
    keep.push(r);
  }
  const out = new Float32Array(keep.length * 6 * 3);
  const h = width / 2;
  let i = 0;
  const put = (x: number, z: number) => {
    out[i++] = x;
    out[i++] = 0;
    out[i++] = z;
  };
  for (const r of keep) {
    const ax = net.x[net.from[r]!]!;
    const az = net.z[net.from[r]!]!;
    const bx = net.x[net.to[r]!]!;
    const bz = net.z[net.to[r]!]!;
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
  }
  return out;
}

export class RoadView {
  readonly group = new THREE.Group();
  /** How many times the meshes were built (read by tests). */
  builds = 0;
  /** Stage 3l: the width the shown roads were drawn at (m). */
  width: number = TUNING.client.citadel.road.width;
  private shown: PathNetwork | null = null;
  private readonly meshes: THREE.Mesh[] = [];
  /** Stage 3k: the plain roads' material, then the dark and the light shade's. */
  private readonly mats: THREE.MeshBasicMaterial[];

  constructor() {
    const R = TUNING.client.citadel.road;
    const C = TUNING.client.coil.road;
    this.group.name = 'roads';
    this.mats = [R.color, C.colorA, C.colorB].map(
      (color) =>
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: R.opacity,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
    );
  }

  /** The roads of this layout (none in normal mode). */
  setLayout(m: MapLayout): void {
    if (m.network === this.shown) return;
    this.shown = m.network;
    for (const mesh of this.meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.meshes.length = 0;
    const net = m.network;
    if (!net) return;
    const R = TUNING.client.citadel.road;
    // Stage 3l: The Coil's lanes are thinner (the look only; enemies walk the centre line).
    this.width = m.id === 'coil' ? TUNING.client.coil.road.width : R.width;
    // The plain roads and connectors in one mesh; each shade in its own (The Coil only).
    const parts: [Float32Array, THREE.MeshBasicMaterial][] = [];
    const shades = [ROAD_DARK, ROAD_LIGHT];
    const plain = roadQuadsExcept(net, this.width, shades);
    if (plain.length > 0) parts.push([plain, this.mats[0]!]);
    shades.forEach((c, i) => {
      const q = roadQuads(net, this.width, c);
      if (q.length > 0) parts.push([q, this.mats[i + 1]!]);
    });
    for (const [flatQ, mat] of parts) {
      // Stage 6b1: on the Plateau the quads are cut small and follow the drawn ground.
      const q = m.id === 'plateau' ? liftTriangles(flatQ) : flatQ;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(q, 3));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = R.y;
      mesh.renderOrder = 1;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }
    this.builds++;
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.geometry.dispose();
    for (const mat of this.mats) mat.dispose();
  }
}

/** The quads of every road not in `skip`'s classes. */
function roadQuadsExcept(net: PathNetwork, width: number, skip: readonly number[]): Float32Array {
  const parts: Float32Array[] = [];
  const classes = new Set<number>();
  for (let r = 0; r < net.cls.length; r++) if (!skip.includes(net.cls[r]!)) classes.add(net.cls[r]!);
  for (const c of classes) parts.push(roadQuads(net, width, c));
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** The longest triangle edge `liftTriangles` leaves (m). */
const CUT = 1;

/**
 * Stage 6b1: a triangle list cut into small triangles, each vertex lifted to the drawn ground
 * under it (`groundY`), so a road climbs a ramp instead of cutting through it.
 */
export function liftTriangles(q: Float32Array): Float32Array {
  const out: number[] = [];
  const cut = (a: number[], b: number[], c: number[]): void => {
    const ab = Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!);
    const bc = Math.hypot(c[0]! - b[0]!, c[2]! - b[2]!);
    const ca = Math.hypot(a[0]! - c[0]!, a[2]! - c[2]!);
    const longest = Math.max(ab, bc, ca);
    if (longest <= CUT) {
      for (const v of [a, b, c]) out.push(v[0]!, v[1]! + groundY(v[0]!, v[2]!), v[2]!);
      return;
    }
    // Split the longest edge at its middle.
    const mid = (p: number[], r: number[]): number[] => [
      (p[0]! + r[0]!) / 2,
      (p[1]! + r[1]!) / 2,
      (p[2]! + r[2]!) / 2,
    ];
    if (longest === ab) {
      const m = mid(a, b);
      cut(a, m, c);
      cut(m, b, c);
    } else if (longest === bc) {
      const m = mid(b, c);
      cut(a, b, m);
      cut(a, m, c);
    } else {
      const m = mid(c, a);
      cut(a, b, m);
      cut(m, b, c);
    }
  };
  for (let i = 0; i + 8 < q.length; i += 9) {
    cut([q[i]!, q[i + 1]!, q[i + 2]!], [q[i + 3]!, q[i + 4]!, q[i + 5]!], [q[i + 6]!, q[i + 7]!, q[i + 8]!]);
  }
  return new Float32Array(out);
}
