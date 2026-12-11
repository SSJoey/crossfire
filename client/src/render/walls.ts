import * as THREE from 'three';
import { groundY } from './ground';
import { TUNING } from '@crossfire/shared/tuning';

/**
 * Zephyr's Wind wall (stage 2c.3): a standing translucent sheet from (x1, z1) to (x2, z2), with
 * gusts streaming along it. Pooled by the game; fixed in place, only its time left changes.
 */

const K = TUNING.client.heroE;

/** The wall's opacity factor from its time left: full, then fading out over `wallFadeSec`. */
export function wallFade(remaining: number): number {
  if (!(remaining > 0)) return 0;
  return Math.min(1, remaining / K.wallFadeSec);
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
varying vec2 vUv;
uniform vec3 color;
uniform float opacity;
uniform float time;
uniform float len;
void main() {
  // Streaks running along the wall, brighter low down, soft at both ends and the top.
  float x = vUv.x * len;
  float s = 0.5 + 0.5 * sin(x * 3.0 - time * 9.0 + vUv.y * 6.0);
  float streak = smoothstep(0.55, 1.0, s);
  float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(0.0, 0.08, 1.0 - vUv.x);
  float top = 1.0 - smoothstep(0.55, 1.0, vUv.y);
  float a = (0.35 + 0.65 * streak) * ends * top * opacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(color, a);
}
`;

const geo = new THREE.PlaneGeometry(1, 1);
// Bottom edge on the ground.
geo.translate(0, 0.5, 0);

export class WallMesh {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color(K.wallColor) },
        opacity: { value: K.wallOpacity },
        time: { value: 0 },
        len: { value: TUNING.heroes.zephyr.utility.length },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.visible = false;
  }

  /** Stands the wall between its two ends. */
  place(x1: number, z1: number, x2: number, z2: number): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    this.mesh.position.set((x1 + x2) / 2, groundY((x1 + x2) / 2, (z1 + z2) / 2), (z1 + z2) / 2);
    // The plane faces +Z; turn it so its width runs along the wall.
    this.mesh.rotation.set(0, -Math.atan2(dz, dx), 0);
    this.mesh.scale.set(Math.max(0.01, len), K.wallHeight, 1);
    (this.mat.uniforms.len as { value: number }).value = len;
  }

  /** Advances the streaks (`dt` 0 while paused) and fades by the time left. */
  update(dt: number, remaining: number): void {
    const u = this.mat.uniforms.time as { value: number };
    u.value = (u.value + dt) % 600;
    (this.mat.uniforms.opacity as { value: number }).value = K.wallOpacity * wallFade(remaining);
  }
}
