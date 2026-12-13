import * as THREE from 'three';
import { ELEMENT_COLOR, type Element } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { Emitter } from './zoneFx';

const C = TUNING.client.citadel;
const P = C.hitPulse;

/** The smallest angle between two directions (rad). */
function angleGap(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

/** Damage level for the look: 0 whole, 1 damaged, 2 heavily damaged, 3 fallen (stage 3a). */
export function citadelDamageLevel(frac: number): 0 | 1 | 2 | 3 {
  if (!(frac > 0)) return 3;
  if (frac < C.heavyFrac) return 2;
  if (frac < C.damagedFrac) return 1;
  return 0;
}

/**
 * Stage 3a (NOTES.md 2026-11-21): the citadel on the hold platform, the KayKit castle (green), and
 * the ruin after a fall. Shown only in Citadel mode (the brazier is hidden then). Its materials are
 * its own copies, so darkening it never touches another model. Nothing is allocated per frame.
 */
export class CitadelView {
  readonly group = new THREE.Group();
  private readonly castle: THREE.Object3D;
  private readonly ruin: THREE.Object3D;
  private readonly mats: { mat: THREE.MeshStandardMaterial; base: THREE.Color }[] = [];
  private baseY = 0;
  private level = -1;
  private sparkAcc = 0;
  private ringAcc = 0;
  /** Stage V1b: the red glows on the hit sides, with each one's angle and time left. */
  readonly pulses: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly pulseAt: number[] = [];
  private readonly pulseLeft: number[] = [];
  /** Glows started since the page opened (a refreshed one is not counted again). */
  pulseCount = 0;

  /** Stage 9: where the citadel stands (the hold point); effects start from here. */
  private cx = 0;
  private cz = 0;

  /** Stage 9: moves the citadel to the hold point. */
  setCenter(x: number, z: number): void {
    this.cx = x;
    this.cz = z;
    this.group.position.x = x;
    this.group.position.z = z;
  }

  /** Stage 6b1: the citadel's height over the drawn ground under it. */
  setHeight(y: number): void {
    this.group.position.y = this.baseY + y;
  }

  constructor(models: { castle: THREE.Group; ruin: THREE.Group }) {
    this.castle = models.castle.clone(true);
    this.castle.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      const mat = src.clone();
      m.material = mat;
      this.mats.push({ mat, base: mat.color.clone() });
    });
    this.castle.scale.setScalar(C.scale);
    this.ruin = models.ruin.clone(true);
    this.ruin.scale.setScalar(C.ruinScale);
    this.ruin.visible = false;
    this.group.position.y = C.baseY;
    this.baseY = C.baseY;
    this.group.add(this.castle, this.ruin);
    this.group.visible = false;
    this.group.name = 'citadel';
    this.buildPulses();
  }

  private buildPulses(): void {
    // Centred on local +z, fading to nothing at the top (vertex colours under additive blending).
    const geo = new THREE.CylinderGeometry(P.radius, P.radius, P.height, 16, 4, true, -P.arc / 2, P.arc);
    geo.translate(0, P.height / 2, 0);
    const pos = geo.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) col.fill(1 - pos.getY(i) / P.height, i * 3, i * 3 + 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (let i = 0; i < P.cap; i++) {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: P.color,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      );
      m.visible = false;
      this.group.add(m);
      this.pulses.push(m);
      this.pulseAt.push(0);
      this.pulseLeft.push(0);
    }
  }

  /** A glow on the side at `angle`: a live one there is refreshed, else a free or the oldest. */
  private glow(angle: number): void {
    let i = this.pulses.findIndex((m, j) => m.visible && angleGap(this.pulseAt[j]!, angle) <= P.sameSide);
    if (i < 0) {
      this.pulseCount++;
      i = 0;
      for (let j = 1; j < this.pulses.length; j++) if (this.pulseLeft[j]! < this.pulseLeft[i]!) i = j;
    }
    const m = this.pulses[i]!;
    this.pulseAt[i] = angle;
    this.pulseLeft[i] = P.sec;
    // The patch is centred on +z; a turn of π/2 − angle faces it along (cos angle, sin angle).
    m.rotation.y = Math.PI / 2 - angle;
    m.material.opacity = P.opacity;
    m.visible = true;
  }

  private fadePulses(dt: number): void {
    for (let i = 0; i < this.pulses.length; i++) {
      const m = this.pulses[i]!;
      if (!m.visible) continue;
      this.pulseLeft[i] = Math.max(0, this.pulseLeft[i]! - dt);
      m.material.opacity = P.opacity * (this.pulseLeft[i]! / P.sec);
      if (this.pulseLeft[i] === 0) m.visible = false;
    }
  }

  /** Meshes for the graphics tier's shadow switch. */
  shadowCasters(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const model of [this.castle, this.ruin])
      model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) out.push(o);
      });
    return out;
  }

  /** Shown with Citadel mode on; `frac` is its health share (0 = fallen). */
  update(on: boolean, frac: number, dt: number, p: Emitter, fxScale: number, rng: () => number): void {
    this.group.visible = on;
    if (!on) return;
    if (dt > 0) this.fadePulses(dt);
    const level = citadelDamageLevel(frac);
    if (level !== this.level) {
      this.level = level;
      this.castle.visible = level < 3;
      this.ruin.visible = level === 3;
      const shade = level === 2 ? C.heavyShade : level === 1 ? C.damagedShade : 1;
      for (const { mat, base } of this.mats) mat.color.copy(base).multiplyScalar(shade);
    }
    if (level === 0 || level === 3 || !(dt > 0)) return;
    // Sparks from the battlements while damaged.
    this.sparkAcc += (level === 2 ? C.heavySparksPerSec : C.sparksPerSec) * fxScale * dt;
    while (this.sparkAcc >= 1) {
      this.sparkAcc -= 1;
      const a = rng() * Math.PI * 2;
      const r = 0.6 + rng() * 0.8;
      p.emit(
        this.cx + Math.cos(a) * r,
        C.baseY + 2 + rng() * 3,
        this.cz + Math.sin(a) * r,
        0,
        1.2 + rng(),
        0,
        0.8,
        rng() < 0.5 ? 0xff7a2a : 0xffb050,
        0.3,
        -0.4,
        0,
      );
    }
  }

  /** A red glow and a short burst on the side a hit came from (`angle` = atan2(z, x) from the centre). */
  hitFlash(angle: number, p: Emitter, fxScale: number, rng: () => number): void {
    if (!this.group.visible) return;
    this.glow(angle);
    const r = TUNING.ring.holdRadius;
    const x = this.cx + Math.cos(angle) * r;
    const z = this.cz + Math.sin(angle) * r;
    const n = Math.max(1, Math.round(C.hitSparks * fxScale));
    for (let i = 0; i < n; i++) {
      p.emit(
        x,
        0.8 + rng() * 1.2,
        z,
        Math.cos(angle) * (1 + rng() * 2),
        1 + rng() * 2,
        Math.sin(angle) * (1 + rng() * 2),
        0.45,
        0xffd080,
        0.25,
        -6,
        0,
      );
    }
  }

  // ---- stage 3b: the powers' looks (particles only; nothing allocated per frame) ----

  /** The ring of fire (the fire overcharge): flames from the wall out to its width while it burns. */
  fireRing(dt: number, p: Emitter, fxScale: number, rng: () => number): void {
    if (!this.group.visible || !(dt > 0)) return;
    const r0 = TUNING.ring.holdRadius;
    const w = TUNING.citadel.overcharge.fire.width;
    this.ringAcc += C.fireRingPerSec * fxScale * dt;
    while (this.ringAcc >= 1) {
      this.ringAcc -= 1;
      const a = rng() * Math.PI * 2;
      const r = r0 + rng() * w;
      p.emit(
        this.cx + Math.cos(a) * r,
        0.1,
        this.cz + Math.sin(a) * r,
        0,
        1.5 + rng() * 1.5,
        0,
        0.6,
        rng() < 0.6 ? 0xff6a2b : 0xffb050,
        0.35,
        0,
        0,
      );
    }
  }

  /**
   * A burst for an overcharge, in its element's colour: earth throws spikes up across its root
   * radius, water rises around the wall and over the heroes near it, air rolls outward (as the
   * passive pulse, wider). Fire's look is the ring (`fireRing`), plus this flare at the wall.
   */
  overchargeBurst(el: Element, p: Emitter, fxScale: number, rng: () => number): void {
    if (!this.group.visible) return;
    const O = TUNING.citadel.overcharge;
    if (el === 'air') {
      this.pulse(O.air.radius, C.overchargeParticles, p, fxScale, rng);
      return;
    }
    const r0 = TUNING.ring.holdRadius;
    const color = ELEMENT_COLOR[el];
    const reach = el === 'earth' ? O.earth.radius : el === 'water' ? O.water.radius : O.fire.width;
    const n = Math.max(1, Math.round(C.overchargeParticles * fxScale));
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const r = r0 + rng() * reach;
      const up = el === 'earth' ? 5 + rng() * 3 : 2.5 + rng() * 2;
      p.emit(
        this.cx + Math.cos(a) * r,
        0.1,
        this.cz + Math.sin(a) * r,
        0,
        up,
        0,
        0.7,
        color,
        el === 'earth' ? 0.4 : 0.3,
        el === 'earth' ? -14 : -3,
        0,
      );
    }
  }

  /** The passive Gale pulse: a ring rolling outward from the wall. */
  galePulse(p: Emitter, fxScale: number, rng: () => number): void {
    if (!this.group.visible) return;
    this.pulse(TUNING.citadel.powers.air.radius, C.pulseParticles, p, fxScale, rng);
  }

  private pulse(radius: number, count: number, p: Emitter, fxScale: number, rng: () => number): void {
    const r0 = TUNING.ring.holdRadius;
    const life = 0.5;
    const speed = radius / life;
    const n = Math.max(1, Math.round(count * fxScale));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.1;
      const ux = Math.cos(a);
      const uz = Math.sin(a);
      p.emit(
        this.cx + ux * r0,
        0.5 + rng() * 0.6,
        this.cz + uz * r0,
        ux * speed,
        0.2,
        uz * speed,
        life,
        ELEMENT_COLOR.air,
        0.35,
        0,
        0,
      );
    }
  }

  /** What is drawn (debug view): '' when hidden. */
  shown(): '' | 'castle' | 'ruin' {
    if (!this.group.visible) return '';
    return this.ruin.visible ? 'ruin' : 'castle';
  }

  reset(): void {
    this.level = -1;
    this.sparkAcc = 0;
    this.ringAcc = 0;
    this.group.visible = false;
    for (let i = 0; i < this.pulses.length; i++) {
      this.pulses[i]!.visible = false;
      this.pulseLeft[i] = 0;
    }
  }
}
