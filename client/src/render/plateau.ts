import * as THREE from 'three';
import type { MapLayout } from '@crossfire/shared/rules/maps';
import { plateauRamps, type Ramp } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';
import { seededRng } from './env';
import { groundY } from './ground';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
/** Ribbon pieces are cut this long (m); a ridge sits at the end of each period. */
const STEP = 0.1;

/**
 * Stage 6b1 (NOTES.md "Plateau look decisions", 2026-12-09): the Plateau drawn 2 m high. A sand
 * top, a laterite cliff face (flat facets, banded, open where each ramp climbs in), a pale lip, a
 * dark band at the cliff's foot, and three ramps: earth with cross ridges, low side walls (none in
 * the first 1.5 m) and two pale posts at the foot. Everything is built in code from `groundY`, so
 * it matches what the units stand on. Empty on the other maps.
 */
export class PlateauView {
  readonly group = new THREE.Group();
  private shown = false;
  private casters: THREE.Object3D[] = [];
  private readonly disposables: { dispose(): void }[] = [];

  constructor() {
    this.group.name = 'plateau';
  }

  /** The solids that follow the tier's shadow switch. */
  shadowCasters(): THREE.Object3D[] {
    return this.casters;
  }

  setLayout(m: MapLayout): void {
    const on = m.id === 'plateau';
    if (on === this.shown) return;
    this.shown = on;
    this.clear();
    if (!on) return;
    const P = TUNING.client.plateau;
    const T = TUNING.maps.plateau;
    const H = P.height;
    const angles = T.rampAnglesDeg.map((a) => a * RAD).sort((a, b) => a - b);
    const ramps = plateauRamps();

    const lit = (vertexColors = false) =>
      this.keep(new THREE.MeshLambertMaterial({ vertexColors, flatShading: true, side: THREE.DoubleSide }));
    const add = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, cast: boolean): THREE.Mesh => {
      const mesh = new THREE.Mesh(this.keep(geo), mat);
      mesh.name = name;
      mesh.receiveShadow = true;
      if (cast) this.casters.push(mesh);
      this.group.add(mesh);
      return mesh;
    };

    // Arcs of the rim between the ramps, each stopping `gap` m short of a ramp's centre.
    const arcs = (gap: number): [number, number][] => {
      const out: [number, number][] = [];
      for (let i = 0; i < angles.length; i++) {
        const a = angles[i]!;
        const b = i + 1 < angles.length ? angles[i + 1]! : angles[0]! + TAU;
        const w = Math.asin(Math.min(1, gap / T.radius));
        out.push([a + w, b - w]);
      }
      return out;
    };

    // The top, with a few darker patches and dry tufts.
    const topMat = this.keep(new THREE.MeshLambertMaterial({ color: P.topColor, side: THREE.DoubleSide }));
    add(
      'plateau-top',
      new THREE.CircleGeometry(T.radius, 64).rotateX(-Math.PI / 2).translate(0, H, 0),
      topMat,
      false,
    );
    this.scatter(P.mottles, P.tufts);

    // The face: one open cylinder per arc between ramps, banded by vertex colour.
    const faceMat = lit(true);
    const faceGeos: THREE.BufferGeometry[] = [];
    for (const [from, to] of arcs(T.rampWidth / 2 + 0.3)) {
      const len = to - from;
      const g = new THREE.CylinderGeometry(
        T.radius,
        T.radius,
        H,
        Math.max(2, Math.ceil((len * T.radius) / 1.5)),
        P.faceRows.length - 1,
        true,
        Math.PI / 2 - to,
        len,
      );
      g.translate(0, H / 2, 0);
      this.paintRows(g, H);
      faceGeos.push(g);
    }
    add('plateau-face', merge(faceGeos), faceMat, true);

    // The lip: a pale band just inside the edge, stopping short of each ramp.
    const lipGeos = arcs(T.rampWidth / 2 + P.lipGap).map(([from, to]) =>
      new THREE.RingGeometry(
        T.radius - P.lipWidth,
        T.radius,
        Math.max(2, Math.ceil(((to - from) * T.radius) / 0.5)),
        1,
        from,
        to - from,
      )
        .rotateX(Math.PI / 2)
        .translate(0, H + 0.012, 0),
    );
    add(
      'plateau-lip',
      merge(lipGeos),
      this.keep(new THREE.MeshBasicMaterial({ color: P.lipColor, side: THREE.DoubleSide })),
      false,
    );

    // The dark band on the low ground at the cliff's foot (it reads on Low, where nothing shades).
    const footGeos = arcs(T.rampWidth / 2 + 0.3).map(([from, to]) => {
      const g = new THREE.RingGeometry(
        T.radius,
        T.radius + P.footWidth,
        Math.max(2, Math.ceil(((to - from) * T.radius) / 1.5)),
        1,
        from,
        to - from,
      ).rotateX(Math.PI / 2);
      g.translate(0, 0.02, 0);
      fadeOut(g, T.radius, T.radius + P.footWidth, P.footOpacity);
      return g;
    });
    const foot = add(
      'plateau-foot',
      merge(footGeos),
      this.keep(
        new THREE.MeshBasicMaterial({
          color: P.footColor,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
      false,
    );
    foot.renderOrder = 1;

    // The ramps.
    const rampsGroup = new THREE.Group();
    rampsGroup.name = 'plateau-ramps';
    for (const r of ramps) rampsGroup.add(this.ramp(r));
    this.group.add(rampsGroup);
  }

  /** Colours a cylinder's vertex rows from `faceRows` (bottom to top). */
  private paintRows(g: THREE.BufferGeometry, h: number): void {
    const rows = TUNING.client.plateau.faceRows;
    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const f = pos.getY(i) / h;
      let row = rows[0]!;
      for (const r of rows) if (f >= r[0] - 1e-6) row = r;
      c.setHex(row[1]);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }

  /** A few darker patches and dry tufts on the top, off the hold platform. */
  private scatter(mottles: number, tufts: number): void {
    const P = TUNING.client.plateau;
    const T = TUNING.maps.plateau;
    const H = P.height;
    const rng = seededRng(P.seed);
    const spot = (): [number, number] => {
      const a = rng() * TAU;
      const d = TUNING.ring.holdRadius + 1 + Math.sqrt(rng()) * (T.radius - TUNING.ring.holdRadius - 2.5);
      return [Math.cos(a) * d, Math.sin(a) * d];
    };
    const patch = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
    const patchMat = this.keep(
      new THREE.MeshBasicMaterial({
        color: P.mottleColor,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
    const patches = new THREE.InstancedMesh(this.keep(patch), patchMat, mottles);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < mottles; i++) {
      const [x, z] = spot();
      const s = 0.8 + rng() * 1.4;
      patches.setMatrixAt(i, m4.makeScale(s, 1, s).setPosition(x, H + 0.006, z));
    }
    patches.name = 'plateau-mottle';
    patches.renderOrder = 1;
    this.group.add(patches);
    const tuft = new THREE.ConeGeometry(0.12, 0.35, 5).translate(0, 0.175, 0);
    const tuftMesh = new THREE.InstancedMesh(
      this.keep(tuft),
      this.keep(new THREE.MeshLambertMaterial({ color: P.tuftColor })),
      tufts,
    );
    for (let i = 0; i < tufts; i++) {
      const [x, z] = spot();
      tuftMesh.setMatrixAt(i, m4.makeScale(1, 0.7 + rng() * 0.8, 1).setPosition(x, H, z));
    }
    tuftMesh.name = 'plateau-tufts';
    this.group.add(tuftMesh);
  }

  /** One ramp: the surface (earth with ridges), its low walls, and the posts at its foot. */
  private ramp(r: Ramp): THREE.Group {
    const P = TUNING.client.plateau;
    const T = TUNING.maps.plateau;
    const half = T.rampWidth / 2;
    const g = new THREE.Group();
    g.name = 'ramp';
    const edge = Math.hypot(r.climb.x, r.climb.z) - T.radius;
    const along = r.along;
    const climb = r.climb;
    // The walked path as (leg, from, to): the whole along leg, then the climb to the disc's edge.
    const legs: [typeof along, number, number][] = [
      [along, 0, along.len],
      [climb, 0, edge + 0.05],
    ];

    const surf: number[] = [];
    const surfCol: number[] = [];
    const wall: number[] = [];
    const earth = new THREE.Color(P.rampColor);
    const ridge = new THREE.Color(P.rampRidgeColor);
    let walked = 0;
    for (const [leg, from, to] of legs) {
      const nx = -leg.dz;
      const nz = leg.dx;
      const at = (u: number, side: number): [number, number, number] => {
        const x = leg.x + leg.dx * u + nx * half * side;
        const z = leg.z + leg.dz * u + nz * half * side;
        return [x, groundY(leg.x + leg.dx * u, leg.z + leg.dz * u) + 0.012, z];
      };
      for (let u = from; u < to - 1e-9; u += STEP) {
        const u2 = Math.min(to, u + STEP);
        const isRidge = (walked + u - from) % P.ridgeEvery > P.ridgeEvery - P.ridgeWidth;
        const c = isRidge ? ridge : earth;
        const a = at(u, -1);
        const b = at(u, 1);
        const c2 = at(u2, 1);
        const d = at(u2, -1);
        surf.push(...a, ...b, ...c2, ...a, ...c2, ...d);
        for (let k = 0; k < 6; k++) surfCol.push(c.r, c.g, c.b);
      }
      // Low side walls: from the ground up to the ramp's height, starting past the open foot.
      const wallStart = leg === along ? Math.max(from, P.wallFrom) : from;
      for (let u = wallStart; u < to - 1e-9; u += 0.4) {
        const u2 = Math.min(to, u + 0.4);
        for (const side of [-1, 1]) {
          const a = at(u, side);
          const b = at(u2, side);
          wall.push(
            a[0],
            0,
            a[2],
            b[0],
            0,
            b[2],
            b[0],
            b[1],
            b[2],
            a[0],
            0,
            a[2],
            b[0],
            b[1],
            b[2],
            a[0],
            a[1],
            a[2],
          );
        }
      }
      walked += to - from;
    }

    const turnH = groundY(r.turn.x, r.turn.z);
    const cap = new THREE.CircleGeometry(half, 24)
      .rotateX(-Math.PI / 2)
      .translate(r.turn.x, turnH + 0.012, r.turn.z);
    const capWall = new THREE.CylinderGeometry(half, half, turnH, 24, 1, true).translate(
      r.turn.x,
      turnH / 2,
      r.turn.z,
    );

    const surfGeo = this.keep(new THREE.BufferGeometry());
    surfGeo.setAttribute('position', new THREE.Float32BufferAttribute(surf, 3));
    surfGeo.setAttribute('color', new THREE.Float32BufferAttribute(surfCol, 3));
    const surfMesh = new THREE.Mesh(
      surfGeo,
      this.keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })),
    );
    surfMesh.name = 'ramp-surface';
    surfMesh.receiveShadow = true;
    const capMesh = new THREE.Mesh(
      this.keep(cap),
      this.keep(new THREE.MeshLambertMaterial({ color: P.rampColor, side: THREE.DoubleSide })),
    );
    capMesh.receiveShadow = true;
    surfMesh.add(capMesh);

    const wallGeo = this.keep(new THREE.BufferGeometry());
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3));
    wallGeo.computeVertexNormals();
    const walls = new THREE.Mesh(
      wallGeo,
      this.keep(
        new THREE.MeshLambertMaterial({ color: P.wallColor, flatShading: true, side: THREE.DoubleSide }),
      ),
    );
    walls.name = 'ramp-walls';
    walls.receiveShadow = true;
    walls.castShadow = true;
    const capWallMesh = new THREE.Mesh(this.keep(capWall), walls.material);
    capWallMesh.receiveShadow = true;
    walls.add(capWallMesh);
    this.casters.push(walls);

    // Two pale posts at the foot, one at each side.
    const posts = new THREE.Group();
    posts.name = 'ramp-posts';
    const postGeo = this.keep(new THREE.BoxGeometry(P.postSize, P.postHeight, P.postSize));
    const postMat = this.keep(new THREE.MeshLambertMaterial({ color: P.postColor }));
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(postGeo, postMat);
      const off = half + P.postSize / 2 + 0.05;
      p.position.set(along.x - along.dz * off * side, P.postHeight / 2, along.z + along.dx * off * side);
      p.castShadow = true;
      this.casters.push(p);
      posts.add(p);
    }
    g.add(surfMesh, walls, posts);
    return g;
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private clear(): void {
    for (const c of [...this.group.children]) this.group.remove(c);
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.casters = [];
  }

  dispose(): void {
    this.clear();
  }
}

/** Joins indexed or plain geometries with the same attributes into one non-indexed geometry. */
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const names = Object.keys(flat[0]!.attributes);
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const size = flat[0]!.getAttribute(name).itemSize;
    const total = flat.reduce((n, g) => n + g.getAttribute(name).count, 0);
    const arr = new Float32Array(total * size);
    let o = 0;
    for (const g of flat) {
      arr.set(g.getAttribute(name).array as ArrayLike<number>, o);
      o += g.getAttribute(name).count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  for (const g of list) g.dispose();
  return out;
}

/** Vertex alpha (RGBA colours) from `a0` at radius `r0` to 0 at `r1`. */
function fadeOut(g: THREE.BufferGeometry, r0: number, r1: number, a0: number): void {
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const k = Math.min(1, Math.max(0, (Math.hypot(pos.getX(i), pos.getZ(i)) - r0) / (r1 - r0)));
    col.set([1, 1, 1, a0 * (1 - k)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
}
