import type { ZoneId } from '@crossfire/shared/heroes';
import { groundY } from '../ground';
import { TUNING } from '@crossfire/shared/tuning';
import * as THREE from 'three';
import { Q } from '../palette';
import { TerrainEdge } from '../terrainEdge';
import type { Emitter } from '../zoneFx';
import type { LookTextures } from './types';
import {
  crackSpread,
  lookOpacity,
  particleCount,
  rockHeight,
  rockLandsAt,
  telegraphRadius,
} from './timeline';

const L = TUNING.client.qLooks;
const R = TUNING.zones.radius;
const TAU = Math.PI * 2;
const CLOUDS = 7;
const PLUSES = 6;

/** Each zone's edge colour: the outer ring and the tick ring. */
const EDGE: Record<ZoneId, number> = {
  fire: Q.brightFire,
  flashpoint: Q.red,
  earth: Q.earth,
  rockfall: Q.earth,
  water: Q.ice,
  rain: Q.heal,
  air: Q.white,
  storm: Q.white,
};

/** Flat on the ground, 2 × 2, so a scale is a radius. */
const discGeo = new THREE.PlaneGeometry(2, 2);
const edgeGeo = new THREE.RingGeometry(R - 0.14, R, 72);
const funnelGeo = new THREE.CylinderGeometry(R * 0.93, 0.45, 4.6, 28, 1, true);
const rockGeo = new THREE.DodecahedronGeometry(1, 0);

/** A rock's spot in the zone (a golden-angle spread) and its size. */
function rockSpot(i: number): { x: number; z: number; size: number } {
  const r = (R - 0.5) * Math.sqrt((i + 0.5) / L.rocks);
  const a = i * 2.39996;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, size: 0.45 + ((i * 5) % 4) * 0.09 };
}
const SPOTS = Array.from({ length: L.rocks }, (_, i) => rockSpot(i));

type Mat = THREE.MeshBasicMaterial;

/**
 * One zone's picture (stage H3v): every part for every zone is built once; `show` picks the zone's
 * parts. The edge ring sits on the real radius for as long as the zone works.
 */
export class ZoneLook {
  readonly group = new THREE.Group();
  /** A Rockfall rock hit the ground at (x, z). */
  onLand: ((x: number, z: number) => void) | null = null;

  private readonly edge: THREE.Mesh<THREE.BufferGeometry, Mat>;
  /** Stage 6b2: the edge over both levels where the zone crosses a cliff or a ramp's side. */
  private readonly terrain = new TerrainEdge();
  private readonly ticks: THREE.Mesh<THREE.BufferGeometry, Mat>;
  private readonly tele: THREE.Mesh<THREE.BufferGeometry, Mat>;
  /** Dark ground: normal blending (the additive layers can't darken). */
  private readonly scorch: THREE.Mesh<THREE.BufferGeometry, Mat>;
  private readonly cracks: THREE.Mesh<THREE.BufferGeometry, Mat>;
  private readonly heat: THREE.Mesh<THREE.BufferGeometry, Mat>;
  private readonly dust: THREE.Mesh<THREE.BufferGeometry, Mat>;
  private readonly spiral: THREE.Mesh<THREE.BufferGeometry, Mat>;
  private readonly ripple: THREE.Mesh<THREE.BufferGeometry, Mat>;
  private readonly funnel: THREE.Mesh<THREE.BufferGeometry, Mat>;
  private readonly rocks = new THREE.Group();
  private readonly shadows = new THREE.Group();
  private readonly cloud = new THREE.Group();
  private readonly plus = new THREE.Group();
  private id: ZoneId = 'fire';
  private landed = 0;
  private fresh = true;

  /** `tex` null: untextured (unit tests have no canvas). */
  constructor(tex: LookTextures | null) {
    const flat = (name: string, map: THREE.Texture | undefined, color: number, y: number, dark = false) => {
      const mat = new THREE.MeshBasicMaterial({
        map: map ?? null,
        color,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh<THREE.BufferGeometry, Mat>(discGeo, mat);
      m.name = name;
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      m.scale.setScalar(R);
      this.group.add(m);
      return m;
    };
    this.scorch = flat('scorch', tex?.scorch, 0x000000, 0.03, true);
    this.dust = flat('dust', tex?.glow, 0x000000, 0.035, true);
    this.heat = flat('heat', tex?.glow, Q.fire, 0.045);
    this.cracks = flat('cracks', tex?.cracks, Q.fire, 0.05);
    this.spiral = flat('spiral', tex?.spiral, Q.air, 0.055);
    this.ripple = flat('ripple', tex?.ripple, Q.water, 0.05);
    this.ticks = flat('ticks', tex?.ticks, Q.white, 0.065);
    this.tele = flat('tele', tex?.ticks, Q.white, 0.075);

    this.edge = new THREE.Mesh(
      edgeGeo,
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    );
    this.edge.name = 'edge';
    this.edge.rotation.x = -Math.PI / 2;
    this.edge.position.y = 0.07;

    this.funnel = new THREE.Mesh(
      funnelGeo,
      new THREE.MeshBasicMaterial({
        map: tex?.wind ?? null,
        color: Q.air,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.funnel.name = 'funnel';
    this.funnel.position.y = 2.3;

    const rockMat = new THREE.MeshStandardMaterial({ color: Q.rock, roughness: 1, flatShading: true });
    const shadowMat = new THREE.MeshBasicMaterial({
      map: tex?.glow ?? null,
      color: 0x000000,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    for (const s of SPOTS) {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.scale.set(s.size, s.size * 0.8, s.size);
      rock.rotation.set(s.x, s.z, s.size);
      rock.position.set(s.x, 0, s.z);
      this.rocks.add(rock);
      const shadow = new THREE.Mesh(discGeo, shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(s.x, 0.04, s.z);
      this.shadows.add(shadow);
    }
    this.rocks.name = 'rocks';
    this.shadows.name = 'shadows';

    const cloudMat = new THREE.SpriteMaterial({
      map: tex?.cloud ?? null,
      color: Q.cloud,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    for (let i = 0; i < CLOUDS; i++) {
      const s = new THREE.Sprite(cloudMat);
      s.scale.setScalar(3.2);
      this.cloud.add(s);
    }
    this.cloud.name = 'cloud';

    for (let i = 0; i < PLUSES; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex?.plus ?? null,
          color: TUNING.client.healPlus.color,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      s.scale.setScalar(TUNING.client.healPlus.size);
      this.plus.add(s);
    }
    this.plus.name = 'plus';

    this.group.add(
      this.edge,
      this.terrain.mesh,
      this.funnel,
      this.rocks,
      this.shadows,
      this.cloud,
      this.plus,
    );
    this.group.visible = false;
  }

  /** The edge ring's outer radius as drawn (m). */
  get edgeRadius(): number {
    return R * this.edge.scale.x;
  }

  /** The visible parts beyond the edge and tick rings every zone has. */
  parts(): string[] {
    return this.group.children
      .filter((c) => c.visible && c !== this.edge && c !== this.ticks && c !== this.tele)
      .map((c) => c.name);
  }

  show(id: ZoneId): void {
    this.id = id;
    this.fresh = true;
    this.group.visible = true;
    this.scorch.visible = id === 'fire' || id === 'flashpoint';
    this.heat.visible = id === 'fire';
    this.cracks.visible = id === 'fire' || id === 'flashpoint' || id === 'earth';
    this.dust.visible = id === 'earth';
    this.spiral.visible = this.funnel.visible = id === 'air';
    this.ripple.visible = id === 'water' || id === 'rain';
    this.rocks.visible = this.shadows.visible = id === 'rockfall';
    this.cloud.visible = id === 'storm';
    this.plus.visible = id === 'rain';
    this.edge.material.color.setHex(EDGE[id]);
    this.ticks.material.color.setHex(EDGE[id]);
    this.tele.material.color.setHex(EDGE[id]);
    this.cracks.material.color.setHex(id === 'flashpoint' ? Q.red : id === 'earth' ? Q.earth : Q.fire);
    this.ripple.material.color.setHex(id === 'rain' ? Q.rain : Q.water);
  }

  /** One frame. `age` and `remaining` (s) are the zone's; `clock` drives the flicker (s). */
  update(
    x: number,
    z: number,
    age: number,
    remaining: number,
    fused: boolean,
    dt: number,
    clock: number,
  ): void {
    const gy = groundY(x, z);
    this.group.position.set(x, gy, z);
    // A zone met halfway (a reconnect): the rocks already down stay down, silently.
    if (this.fresh) {
      this.fresh = false;
      this.landed = 0;
      while (this.landed < L.rocks && rockLandsAt(this.landed) < age - dt) this.landed++;
    }
    const on = lookOpacity(remaining, fused);
    const flicker = 0.85 + 0.15 * Math.sin(clock * 9) + 0.05 * Math.sin(clock * 24.3);
    this.edge.material.opacity = 0.85 * on;
    this.terrain.copy(this.edge.material);
    this.edge.visible = !this.terrain.circle(x, z, R, TUNING.client.plateau.edge.width, x, gy, z);
    this.ticks.material.opacity = 0.6 * on;
    this.ticks.rotation.z = age * 0.25;
    const tele = telegraphRadius(age);
    this.tele.visible = tele > 0;
    this.tele.scale.setScalar(tele || R);
    this.tele.material.opacity = 0.9 * on;

    switch (this.id) {
      case 'fire':
        this.scorch.material.opacity = 0.6 * on;
        this.heat.material.opacity = 0.35 * on * flicker;
        this.cracks.material.opacity = 0.85 * on * flicker;
        this.cracks.rotation.z = age * 0.07;
        break;
      case 'flashpoint':
        this.scorch.material.opacity = 0.85 * on;
        this.cracks.material.opacity = 0.55 * on * (0.85 + 0.15 * Math.sin(clock * 6));
        this.cracks.rotation.z = age * -0.05;
        break;
      case 'earth':
        this.dust.material.opacity = 0.3 * on;
        this.cracks.scale.setScalar(R * crackSpread(age));
        this.cracks.material.opacity = (0.8 + 0.15 * Math.sin(clock * 5)) * on;
        break;
      case 'water':
        this.ripple.material.opacity = 0.55 * on;
        // A slow ripple pulse, running outwards.
        this.ripple.scale.setScalar(R * (0.8 + 0.2 * ((age / L.rippleSec) % 1)));
        break;
      case 'rain':
        this.ripple.material.opacity = 0.35 * on;
        this.ripple.scale.setScalar(R * (0.4 + 0.6 * ((age / L.rainPulseSec) % 1)));
        for (let i = 0; i < PLUSES; i++) {
          const s = this.plus.children[i] as THREE.Sprite;
          const k = (age * 0.9 + i / PLUSES) % 1;
          const a = i * 2.39996;
          const r = (R - 0.7) * Math.sqrt((i + 0.5) / PLUSES);
          s.position.set(Math.cos(a) * r, 0.7 + k * 1.1, Math.sin(a) * r);
          s.material.opacity = Math.sin(k * Math.PI) * on;
        }
        break;
      case 'air':
        this.spiral.material.opacity = 0.75 * on;
        this.spiral.rotation.z -= dt * 3;
        this.funnel.material.opacity = 0.65 * on;
        this.funnel.rotation.y += dt * L.funnelSpin;
        break;
      case 'storm':
        for (let i = 0; i < CLOUDS; i++) {
          const s = this.cloud.children[i] as THREE.Sprite;
          const a = (i / CLOUDS) * TAU + age * 0.25;
          const r = i === 0 ? 0 : 1.6;
          s.position.set(Math.cos(a) * r, L.cloudY + (i % 2) * 0.3, Math.sin(a) * r);
          // One material for the seven.
          s.material.opacity = 0.4 * on * Math.min(1, age / 0.4);
        }
        break;
      case 'rockfall':
        this.updateRocks(x, z, age, remaining, fused);
        break;
    }
  }

  hide(): void {
    this.group.visible = false;
    this.cracks.scale.setScalar(R);
  }

  private updateRocks(x: number, z: number, age: number, remaining: number, fused: boolean): void {
    // At the end they sink into the ground.
    const sink = (1 - lookOpacity(remaining, fused)) * 1.2;
    for (let i = 0; i < L.rocks; i++) {
      const rock = this.rocks.children[i]!;
      const shadow = this.shadows.children[i]!;
      const y = rockHeight(i, age);
      rock.visible = shadow.visible = y !== null;
      if (y === null) continue;
      rock.position.y = y - sink;
      const near = 1 - (y - L.rockRestY) / (L.rockFromY - L.rockRestY);
      shadow.scale.setScalar(SPOTS[i]!.size * (0.4 + 0.9 * near));
    }
    while (this.landed < L.rocks && rockLandsAt(this.landed) <= age) {
      const s = SPOTS[this.landed++]!;
      this.onLand?.(x + s.x, z + s.z);
    }
  }
}

/** What a cast needs besides particles. */
export interface Flasher {
  flash(x: number, y: number, z: number, color: number, peak: number, dur: number): void;
}

const BEAT: Record<ZoneId, { color: number; sparks: number; speed: number; light: number }> = {
  fire: { color: Q.brightFire, sparks: 40, speed: 5, light: 70 },
  flashpoint: { color: Q.red, sparks: 36, speed: 5, light: 60 },
  earth: { color: Q.dust, sparks: 60, speed: 3, light: 35 },
  rockfall: { color: Q.dust, sparks: 12, speed: 2, light: 0 },
  water: { color: Q.water, sparks: 20, speed: 4, light: 40 },
  rain: { color: Q.rain, sparks: 16, speed: 3, light: 0 },
  air: { color: Q.air, sparks: 24, speed: 4, light: 25 },
  storm: { color: Q.ice, sparks: 16, speed: 3, light: 0 },
};

/**
 * The cast itself, which plays as the server hits: a burst of particles and a light flash.
 * `scale`: the tier's particle factor. Returns the camera shake (m): only Quake has one.
 */
export function castBeat(
  id: ZoneId,
  p: Emitter,
  lights: Flasher,
  x: number,
  z: number,
  scale: number,
): number {
  const b = BEAT[id];
  const n = particleCount(b.sparks, scale);
  for (let i = 0; i < n; i++) {
    // Golden-angle spread, so no random numbers and no clumps.
    const a = i * 2.39996;
    const k = 0.35 + 0.65 * ((i * 0.618) % 1);
    p.emit(
      x + Math.cos(a) * R * 0.2,
      0.3,
      z + Math.sin(a) * R * 0.2,
      Math.cos(a) * b.speed * k,
      b.speed * 0.6 * (1 - k * 0.5),
      Math.sin(a) * b.speed * k,
      0.8,
      b.color,
      0.7,
      id === 'earth' ? -0.2 : 4,
      1.4,
    );
  }
  if (b.light > 0) lights.flash(x, 1.8, z, b.color, b.light, 0.4);
  return id === 'earth' ? L.quakeShake : 0;
}
