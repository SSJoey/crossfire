import * as THREE from 'three';
import { groundY } from './ground';
import { TerrainEdge } from './terrainEdge';
import { TUNING } from '@crossfire/shared/tuning';
import { Q } from './palette';
import type { LookTextures } from './qLooks/types';
import type { Emitter } from './zoneFx';

/**
 * Stage M2: the Mortar Mage's lob (synced `ults` entries with `kind: 'lob'`). A red ground mark at
 * the blast radius whose fill closes over the lob's delay, and a shell that flies from the caster to
 * the mark. Pooled by the game; fixed in place, only the time left changes. The landing (puff, sound,
 * shake) is the game's, when the mark leaves the synced list while the run runs.
 */

const L = TUNING.client.lob;
const M = TUNING.enemies.mortarMage.lob;

/** How far the mark has filled, 0 (just placed) to 1 (landing), from its time left. */
export function lobFill(remaining: number): number {
  if (!(remaining > 0)) return 1;
  return Math.max(0, Math.min(1, 1 - remaining / M.delaySec));
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/**
 * The shell at `f` (0 to 1) of its flight, written into `out`: a parabola from the caster's staff to
 * the mark. With no caster (`fromX` null) it falls straight from `dropHeight`.
 */
export function lobArcPoint(
  fromX: number | null,
  fromZ: number | null,
  toX: number,
  toZ: number,
  f: number,
  out: Point3,
): Point3 {
  const t = Math.max(0, Math.min(1, Number.isFinite(f) ? f : 1));
  if (fromX === null || fromZ === null) {
    out.x = toX;
    out.z = toZ;
    out.y = L.dropHeight * (1 - t);
    return out;
  }
  out.x = fromX + (toX - fromX) * t;
  out.z = fromZ + (toZ - fromZ) * t;
  out.y = L.shellStartHeight * (1 - t) + 4 * L.arcHeight * t * (1 - t);
  return out;
}

/** The Mortar Mage nearest to a new mark, if one stands close enough to have cast it. */
export function nearestCaster<T extends { x: number; z: number }>(
  list: readonly T[],
  x: number,
  z: number,
): T | null {
  let best: T | null = null;
  let d = L.casterMax * L.casterMax;
  for (const c of list) {
    const at = (c.x - x) ** 2 + (c.z - z) ** 2;
    if (at <= d) {
      d = at;
      best = c;
    }
  }
  return best;
}

/** Camera shake for a hero at (hx, hz) when a lob lands at (x, z): 0 outside the blast. */
export function lobShake(hx: number, hz: number, x: number, z: number): number {
  const d = Math.hypot(hx - x, hz - z);
  if (!(d < M.radius)) return 0;
  return L.shake * (1 - 0.6 * (d / M.radius));
}

/**
 * The caster's red glow, 0 to 1: full while it casts, then fading over the slow window (so a
 * cancelled cast gets the window too, as on the server). `sinceCast`: seconds since it last cast.
 */
export function tellGlow(state: string, sinceCast: number): number {
  if (state === 'casting') return 1;
  if (!(sinceCast < M.slowAfterSec)) return 0;
  return Math.max(0, 1 - sinceCast / M.slowAfterSec);
}

const ringGeo = new THREE.RingGeometry(0.94, 1, 64);
const discGeo = new THREE.CircleGeometry(1, 48);

function basic(color: number, opacity: number, additive: boolean): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

function flat(name: string, geo: THREE.BufferGeometry, mat: THREE.MeshBasicMaterial, y: number): Flat {
  const m: Flat = new THREE.Mesh(geo, mat);
  m.name = name;
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

/** One lob in the air: its mark on the ground and its shell. */
export class LobMesh {
  readonly group = new THREE.Group();
  private readonly ring: Flat;
  /** Stage 6b2: the mark's edge over both levels where it crosses a cliff or a ramp's side. */
  private readonly terrain = new TerrainEdge();
  private readonly fill: Flat;
  private readonly shell: THREE.Sprite;
  private fromX: number | null = null;
  private fromZ: number | null = null;
  private readonly at: Point3 = { x: 0, y: 0, z: 0 };

  /** `tex` null: untextured (unit tests have no canvas). */
  constructor(tex: LookTextures | null) {
    this.ring = flat('ring', ringGeo, basic(L.color, L.ringOpacity, false), 0.09);
    this.ring.scale.setScalar(M.radius);
    this.fill = flat('fill', discGeo, basic(L.color, L.fillOpacity, true), 0.08);
    this.shell = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex?.glow ?? null,
        color: L.shellColor,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.shell.name = 'shell';
    this.shell.scale.setScalar(L.shellSize);
    this.group.add(this.ring, this.terrain.mesh, this.fill, this.shell);
    this.group.visible = false;
  }

  /** The ground ring's radius (m): the blast. */
  get radius(): number {
    return this.ring.scale.x;
  }

  /** The fill's radius (m): the blast radius when it has closed. */
  get fillScale(): number {
    return this.fill.scale.x;
  }

  /** The shell's place in the world (for the game's debug view and tests). */
  get shellAt(): Readonly<Point3> {
    return this.at;
  }

  /** `fromX`, `fromZ`: where the caster stands, or null when none is found. */
  show(x: number, z: number, fromX: number | null, fromZ: number | null): void {
    this.fromX = fromX;
    this.fromZ = fromZ;
    this.group.position.set(x, groundY(x, z), z);
    this.ring.material.opacity = L.ringOpacity;
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  /** `left`: seconds left (extrapolated); `clock`: running time for the pulse. */
  update(left: number, clock: number, dt: number, p: Emitter | null, scale: number): void {
    const f = lobFill(left);
    this.fill.scale.setScalar(Math.max(0.01, f) * M.radius);
    this.ring.material.opacity = L.ringOpacity * (0.7 + 0.3 * Math.sin(clock * L.pulse));
    const g = this.group.position;
    this.terrain.copy(this.ring.material);
    this.ring.visible = !this.terrain.circle(g.x, g.z, M.radius, 0.06 * M.radius, g.x, g.y, g.z);
    lobArcPoint(this.fromX, this.fromZ, g.x, g.z, f, this.at);
    this.shell.position.set(this.at.x - g.x, this.at.y, this.at.z - g.z);
    this.shell.visible = f < 1;
    if (!p || !(dt > 0) || f >= 1) return;
    const n = Math.max(1, Math.round(L.trail * scale));
    for (let i = 0; i < n; i++)
      p.emit(
        this.at.x + (Math.random() - 0.5) * 0.3,
        this.at.y + (Math.random() - 0.5) * 0.3,
        this.at.z + (Math.random() - 0.5) * 0.3,
        0,
        0.4,
        0,
        0.35,
        i % 2 ? Q.fire : Q.brightFire,
        0.5,
        -0.5,
        1,
      );
  }
}
