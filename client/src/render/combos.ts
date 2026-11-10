import * as THREE from 'three';
import { COMBOS, type ComboEffect, type ComboId } from '@crossfire/shared/heroes';
import { burstRadius, type ComboShape } from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';
import { comboAge, comboOpacity, linePlacement, type Placement } from './fx';
import type { Particles } from './particles';

const C = TUNING.combos;
const K = TUNING.client.combo;
const TAU = Math.PI * 2;

const lineGeo = new THREE.PlaneGeometry(C.line.width, C.line.length).rotateX(-Math.PI / 2);
const burstGeo = new THREE.RingGeometry(0.75, 1, 64).rotateX(-Math.PI / 2);
const zoneGeo = new THREE.CircleGeometry(C.zone.radius, 64).rotateX(-Math.PI / 2);

function mat(map: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

export interface ComboTextures {
  glow: THREE.Texture;
  ring: THREE.Texture;
  zone: THREE.Texture;
}

/**
 * One fused combo on the ground (stage 1c.2, placeholder art; look test): a line strip, a growing
 * burst ring or a big disc, in the combo's first colour. Pooled; the shape is picked on show.
 */
export class ComboMesh {
  readonly group = new THREE.Group();
  private readonly meshes: Record<ComboShape, THREE.Mesh>;
  private readonly mats: Record<ComboShape, THREE.MeshBasicMaterial>;
  private readonly place = { x: 0, z: 0, rotY: 0 } satisfies Placement;
  kind: ComboId = 'steam';
  shape: ComboShape = 'zone';
  effect: ComboEffect = 'blind';
  colorA = 0xffffff;
  colorB = 0xffffff;
  /** Drawn centre, direction and time left this frame. */
  x = 0;
  z = 0;
  dirX = 0;
  dirZ = 1;
  remaining = 0;
  private time = 0;

  constructor(tex: ComboTextures, layer: number) {
    this.mats = { line: mat(tex.glow), burst: mat(tex.ring), zone: mat(tex.zone) };
    this.meshes = {
      line: new THREE.Mesh(lineGeo, this.mats.line),
      burst: new THREE.Mesh(burstGeo, this.mats.burst),
      zone: new THREE.Mesh(zoneGeo, this.mats.zone),
    };
    for (const m of Object.values(this.meshes)) {
      m.visible = false;
      this.group.add(m);
    }
    // Above the Q zones (0.05..0.11), a tiny step per pooled combo against flicker.
    this.group.position.y = 0.12 + (layer % 16) * 0.002;
    this.group.visible = false;
  }

  show(kind: ComboId, shape: ComboShape): void {
    this.kind = kind;
    this.shape = shape;
    const def = COMBOS[kind];
    this.effect = def.effect;
    this.colorA = def.colors[0];
    this.colorB = def.colors[1];
    for (const s of ['line', 'burst', 'zone'] as const) this.meshes[s].visible = s === shape;
    this.mats[shape].color.setHex(this.colorA);
    this.meshes[shape].rotation.y = 0;
    this.meshes[shape].scale.setScalar(1);
    this.time = 0;
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  /** Draws the combo at its interpolated centre with `remaining` seconds left. */
  update(dt: number, x: number, z: number, dirX: number, dirZ: number, remaining: number): void {
    this.time += dt;
    this.x = x;
    this.z = z;
    this.dirX = dirX;
    this.dirZ = dirZ;
    this.remaining = remaining;
    const m = this.meshes[this.shape];
    const op = comboOpacity(this.shape, remaining);
    if (this.shape === 'line') {
      linePlacement(x, z, dirX, dirZ, this.place);
      m.position.set(this.place.x - x, 0, this.place.z - z);
      m.rotation.y = this.place.rotY;
      this.mats.line.opacity = op * (0.75 + 0.2 * Math.sin(this.time * 10));
    } else if (this.shape === 'burst') {
      m.scale.setScalar(Math.max(0.01, burstRadius(comboAge('burst', remaining))));
      this.mats.burst.opacity = 0.95 * op;
    } else {
      const fast = this.effect === 'pull' || this.effect === 'storm';
      m.rotation.y += dt * (fast ? 2.2 : 0.5);
      this.mats.zone.opacity = op * (0.75 + 0.2 * Math.sin(this.time * 10));
    }
    this.group.position.x = x;
    this.group.position.z = z;
  }
}

/** A random number in [a, b). */
function rand(rng: () => number, a: number, b: number): number {
  return a + rng() * (b - a);
}

/** The fuse flash (look test): two bursts in the combo's colours at the fuse centre. */
export function emitFuse(p: Particles, x: number, z: number, kind: ComboId, rng: () => number): void {
  const [a, b] = COMBOS[kind].colors;
  const [na, nb] = K.fuseBurst;
  particleBurst(p, x, z, a, na, 7, 1.0, 0.9, 0.7, 4, rng);
  particleBurst(p, x, z, b, nb, 5, 0.8, 1.1, 1.2, 2, rng);
}

export function particleBurst(
  p: Particles,
  x: number,
  z: number,
  color: number,
  n: number,
  speed: number,
  size: number,
  life: number,
  up: number,
  grav: number,
  rng: () => number,
): void {
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU;
    const s = speed * rand(rng, 0.3, 1);
    p.emit(
      x,
      0.5,
      z,
      Math.cos(a) * s,
      rand(rng, 0.2, 1) * speed * up,
      Math.sin(a) * s,
      life * rand(rng, 0.6, 1.1),
      color,
      size * rand(rng, 0.6, 1.2),
      grav,
      1.5,
    );
  }
}

/**
 * The particles a live combo gives off this frame (look test): steam, embers, mud, outward
 * streaks or a swirl over a line or zone, and sparks along a growing burst ring. dt 0 emits nothing.
 */
export function emitCombo(p: Particles, c: ComboMesh, dt: number, rng: () => number): void {
  if (!(dt > 0) || c.remaining <= 0) return;
  if (c.shape === 'burst') {
    const age = comboAge('burst', c.remaining);
    if (age >= C.burst.growSec) return;
    const r = burstRadius(age);
    for (let k = 0; k < K.ringSparks; k++) {
      const a = rng() * TAU;
      const col = rng() < 0.5 ? c.colorA : c.colorB;
      p.emit(
        c.x + Math.cos(a) * r,
        0.3,
        c.z + Math.sin(a) * r,
        Math.cos(a) * 2,
        1.2,
        Math.sin(a) * 2,
        0.5,
        col,
        0.6,
        3,
        0,
      );
    }
    return;
  }
  const fade = Math.min(1, c.remaining / K.meshFadeOut);
  // A fractional count carries over as a chance.
  const want = K.emitPerSec * fade * dt;
  let n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
  const L = C.line;
  const backX = c.x - c.dirX * L.backOffset;
  const backZ = c.z - c.dirZ * L.backOffset;
  while (n-- > 0) {
    let x: number;
    let z: number;
    if (c.shape === 'line') {
      const al = rng() * L.length;
      const sd = rand(rng, -L.width / 2, L.width / 2);
      x = backX + c.dirX * al + c.dirZ * sd;
      z = backZ + c.dirZ * al - c.dirX * sd;
    } else {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * C.zone.radius;
      x = c.x + Math.cos(a) * r;
      z = c.z + Math.sin(a) * r;
    }
    const col = rng() < 0.5 ? c.colorA : c.colorB;
    const dx = x - c.x;
    const dz = z - c.z;
    switch (c.effect) {
      case 'blind':
        p.emit(
          x,
          rand(rng, 0.2, 1.2),
          z,
          rand(rng, -0.4, 0.4),
          rand(rng, 0.8, 1.6),
          rand(rng, -0.4, 0.4),
          rand(rng, 0.9, 1.4),
          col,
          rand(rng, 0.9, 1.6),
          -0.3,
          0.5,
        );
        break;
      case 'burn':
      case 'storm':
        p.emit(
          x,
          0.1,
          z,
          rand(rng, -0.3, 0.3),
          rand(rng, 2, 4.5),
          rand(rng, -0.3, 0.3),
          rand(rng, 0.4, 0.8),
          col,
          rand(rng, 0.35, 0.7),
          -0.8,
          0,
        );
        break;
      case 'root':
        p.emit(x, 0.08, z, 0, rand(rng, 0.4, 1.2), 0, 0.6, col, rand(rng, 0.3, 0.55), 1.5, 0);
        break;
      case 'push': {
        // Along a line: down the line; in a zone: outward.
        let ux = c.dirX;
        let uz = c.dirZ;
        if (c.shape === 'zone') {
          const d = Math.hypot(dx, dz) || 1;
          ux = dx / d;
          uz = dz / d;
        }
        p.emit(x, rand(rng, 0.2, 1.2), z, ux * 7, 0.3, uz * 7, 0.4, col, rand(rng, 0.25, 0.45), 0, 0);
        break;
      }
      case 'pull':
        p.emit(
          x,
          rand(rng, 0.1, 2.2),
          z,
          -dz * 1.6 - dx * 0.6,
          rand(rng, 0.5, 1.5),
          dx * 1.6 - dz * 0.6,
          0.55,
          col,
          rand(rng, 0.3, 0.55),
          0,
          0,
        );
        break;
    }
  }
}
