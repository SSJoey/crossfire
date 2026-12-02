import * as THREE from 'three';
import { ELEMENT_COLOR, HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { auraRadius, auraStyle, type AuraStyle } from '../hud/auras';

/**
 * Aura rings (stage 1d.3, NOTES.md 2026-11-11): a faint ground ring at each hero's aura radius
 * in its element colour, one animated style per aura, and (stage 1g.1) the player's own motif
 * on top. No particles.
 */

/**
 * The shader clock wraps here: a whole number of every period (1.2 s ripples, 2.4 s pulse, 8 s turn;
 * stage 2c.3: Fury's 0.67 s flare, Quicksand's 2.4 s spiral, Mist's 5/8/10 s drift, Farsight's 2 s sweep).
 */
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

const MOTIF = TUNING.client.auraMotif;

/**
 * The per-player motif (stage 1g.1, NOTES.md 2026-11-12): one per colour slot, in colour order
 * dots, chevrons, crosses, triangles, diamonds, waves, stars, crescents. Out of range: the first.
 */
export function auraMotif(colorIndex: number): number {
  return Number.isInteger(colorIndex) && colorIndex >= 0 && colorIndex < 8 ? colorIndex : 0;
}

/** How far the motifs have turned at shader time `t` (rad). The shader mirrors this. */
export function motifAngle(t: number): number {
  return (2 * Math.PI * t) / MOTIF.turnSec;
}

const STYLE_INDEX: Readonly<Record<AuraStyle, number>> = {
  kindling: 0,
  bulwark: 1,
  wellspring: 2,
  gust: 3,
  // Stage 2c.3.
  kindledFury: 4,
  prospector: 5,
  mist: 6,
  piercing: 7,
};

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
uniform int motif;
uniform float motifCount;
uniform float motifAt;
uniform float motifSize;
uniform float motifTurn;
uniform float motifOpacity;
const float TAU = 6.28318530718;

// Signed distance to one motif, in its own cell (x along the ring, y outward; about ±1).
float motifSdf(vec2 q, int m) {
  vec2 a = abs(q);
  if (m == 0) return length(q) - 0.5;
  if (m == 1) return max(abs(q.y + 0.2 - a.x * 0.9) - 0.16, a.x - 0.65);
  if (m == 2) return min(max(a.x - 0.62, a.y - 0.16), max(a.x - 0.16, a.y - 0.62));
  if (m == 3) {
    // Equilateral triangle pointing outward.
    const float k = 1.7320508;
    vec2 p = vec2(a.x, -q.y + 0.1);
    p.x = p.x - 0.6;
    p.y = p.y + 0.6 / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
    p.x -= clamp(p.x, -1.2, 0.0);
    return -length(p) * sign(p.y);
  }
  if (m == 4) return (a.x + a.y - 0.62) * 0.7071;
  if (m == 5) return max(abs(q.y - 0.25 * sin(q.x * 5.0)) - 0.13, a.x - 0.75);
  if (m == 6) return sqrt(a.x) + sqrt(a.y) - 0.78;
  return max(length(q) - 0.55, -(length(q - vec2(0.24, 0.12)) - 0.45));
}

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
    // Kindling (was Heat): a flickering band and a soft glow that fades toward the hero.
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
  } else if (style == 3) {
    // Gust: 16 dashes turning once every 8 s.
    float f = fract((a + time * TAU / 8.0) / TAU * 16.0);
    k = band(d, radius, 0.15) * step(0.45, f);
  } else if (style == 4) {
    // Kindled fury (was Fury, 2c.3): 12 jagged teeth pointing inward from the edge, flaring together.
    float f = abs(fract(a / TAU * 12.0) - 0.5) * 2.0;
    float tooth = radius - 0.55 * (1.0 - f);
    float flare = 0.75 + 0.25 * sin(time * TAU * 1.5);
    k = (step(tooth, d) * step(d, radius) * 0.8 + band(d, radius, 0.1) * 0.6) * flare;
  } else if (style == 5) {
    // Prospector (was Quicksand, 2c.3): 3 spiral arms drawn slowly inward, one turn every 2.4 s.
    float sp = fract((a / TAU) * 3.0 + d / radius * 1.5 + time / 2.4);
    k = 0.6 * band(d, radius, 0.12) + 0.55 * smoothstep(0.2, 0.5, d / radius) * (1.0 - smoothstep(0.0, 0.18, abs(sp - 0.5)));
  } else if (style == 6) {
    // Mist (2c.3): soft drifting blobs over a thin edge.
    float n = sin(vP.x * 1.7 + time * TAU / 8.0) * sin(vP.y * 1.9 - time * TAU / 10.0)
      + 0.5 * sin((vP.x + vP.y) * 2.3 + time * TAU / 5.0);
    k = 0.45 * band(d, radius, 0.08) + 0.35 * smoothstep(0.3, 1.2, n) * smoothstep(0.0, 0.4, d / radius);
  } else {
    // Piercing winds (was Farsight, 2c.3): two thin rings sweeping outward every 2 s, plus 4 tick marks.
    float ph = fract(time / 2.0);
    float ticks = step(0.94, abs(cos(a * 2.0)));
    k = 0.5 * band(d, radius, 0.08) + 0.7 * band(d, ph * radius, 0.06) + 0.5 * band(d, fract(ph + 0.5) * radius, 0.06)
      + 0.7 * ticks * band(d, radius, 0.4);
  }
  // The player's motif (1g.1): a ring of small shapes turning round the hero.
  if (motif >= 0) {
    float sector = TAU / motifCount;
    float rel = a - time * TAU / motifTurn;
    float ac = (floor(rel / sector) + 0.5) * sector;
    float da = rel - ac;
    vec2 q = vec2(d * sin(da), d * cos(da) - motifAt * radius) / motifSize;
    k += motifOpacity * (1.0 - smoothstep(0.0, 0.12, motifSdf(q, motif)));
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
        motif: { value: -1 },
        motifCount: { value: MOTIF.count },
        motifAt: { value: MOTIF.at },
        motifSize: { value: MOTIF.size },
        motifTurn: { value: MOTIF.turnSec },
        motifOpacity: { value: MOTIF.opacity },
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

  /** The player's motif from their colour slot (stage 1g.1). */
  setMotif(colorIndex: number): void {
    (this.mat.uniforms.motif as { value: number }).value = auraMotif(colorIndex);
  }

  /** The motif drawn, or -1 before the player's colour is known (debug view). */
  get motif(): number {
    return (this.mat.uniforms.motif as { value: number }).value;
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
