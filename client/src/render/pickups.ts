import * as THREE from 'three';
import { groundY } from './ground';
import { TUNING } from '@crossfire/shared/tuning';
import { PICKUP_IDS, type PickupId } from '@crossfire/shared/types';
import { boxLabel } from '../hud/crate';
import { particleBurst } from './combos';
import type { Particles } from './particles';
import { crateTexture } from './textures';

/** Power-up visuals (stage 1d.2, look test). Placeholders until the art pass (1g). */

const K = TUNING.client.pickups;
const M = TUNING.pickups.mortar;
const crateGeo = new THREE.BoxGeometry(0.75, 0.55, 0.75);
const beamGeo = new THREE.CylinderGeometry(0.45, 0.45, 7, 18, 1, true);
const markGeo = new THREE.RingGeometry(M.radius - 0.35, M.radius, 48);

/** One material per crate kind, shared by every crate on the ground. */
export class CrateArt {
  readonly mats: Record<PickupId, THREE.MeshStandardMaterial>;

  constructor() {
    const mats = {} as Record<PickupId, THREE.MeshStandardMaterial>;
    for (const id of PICKUP_IDS)
      mats[id] = new THREE.MeshStandardMaterial({ map: crateTexture(boxLabel(id)), roughness: 0.8 });
    this.mats = mats;
  }
}

/** A crate on the ground: a labelled box that bobs and spins, a faint gold beam and a glow. Pooled. */
export class CrateMesh {
  readonly group = new THREE.Group();
  private readonly box: THREE.Mesh;
  private t = 0;

  constructor(
    private readonly art: CrateArt,
    glow: THREE.Texture,
  ) {
    this.box = new THREE.Mesh(crateGeo, art.mats.gun);
    this.box.castShadow = true;
    this.box.position.y = 0.6;
    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffd060,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    beam.position.y = 3.5;
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: 0xffc040,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    halo.scale.setScalar(1.6);
    halo.position.y = 0.6;
    this.group.add(this.box, beam, halo);
    this.group.visible = false;
  }

  show(kind: PickupId, x: number, z: number): void {
    this.box.material = this.art.mats[kind];
    this.group.position.set(x, groundY(x, z), z);
    this.t = 0;
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  /** Stage 3d: a magnet pulls the crate along the ground. */
  moveTo(x: number, z: number): void {
    this.group.position.set(x, groundY(x, z), z);
  }

  setShadows(on: boolean): void {
    this.box.castShadow = on;
  }

  update(dt: number): void {
    this.t += dt;
    this.box.rotation.y += dt * K.spin;
    this.box.position.y = 0.6 + Math.sin(this.t * K.bobRate) * K.bob;
  }
}

/**
 * A mortar shell on its way (look test): a pulsing red ring where it will land, then a glow
 * that falls from the sky over the last `fallSec`. Pooled.
 */
export class ShellMarker {
  readonly group = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly fall: THREE.Sprite;

  constructor(glow: THREE.Texture) {
    this.ringMat = new THREE.MeshBasicMaterial({
      color: K.markColor,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      toneMapped: false,
    });
    this.ring = new THREE.Mesh(markGeo, this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.08;
    this.fall = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: 0xffe0a0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.fall.scale.setScalar(0.6);
    this.fall.visible = false;
    this.group.add(this.ring, this.fall);
    this.group.visible = false;
  }

  show(x: number, z: number): void {
    this.group.position.set(x, groundY(x, z), z);
    this.fall.visible = false;
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  /** `left`: seconds until it lands; `clock`: a running time for the pulse. Returns the glow height, or -1. */
  update(left: number, clock: number): number {
    this.ringMat.opacity = 0.5 + 0.4 * Math.sin(clock * K.markPulse);
    if (left > M.fallSec) {
      this.fall.visible = false;
      return -1;
    }
    const k = Math.min(1, Math.max(0, 1 - left / M.fallSec));
    this.fall.visible = true;
    const y = K.shellDropHeight * (1 - k);
    this.fall.position.y = y;
    return y;
  }
}

/** Short bright flashes at shell impacts. Pooled. */
export class Flashes {
  readonly group = new THREE.Group();
  private readonly items: { s: THREE.Sprite; t: number }[] = [];
  private next = 0;

  constructor(glow: THREE.Texture, n = 6) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color: 0xffd080,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      s.scale.setScalar(7);
      s.visible = false;
      this.group.add(s);
      this.items.push({ s, t: 0 });
    }
  }

  fire(x: number, z: number): void {
    const f = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    f.s.position.set(x, groundY(x, z) + 1, z);
    f.t = 0;
    f.s.visible = true;
  }

  update(dt: number): void {
    for (const f of this.items) {
      if (!f.s.visible) continue;
      f.t += dt;
      if (f.t >= K.flashSec) f.s.visible = false;
    }
  }

  clear(): void {
    for (const f of this.items) f.s.visible = false;
  }
}

/** Gold sparks when a crate is taken. */
export function emitPickup(p: Particles, x: number, z: number, rng: () => number): void {
  particleBurst(p, x, z, 0xffd060, K.pickupBurst, 4, 0.6, 0.7, 1, 5, rng);
}

/** Green sparks rising from a hero who used steroids. */
export function emitSteroids(p: Particles, x: number, z: number, rng: () => number): void {
  particleBurst(p, x, z, K.steroidsColor, K.steroidsBurst, 2.5, 0.5, 0.9, 1.4, -0.5, rng);
}

/** A shell impact (look test): fire, embers and smoke. */
export function emitShellBlast(
  p: Particles,
  x: number,
  z: number,
  rng: () => number,
  counts: readonly [number, number, number] = K.shellBurst,
): void {
  const [a, b, c] = counts;
  particleBurst(p, x, z, 0xffb040, a, 8, 1.1, 0.7, 0.9, 6, rng);
  particleBurst(p, x, z, 0xff5a20, b, 5, 1.4, 0.9, 1.2, 2, rng);
  particleBurst(p, x, z, 0x6a6460, c, 2.5, 1.6, 1.4, 1.4, -0.5, rng);
}

/** The glow trail of a falling shell. */
export function emitShellTrail(p: Particles, x: number, y: number, z: number): void {
  p.emit(x, y + 0.4, z, 0, 0, 0, 0.25, 0xffb050, 0.4, 0, 0);
}
