import * as THREE from 'three';
import { groundY } from './ground';
import { Fall } from './fall';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ELEMENT_COLOR, HEROES, heroKit, type HeroId } from '@crossfire/shared/heroes';
import { auraAttackInterval } from '@crossfire/shared/rules/auras';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_FX, type EnemyKind, type HeroStatus } from '@crossfire/shared/types';
import type { EnemyStateName } from '../net/state';
import type { AuraStyle } from '../hud/auras';
import type { ModelSet } from './assets';
import { AuraRing } from './auras';
import { auraRadius } from '../hud/auras';
import { TerrainEdge } from './terrainEdge';
import { CRATE_ANIM, HERO_ANIM, HERO_CLIP, SKELETON_CLIP } from './clips';
import { slamFrac, summonCrossed, telegraphFrac, walkTimeScale } from './enemyView';
import { statusGlow } from './fx';
import { tellGlow } from './lobs';

interface PlayOptions {
  once?: boolean;
  fade?: number;
  timeScale?: number;
}

/** One mixer per unit; clips are shared between all units of a rig. */
export class Animator {
  readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private cur: THREE.AnimationAction | null = null;
  private curName = '';
  private oneShotLeft = 0;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const c of clips) this.actions.set(c.name, this.mixer.clipAction(c));
  }

  get current(): string {
    return this.curName;
  }

  /** True while a one-shot clip is still playing. */
  get busy(): boolean {
    return this.oneShotLeft > 0;
  }

  duration(name: string): number {
    return this.actions.get(name)?.getClip().duration ?? 0;
  }

  play(name: string, { once = false, fade = 0.15, timeScale = 1 }: PlayOptions = {}): void {
    const a = this.actions.get(name);
    if (!a) return;
    if (this.cur === a && !once) {
      a.timeScale = timeScale;
      return;
    }
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.timeScale = timeScale;
    a.enabled = true;
    a.setEffectiveWeight(1);
    if (this.cur && this.cur !== a && fade > 0) a.crossFadeFrom(this.cur, fade, false);
    else if (this.cur && this.cur !== a) this.cur.stop();
    a.play();
    this.cur = a;
    this.curName = name;
    this.oneShotLeft = once ? a.getClip().duration / timeScale : 0;
  }

  update(dt: number): void {
    if (this.oneShotLeft > 0) this.oneShotLeft = Math.max(0, this.oneShotLeft - dt);
    this.mixer.update(dt);
  }

  stopAll(): void {
    this.mixer.stopAllAction();
    this.cur = null;
    this.curName = '';
    this.oneShotLeft = 0;
  }
}

export function makeUnit(set: ModelSet): { holder: THREE.Group; model: THREE.Object3D; anim: Animator } {
  const model = cloneSkinned(set.scene);
  model.scale.setScalar(set.scale);
  const holder = new THREE.Group();
  holder.add(model);
  return { holder, model, anim: new Animator(model, set.clips) };
}

function setCastShadow(root: THREE.Object3D, on: boolean): void {
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = on;
  });
}

function flatRing(inner: number, outer: number, mat: THREE.Material, segments = 48): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, segments), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  return m;
}

/** Stage 6b1: the pale outline round a unit on the raised ground, in Overview (NOTES.md). */
const topMat = new THREE.MeshBasicMaterial({
  color: TUNING.client.plateau.outlineColor,
  transparent: true,
  opacity: 0.9,
  depthWrite: false,
  toneMapped: false,
});

/** Shared hero ring geometry and materials. */
const youMat = new THREE.MeshBasicMaterial({
  color: 0xf2c14e,
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
  toneMapped: false,
});

const MOVING_SPEED = 0.6;
const TRAIL = 3;

const auraGeo = new THREE.CircleGeometry(0.75, 32);
const shellGeo = new THREE.CylinderGeometry(0.78, 0.78, 1.9, 20, 1, true);

function glowMat(glow: THREE.Texture, color: number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    map: glow,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/** What the hero last did, as synced in `HeroState.act`. */
/** Acts the client animates (stage 1d.2 adds R, a gun shot and a mortar call). */
/** Stage 3d adds a rocket shot and a magnet pull (shown with the gun and mortar clips). */
export type HeroActName = 'attack' | 'q' | 'e' | 'r' | 'gun' | 'mortar' | 'u' | 'rocket' | 'magnet';

const HERO_ACTS: readonly string[] = ['attack', 'q', 'e', 'r', 'gun', 'mortar', 'u', 'rocket', 'magnet'];

export function isHeroAct(a: string): a is HeroActName {
  return HERO_ACTS.includes(a);
}

/**
 * A hero: model, animation from its synced status and actions, its element aura and ground
 * markers, and the placeholder E visuals (stone shell, dash trail).
 */
export class HeroUnit {
  readonly holder: THREE.Group;
  readonly hero: HeroId;
  private readonly anim: Animator;
  private readonly model: THREE.Object3D;
  private readonly youRing: THREE.Mesh;
  /** Stage 1f.2: the player-colour ring (every hero). */
  private readonly colorRing: THREE.Mesh;
  /** Stage 6b1: Overview's pale outline for a hero on the Plateau's raised ground. */
  private readonly topRing: THREE.Mesh;
  private overviewOn = false;
  private readonly colorMat: THREE.MeshBasicMaterial;
  private status: HeroStatus = 'standing';
  private readonly last = new THREE.Vector2();
  private speed = 0;
  private time = 0;
  private hasPos = false;
  private readonly aura: THREE.Mesh;
  /** The aura ring at its full radius (stage 1d.3). */
  private readonly auraRing: AuraRing;
  /** Stage 6b2: the aura's edge over both levels where it crosses a cliff or a ramp's side. */
  private readonly auraEdge = new TerrainEdge();
  private readonly auraR: number;
  /** The ally auras this hero stands in (synced `AURA_BITS`): Gust speeds up its attack clip. */
  private auras = 0;
  private readonly shell: THREE.Mesh;
  private readonly shellMat: THREE.MeshBasicMaterial;
  private readonly trail: THREE.Sprite[] = [];
  private readonly flakShell: THREE.Mesh;
  private readonly flakMat: THREE.MeshBasicMaterial;
  /** Tidal guard (stage 2c.3): a water bubble while the shield holds points. */
  private readonly guardShell: THREE.Mesh;
  private readonly guardMat: THREE.MeshBasicMaterial;
  /** Shield points left, 0..1 of a full Tidal guard. */
  private shieldFrac = 0;
  private stoneSkin = false;
  private flak = false;
  private dashing = false;
  private readonly moveDir = new THREE.Vector2(0, 1);
  /** Stage 6b2: stepping off the Plateau's edge is drawn as a short drop. */
  readonly fall = new Fall(false);

  constructor(set: ModelSet, hero: HeroId, glow: THREE.Texture) {
    this.hero = hero;
    const u = makeUnit(set);
    this.holder = u.holder;
    this.model = u.model;
    this.anim = u.anim;
    const rk = TUNING.client.rings;
    this.youRing = flatRing(rk.youInner, rk.youOuter, youMat);
    this.youRing.visible = false;
    this.colorMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: rk.colorOpacity,
      depthWrite: false,
      toneMapped: false,
    });
    this.colorRing = flatRing(rk.colorInner, rk.colorOuter, this.colorMat);
    this.topRing = flatRing(rk.colorOuter, rk.colorOuter + 0.12, topMat);
    this.topRing.position.y = 0.042;
    this.topRing.visible = false;
    const color = ELEMENT_COLOR[HEROES[hero].element];
    this.aura = new THREE.Mesh(auraGeo, glowMat(glow, color, 0.75));
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.position.y = 0.035;
    this.auraRing = new AuraRing(hero);
    this.auraR = auraRadius(hero);
    this.auraEdge.mesh.material.color.setHex(color);
    this.auraEdge.mesh.material.opacity = TUNING.client.plateau.edge.auraOpacity;
    // Stone skin: a faint earth-coloured shell around Bastion.
    this.shellMat = new THREE.MeshBasicMaterial({
      color: ELEMENT_COLOR.earth,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.shell = new THREE.Mesh(shellGeo, this.shellMat);
    this.shell.position.y = 0.95;
    this.shell.visible = false;
    // Flak vest (stage 1d.2): a steel-grey shell, a little wider than Stone skin's.
    this.flakMat = new THREE.MeshBasicMaterial({
      color: TUNING.client.pickups.flakColor,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.flakShell = new THREE.Mesh(shellGeo, this.flakMat);
    this.flakShell.position.y = 0.95;
    this.flakShell.scale.set(1.12, 1.04, 1.12);
    this.flakShell.visible = false;
    // Tidal guard (stage 2c.3): a blue bubble, wider again, fading as the shield is used up.
    const he = TUNING.client.heroE;
    this.guardMat = new THREE.MeshBasicMaterial({
      color: he.shieldColor,
      transparent: true,
      opacity: he.shieldMax,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.guardShell = new THREE.Mesh(shellGeo, this.guardMat);
    this.guardShell.position.y = 0.95;
    this.guardShell.scale.set(1.2, 1.08, 1.2);
    this.guardShell.visible = false;
    // Gust dash and Charge: a few glows in the hero's element colour behind the hero.
    for (let i = 0; i < TRAIL; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          opacity: 0.7 - i * 0.2,
        }),
      );
      sp.scale.setScalar(1.3 - i * 0.25);
      sp.visible = false;
      this.trail.push(sp);
    }
    // Markers live outside the rotating model so they stay flat and centred.
    this.holder.add(
      this.auraRing.mesh,
      this.auraEdge.mesh,
      this.aura,
      this.colorRing,
      this.topRing,
      this.youRing,
      this.shell,
      this.flakShell,
      this.guardShell,
      ...this.trail,
    );
    this.anim.play(HERO_CLIP.idle, { fade: 0 });
  }

  /** Stone skin is up (synced). */
  setStoneSkin(on: boolean): void {
    this.stoneSkin = on;
  }

  /** The ally auras this hero stands in (synced, stage 1d.3). */
  setAuras(mask: number): void {
    this.auras = mask;
  }

  /** The aura ring's style while it is drawn, else null (for the debug view). */
  get auraShown(): AuraStyle | null {
    return this.auraRing.mesh.visible ? this.auraRing.style : null;
  }

  /** A flak vest is running (synced `flakT > 0`, stage 1d.2). */
  setFlak(on: boolean): void {
    this.flak = on;
  }

  /** Tidal guard's shield points left (synced `shield`, stage 2c.3). */
  setShield(points: number): void {
    const full = TUNING.heroes.surge.utility.shield;
    this.shieldFrac = points > 0 && full > 0 ? Math.min(1, points / full) : 0;
  }

  /** The Tidal guard bubble is drawn (debug view). */
  get shieldShown(): boolean {
    return this.guardShell.visible;
  }

  /** A Gust dash or Charge is under way (synced, or predicted for my own hero). */
  setDashing(on: boolean): void {
    this.dashing = on;
  }

  /** Plays the clip for something the hero just did (a new `act` from the server). */
  act(kind: HeroActName): void {
    if (this.status !== 'standing') return;
    const a = HERO_ANIM[this.hero];
    if (kind === 'attack') {
      const kit = heroKit(this.hero);
      const interval = auraAttackInterval(
        'bolt' in kit ? kit.bolt.intervalSec : kit.melee.intervalSec,
        this.auras,
      );
      const base = 'bolt' in kit ? 2 : 1.8;
      const d = this.anim.duration(a.attack);
      this.anim.play(a.attack, { once: true, fade: 0.08, timeScale: Math.max(base, d / interval) });
    } else if (kind === 'q') {
      this.anim.play(a.q, { once: true, fade: 0.08, timeScale: 1.6 });
    } else if (kind === 'gun' || kind === 'rocket') {
      this.anim.play(CRATE_ANIM.gun, { once: true, fade: 0.05, timeScale: CRATE_ANIM.gunSpeed });
    } else if (kind === 'mortar' || kind === 'magnet') {
      this.anim.play(CRATE_ANIM.mortar, { once: true, fade: 0.08, timeScale: CRATE_ANIM.mortarSpeed });
    } else if (kind === 'u') {
      this.anim.play(a.u, { once: true, fade: 0.08, timeScale: 1.4 });
    } else if (kind === 'r') {
      // R has no clip of its own: steroids and flak show as effects, gun and mortar on use.
    } else if (a.e) {
      // The dash clip is squeezed into the dash itself.
      const d = this.anim.duration(a.e);
      const ts = this.hero === 'gale' ? Math.max(1, d / heroKit('gale').utility.durationSec) : 1.6;
      this.anim.play(a.e, { once: true, fade: 0.05, timeScale: ts });
    }
  }

  /** A combo this hero helped fuse (stage 1c.2): cheer, unless another action is playing. */
  cheer(): void {
    if (this.status !== 'standing' || this.anim.busy) return;
    this.anim.play(HERO_CLIP.cheer, { once: true, fade: 0.1, timeScale: 1.6 });
  }

  setMine(mine: boolean): void {
    this.youRing.visible = mine;
  }

  /** The player's colour (stage 1f.2): the ground ring. */
  setColor(hex: number): void {
    if (this.colorMat.color.getHex() !== hex) this.colorMat.color.setHex(hex);
  }

  /**
   * Stage 3l (NOTES.md 2026-12-01): in Overview the colour ring (and my gold ring) is drawn
   * `ringScale` times as big and glows (additive, full opacity), so heroes read from far away.
   */
  setOverview(on: boolean): void {
    const k = on ? TUNING.client.overview.ringScale : 1;
    this.overviewOn = on;
    this.topRing.scale.set(k, k, 1);
    if (this.colorRing.scale.x === k) return;
    this.colorRing.scale.set(k, k, 1);
    this.youRing.scale.set(k, k, 1);
    this.colorMat.blending = on ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.colorMat.opacity = on ? TUNING.client.overview.ringOpacity : TUNING.client.rings.colorOpacity;
    this.colorMat.needsUpdate = true;
  }

  /** The player's colour slot (stage 1g.1): picks the motif on the aura. */
  setMotif(colorIndex: number): void {
    this.auraRing.setMotif(colorIndex);
  }

  get motif(): number {
    return this.auraRing.motif;
  }

  /** Where the name tag goes (stage 1f.2): above the head, lower when the hero lies down. */
  get tagHeight(): number {
    const k = TUNING.client.tags;
    return this.status === 'standing' ? k.height : k.downHeight;
  }

  setShadows(on: boolean): void {
    setCastShadow(this.model, on);
  }

  update(dt: number, x: number, z: number, facing: number, status: HeroStatus): void {
    this.time += dt;
    if (this.hasPos && dt > 0) {
      const v = Math.hypot(x - this.last.x, z - this.last.y) / dt;
      this.speed += (v - this.speed) * (1 - Math.exp(-12 * dt));
    }
    const mdx = x - this.last.x;
    const mdz = z - this.last.y;
    if (this.hasPos && mdx * mdx + mdz * mdz > 1e-6) this.moveDir.set(mdx, mdz).normalize();
    this.last.set(x, z);
    this.hasPos = true;
    const gy = groundY(x, z);
    this.fall.step(dt, gy);
    this.holder.position.set(x, gy + this.fall.y, z);
    this.topRing.visible = this.overviewOn && gy > 0.01;
    this.model.rotation.y = facing;

    const standing = status === 'standing';
    this.aura.visible = standing;
    this.auraRing.mesh.visible = standing;
    if (standing) {
      const p = this.holder.position;
      this.auraEdge.circle(x, z, this.auraR, TUNING.client.plateau.edge.auraWidth, x, p.y, z);
    } else this.auraEdge.hide();
    this.auraRing.update(dt);
    this.shell.visible = standing && this.stoneSkin;
    if (this.shell.visible) this.shellMat.opacity = 0.22 + 0.1 * Math.sin(this.time * 5);
    this.flakShell.visible = standing && this.flak;
    if (this.flakShell.visible) this.flakMat.opacity = 0.2 + 0.08 * Math.sin(this.time * 4 + 1);
    this.guardShell.visible = standing && this.shieldFrac > 0;
    if (this.guardShell.visible) {
      const he = TUNING.client.heroE;
      this.guardMat.opacity =
        (he.shieldMin + (he.shieldMax - he.shieldMin) * this.shieldFrac) *
        (0.9 + 0.1 * Math.sin(this.time * 3));
    }
    for (let i = 0; i < TRAIL; i++) {
      const sp = this.trail[i]!;
      sp.visible = standing && this.dashing;
      if (sp.visible) sp.position.set(-this.moveDir.x * (i + 1) * 0.7, 1, -this.moveDir.y * (i + 1) * 0.7);
    }

    if (status !== this.status) this.onStatus(status);
    this.status = status;
    if (status === 'standing') {
      if (!this.anim.busy) {
        this.anim.play(this.speed > MOVING_SPEED ? HERO_CLIP.run : HERO_CLIP.idle, {
          timeScale: this.speed > MOVING_SPEED ? Math.max(0.8, this.speed / 5.2) : 1,
        });
      }
    } else if (status === 'downed' && !this.anim.busy && this.anim.current !== HERO_CLIP.lieIdle) {
      this.anim.play(HERO_CLIP.lieIdle, { fade: 0.2 });
    }

    this.anim.update(dt);
  }

  private onStatus(next: HeroStatus): void {
    if (next === 'downed') this.anim.play(HERO_CLIP.lieDown, { once: true, fade: 0.1 });
    else if (next === 'dead') this.anim.play(HERO_CLIP.death, { once: true, fade: 0.2 });
    else if (next === 'standing')
      this.anim.play(HERO_CLIP.standUp, { once: true, fade: 0.1, timeScale: 1.4 });
  }

  /** Back to a fresh standing hero (new run). */
  reset(): void {
    this.status = 'standing';
    this.hasPos = false;
    this.fall.reset();
    this.speed = 0;
    this.anim.stopAll();
    this.anim.play(HERO_CLIP.idle, { fade: 0 });
  }
}

const telegraphRingGeo = new THREE.RingGeometry(0.82, 1, 40);
const unitDiscGeo = new THREE.CircleGeometry(1, 40);
const slamEdgeGeo = new THREE.RingGeometry(0.94, 1, 64);
/** Stage 3i: the bone priest's ring (unit outer radius; the width is set per kind's tuning). */
const priestRingGeo = new THREE.RingGeometry(1 - TUNING.client.enemies.priestRing.width / 6, 1, 64);
/** Stage 3h: a unit strip from the unit's feet forward (local +z once laid flat and turned). */
const stripGeo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);

function groundMesh(
  geo: THREE.BufferGeometry,
  color: number,
  y: number,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.visible = false;
  return m;
}

const tipAxis = new THREE.Vector3();
const tipQ = new THREE.Quaternion();

/**
 * A skeleton of one kind (stage 1e.2: rusher, brute, ranged or boss); reused from its kind's pool.
 * Draws the spawn telegraph mark, the ranged cast glow and the boss slam disc.
 */
export class EnemyUnit {
  readonly holder: THREE.Group;
  readonly kind: EnemyKind;
  private readonly anim: Animator;
  private readonly model: THREE.Object3D;
  private readonly baseScale: number;
  private state: EnemyStateName = 'spawning';
  private prevHp = 0;
  private hitCd = 0;
  private dying = false;
  private dieT = 0;
  private readonly last = new THREE.Vector2();
  private speed = 0;
  private hasPos = false;
  /** Time in the current state (s): fills the telegraph, the cast glow and the slam disc. */
  private stateT = 0;
  private time = 0;
  /** One small glow above the head for the most important status effect (fx bits). */
  private readonly glow: THREE.Sprite;
  private readonly glowMat: THREE.SpriteMaterial;
  private readonly markRing: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly markFill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly markR: number;
  private readonly cast: THREE.Sprite | null = null;
  private readonly slamDisc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private readonly slamEdge: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  /**
   * Stage 3h: the archer's aim line or the assassin's dash tell, turned to the (locked) facing; and
   * the shieldbearer's block spark.
   */
  private readonly lineTurn: THREE.Group | null = null;
  private readonly line: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private readonly spark: THREE.Sprite | null = null;
  /** Stage 3i: the bone priest's ring and its time since the channel bit came on (s). */
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private ringT = 0;
  /** Stage M2: seconds since a Mortar Mage last cast (its glow fades over the slow window). */
  private sinceCast = Infinity;
  /** Stage 3i: a collapsed revenant has started its rise clip. */
  private rising = false;
  private prevFx = 0;
  /** Set when a slam lands (the boss leaves `slamming` alive); the game reads and clears it. */
  slamLanded = false;
  /** Stage 6b2: pushed or pulled off the Plateau's edge, drawn falling (`fall.landed` for the dust). */
  readonly fall = new Fall(true);

  constructor(set: ModelSet, kind: EnemyKind, glow: THREE.Texture) {
    const u = makeUnit(set);
    this.kind = kind;
    this.holder = u.holder;
    this.model = u.model;
    this.anim = u.anim;
    this.baseScale = set.scale;
    const k = TUNING.client.enemies;
    this.glowMat = new THREE.SpriteMaterial({
      map: glow,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      opacity: 0.85,
    });
    this.glow = new THREE.Sprite(this.glowMat);
    this.glow.scale.setScalar(0.7);
    this.glow.visible = false;
    // The telegraph: a violet ring with a disc filling inside it.
    this.markR = TUNING.enemies[kind].radius * k.telegraph.radiusMul;
    this.markRing = groundMesh(telegraphRingGeo, k.telegraph.color, 0.045);
    this.markRing.scale.setScalar(this.markR);
    this.markFill = groundMesh(unitDiscGeo, k.telegraph.color, 0.04);
    this.holder.add(this.glow, this.markRing, this.markFill);
    if (kind === 'ranged' || kind === 'mortarMage') {
      this.cast = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          // Stage M2: the Mortar Mage's is red (the Mage's is violet).
          color: kind === 'mortarMage' ? TUNING.client.lob.tellColor : k.castGlow.color,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      this.cast.visible = false;
      this.holder.add(this.cast);
    }
    if (kind === 'archer' || kind === 'assassin') {
      const a = kind === 'archer';
      const c = a ? k.aimLine : k.dashTell;
      this.lineTurn = new THREE.Group();
      this.line = groundMesh(stripGeo, c.color, 0.05);
      this.line.scale.set(
        c.width,
        a ? TUNING.enemies.archer.boltRange : TUNING.enemies.assassin.dash.range,
        1,
      );
      this.lineTurn.add(this.line);
      this.holder.add(this.lineTurn);
    }
    if (kind === 'shield') {
      this.spark = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color: k.blockSpark.color,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      this.spark.scale.setScalar(k.blockSpark.size);
      this.spark.visible = false;
      this.holder.add(this.spark);
    }
    if (kind === 'priest') {
      this.ring = groundMesh(priestRingGeo, k.priestRing.color, 0.05);
      this.ring.visible = false;
      this.holder.add(this.ring);
    }
    if (kind === 'boss') {
      const r = TUNING.enemies.boss.slam.radius;
      this.slamDisc = groundMesh(unitDiscGeo, k.slam.color, 0.05);
      this.slamEdge = groundMesh(slamEdgeGeo, k.slam.color, 0.055);
      this.slamEdge.scale.setScalar(r);
      this.holder.add(this.slamDisc, this.slamEdge);
    }
    this.holder.visible = false;
  }

  setShadows(on: boolean): void {
    setCastShadow(this.model, on);
  }

  /** Taken from the pool for a new enemy. */
  show(): void {
    this.holder.visible = true;
    this.holder.position.y = 0;
    this.model.visible = true;
    this.dying = false;
    this.dieT = 0;
    this.state = 'spawning';
    this.stateT = 0;
    this.sinceCast = Infinity;
    this.prevHp = 0;
    this.hitCd = 0;
    this.speed = 0;
    this.hasPos = false;
    this.slamLanded = false;
    this.fall.reset();
    this.prevFx = 0;
    this.ringT = 0;
    this.rising = false;
    this.hideMarks();
    this.anim.stopAll();
    this.playSpawn();
  }

  hide(): void {
    this.hideMarks();
    this.holder.visible = false;
    this.anim.stopAll();
  }

  die(): void {
    this.hideMarks();
    this.model.visible = true;
    this.dying = true;
    // Stage 3i: a revenant finished while it lies collapsed is already down: it only sinks.
    if (this.state === 'collapsed' && !this.rising) {
      this.dieT = 1;
      return;
    }
    this.dieT = 0;
    this.anim.play(SKELETON_CLIP.death, { once: true, fade: 0.1 });
  }

  /** Called for dying enemies: the death plays, then the body sinks. */
  updateDying(dt: number): void {
    this.dieT += dt;
    if (this.dieT > 1.4) this.holder.position.y -= dt * 0.9;
    this.anim.update(dt);
  }

  private hideMarks(): void {
    this.glow.visible = false;
    this.markRing.visible = false;
    this.markFill.visible = false;
    if (this.cast) this.cast.visible = false;
    if (this.slamDisc) this.slamDisc.visible = false;
    if (this.slamEdge) this.slamEdge.visible = false;
    if (this.line) this.line.visible = false;
    if (this.spark) this.spark.visible = false;
    if (this.ring) this.ring.visible = false;
  }

  private playSpawn(): void {
    const d = this.anim.duration(SKELETON_CLIP.spawn);
    const spawnSec = TUNING.enemies[this.kind].spawnSec;
    this.anim.play(SKELETON_CLIP.spawn, { once: true, fade: 0, timeScale: d > 0 ? d / spawnSec : 1 });
  }

  /** Plays `clip` once so that it lasts `sec`. */
  private playOver(clip: string, sec: number): void {
    const d = this.anim.duration(clip);
    this.anim.play(clip, { once: true, fade: 0.08, timeScale: d > 0 && sec > 0 ? d / sec : 1 });
  }

  update(
    dt: number,
    x: number,
    z: number,
    facing: number,
    state: EnemyStateName,
    hp: number,
    maxHp: number,
    scale: number,
    fx = 0,
  ): void {
    if (this.dying) return;
    const k = TUNING.client.enemies;
    const kt = TUNING.enemies[this.kind];
    this.time += dt;
    this.stateT = state === this.state ? this.stateT + dt : 0;
    const gy = groundY(x, z);
    this.fall.step(dt, gy);
    this.holder.position.set(x, gy + this.fall.y, z);

    // A telegraphed enemy isn't there yet: only its ground mark shows.
    const marked = state === 'telegraph';
    this.model.visible = !marked;
    this.markRing.visible = marked;
    this.markFill.visible = marked;
    if (marked) {
      const f = telegraphFrac(this.stateT);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * k.telegraph.pulse);
      this.markRing.material.opacity = k.telegraph.opacity * (0.55 + 0.45 * pulse);
      this.markFill.material.opacity = k.telegraph.opacity * 0.45;
      this.markFill.scale.setScalar(Math.max(0.01, this.markR * f));
      this.glow.visible = false;
      this.state = state;
      this.hasPos = false;
      return;
    }
    if (this.state === 'telegraph') this.playSpawn();

    const c = statusGlow(fx);
    this.glow.visible = c !== null;
    if (c !== null) {
      this.glowMat.color.setHex(c);
      this.glow.position.y = k.height[this.kind] * 1.2 * scale;
    }
    if (this.hasPos && dt > 0) {
      const v = Math.hypot(x - this.last.x, z - this.last.y) / dt;
      this.speed += (v - this.speed) * (1 - Math.exp(-10 * dt));
    }
    this.last.set(x, z);
    this.hasPos = true;
    this.model.rotation.set(0, facing, 0);
    this.model.scale.setScalar(this.baseScale * scale);
    if (this.fall.tip !== 0) {
      // Stage 6b2: lean outward, away from the Plateau's middle (axis = up × out).
      const d = Math.hypot(x, z) || 1;
      tipAxis.set(z / d, 0, -x / d);
      tipQ.setFromAxisAngle(tipAxis, this.fall.tip);
      this.model.quaternion.premultiply(tipQ);
    }
    if (this.fall.squash !== 1) this.model.scale.y *= this.fall.squash;

    // Ranged wind-up: a growing glow at the staff, so the bolt can be dodged.
    if (this.cast) {
      // Stage M2: a Mortar Mage's glow stays through its slow window, fading (`tellGlow`).
      const mortar = this.kind === 'mortarMage';
      this.sinceCast = state === 'casting' ? 0 : this.sinceCast + dt;
      const glow = mortar ? tellGlow(state, this.sinceCast) : state === 'casting' ? 1 : 0;
      const on = glow > 0;
      this.cast.visible = on;
      if (on) {
        const f = state === 'casting' ? Math.min(1, this.stateT / kt.swingWindupSec) : 1;
        this.cast.material.opacity = glow;
        this.cast.scale.setScalar(k.castGlow.size * (0.4 + 0.6 * f) * (mortar ? 0.6 + 0.4 * glow : 1));
        this.cast.position.set(
          Math.sin(facing) * 0.45 * scale,
          k.castGlow.height * scale,
          Math.cos(facing) * 0.45 * scale,
        );
      }
    }
    // Stage 3h: the archer's aim line brightens over the aim; the assassin's tell pulses.
    if (this.line && this.lineTurn) {
      const archer = this.kind === 'archer';
      const on = archer ? state === 'aiming' : state === 'lunging';
      this.line.visible = on;
      if (on) {
        this.lineTurn.rotation.y = facing;
        const c = archer ? k.aimLine : k.dashTell;
        const total = archer ? kt.swingWindupSec : TUNING.enemies.assassin.dash.tellSec;
        const f = Math.min(1, this.stateT / total);
        this.line.material.opacity = archer
          ? c.opacity * (0.3 + 0.7 * f)
          : c.opacity * (0.6 + 0.4 * Math.sin(this.time * 30));
      }
    }
    // Stage 3h: a spark on the shield while the blocked bit is set.
    if (this.spark) {
      const on = (fx & ENEMY_FX.blocked) !== 0;
      this.spark.visible = on;
      if (on) {
        const s = k.blockSpark;
        this.spark.position.set(
          Math.sin(facing) * s.forward * scale,
          s.height * scale,
          Math.cos(facing) * s.forward * scale,
        );
      }
    }
    const blockedNow = (fx & ENEMY_FX.blocked) !== 0 && (this.prevFx & ENEMY_FX.blocked) === 0;
    // Stage 3i: the bone priest's ring grows to its heal radius and fades while the bit is set.
    const channelNow = (fx & ENEMY_FX.channel) !== 0 && (this.prevFx & ENEMY_FX.channel) === 0;
    if (this.ring) {
      const on = (fx & ENEMY_FX.channel) !== 0;
      this.ringT = channelNow ? 0 : this.ringT + dt;
      this.ring.visible = on;
      if (on) {
        const P = TUNING.enemies.priest;
        const f = Math.min(1, this.ringT / P.channelSec);
        this.ring.scale.setScalar(Math.max(0.01, P.heal.radius * (0.3 + 0.7 * f)));
        this.ring.material.opacity = k.priestRing.opacity * (1 - 0.6 * f);
      }
    }
    this.prevFx = fx;
    // Boss slam: a red disc fills to the slam radius over the wind-up.
    if (this.slamDisc && this.slamEdge) {
      const on = state === 'slamming';
      this.slamDisc.visible = on;
      this.slamEdge.visible = on;
      if (on) {
        const f = slamFrac(this.stateT);
        this.slamDisc.scale.setScalar(Math.max(0.01, TUNING.enemies.boss.slam.radius * f));
        this.slamDisc.material.opacity = k.slam.opacity * (0.5 + 0.5 * f);
        this.slamEdge.material.opacity = 0.6 + 0.4 * Math.sin(this.time * 16);
      } else if (this.state === 'slamming') {
        this.slamLanded = true;
      }
    }

    this.hitCd -= dt;
    // Stage 3i: a revenant's collapse, held until its rise clip has just time to play out (or it
    // is raised early, by a priest).
    const resurrect = SKELETON_CLIP.resurrect;
    if (state === 'collapsed') {
      if (this.state !== 'collapsed') {
        this.rising = false;
        this.anim.play(SKELETON_CLIP.collapse, { once: true, fade: 0.08 });
      } else if (
        !this.rising &&
        this.stateT >= TUNING.enemies.revenant.collapseSec - this.anim.duration(resurrect)
      ) {
        this.rising = true;
        this.anim.play(resurrect, { once: true, fade: 0.1 });
      }
    } else if (this.state === 'collapsed') {
      if (!this.rising) this.playOver(resurrect, 0.6);
      this.rising = false;
    } else if (channelNow && !this.anim.busy) {
      this.playOver(SKELETON_CLIP.raise, TUNING.enemies.priest.channelSec);
    } else if (
      this.kind === 'boss' &&
      maxHp > 0 &&
      summonCrossed(this.prevHp / maxHp, hp / maxHp) > 0 &&
      this.prevHp > 0
    ) {
      this.playOver(SKELETON_CLIP.summon, 1);
    } else if (state === 'winding' && this.state !== 'winding') {
      if (this.kind === 'boss') this.playOver(SKELETON_CLIP.heavy, kt.swingWindupSec * 1.6);
      else this.anim.play(SKELETON_CLIP.attack, { once: true, fade: 0.08, timeScale: 1.2 });
    } else if (state === 'casting' && this.state !== 'casting') {
      this.playOver(SKELETON_CLIP.cast, kt.swingWindupSec * 1.4);
    } else if (state === 'slamming' && this.state !== 'slamming') {
      this.playOver(SKELETON_CLIP.slam, TUNING.enemies.boss.slam.windupSec * 1.25);
    } else if (state === 'aiming' && this.state !== 'aiming') {
      // Stage 3h: the archer raises the crossbow over the aim, then shoots as it leaves it.
      this.playOver(SKELETON_CLIP.aim, kt.swingWindupSec);
    } else if (this.state === 'aiming' && state !== 'aiming') {
      this.anim.play(SKELETON_CLIP.shoot, { once: true, fade: 0.05, timeScale: 1.3 });
    } else if (state === 'lunging' && this.state !== 'lunging') {
      this.playOver(SKELETON_CLIP.lunge, TUNING.enemies.assassin.dash.tellSec);
    } else if (state === 'dashing' && this.state !== 'dashing') {
      const D = TUNING.enemies.assassin.dash;
      this.playOver(SKELETON_CLIP.dash, D.range / D.speed);
    } else if (blockedNow && !this.anim.busy) {
      this.anim.play(SKELETON_CLIP.blockHit, { once: true, fade: 0.05, timeScale: 1.4 });
    } else if (hp < this.prevHp && this.hitCd <= 0 && state === 'moving' && !this.anim.busy) {
      // The boss shrugs off hits: no flinch on every bolt.
      if (this.kind !== 'boss') {
        this.anim.play(SKELETON_CLIP.hit, { once: true, fade: 0.08, timeScale: 1.4 });
        this.hitCd = 0.6;
      }
    } else if (state === 'moving' && !this.anim.busy) {
      if (this.speed > 0.3)
        this.anim.play(SKELETON_CLIP.walk, { timeScale: walkTimeScale(this.kind, this.speed) });
      else this.anim.play(SKELETON_CLIP.idle, { fade: 0.2 });
    }
    this.state = state;
    this.prevHp = hp;
    // Stage H4v: a frozen skeleton holds its pose (the boss only has frost round it).
    if ((fx & ENEMY_FX.frozen) === 0 || this.kind === 'boss') this.anim.update(dt);
  }
}
