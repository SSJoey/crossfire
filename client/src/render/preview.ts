import * as THREE from 'three';
import { ELEMENT_COLOR, HEROES, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { debugView } from '../debug';
import type { Models } from './assets';
import { HERO_ANIM, HERO_CLIP } from './clips';
import { attackDue, previewYaw } from './previewTiming';
import { pixelRatioFor, TIERS, type Tier } from './tiers';
import { makeUnit, type Animator } from './units';

/**
 * The pick screen's hero preview (stage 2f.2, NOTES.md 2026-11-18): one small canvas of its own,
 * the idle loop with a slow turn and the attack clip every few seconds. It follows the graphics
 * tier (Low: no shadows, pixel ratio 1) and draws only between start() and stop(), which the
 * lobby calls. One unit per hero is cloned the first time it is shown and kept.
 */

interface Unit {
  holder: THREE.Group;
  anim: Animator;
}

export class HeroPreview {
  readonly canvas = document.createElement('canvas');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sun: THREE.DirectionalLight;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly units = new Map<HeroId, Unit>();
  private models: Models | null = null;
  private hero: HeroId | null = null;
  private unit: Unit | null = null;
  private tier: Tier = 'medium';
  private raf = 0;
  private running = false;
  private last = 0;
  /** Time since this hero was shown (s): the turn and the attack beat restart on a new pick. */
  private t = 0;

  constructor() {
    const p = TUNING.client.preview;
    this.canvas.id = 'hero-preview';
    this.canvas.style.width = `${p.width}px`;
    this.canvas.style.height = `${p.height}px`;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);

    this.camera = new THREE.PerspectiveCamera(p.fov, p.width / p.height, 0.1, 30);
    this.camera.position.set(0, p.camHeight, p.camDistance);
    this.camera.lookAt(0, p.lookHeight, 0);

    this.scene.add(new THREE.HemisphereLight(0xd6e6ff, 0x3a2f22, 1.3));
    this.sun = new THREE.DirectionalLight(0xffefd2, 2.4);
    this.sun.position.set(2.5, 5, 3);
    this.sun.shadow.mapSize.set(512, 512);
    Object.assign(this.sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 12 });
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.sun.target);

    // A dark disc to stand on (it takes the shadow), and a thin element-coloured edge.
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 40),
      new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.12, 48), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    this.scene.add(ground, ring);
    this.setTier(this.tier);
  }

  setModels(models: Models): void {
    this.models = models;
    if (this.hero) {
      const id = this.hero;
      this.hero = null;
      this.show(id);
    }
  }

  /** Shows a hero (before the models load, it is remembered and shown when they arrive). */
  show(id: HeroId): void {
    if (this.hero === id && this.unit) return;
    this.hero = id;
    debugView().preview.hero = this.models ? id : '';
    this.ringMat.color.setHex(ELEMENT_COLOR[HEROES[id].element]);
    if (!this.models) return;
    if (this.unit) this.scene.remove(this.unit.holder);
    let u = this.units.get(id);
    if (!u) {
      const made = makeUnit(this.models.heroes[id]);
      made.model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = TIERS[this.tier].shadows;
      });
      u = { holder: made.holder, anim: made.anim };
      this.units.set(id, u);
    }
    this.unit = u;
    this.scene.add(u.holder);
    this.t = 0;
    u.holder.rotation.y = 0;
    u.anim.play(HERO_CLIP.idle, { fade: 0 });
  }

  setTier(tier: Tier): void {
    this.tier = tier;
    const s = TIERS[tier].shadows;
    this.renderer.shadowMap.enabled = s;
    this.sun.castShadow = s;
    // Shadow maps are compiled into materials: force a recompile (as Scene.applyTier does).
    this.scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!mat) return;
      for (const m of Array.isArray(mat) ? mat : [mat]) m.needsUpdate = true;
    });
    for (const u of this.units.values()) {
      u.holder.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = s;
      });
    }
    const p = TUNING.client.preview;
    const pr = pixelRatioFor(tier, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(p.width, p.height, false);
    const dv = debugView().preview;
    dv.shadows = s;
    dv.pixelRatio = pr;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (document.hidden || !this.unit || !this.hero) return;
    const p = TUNING.client.preview;
    const prev = this.t;
    this.t += dt;
    const u = this.unit;
    if (attackDue(prev, this.t, p.attackEverySec)) u.anim.play(HERO_ANIM[this.hero].attack, { once: true });
    else if (!u.anim.busy && u.anim.current !== HERO_CLIP.idle) u.anim.play(HERO_CLIP.idle);
    u.anim.update(dt);
    u.holder.rotation.y = previewYaw(this.t, p.turnSec);
    this.renderer.render(this.scene, this.camera);
    debugView().preview.frames++;
  };
}
