import * as THREE from 'three';
import { TUNING } from '@crossfire/shared/tuning';
import type { Emitter } from './zoneFx';

const C = TUNING.client.citadel;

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
  private level = -1;
  private sparkAcc = 0;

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
    this.group.add(this.castle, this.ruin);
    this.group.visible = false;
    this.group.name = 'citadel';
  }

  /** Meshes for the graphics tier's shadow switch. */
  shadowCasters(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out.push(o);
    });
    return out;
  }

  /** Shown with Citadel mode on; `frac` is its health share (0 = fallen). */
  update(on: boolean, frac: number, dt: number, p: Emitter, fxScale: number, rng: () => number): void {
    this.group.visible = on;
    if (!on) return;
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
        Math.cos(a) * r,
        C.baseY + 2 + rng() * 3,
        Math.sin(a) * r,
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

  /** A short burst on the side a hit came from (`angle` = atan2(z, x) from the centre). */
  hitFlash(angle: number, p: Emitter, fxScale: number, rng: () => number): void {
    if (!this.group.visible) return;
    const r = TUNING.ring.holdRadius;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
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

  /** What is drawn (debug view): '' when hidden. */
  shown(): '' | 'castle' | 'ruin' {
    if (!this.group.visible) return '';
    return this.ruin.visible ? 'ruin' : 'castle';
  }

  reset(): void {
    this.level = -1;
    this.sparkAcc = 0;
    this.group.visible = false;
  }
}
