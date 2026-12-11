import { TUNING } from '@crossfire/shared/tuning';
import { groundY } from './ground';
import * as THREE from 'three';

const S = TUNING.client.spikeLine;
const PER_LINE = S.stations * S.cones.length;

/** How far along the line station `i` stands (m). */
function stationDist(i: number): number {
  const len = TUNING.heroes.quarry.utility.length;
  const k = i / (S.stations - 1);
  return len * (S.firstFrac + (S.lastFrac - S.firstFrac) * k);
}

/** Station `i` of a line cast at (x, z) along `facing` (rad, atan2(x, z)). */
export function spikeStation(x: number, z: number, facing: number, i: number): { x: number; z: number } {
  const d = stationDist(i);
  return { x: x + Math.sin(facing) * d, z: z + Math.cos(facing) * d };
}

/** Station `i`'s height `t` s after the cast: 0 standing, −`depth` or lower under the ground. */
export function spikeY(t: number, i: number): number {
  const up = Math.max(0, Math.min(1, (t - i * S.stepSec) / S.riseSec));
  const sink = Math.max(0, Math.min(1, (t - S.sinkAt) / S.sinkSec));
  return -S.depth * (1 - up) ** 3 - sink * S.depth * 1.1;
}

interface Line {
  x: number;
  z: number;
  facing: number;
  t: number;
  /** Stations told to `onErupt`. */
  up: number;
  live: boolean;
}

/**
 * Stage V1a: Quarry's Spike line: stone spikes bursting up along it, one instanced mesh for every
 * line. When the pool is full the oldest line is taken.
 */
export class SpikeLines {
  readonly mesh: THREE.InstancedMesh;
  /** Lines cast since the page opened. */
  fired = 0;
  private readonly lines: Line[] = Array.from({ length: S.pool }, () => ({
    x: 0,
    z: 0,
    facing: 0,
    t: 0,
    up: 0,
    live: false,
  }));
  private next = 0;
  private readonly at = new THREE.Object3D();

  /** `onErupt`: a station breaking the ground (dust). */
  constructor(private readonly onErupt: (x: number, z: number) => void = () => {}) {
    const geo = new THREE.ConeGeometry(S.radius, S.height, 5);
    // The base on the origin, so an instance's height is its y.
    geo.translate(0, S.height / 2, 0);
    this.mesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshLambertMaterial({ color: S.color, flatShading: true }),
      S.pool * PER_LINE,
    );
    // The instances move far from the geometry's own bounds.
    this.mesh.frustumCulled = false;
    this.clear();
  }

  get live(): number {
    let n = 0;
    for (const l of this.lines) if (l.live) n++;
    return n;
  }

  fire(x: number, z: number, facing: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.lines.length;
    this.fired++;
    const l = this.lines[i]!;
    l.x = x;
    l.z = z;
    l.facing = facing;
    l.t = 0;
    l.up = 0;
    l.live = true;
    this.mesh.visible = true;
    this.place(i, l);
  }

  update(dt: number): void {
    if (!(dt > 0) || !this.mesh.visible) return;
    let any = false;
    for (let i = 0; i < this.lines.length; i++) {
      const l = this.lines[i]!;
      if (!l.live) continue;
      l.t += dt;
      while (l.up < S.stations && l.t >= l.up * S.stepSec) {
        const p = spikeStation(l.x, l.z, l.facing, l.up);
        this.onErupt(p.x, p.z);
        l.up++;
      }
      if (l.t >= S.sinkAt + S.sinkSec) {
        l.live = false;
        this.hide(i);
        continue;
      }
      any = true;
      this.place(i, l);
    }
    this.mesh.visible = any;
  }

  clear(): void {
    for (let i = 0; i < this.lines.length; i++) {
      this.lines[i]!.live = false;
      this.hide(i);
    }
    this.mesh.visible = false;
  }

  private place(line: number, l: Line): void {
    const dx = Math.sin(l.facing);
    const dz = Math.cos(l.facing);
    let n = line * PER_LINE;
    for (let i = 0; i < S.stations; i++) {
      const d = stationDist(i);
      const sy = spikeY(l.t, i);
      const y = sy + groundY(l.x, l.z);
      // By index: this runs every frame, so no iterators.
      for (let c = 0; c < S.cones.length; c++) {
        const cone = S.cones[c]!;
        const along = cone[0];
        const across = cone[1];
        const scale = cone[2];
        this.at.position.set(l.x + dx * (d + along) - dz * across, y, l.z + dz * (d + along) + dx * across);
        this.at.rotation.set(0, l.facing, 0);
        // Not yet up: no size, so nothing peeks through.
        this.at.scale.setScalar(sy <= -S.depth ? 0 : scale);
        this.at.updateMatrix();
        this.mesh.setMatrixAt(n++, this.at.matrix);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private hide(line: number): void {
    this.at.position.set(0, -S.depth, 0);
    this.at.scale.setScalar(0);
    this.at.updateMatrix();
    for (let n = line * PER_LINE; n < (line + 1) * PER_LINE; n++) this.mesh.setMatrixAt(n, this.at.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
