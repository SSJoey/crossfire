import * as THREE from 'three';
import { TUNING } from '@crossfire/shared/tuning';
import type { Emitter } from './zoneFx';

/**
 * Stage 2e.2: the placed ultimates (synced `ults`): Ember's Meteor mark and Bastion's Fortress
 * dome. Pooled by the game; fixed in place, only the time left changes. Plus what the two timed
 * ultimates show (Inferno's ring and sparks, Flurry's return ring), and Rampart's pillars (H4b).
 */

const K = TUNING.client.ult;
const U = TUNING.ultimates;
const TAU = Math.PI * 2;
const pillarGeo = new THREE.CylinderGeometry(1, 1.08, 1, 20);
const pillarMat = new THREE.MeshLambertMaterial({ color: K.pillarColor });

/** How far the Meteor mark has filled, 0 (just cast) to 1 (landing), from its time left. */
export function markFill(remaining: number): number {
  if (!(remaining > 0)) return 1;
  return Math.max(0, Math.min(1, 1 - remaining / U.meteor.delaySec));
}

/** The dome's opacity factor from its time left: full, then fading over `domeFadeSec`. */
export function domeFade(remaining: number): number {
  if (!(remaining > 0)) return 0;
  return Math.min(1, remaining / K.domeFadeSec);
}

const ringGeo = new THREE.RingGeometry(0.94, 1, 64);
const discGeo = new THREE.CircleGeometry(1, 48);
const domeGeo = new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, Math.PI / 2);

function basic(color: number, opacity: number, additive = false): THREE.MeshBasicMaterial {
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

/** One placed ultimate: a Meteor mark (outline, filling disc, falling glow) or a Fortress dome. */
export class UltMesh {
  readonly group = new THREE.Group();
  kind: 'meteor' | 'fortress' | 'pillar' = 'meteor';
  private readonly pillar = new THREE.Mesh(pillarGeo, pillarMat);
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly fill: THREE.Mesh;
  private readonly fillMat: THREE.MeshBasicMaterial;
  private readonly dome: THREE.Mesh;
  private readonly domeMat: THREE.MeshBasicMaterial;
  private readonly fall: THREE.Sprite;

  constructor(glow: THREE.Texture) {
    this.ringMat = basic(K.meteorColor, K.markOpacity);
    this.ring = new THREE.Mesh(ringGeo, this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.09;
    this.fillMat = basic(K.meteorColor, 0.3, true);
    this.fill = new THREE.Mesh(discGeo, this.fillMat);
    this.fill.rotation.x = -Math.PI / 2;
    this.fill.position.y = 0.08;
    this.domeMat = basic(K.domeColor, K.domeOpacity, true);
    this.dome = new THREE.Mesh(domeGeo, this.domeMat);
    this.fall = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: 0xffc070,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.fall.scale.setScalar(2.4);
    this.pillar.scale.set(U.rampart.pillarRadius, K.pillarHeight, U.rampart.pillarRadius);
    this.pillar.position.y = K.pillarHeight / 2;
    this.pillar.castShadow = true;
    this.group.add(this.ring, this.fill, this.dome, this.fall, this.pillar);
    this.group.visible = false;
  }

  show(kind: string, x: number, z: number): void {
    this.pillar.visible = false;
    if (kind === 'pillar') {
      // The marker ring first; the stone appears when the server says it has risen.
      this.kind = 'pillar';
      this.group.position.set(x, 0, z);
      this.ring.scale.setScalar(U.rampart.pillarRadius);
      this.ringMat.color.setHex(K.pillarRingColor);
      this.ringMat.opacity = K.markOpacity;
      this.fill.visible = false;
      this.fall.visible = false;
      this.dome.visible = false;
      this.group.visible = true;
      return;
    }
    this.kind = kind === 'fortress' ? 'fortress' : 'meteor';
    const meteor = this.kind === 'meteor';
    const r = meteor ? U.meteor.radius : U.fortress.radius;
    this.group.position.set(x, 0, z);
    this.ring.scale.setScalar(r);
    this.ringMat.color.setHex(meteor ? K.meteorColor : K.domeColor);
    this.fill.visible = meteor;
    this.fall.visible = false;
    this.dome.visible = !meteor;
    this.dome.scale.setScalar(r);
    this.group.visible = true;
  }

  /** A pillar has risen. */
  setSolid(solid: boolean): void {
    this.pillar.visible = this.kind === 'pillar' && solid;
  }

  hide(): void {
    this.group.visible = false;
  }

  /** `left`: seconds left (extrapolated); `clock`: running time for the pulse. */
  update(left: number, clock: number): void {
    if (this.kind === 'pillar') return;
    if (this.kind === 'meteor') {
      const f = markFill(left);
      this.fill.scale.setScalar(Math.max(0.01, f) * U.meteor.radius);
      this.ringMat.opacity = K.markOpacity * (0.7 + 0.3 * Math.sin(clock * 12));
      this.fall.visible = left <= K.meteorFallSec;
      if (this.fall.visible) {
        const k = Math.max(0, Math.min(1, left / K.meteorFallSec));
        this.fall.position.y = K.meteorDropHeight * k;
      }
    } else {
      const a = domeFade(left);
      this.domeMat.opacity = K.domeOpacity * a * (0.85 + 0.15 * Math.sin(clock * 3));
      this.ringMat.opacity = K.markOpacity * a;
    }
  }
}

/** Brand's Inferno (stage H4a): the ring on its real radius, moved with him. */
export function infernoRing(): THREE.Mesh {
  const m = new THREE.Mesh(ringGeo, basic(K.infernoColor, K.markOpacity));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.09;
  m.scale.setScalar(U.inferno.radius);
  m.visible = false;
  return m;
}

/** Fire sparks rising along Inferno's edge (dt 0 emits nothing). */
export function emitInferno(
  p: Emitter,
  x: number,
  z: number,
  dt: number,
  scale: number,
  rng: () => number,
): void {
  if (!(dt > 0)) return;
  const want = K.infernoSparksPerSec * scale * dt;
  let n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
  while (n-- > 0) {
    const a = rng() * TAU;
    p.emit(
      x + Math.cos(a) * U.inferno.radius,
      0.2 + rng() * 0.6,
      z + Math.sin(a) * U.inferno.radius,
      0,
      2 + rng() * 2,
      0,
      0.5,
      K.infernoColor,
      0.35,
      -1,
      1.5,
    );
  }
}

/** Flurry (stage H4b): the ring on the point Gale returns to. */
export function flurryRing(): THREE.Mesh {
  const m = new THREE.Mesh(ringGeo, basic(K.flurryColor, K.markOpacity));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.09;
  m.scale.setScalar(0.9);
  m.visible = false;
  return m;
}
