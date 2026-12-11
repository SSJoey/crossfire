import * as THREE from 'three';
import { groundY } from './ground';
import { TUNING } from '@crossfire/shared/tuning';
import { Q } from './palette';
import type { LookTextures } from './qLooks/types';
import { domeScale, pillarRise } from './ultLooks/timeline';
import type { Emitter } from './zoneFx';

/**
 * Stage 2e.2, looks from H4v: the placed ultimates (synced `ults`): Ember's Meteor mark, Bastion's
 * Fortress dome and the pillars of Quarry's Rampart. Pooled by the game; fixed in place, only the
 * time left (and a pillar's `solid`) changes. The rest of the ultimate looks are in `ultLooks/`.
 */

const K = TUNING.client.ult;
const L = TUNING.client.ultLooks;
const U = TUNING.ultimates;
const TAU = Math.PI * 2;
const pillarGeo = new THREE.CylinderGeometry(1, 1.08, 1, 20);
const pillarMat = new THREE.MeshLambertMaterial({ color: K.pillarColor });

/** How far the Meteor mark has filled, 0 (just cast) to 1 (landing), from its time left. */
export function markFill(remaining: number): number {
  if (!(remaining > 0)) return 1;
  return Math.max(0, Math.min(1, 1 - remaining / U.meteor.delaySec));
}

/** The dome from its time left: full, then falling over `domeFadeSec`. */
export function domeFade(remaining: number): number {
  if (!(remaining > 0)) return 0;
  return Math.min(1, remaining / K.domeFadeSec);
}

const ringGeo = new THREE.RingGeometry(0.94, 1, 64);
const discGeo = new THREE.CircleGeometry(1, 48);
const planeGeo = new THREE.PlaneGeometry(2, 2);
const barGeo = new THREE.PlaneGeometry(2.3, 0.07);
const domeGeo = new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, Math.PI / 2);
const rockGeo = new THREE.DodecahedronGeometry(0.9, 0);

function basic(
  color: number,
  opacity: number,
  additive = false,
  map: THREE.Texture | null = null,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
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

/** One placed ultimate: a Meteor mark, a Fortress dome or a Rampart pillar. */
export class UltMesh {
  readonly group = new THREE.Group();
  kind: 'meteor' | 'fortress' | 'pillar' = 'meteor';
  /** A pillar's place along its arc, so it rises in its turn. */
  index = 0;
  /** A pillar's height, 0 to 1. */
  risen = 0;
  private solid = false;
  private readonly ring: Flat;
  private readonly fill: Flat;
  private readonly ticks: Flat;
  private readonly tele: Flat;
  private readonly cross = new THREE.Group();
  private readonly crossMat = basic(K.meteorColor, 0.8, true);
  private readonly rock = new THREE.Group();
  private readonly dome: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly shell: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly pillar = new THREE.Mesh(pillarGeo, pillarMat);
  private readonly rune: Flat;

  /** `tex` null: untextured (unit tests have no canvas). */
  constructor(tex: LookTextures | null) {
    this.ring = flat('ring', ringGeo, basic(K.meteorColor, K.markOpacity), 0.09);
    this.fill = flat('fill', discGeo, basic(K.meteorColor, 0.3, true), 0.08);
    this.ticks = flat('ticks', planeGeo, basic(Q.brightFire, 0.7, true, tex?.ticks ?? null), 0.085);
    this.tele = flat('tele', planeGeo, basic(Q.white, 0.8, true, tex?.ticks ?? null), 0.095);
    for (let i = 0; i < 2; i++) {
      const bar = flat('bar', barGeo, this.crossMat, 0.1);
      bar.rotation.z = (i * Math.PI) / 2;
      this.cross.add(bar);
    }
    this.cross.name = 'cross';
    const stone = new THREE.Mesh(
      rockGeo,
      new THREE.MeshStandardMaterial({
        color: 0x3a2418,
        emissive: Q.fire,
        emissiveIntensity: 0.7,
        flatShading: true,
      }),
    );
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex?.glow ?? null,
        color: 0xffc070,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    glow.scale.setScalar(3.4);
    this.rock.add(stone, glow);
    this.rock.name = 'rock';
    this.dome = new THREE.Mesh(domeGeo, basic(K.domeColor, K.domeOpacity, true, tex?.hex ?? null));
    this.dome.name = 'dome';
    this.shell = new THREE.Mesh(domeGeo, basic(K.domeColor, K.domeOpacity * 0.4, true));
    this.shell.name = 'shell';
    this.pillar.name = 'pillar';
    this.pillar.castShadow = true;
    this.rune = flat('rune', planeGeo, basic(Q.earth, 0.9, true, tex?.ticks ?? null), 0);
    this.rune.position.y = K.pillarHeight + 0.02;
    this.rune.scale.setScalar(U.rampart.pillarRadius * 0.7);
    this.group.add(this.ring, this.fill, this.ticks, this.tele, this.cross);
    this.group.add(this.rock, this.dome, this.shell, this.pillar, this.rune);
    this.group.visible = false;
  }

  /** The ground ring's radius (m): where the ultimate works. */
  get radius(): number {
    return this.ring.scale.x;
  }

  /** The names of the visible parts. */
  parts(): string[] {
    return this.group.children.filter((c) => c.visible).map((c) => c.name);
  }

  show(kind: string, x: number, z: number): void {
    this.kind = kind === 'pillar' ? 'pillar' : kind === 'fortress' ? 'fortress' : 'meteor';
    const meteor = this.kind === 'meteor';
    const dome = this.kind === 'fortress';
    const r = meteor ? U.meteor.radius : dome ? U.fortress.radius : U.rampart.pillarRadius;
    this.index = 0;
    this.risen = 0;
    this.solid = false;
    this.group.position.set(x, groundY(x, z), z);
    this.ring.scale.setScalar(r);
    this.ring.material.color.setHex(meteor ? K.meteorColor : dome ? K.domeColor : K.pillarRingColor);
    this.ring.material.opacity = K.markOpacity;
    this.fill.visible = this.ticks.visible = this.tele.visible = this.cross.visible = meteor;
    this.ticks.scale.setScalar(r);
    this.rock.visible = false;
    this.dome.visible = this.shell.visible = dome;
    // The stone appears when it starts to rise.
    this.pillar.visible = this.rune.visible = false;
    this.group.visible = true;
  }

  /** The server says a pillar has risen. */
  setSolid(solid: boolean): void {
    this.solid = solid;
  }

  hide(): void {
    this.group.visible = false;
  }

  /**
   * `left`: seconds left (extrapolated); `clock`: running time for the pulses. Returns true on the
   * frame a pillar starts to rise.
   */
  update(left: number, clock: number, dt: number, p: Emitter, scale: number): boolean {
    if (this.kind === 'pillar') return this.updatePillar(left);
    if (this.kind === 'meteor') this.updateMeteor(left, clock, dt, p, scale);
    else this.updateDome(left, clock);
    return false;
  }

  private updatePillar(left: number): boolean {
    const frac = this.solid ? 1 : pillarRise(U.rampart.durationSec - left, this.index);
    const started = frac > 0 && this.risen === 0 && frac < 1;
    this.risen = frac;
    this.pillar.visible = this.rune.visible = frac > 0;
    const h = Math.max(0.01, K.pillarHeight * frac);
    this.pillar.scale.set(U.rampart.pillarRadius, h, U.rampart.pillarRadius);
    this.pillar.position.y = h / 2;
    this.rune.position.y = h + 0.02;
    return started;
  }

  private updateMeteor(left: number, clock: number, dt: number, p: Emitter, scale: number): void {
    const R = U.meteor.radius;
    const f = markFill(left);
    this.fill.scale.setScalar(Math.max(0.01, f) * R);
    this.ring.material.opacity = K.markOpacity * (0.7 + 0.3 * Math.sin(clock * 12));
    this.ticks.rotation.z = clock * 0.8;
    this.tele.scale.setScalar(R * (1 + (L.meteor.ringFrom - 1) * (1 - f)));
    this.tele.rotation.z = -clock * 1.5;
    this.crossMat.opacity = Math.sin(clock * (14 + 20 * f)) > 0 ? 0.9 : 0.25;
    this.rock.visible = left <= K.meteorFallSec;
    if (!this.rock.visible) return;
    const k = Math.max(0, Math.min(1, left / K.meteorFallSec));
    this.rock.position.set(k * 3, K.meteorDropHeight * k + 0.6, -k * 2);
    this.rock.rotation.set(clock * 7, clock * 5, 0);
    if (!(dt > 0)) return;
    const n = Math.max(1, Math.round(L.meteor.trail * scale));
    for (let i = 0; i < n; i++)
      p.emit(
        this.group.position.x + this.rock.position.x + (Math.random() - 0.5),
        this.rock.position.y + Math.random(),
        this.group.position.z + this.rock.position.z + (Math.random() - 0.5),
        0,
        1,
        0,
        0.5,
        i % 2 ? Q.fire : Q.brightFire,
        0.9,
        -1,
        1,
      );
  }

  private updateDome(left: number, clock: number): void {
    const fall = domeFade(left);
    const s = U.fortress.radius * domeScale(U.fortress.durationSec - left);
    this.dome.scale.set(s, s * fall, s);
    this.shell.scale.set(s * 0.97, s * 0.97 * fall, s * 0.97);
    this.dome.material.opacity = K.domeOpacity * fall * (0.85 + 0.15 * Math.sin(clock * 3));
    this.shell.material.opacity = K.domeOpacity * 0.4 * fall;
    this.ring.material.opacity = K.markOpacity * fall;
  }
}
