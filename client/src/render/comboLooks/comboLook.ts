import { COMBOS, type ComboId } from '@crossfire/shared/heroes';
import { groundY } from '../ground';
import { burstRadius } from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';
import * as THREE from 'three';
import { comboAge, comboOpacity, linePlacement, type Placement } from '../fx';
import { Q } from '../palette';
import { TerrainEdge } from '../terrainEdge';
import type { LookTextures } from '../qLooks/types';
import { isSignature } from './rules';

const C = TUNING.combos;
const K = TUNING.client.comboLooks;
const R = C.zone.radius;
const W = C.line.width;
const LEN = C.line.length;
const BUBBLES = 8;
const ROCKS = 8;
const CLOUDS = 8;
const CHEVRONS = 4;

/** Flat on the ground, 2 × 2, so a scale is a radius. */
const discGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
/** A solid ground fill (the textured discs fade out towards their rim). */
const fillGeo = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
const ringGeo = new THREE.RingGeometry(0.97, 1, 72).rotateX(-Math.PI / 2);
const haloGeo = new THREE.RingGeometry(1, 1.09, 72).rotateX(-Math.PI / 2);
const bubbleGeo = new THREE.RingGeometry(0.7, 1, 20).rotateX(-Math.PI / 2);
const laneGeo = new THREE.PlaneGeometry(W, LEN).rotateX(-Math.PI / 2);
const funnelGeo = new THREE.CylinderGeometry(R * 0.6, 0.4, K.funnelHeight, 28, 1, true);
const towerGeo = new THREE.CylinderGeometry(R * 0.7, 0.5, K.towerHeight, 28, 1, true);
const columnGeo = new THREE.CylinderGeometry(0.8, 1.3, K.columnHeight, 20, 1, true);
const rockGeo = new THREE.DodecahedronGeometry(1, 0);

/** The lane's outline: the real 13 × 3.2 m. */
function outlineGeo(width: number, length: number, band: number): THREE.BufferGeometry {
  const rect = (w: number, l: number, p: THREE.Path) => {
    p.moveTo(-w / 2, -l / 2);
    p.lineTo(w / 2, -l / 2);
    p.lineTo(w / 2, l / 2);
    p.lineTo(-w / 2, l / 2);
    p.lineTo(-w / 2, -l / 2);
  };
  const shape = new THREE.Shape();
  rect(width, length, shape);
  const hole = new THREE.Path();
  rect(width - 2 * band, length - 2 * band, hole);
  shape.holes.push(hole);
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}
const laneEdgeGeo = outlineGeo(W, LEN, 0.16);

/** A golden-angle spot inside the zone. */
function spot(i: number, n: number, radius: number): [number, number] {
  const r = radius * Math.sqrt((i + 0.5) / n);
  const a = i * 2.39996;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

/** Each combo's edge colour. */
const EDGE: Record<ComboId, number> = {
  steam: Q.white,
  magma: Q.brightFire,
  firestorm: Q.brightFire,
  mud: 0xb98a55,
  squall: Q.air,
  dustDevil: Q.earth,
  conflagration: 0xffd9a0,
  landslide: 0xffd27a,
  deluge: Q.ice,
  hurricaneCombo: Q.white,
};

/** Which parts each combo shows. */
const PARTS: Record<ComboId, readonly string[]> = {
  steam: ['band', 'cloud'],
  magma: ['scorch', 'pool', 'cracks', 'bubbles'],
  firestorm: ['pool', 'spiral', 'funnel'],
  mud: ['mud', 'bubbles'],
  squall: ['lane', 'chevrons'],
  dustDevil: ['spiral', 'funnel'],
  conflagration: ['scorch', 'pool', 'cracks', 'column'],
  landslide: ['cracks', 'pulse', 'rocks'],
  deluge: ['pool', 'ripple'],
  hurricaneCombo: ['spiral', 'funnel', 'tower'],
};

type Mat = THREE.MeshBasicMaterial;
type Mesh = THREE.Mesh<THREE.BufferGeometry, Mat>;

function basic(map: THREE.Texture | undefined, color: number, dark = false): Mat {
  return new THREE.MeshBasicMaterial({
    map: map ?? null,
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

/**
 * One fused combo's picture (stage V1c): every part of every combo is built once; `show` picks the
 * combo's parts. The edge sits on the real hit area: the disc, the lane or the growing ring.
 */
export class ComboLook {
  readonly group = new THREE.Group();
  kind: ComboId = 'steam';
  /** Drawn centre, direction and time left this frame. */
  x = 0;
  z = 0;
  dirX = 0;
  dirZ = 1;
  remaining = 0;

  private readonly edge: Mesh;
  /** Stage 6b2: the edge over both levels where the combo crosses a cliff or a ramp's side. */
  private readonly terrain = new TerrainEdge();
  private readonly ticks: Mesh;
  private readonly halo: Mesh;
  private readonly scorch: Mesh;
  private readonly mud: Mesh;
  private readonly pool: Mesh;
  private readonly cracks: Mesh;
  private readonly spiral: Mesh;
  private readonly ripple: Mesh;
  private readonly band: Mesh;
  private readonly pulse: Mesh;
  private readonly lane: Mesh;
  private readonly funnel: Mesh;
  private readonly tower: Mesh;
  private readonly column: Mesh;
  private readonly chevrons = new THREE.Group();
  private readonly bubbles = new THREE.Group();
  private readonly rocks = new THREE.Group();
  private readonly cloud = new THREE.Group();
  private readonly chevronMat: Mat;
  private readonly bubbleMat: Mat;
  private readonly cloudMat: THREE.SpriteMaterial;
  private readonly parted: THREE.Object3D[];
  private readonly place = { x: 0, z: 0, rotY: 0 } satisfies Placement;

  /** `tex` null: untextured (unit tests have no canvas). `layer`: a tiny height step per pooled look. */
  constructor(tex: LookTextures | null, layer = 0) {
    const mesh = (name: string, geo: THREE.BufferGeometry, mat: Mat, y: number): Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.position.y = y;
      this.group.add(m);
      return m;
    };
    const flat = (name: string, map: THREE.Texture | undefined, color: number, y: number, dark = false) => {
      const m = mesh(name, discGeo, basic(map, color, dark), y);
      m.scale.set(R, 1, R);
      return m;
    };
    // Above the Q zones (0.03..0.075), a tiny step per pooled combo against flicker.
    const base = 0.08 + (layer % 16) * 0.002;
    this.scorch = flat('scorch', undefined, 0x140804, base, true);
    this.mud = flat('mud', undefined, 0x4a2e14, base + 0.001, true);
    this.scorch.geometry = this.mud.geometry = fillGeo;
    this.pool = flat('pool', tex?.glow, Q.fire, base + 0.004);
    this.cracks = flat('cracks', tex?.cracks, Q.fire, base + 0.008);
    this.spiral = flat('spiral', tex?.spiral, Q.air, base + 0.012);
    this.ripple = flat('ripple', tex?.ripple, Q.water, base + 0.012);
    this.band = flat('band', tex?.ring, 0xd8eaf6, base + 0.014);
    this.pulse = flat('pulse', tex?.cracks, Q.earth, base + 0.016);
    this.ticks = flat('ticks', tex?.ticks, Q.white, base + 0.02);
    this.edge = mesh('edge', ringGeo, basic(undefined, Q.white), base + 0.024);
    this.group.add(this.terrain.mesh);
    this.halo = mesh('halo', haloGeo, basic(undefined, Q.white), base + 0.022);
    this.halo.scale.set(R, 1, R);
    this.lane = mesh('lane', laneGeo, basic(undefined, Q.water), base + 0.006);

    this.chevronMat = basic(tex?.chevron, Q.air);
    for (let i = 0; i < CHEVRONS; i++) {
      const m = new THREE.Mesh(discGeo, this.chevronMat);
      m.scale.setScalar(0.8);
      // The texture points right; turned to point along the lane.
      m.rotation.y = -Math.PI / 2;
      this.chevrons.add(m);
    }
    this.chevrons.name = 'chevrons';
    this.chevrons.position.y = base + 0.03;

    this.bubbleMat = basic(undefined, Q.brightFire);
    for (let i = 0; i < BUBBLES; i++) {
      const m = new THREE.Mesh(bubbleGeo, this.bubbleMat);
      const [bx, bz] = spot(i, BUBBLES, R - 0.8);
      m.position.set(bx, 0, bz);
      this.bubbles.add(m);
    }
    this.bubbles.name = 'bubbles';
    this.bubbles.position.y = base + 0.028;
    this.group.add(this.chevrons, this.bubbles);

    this.funnel = mesh('funnel', funnelGeo, basic(tex?.wind, Q.air), K.funnelHeight / 2);
    this.tower = mesh('tower', towerGeo, basic(tex?.wind, Q.white), K.towerHeight / 2);
    this.column = mesh('column', columnGeo, basic(tex?.wind, Q.fire), K.columnHeight / 2);

    const rockMat = new THREE.MeshStandardMaterial({ color: Q.rock, roughness: 1, flatShading: true });
    for (let i = 0; i < ROCKS; i++) {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      const [rx, rz] = spot(i, ROCKS, R - 0.9);
      const s = 0.28 + ((i * 3) % 4) * 0.08;
      rock.scale.set(s, s * 0.8, s);
      rock.position.set(rx, 0, rz);
      this.rocks.add(rock);
    }
    this.rocks.name = 'rocks';

    this.cloudMat = new THREE.SpriteMaterial({
      map: tex?.cloud ?? null,
      color: 0xdde8f0,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    for (let i = 0; i < CLOUDS; i++) this.cloud.add(new THREE.Sprite(this.cloudMat));
    this.cloud.name = 'cloud';
    this.group.add(this.rocks, this.cloud);

    this.parted = [
      this.scorch,
      this.mud,
      this.pool,
      this.cracks,
      this.spiral,
      this.ripple,
      this.band,
      this.pulse,
      this.lane,
      this.chevrons,
      this.bubbles,
      this.funnel,
      this.tower,
      this.column,
      this.rocks,
      this.cloud,
    ];
    this.group.visible = false;
  }

  /** The edge ring's radius as drawn (m); a lane's outline keeps its own size. */
  get edgeRadius(): number {
    return this.edge.scale.x;
  }

  get edgeOpacity(): number {
    return this.edge.material.opacity;
  }

  /** The visible parts beyond the edge, tick ring and halo. */
  parts(): string[] {
    return this.parted.filter((p) => p.visible).map((p) => p.name);
  }

  show(kind: ComboId): void {
    this.kind = kind;
    const shape = COMBOS[kind].shape;
    const want = PARTS[kind];
    for (const p of this.parted) p.visible = want.includes(p.name);
    this.ticks.visible = shape === 'zone';
    this.halo.visible = isSignature(kind);
    this.edge.geometry = shape === 'line' ? laneEdgeGeo : ringGeo;
    this.edge.position.set(0, this.edge.position.y, 0);
    this.edge.rotation.y = 0;
    this.edge.scale.set(shape === 'zone' ? R : 1, 1, shape === 'zone' ? R : 1);
    this.edge.material.color.setHex(EDGE[kind]);
    this.ticks.material.color.setHex(EDGE[kind]);
    this.halo.material.color.setHex(EDGE[kind]);
    const fire = kind === 'conflagration' ? Q.red : Q.fire;
    this.pool.material.color.setHex(kind === 'deluge' ? Q.water : fire);
    this.cracks.material.color.setHex(kind === 'landslide' ? Q.earth : kind === 'magma' ? 0xff5a1a : Q.red);
    this.spiral.material.color.setHex(kind === 'firestorm' ? Q.fire : kind === 'dustDevil' ? Q.dust : Q.air);
    this.funnel.material.color.setHex(kind === 'firestorm' ? Q.fire : kind === 'dustDevil' ? Q.dust : Q.air);
    this.bubbleMat.color.setHex(kind === 'mud' ? 0x8a6a4a : Q.brightFire);
    for (const m of [this.funnel, this.tower, this.column, this.spiral]) m.rotation.y = 0;
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  /** One frame at the combo's interpolated centre. `clock` drives the motion (s). */
  update(
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    remaining: number,
    dt: number,
    clock: number,
  ): void {
    this.x = x;
    this.z = z;
    this.dirX = dirX;
    this.dirZ = dirZ;
    this.remaining = remaining;
    const gy = groundY(x, z);
    this.group.position.set(x, gy, z);
    const shape = COMBOS[this.kind].shape;
    const on = comboOpacity(shape, remaining);
    const flicker = 0.85 + 0.15 * Math.sin(clock * 7);
    const signature = isSignature(this.kind);
    this.edge.material.opacity = 0.95 * on;
    this.ticks.material.opacity = 0.45 * on;
    this.ticks.rotation.y = clock * 0.25;
    this.halo.material.opacity = signature ? 0.22 * on * flicker : 0;

    switch (this.kind) {
      case 'steam': {
        const age = comboAge('burst', remaining);
        const r = Math.max(0.01, burstRadius(age));
        this.edge.scale.set(r, 1, r);
        this.band.scale.set(r, 1, r);
        this.band.material.opacity = 0.35 * on;
        this.cloudMat.opacity = 0.5 * on;
        for (let i = 0; i < CLOUDS; i++) {
          const s = this.cloud.children[i]!;
          const [sx, sz] = spot(i, CLOUDS, r * 0.8);
          s.position.set(sx, 0.6 + age * 2 + (i % 3) * 0.3, sz);
          s.scale.setScalar(1.6 + age * 2);
        }
        break;
      }
      case 'magma':
        this.scorch.material.opacity = 0.6 * on;
        this.pool.material.opacity = 0.5 * on * flicker;
        this.cracks.material.opacity = 0.85 * on * flicker;
        this.cracks.rotation.y = clock * -0.05;
        this.updateBubbles(clock, on, 0.5);
        break;
      case 'firestorm':
        this.pool.material.opacity = 0.4 * on * flicker;
        this.spiral.material.opacity = 0.7 * on;
        this.spiral.rotation.y += dt * 2.5;
        this.funnel.material.opacity = 0.55 * on;
        this.funnel.rotation.y += dt * K.spin;
        break;
      case 'mud':
        this.mud.material.opacity = 0.75 * on;
        this.updateBubbles(clock, on * 0.7, 0.35);
        break;
      case 'squall':
        this.updateLane(x, z, dirX, dirZ, on, clock);
        break;
      case 'dustDevil':
        this.spiral.material.opacity = 0.65 * on;
        this.spiral.rotation.y += dt * 3;
        this.funnel.material.opacity = 0.5 * on;
        this.funnel.rotation.y += dt * K.spin;
        break;
      case 'conflagration':
        this.scorch.material.opacity = 0.45 * on;
        this.pool.material.opacity = 0.35 * on * flicker;
        this.cracks.material.opacity = 0.75 * on * flicker;
        this.column.material.opacity = 0.3 * on * flicker;
        this.column.rotation.y += dt * 1.5;
        break;
      case 'landslide': {
        this.cracks.material.opacity = 0.85 * on;
        const k = ((C.zone.lifeSec - remaining) / K.pulseSec) % 1;
        const r = Math.max(0.01, R * (0.15 + 0.85 * k));
        this.pulse.scale.set(r, 1, r);
        this.pulse.material.opacity = 0.7 * on * (1 - k);
        for (let i = 0; i < ROCKS; i++)
          this.rocks.children[i]!.position.y = 0.15 + Math.abs(Math.sin(clock * 4 + i * 1.7)) * 0.9 * on;
        break;
      }
      case 'deluge':
        this.pool.material.opacity = 0.55 * on;
        this.ripple.material.opacity = 0.7 * on;
        this.ripple.scale.set(R * (0.8 + 0.2 * (clock % 1)), 1, R * (0.8 + 0.2 * (clock % 1)));
        break;
      case 'hurricaneCombo':
        this.spiral.material.opacity = 0.6 * on;
        this.spiral.rotation.y += dt * 4;
        this.funnel.material.opacity = 0.35 * on;
        this.funnel.rotation.y += dt * K.spin;
        this.tower.material.opacity = 0.45 * on;
        this.tower.rotation.y += dt * K.spin * 1.5;
        break;
    }
    this.terrain.copy(this.edge.material);
    const r = this.edge.scale.x;
    const drawn =
      shape === 'line'
        ? this.terrain.lane(this.place.x, this.place.z, dirX, dirZ, W / 2, LEN / 2, 0.16, x, gy, z)
        : this.terrain.circle(x, z, r, 0.03 * r, x, gy, z);
    this.edge.visible = !drawn;
  }

  private updateBubbles(clock: number, on: number, size: number): void {
    this.bubbleMat.opacity = 0.7 * on;
    for (let i = 0; i < BUBBLES; i++) {
      const k = (clock * 0.7 + i * 0.37) % 1;
      this.bubbles.children[i]!.scale.setScalar(Math.max(0.01, size * k));
    }
  }

  private updateLane(x: number, z: number, dirX: number, dirZ: number, on: number, clock: number): void {
    linePlacement(x, z, dirX, dirZ, this.place);
    const dx = this.place.x - x;
    const dz = this.place.z - z;
    for (const m of [this.edge, this.lane, this.chevrons]) {
      m.position.x = dx;
      m.position.z = dz;
      m.rotation.y = this.place.rotY;
    }
    this.lane.material.opacity = 0.45 * on;
    this.chevronMat.opacity = 0.9 * on;
    // Chevrons run along the push, evenly spaced.
    for (let i = 0; i < CHEVRONS; i++) {
      const k = (clock * (6 / LEN) + i / CHEVRONS) % 1;
      this.chevrons.children[i]!.position.z = (k - 0.5) * (LEN - 1.6);
    }
  }
}
