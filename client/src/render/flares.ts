import * as THREE from 'three';
import { groundY } from './ground';
import { TUNING } from '@crossfire/shared/tuning';
import { playerColor } from '../hud/colors';
import type { RoomState } from '../net/state';
import { ViewRegistry } from './views';

/** The one name-tag call the flares make (`NameTags.place`, tags.ts). */
export interface TagSink {
  place(x: number, y: number, z: number, name: string, color: number, dim: boolean): void;
}

const K = TUNING.client.flare;
const beamGeo = new THREE.CylinderGeometry(K.beamWidth / 2, K.beamWidth, K.beamHeight, 16, 1, true);
beamGeo.translate(0, K.beamHeight / 2, 0);
const ringGeo = new THREE.RingGeometry(K.ringRadius * 0.82, K.ringRadius, 48);
ringGeo.rotateX(-Math.PI / 2);

function mat(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/** One support flare (stage 1f.2): a light beam and a pulsing ground ring in the flarer's colour. */
class FlareMarker {
  readonly group = new THREE.Group();
  private readonly beamMat = mat();
  private readonly ringMat = mat();
  x = 0;
  z = 0;
  name = '';
  color = 0;
  /** Seconds left at the last patch, and when it arrived (ms). */
  remaining = 0;
  at = 0;

  constructor() {
    const ring = new THREE.Mesh(ringGeo, this.ringMat);
    ring.position.y = 0.06;
    this.group.add(new THREE.Mesh(beamGeo, this.beamMat), ring);
    this.group.visible = false;
  }

  show(x: number, z: number, color: number): void {
    this.group.position.set(x, groundY(x, z), z);
    this.beamMat.color.setHex(color);
    this.ringMat.color.setHex(color);
    this.group.visible = true;
  }

  /** Fades over the last second; the ring pulses. */
  update(left: number, clock: number): void {
    const fade = Math.min(1, Math.max(0, left));
    const pulse = 0.5 + 0.5 * Math.sin(clock * K.pulseHz * Math.PI * 2);
    this.beamMat.opacity = 0.45 * fade;
    this.ringMat.opacity = (0.5 + 0.4 * pulse) * fade;
    const s = 0.9 + 0.2 * pulse;
    this.group.children[1]!.scale.set(s, 1, s);
  }

  hide(): void {
    this.group.visible = false;
  }
}

/** The flares in the synced state, pooled (one per player is the server's cap). */
export class Flares {
  private readonly views: ViewRegistry<FlareMarker>;
  /** Stage 3l: the markers' size (×3 in Overview, NOTES.md 2026-12-01). */
  private scale = 1;

  constructor(scene: THREE.Scene) {
    this.views = new ViewRegistry<FlareMarker>(
      () => {
        const m = new FlareMarker();
        scene.add(m.group);
        return m;
      },
      { max: TUNING.flare.cap, onShow: () => {}, onHide: (m) => m.hide() },
    );
  }

  get count(): number {
    return this.views.activeCount;
  }

  /** Stage 3l: the live flares into `out` (its objects reused), for the minimap; returns the count. */
  fill(out: { x: number; z: number; color: number }[]): number {
    let n = 0;
    this.views.forEachActive((m) => {
      const o = (out[n] ??= { x: 0, z: 0, color: 0 });
      o.x = m.x;
      o.z = m.z;
      o.color = m.color;
      n++;
    });
    return n;
  }

  /** Stage 3l: in Overview the markers are drawn `overview.flareScale` times as big. */
  setOverview(on: boolean): void {
    this.scale = on ? TUNING.client.overview.flareScale : 1;
  }

  onPatch(s: RoomState, now: number): void {
    s.flares.forEach((f, id) => {
      const known = this.views.get(id);
      const m = known ?? this.views.acquire(id);
      if (!m) return;
      if (!known) {
        m.x = f.x;
        m.z = f.z;
        m.name = f.name;
        m.color = playerColor(f.color);
        m.show(f.x, f.z, m.color);
      }
      m.remaining = f.remaining;
      m.at = now;
    });
    this.views.forEachActive((_m, id) => {
      if (!s.flares.get(id)) this.views.release(id);
    });
  }

  /** Draws the markers and puts their name tags into `tags` (between its begin and end). */
  update(now: number, paused: boolean, clock: number, tags: TagSink): void {
    this.views.forEachActive((m) => {
      if (paused) m.at = now;
      m.update(m.remaining - (now - m.at) / 1000, clock);
      m.group.scale.setScalar(this.scale);
      tags.place(m.x, groundY(m.x, m.z) + K.tagHeight * this.scale, m.z, m.name, m.color, false);
    });
  }

  clear(): void {
    this.views.releaseAll();
  }
}
