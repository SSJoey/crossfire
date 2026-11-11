import * as THREE from 'three';
import { ELEMENT_COLOR, HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { auraRadius, auraStyle, type AuraStyle } from '../hud/auras';

/**
 * Aura rings (stage 1d.3, NOTES.md 2026-11-11): a faint ground ring at each hero's aura radius
 * in its element colour, one animated style per aura. Placeholders; the 1g art pass puts a
 * per-player pattern on top. No particles.
 */

/** The shader clock wraps here: a whole number of every period (1.2 s ripples, 2.4 s pulse, 8 s turn). */
const WRAP_SEC = 1200;

/** The next shader time: `dt` is 0 while paused, so the rings freeze with everything else. */
export function auraTime(t: number, dt: number): number {
  const n = t + dt;
  return n >= WRAP_SEC ? n - WRAP_SEC : n;
}

const PULSE = TUNING.client.aura.pulse;

/** The pulse factor at shader time `t`: 1 at each period start, `low` halfway. The shader mirrors this. */
export function auraPulse(t: number, p: typeof PULSE = PULSE): number {
  const c = 0.5 + 0.5 * Math.cos((2 * Math.PI * t) / p.periodSec);
  return p.low + (1 - p.low) * c;
}

const STYLE_INDEX: Readonly<Record<AuraStyle, number>> = { heat: 0, bulwark: 1, wellspring: 2, gust: 3 };

const VERT = /* glsl */ `
varying vec2 vP;
uniform float radius;
void main() {
  vP = (uv - 0.5) * 2.0 * (radius + 0.3);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
varying vec2 vP;
uniform float radius;
uniform float time;
uniform float opacity;
uniform int style;
uniform vec3 color;
uniform float pulsePeriod;
uniform float pulseLow;
uniform float pulseFill;
const float TAU = 6.28318530718;

// 1 on a band of width w just inside the radius r, soft at both edges.
float band(float d, float r, float w) {
  return 1.0 - smoothstep(0.0, w * 0.5, abs(d - (r - w * 0.5)));
}

void main() {
  float d = length(vP);
  if (d > radius + 0.05) discard;
  float a = atan(vP.y, vP.x);
  float k = 0.0;
  if (style == 0) {
    // Heat: a flickering band and a soft glow that fades toward the hero.
    float flick = 0.7 + 0.3 * sin(time * 13.0 + a * 5.0) * sin(time * 7.3 - a * 3.0);
    k = band(d, radius, 0.2) * flick + 0.35 * pow(d / radius, 2.0);
  } else if (style == 1) {
    // Bulwark: a thick, still band cut into 8 stone blocks.
    float f = fract(a / TAU * 8.0);
    k = band(d, radius, 0.38) * step(0.05, f) * step(f, 0.95) * 1.1;
  } else if (style == 2) {
    // Wellspring: a thin edge, and ripples growing out to it every 1.2 s.
    float ph = fract(time / 1.2);
    k = 0.6 * band(d, radius, 0.1) + band(d, ph * radius, 0.14) * (1.0 - ph);
  } else {
    // Gust: 16 dashes turning once every 8 s.
    float f = fract((a + time * TAU / 8.0) / TAU * 16.0);
    k = band(d, radius, 0.15) * step(0.45, f);
  }
  // Soft pulse over the whole aura (auraPulse in auras.ts): a faint fill plus the style, breathing.
  float pulse = pulseLow + (1.0 - pulseLow) * (0.5 + 0.5 * cos(TAU * time / pulsePeriod));
  k = (k + pulseFill * smoothstep(0.0, radius, d)) * pulse;
  float alpha = k * opacity;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(color, alpha);
}
`;

/** One hero's aura ring. */
export class AuraRing {
  readonly mesh: THREE.Mesh;
  readonly style: AuraStyle;
  private readonly mat: THREE.ShaderMaterial;

  constructor(hero: HeroId) {
    this.style = auraStyle(hero);
    const r = auraRadius(hero);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        radius: { value: r },
        time: { value: 0 },
        opacity: { value: TUNING.client.aura.opacity },
        style: { value: STYLE_INDEX[this.style] },
        color: { value: new THREE.Color(ELEMENT_COLOR[HEROES[hero].element]) },
        pulsePeriod: { value: PULSE.periodSec },
        pulseLow: { value: PULSE.low },
        pulseFill: { value: PULSE.fill },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const size = 2 * (r + 0.3);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), this.mat);
    this.mesh.rotation.x = -Math.PI / 2;
    // Under the hero's own glow and the ground rings.
    this.mesh.position.y = 0.025;
    this.mesh.renderOrder = -1;
  }

  /** Advances the animation (`dt` = 0 while paused). */
  update(dt: number): void {
    const u = this.mat.uniforms.time!;
    u.value = auraTime(u.value as number, dt);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
