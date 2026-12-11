import { TUNING } from '@crossfire/shared/tuning';
import { groundY } from '../ground';
import { TerrainEdge } from '../terrainEdge';
import * as THREE from 'three';
import { Q } from '../palette';
import type { LookTextures } from '../qLooks/types';
import type { Emitter } from '../zoneFx';
import { arrivalSec, easeOut, flashAlpha, frostRadius, infernoRise, sinkFrac } from './timeline';

/**
 * Stage H4v: everything the ultimates show beyond the placed ones (`render/ults.ts`). All of it
 * is pooled and built once. What implies a hit comes from the server (its events, status bits and
 * synced state); each effect ends by itself, and a paused frame (dt 0) holds it.
 */
const K = TUNING.client.ultLooks;
const C = TUNING.client.ult;
const U = TUNING.ultimates;
const TAU = Math.PI * 2;
const GOLDEN = 2.39996;
const ICE_MAX = 128;

export interface UltStage {
  particles: Emitter;
  pulses: { fire(x: number, z: number, color: number, r0: number, r1: number, life: number): void };
  lights: { flash(x: number, y: number, z: number, color: number, peak: number, dur: number): void };
  shake(amount: number): void;
}

type Mat = THREE.MeshBasicMaterial;
type Flat = THREE.Mesh<THREE.BufferGeometry, Mat>;

const discGeo = new THREE.PlaneGeometry(2, 2);
const beamGeo = new THREE.CylinderGeometry(0.55, 0.75, 1, 20, 1, true);
const curtainGeo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
const edgeGeo = new THREE.RingGeometry(0.96, 1, 72);
const pillarGeo = new THREE.CylinderGeometry(1, 1.08, 1, 20);
const iceGeo = new THREE.BoxGeometry(1, 2.1, 1);

function glowMat(map: THREE.Texture | undefined, color: number, dark = false): Mat {
  return new THREE.MeshBasicMaterial({
    map: map ?? null,
    color,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

function sprite(map: THREE.Texture | undefined, color: number, size: number): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: map ?? null,
      color,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  s.scale.setScalar(size);
  s.visible = false;
  return s;
}

function flat(map: THREE.Texture | undefined, color: number, y: number, dark = false): Flat {
  const m: Flat = new THREE.Mesh(discGeo, glowMat(map, color, dark));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.userData.y0 = y;
  m.visible = false;
  return m;
}

/** Stage 6b1: a flat disc moved to (x, z) rides the drawn ground there. */
function put(m: THREE.Object3D, x: number, z: number): void {
  m.position.set(x, (m.userData.y0 as number) + groundY(x, z), z);
}

/** A fixed set of timed pictures, the oldest reused. `t` below 0 is a delay. */
class Timed<T extends { t: number; life: number; on: boolean }> {
  private next = 0;
  constructor(readonly items: T[]) {}

  take(life: number, delay = 0): T {
    const it = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    it.t = -delay;
    it.life = life;
    it.on = true;
    return it;
  }

  step(dt: number, draw: (it: T, k: number) => void, hide: (it: T) => void): void {
    for (const it of this.items) {
      if (!it.on) continue;
      it.t += dt;
      if (it.t >= it.life) {
        it.on = false;
        hide(it);
      } else if (it.t < 0) hide(it);
      else draw(it, it.t / it.life);
    }
  }

  /** Started and not yet over. */
  showing(): number {
    let n = 0;
    for (const it of this.items) if (it.on && it.t >= 0) n++;
    return n;
  }

  clear(hide: (it: T) => void): void {
    for (const it of this.items) {
      it.on = false;
      hide(it);
    }
  }
}

interface Item {
  t: number;
  life: number;
  on: boolean;
}
const item = (): Item => ({ t: 0, life: 0, on: false });

interface Crater extends Item {
  scorch: Flat;
  cracks: Flat;
}
interface Column extends Item {
  mesh: THREE.Mesh<THREE.BufferGeometry, Mat>;
  height: number;
}
interface Ally extends Item {
  x: number;
  z: number;
}
interface Plus extends Item {
  s: THREE.Sprite;
  y: number;
}
interface Mark extends Item {
  s: THREE.Sprite;
}
interface Sink extends Item {
  mesh: THREE.Mesh;
}

interface Inferno {
  group: THREE.Group;
  curtain: THREE.Mesh<THREE.BufferGeometry, Mat>;
  edge: Flat;
  /** Stage 6b2: the edge over both levels. */
  terrain: TerrainEdge;
  scorch: Flat;
  heat: Flat;
  tongues: THREE.Group;
}
interface Flurry {
  group: THREE.Group;
  mark: Flat;
  ring: Flat;
  halo: THREE.Sprite;
  foot: Flat;
}

export interface UltCounts {
  craters: number;
  columns: number;
  swirls: number;
  plus: number;
  sparks: number;
  slashes: number;
  sinking: number;
  inferno: number;
  flurry: number;
  ice: number;
  shatters: number;
  frost: number;
}

export class UltLooks {
  readonly group = new THREE.Group();
  /** The screen flash's opacity this frame (the page draws it). */
  screen = 0;
  readonly lastDomeHit = { x: 0, z: 0 };
  private scale = 1;
  private shatters = 0;
  private clock = 0;

  private flashPeak = 0;
  private flashSec = 0;
  private flashAge = 0;

  private readonly craters: Timed<Crater>;
  private readonly columns: Timed<Column>;
  private readonly swirls: Timed<Ally>;
  private readonly arrivals: Timed<Ally>;
  private readonly pluses: Timed<Plus>;
  private readonly sparks: Timed<Mark>;
  private readonly slashes: Timed<Mark>;
  private readonly sinks: Timed<Sink>;

  private readonly infernos: Inferno[] = [];
  private readonly flurries: Flurry[] = [];
  private infernoN = 0;
  private flurryN = 0;

  /** Freeze: the frost on the ground, and the ice on whoever the server says is frozen. */
  private readonly frost: Flat;
  private readonly frostSwirl: Flat;
  private readonly frostEdge: Flat;
  /** Stage 6b2: Freeze's edge over both levels (the ring texture's bright band, drawn solid). */
  private readonly frostTerrain: TerrainEdge;
  private frostAge = -1;
  /** The frozen (or slowed) boss gets frost on the ground instead of a block. */
  private readonly bossFrost: Flat[] = [];
  private bossN = 0;
  /** Something was iced since the last Freeze cast, so it will shatter. */
  private iced = false;
  private readonly iceMesh: THREE.InstancedMesh;
  private readonly spikes: THREE.InstancedMesh;
  private iceN = 0;
  private readonly at = new THREE.Object3D();

  /** `tex` null: untextured (unit tests have no canvas). */
  constructor(
    tex: LookTextures | null,
    private readonly stage: UltStage,
  ) {
    const add = <T extends THREE.Object3D>(o: T): T => {
      this.group.add(o);
      return o;
    };
    const pool = <T extends Item>(n: number, make: () => T) => new Timed(Array.from({ length: n }, make));

    this.craters = pool(8, () => ({
      ...item(),
      scorch: add(flat(tex?.scorch, 0x000000, 0.032, true)),
      cracks: add(flat(tex?.cracks, Q.fire, 0.052)),
    }));
    this.columns = pool(16, () => {
      const mesh = new THREE.Mesh<THREE.BufferGeometry, Mat>(beamGeo, glowMat(undefined, Q.white));
      mesh.visible = false;
      return { ...item(), mesh: add(mesh), height: 1 };
    });
    const ally = () => ({ ...item(), x: 0, z: 0 });
    this.swirls = pool(16, ally);
    this.arrivals = pool(16, ally);
    this.pluses = pool(48, () => ({
      ...item(),
      s: add(sprite(tex?.plus, TUNING.client.healPlus.color, TUNING.client.healPlus.size)),
      y: 0,
    }));
    this.sparks = pool(24, () => ({ ...item(), s: add(sprite(tex?.glow, Q.star, 1.6)) }));
    this.slashes = pool(24, () => ({ ...item(), s: add(sprite(tex?.slash, Q.white, 1)) }));
    const stone = new THREE.MeshLambertMaterial({ color: C.pillarColor });
    this.sinks = pool(48, () => {
      const mesh = new THREE.Mesh(pillarGeo, stone);
      mesh.visible = false;
      return { ...item(), mesh: add(mesh) };
    });

    const tongueMat = new THREE.SpriteMaterial({
      map: tex?.glow ?? null,
      color: Q.fire,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 8; i++) {
      const g = add(new THREE.Group());
      const curtain = new THREE.Mesh<THREE.BufferGeometry, Mat>(curtainGeo, glowMat(tex?.wind, Q.fire));
      const edge: Flat = new THREE.Mesh(edgeGeo, glowMat(undefined, C.infernoColor));
      edge.rotation.x = -Math.PI / 2;
      edge.position.y = 0.09;
      edge.scale.setScalar(U.inferno.radius);
      const scorch = flat(tex?.scorch, 0x000000, 0.033, true);
      const heat = flat(tex?.glow, Q.red, 0.046);
      scorch.visible = heat.visible = true;
      scorch.scale.setScalar(U.inferno.radius);
      heat.scale.setScalar(U.inferno.radius);
      const tongues = new THREE.Group();
      for (let t = 0; t < K.inferno.tongues; t++) {
        const s = new THREE.Sprite(tongueMat);
        const a = (t / K.inferno.tongues) * TAU;
        s.position.set(Math.cos(a) * U.inferno.radius, 0.5, Math.sin(a) * U.inferno.radius);
        tongues.add(s);
      }
      const terrain = new TerrainEdge();
      g.add(scorch, heat, curtain, edge, terrain.mesh, tongues);
      g.visible = false;
      this.infernos.push({ group: g, curtain, edge, terrain, scorch, heat, tongues });

      const f = add(new THREE.Group());
      const mark = flat(tex?.ticks, Q.air, 0.06);
      mark.scale.setScalar(1.5);
      const ring: Flat = new THREE.Mesh(edgeGeo, glowMat(undefined, C.flurryColor));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.09;
      ring.scale.setScalar(0.9);
      const halo = sprite(tex?.glow, Q.air, K.flurry.halo);
      const foot = flat(tex?.glow, Q.air, 0.05);
      foot.scale.setScalar(1.1);
      mark.visible = halo.visible = foot.visible = true;
      f.add(mark, ring, halo, foot);
      f.visible = false;
      this.flurries.push({ group: f, mark, ring, halo, foot });
    }

    this.frost = add(flat(tex?.cracks, Q.ice, 0.05));
    this.frostSwirl = add(flat(tex?.spiral, Q.white, 0.056));
    this.frostEdge = add(flat(tex?.ring, Q.white, 0.072));
    this.frostTerrain = new TerrainEdge();
    add(this.frostTerrain.mesh);

    for (let i = 0; i < 4; i++) {
      const d = add(flat(tex?.cracks, Q.ice, 0.058));
      d.scale.setScalar(2.4);
      this.bossFrost.push(d);
    }

    const iceMat = new THREE.MeshStandardMaterial({
      color: Q.ice,
      emissive: 0x3aa8ff,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      flatShading: true,
    });
    const spikeMat = iceMat.clone();
    spikeMat.opacity = 0.75;
    this.iceMesh = add(new THREE.InstancedMesh(iceGeo, iceMat, ICE_MAX));
    this.spikes = add(new THREE.InstancedMesh(spikeGeometry(), spikeMat, ICE_MAX));
    this.iceMesh.frustumCulled = this.spikes.frustumCulled = false;
    this.iceMesh.count = this.spikes.count = 0;
  }

  /** The tier's particle factor. */
  setScale(f: number): void {
    this.scale = f;
  }

  // ---- one-off moments ----

  meteorImpact(x: number, z: number): void {
    const m = K.meteor;
    const R = U.meteor.radius;
    this.flash(m.flashPeak, m.flashSec);
    this.stage.shake(m.shake);
    this.stage.pulses.fire(x, z, Q.white, 0.4, R * 0.7, 0.35);
    this.stage.pulses.fire(x, z, C.meteorColor, 0.5, R, 0.7);
    this.stage.pulses.fire(x, z, Q.brightFire, 0.3, R * 1.3, 0.9);
    this.stage.lights.flash(x, 2.5, z, Q.brightFire, 160, 0.7);
    this.column(x, z, Q.brightFire, 0.8, K.column.height, 0);
    const c = this.craters.take(m.craterSec);
    for (const d of [c.scorch, c.cracks]) {
      put(d, x, z);
      d.scale.setScalar(R * 0.9);
    }
    this.burst(x, 0.6, z, m.sparks, Q.brightFire, 10, 6, 0.9, 0.8);
    this.burst(x, 0.4, z, m.debris, Q.rock, 6, 14, 1.2, 0.5);
    this.burst(x, 0.3, z, m.debris, Q.dust, 4, -0.2, 1.6, 1.1);
  }

  highTide(x: number, z: number): void {
    const R = U.highTide.radius;
    this.stage.pulses.fire(x, z, Q.white, 0.5, R, K.highTide.waveSec);
    this.stage.pulses.fire(x, z, Q.water, 0.5, R, K.highTide.waveSec * 1.2);
    this.stage.lights.flash(x, 3, z, Q.water, 90, 0.8);
    this.stage.shake(K.jet.shake);
    const n = this.count(K.highTide.spray);
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN;
      const v = (R / K.highTide.waveSec) * (0.8 + (i % 5) * 0.08);
      this.stage.particles.emit(
        x,
        0.3,
        z,
        Math.cos(a) * v,
        1 + (i % 4),
        Math.sin(a) * v,
        K.highTide.waveSec,
        i % 3 === 0 ? Q.white : i % 3 === 1 ? Q.ice : Q.water,
        0.6,
        5,
        0.3,
      );
    }
  }

  /** High tide stood this hero up: a column of light once the wave gets there. */
  revived(x: number, z: number, casterX: number, casterZ: number): void {
    // `life` is only a ceiling: the arrival acts on its first live step.
    const a = this.arrivals.take(1, this.waveDelay(x - casterX, z - casterZ));
    a.x = x;
    a.z = z;
  }

  healed(x: number, z: number, casterX: number, casterZ: number): void {
    this.plus(x, z, this.waveDelay(x - casterX, z - casterZ));
  }

  jetStream(x: number, z: number): void {
    const j = K.jet;
    const R = U.jetStream.radius;
    this.flash(j.flashPeak, j.flashSec);
    this.stage.shake(j.shake);
    this.stage.pulses.fire(x, z, Q.white, 0.5, R, j.burstSec);
    this.stage.pulses.fire(x, z, Q.air, 0.5, R, j.burstSec * 1.3);
    this.column(x, z, Q.air, 1, j.beamHeight, 0);
    this.stage.lights.flash(x, 3, z, Q.air, 100, 0.6);
    this.burst(x, 1, z, K.highTide.spray, Q.air, R / j.burstSec, 0, 0.6, 0.35);
  }

  /** Jet stream reset this hero's Q and E: a swirl once the burst gets there. */
  reset(x: number, z: number, casterX: number, casterZ: number): void {
    const d = Math.hypot(x - casterX, z - casterZ);
    const s = this.swirls.take(K.jet.swirlSec, arrivalSec(d, U.jetStream.radius, K.jet.burstSec));
    s.x = x;
    s.z = z;
  }

  freeze(x: number, z: number): void {
    const f = K.freeze;
    this.frostAge = 0;
    this.iced = false;
    for (const d of [this.frost, this.frostSwirl, this.frostEdge]) {
      put(d, x, z);
    }
    this.flash(f.flashPeak, f.flashSec);
    this.stage.shake(f.shake);
    this.stage.pulses.fire(x, z, Q.white, 0.5, U.freeze.radius, f.spreadSec);
    this.stage.lights.flash(x, 2, z, Q.ice, 45, 0.5);
  }

  /** A frozen enemy's ice breaks (the server's bit went off, or it died). */
  shatter(x: number, z: number): void {
    this.shatters++;
    this.burst(x, 1, z, K.freeze.shards, Q.ice, 4, 8, 0.7, 0.45);
  }

  /** A hit on a Fortress dome, from (`fx`, `fz`): flash and sparks where it lands. */
  domeHit(cx: number, cz: number, fx: number, fz: number): void {
    const dx = fx - cx;
    const dz = fz - cz;
    const d = Math.hypot(dx, dz);
    const R = U.fortress.radius;
    const x = cx + (d > 1e-6 ? (dx / d) * R : R);
    const z = cz + (d > 1e-6 ? (dz / d) * R : 0);
    // On the dome's shell near head height.
    this.lastDomeHit.x = x;
    this.lastDomeHit.z = z;
    this.sparks.take(K.dome.hitSec).s.position.set(x, groundY(x, z) + 1.3, z);
    this.burst(x, 1.3, z, K.dome.hitSparks, Q.star, 3, 4, 0.35, 0.3);
  }

  /** A Flurry strike at (x, z). */
  slash(x: number, z: number): void {
    const s = this.slashes.take(K.flurry.slashSec).s;
    s.position.set(x, groundY(x, z) + 1.15, z);
    s.material.rotation = (Math.random() - 0.5) * 1.6;
    this.burst(x, 1, z, K.flurry.sparks, Q.air, 4, 6, 0.3, 0.35);
    this.stage.lights.flash(x, 2, z, Q.air, 30, 0.12);
  }

  /** A gone pillar sinks into the ground. */
  pillarSink(x: number, z: number): void {
    const s = this.sinks.take(K.rampart.sinkSec).mesh;
    s.position.set(x, groundY(x, z) + C.pillarHeight / 2, z);
    s.scale.set(U.rampart.pillarRadius, C.pillarHeight, U.rampart.pillarRadius);
    s.visible = true;
    this.burst(x, 0.2, z, K.rampart.dust, Q.dust, 2.5, 1, 0.8, 0.8);
  }

  /** A pillar starts to rise. */
  pillarDust(x: number, z: number): void {
    this.burst(x, 0.2, z, K.rampart.dust, Q.dust, 3, 4, 0.7, 0.7);
  }

  // ---- what follows a hero or an enemy, asked for again every frame ----

  begin(): void {
    this.infernoN = this.flurryN = this.iceN = this.bossN = 0;
  }

  /** Brand's ring of fire at (x, z), `age` s after the cast. */
  inferno(x: number, z: number, age: number): void {
    const v = this.infernos[this.infernoN];
    if (!v) return;
    this.infernoN++;
    const rise = infernoRise(age);
    const h = Math.max(0.01, K.inferno.height * rise);
    const gy = groundY(x, z);
    v.group.position.set(x, gy, z);
    v.curtain.scale.set(U.inferno.radius, h, U.inferno.radius);
    v.curtain.position.y = h / 2;
    v.curtain.rotation.y = age * 1.6;
    v.curtain.material.opacity = 0.75 * rise;
    v.scorch.material.opacity = 0.4 * rise;
    v.heat.material.opacity = 0.22 * rise;
    v.edge.material.opacity = C.markOpacity;
    v.terrain.copy(v.edge.material);
    const R = U.inferno.radius;
    v.edge.visible = !v.terrain.circle(x, z, R, 0.04 * R, x, gy, z);
    for (let i = 0; i < v.tongues.children.length; i++) {
      const s = v.tongues.children[i]!;
      s.scale.set(1, Math.max(0.01, (1.4 + 0.6 * Math.sin(this.clock * 11 + i * GOLDEN)) * rise), 1);
    }
  }

  /** Gale's halo at (x, z), and the point Gale returns to. */
  flurry(x: number, z: number, returnX: number, returnZ: number): void {
    const v = this.flurries[this.flurryN];
    if (!v) return;
    this.flurryN++;
    put(v.mark, returnX, returnZ);
    put(v.ring, returnX, returnZ);
    v.mark.rotation.z = this.clock * 0.5;
    v.mark.material.opacity = 0.45 + 0.1 * Math.sin(this.clock * 25);
    v.halo.position.set(x, groundY(x, z) + 1.1, z);
    v.halo.material.opacity = 0.4 + 0.1 * Math.sin(this.clock * 88);
    put(v.foot, x, z);
    v.foot.material.opacity = 0.5;
  }

  frostBoss(x: number, z: number): void {
    const d = this.bossFrost[this.bossN];
    if (!d) return;
    this.bossN++;
    this.iced = true;
    put(d, x, z);
  }

  /** Inside one of this frame's rings of fire. */
  inInferno(x: number, z: number): boolean {
    for (let i = 0; i < this.infernoN; i++) {
      const p = this.infernos[i]!.group.position;
      if ((x - p.x) ** 2 + (z - p.z) ** 2 <= U.inferno.radius ** 2) return true;
    }
    return false;
  }

  /** Ice around a frozen skeleton; `grow` 0 to 1 as it forms. */
  ice(x: number, z: number, grow: number, size = 1): void {
    if (this.iceN >= ICE_MAX) return;
    this.iced = true;
    const k = Math.max(0.05, easeOut(grow)) * size;
    const gy = groundY(x, z);
    this.at.position.set(x, gy + 1.05 * k, z);
    this.at.rotation.set(0, (this.iceN * GOLDEN) % TAU, 0);
    this.at.scale.setScalar(k);
    this.at.updateMatrix();
    this.iceMesh.setMatrixAt(this.iceN, this.at.matrix);
    this.at.position.y = gy;
    this.at.updateMatrix();
    this.spikes.setMatrixAt(this.iceN, this.at.matrix);
    this.iceN++;
  }

  end(dt: number, clock: number): void {
    this.clock = clock;
    for (let i = 0; i < this.infernos.length; i++) this.infernos[i]!.group.visible = i < this.infernoN;
    for (let i = 0; i < this.flurries.length; i++) this.flurries[i]!.group.visible = i < this.flurryN;
    for (let i = 0; i < this.bossFrost.length; i++) this.bossFrost[i]!.visible = i < this.bossN;
    this.iceMesh.count = this.spikes.count = this.iceN;
    this.iceMesh.instanceMatrix.needsUpdate = this.spikes.instanceMatrix.needsUpdate = true;
    if (dt > 0 && this.infernoN > 0) this.flames(dt);

    this.stepFrost(dt);
    this.flashAge += dt;
    this.screen = flashAlpha(this.flashAge, this.flashPeak, this.flashSec);

    this.craters.step(
      dt,
      (c, k) => {
        c.scorch.visible = c.cracks.visible = true;
        c.scorch.material.opacity = 0.7 * Math.min(1, (1 - k) * 3);
        c.cracks.material.opacity = (1 - k) ** 2;
      },
      (c) => (c.scorch.visible = c.cracks.visible = false),
    );
    this.columns.step(
      dt,
      (c, k) => {
        c.mesh.visible = true;
        c.mesh.material.opacity = 0.7 * (1 - k);
        c.mesh.scale.y = c.height * Math.min(1, k * 6);
        c.mesh.position.y = groundY(c.mesh.position.x, c.mesh.position.z) + c.mesh.scale.y / 2;
      },
      (c) => (c.mesh.visible = false),
    );
    this.arrivals.step(
      dt,
      (a) => {
        // The wave is here: once.
        a.on = false;
        this.column(a.x, a.z, Q.ice, 1, K.column.height, 0);
        this.stage.pulses.fire(a.x, a.z, Q.heal, 0.4, 2.2, 0.8);
        this.stage.lights.flash(a.x, 2, a.z, Q.heal, 40, 0.5);
        this.plus(a.x, a.z, 0);
      },
      () => {},
    );
    this.swirls.step(
      dt,
      (s) => {
        const want = (K.jet.swirl / K.jet.swirlSec) * this.scale * dt;
        let n = Math.floor(want) + (Math.random() < want % 1 ? 1 : 0);
        while (n-- > 0) {
          const a = s.t * 14 + n * Math.PI;
          this.stage.particles.emit(
            s.x + Math.cos(a) * 0.5,
            0.2 + s.t * 2,
            s.z + Math.sin(a) * 0.5,
            -Math.sin(a) * 2,
            3,
            Math.cos(a) * 2,
            0.7,
            Q.air,
            0.3,
            -0.5,
            0.3,
          );
        }
      },
      () => {},
    );
    this.pluses.step(
      dt,
      (p, k) => {
        p.s.visible = true;
        p.s.position.y = groundY(p.s.position.x, p.s.position.z) + p.y + k * 1.2;
        p.s.material.opacity = Math.min(1, (1 - k) * 2);
      },
      (p) => (p.s.visible = false),
    );
    this.sparks.step(
      dt,
      (m, k) => {
        m.s.visible = true;
        m.s.scale.setScalar(0.8 + 2 * k);
        m.s.material.opacity = 0.9 * (1 - k);
      },
      (m) => (m.s.visible = false),
    );
    this.slashes.step(
      dt,
      (m, k) => {
        m.s.visible = true;
        m.s.scale.set(0.5 + 2.5 * easeOut(k), 1.2 * (1 - k * 0.5), 1);
        m.s.material.opacity = 1 - k;
      },
      (m) => (m.s.visible = false),
    );
    this.sinks.step(
      dt,
      (s) => {
        s.mesh.visible = true;
        s.mesh.position.y =
          groundY(s.mesh.position.x, s.mesh.position.z) + C.pillarHeight * (sinkFrac(s.t) - 0.5);
      },
      (s) => (s.mesh.visible = false),
    );
  }

  clear(): void {
    this.craters.clear((c) => (c.scorch.visible = c.cracks.visible = false));
    this.columns.clear((c) => (c.mesh.visible = false));
    this.arrivals.clear(() => {});
    this.swirls.clear(() => {});
    this.pluses.clear((p) => (p.s.visible = false));
    this.sparks.clear((m) => (m.s.visible = false));
    this.slashes.clear((m) => (m.s.visible = false));
    this.sinks.clear((s) => (s.mesh.visible = false));
    this.frostAge = -1;
    this.frost.visible = this.frostSwirl.visible = this.frostEdge.visible = false;
    this.frostTerrain.hide();
    this.begin();
    for (const d of this.bossFrost) d.visible = false;
    for (const v of this.infernos) v.group.visible = false;
    for (const v of this.flurries) v.group.visible = false;
    this.iceMesh.count = this.spikes.count = 0;
    this.iced = false;
    this.flashSec = 0;
    this.screen = 0;
    this.shatters = 0;
  }

  counts(): UltCounts {
    return {
      craters: this.craters.showing(),
      columns: this.columns.showing(),
      swirls: this.swirls.showing(),
      plus: this.pluses.showing(),
      sparks: this.sparks.items.filter((i) => i.on).length,
      slashes: this.slashes.items.filter((i) => i.on).length,
      sinking: this.sinks.items.filter((i) => i.on).length,
      inferno: this.infernoN,
      flurry: this.flurryN,
      ice: this.iceN,
      shatters: this.shatters,
      frost: this.frostAge >= 0 ? 1 : 0,
    };
  }

  private flash(peak: number, sec: number): void {
    this.flashPeak = peak;
    this.flashSec = sec;
    this.flashAge = 0;
    this.screen = peak;
  }

  private count(base: number): number {
    return Math.max(1, Math.round(base * this.scale));
  }

  /** Particles thrown out all round from a point. */
  private burst(
    x: number,
    y: number,
    z: number,
    base: number,
    color: number,
    speed: number,
    grav: number,
    life: number,
    size: number,
  ): void {
    const n = this.count(base);
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN;
      const v = speed * (0.4 + (i % 5) * 0.15);
      this.stage.particles.emit(
        x,
        y,
        z,
        Math.cos(a) * v,
        speed * (0.2 + (i % 3) * 0.3),
        Math.sin(a) * v,
        life * (0.7 + (i % 4) * 0.1),
        color,
        size,
        grav,
        1,
      );
    }
  }

  /** Inferno's tongues of flame, rising from the real edge. */
  private flames(dt: number): void {
    for (let i = 0; i < this.infernoN; i++) {
      const p = this.infernos[i]!.group.position;
      const want = K.inferno.perSec * this.scale * dt;
      let n = Math.floor(want) + (Math.random() < want % 1 ? 1 : 0);
      while (n-- > 0) {
        const a = Math.random() * TAU;
        this.stage.particles.emit(
          p.x + Math.cos(a) * U.inferno.radius,
          0.2 + Math.random() * 0.4,
          p.z + Math.sin(a) * U.inferno.radius,
          0,
          2 + Math.random() * 2,
          0,
          0.5,
          Math.random() < 0.5 ? Q.fire : Q.brightFire,
          0.45,
          -1,
          1.5,
        );
      }
    }
  }

  private column(x: number, z: number, color: number, width: number, height: number, delay: number): void {
    const c = this.columns.take(K.column.sec, delay);
    c.height = height;
    c.mesh.position.set(x, groundY(x, z) + height / 2, z);
    c.mesh.scale.set(width, 0.01, width);
    c.mesh.material.color.setHex(color);
  }

  private waveDelay(dx: number, dz: number): number {
    return arrivalSec(Math.hypot(dx, dz), U.highTide.radius, K.highTide.waveSec);
  }

  private plus(x: number, z: number, delay: number): void {
    for (let i = 0; i < K.column.plusPerAlly; i++) {
      const p = this.pluses.take(K.column.plusSec, delay + i * 0.12);
      p.y = 1 + i * 0.2;
      p.s.position.set(x + Math.cos(i * GOLDEN) * 0.6, p.y + groundY(x, z), z + Math.sin(i * GOLDEN) * 0.6);
    }
  }

  private stepFrost(dt: number): void {
    if (this.frostAge < 0) return;
    this.frostAge += dt;
    const f = K.freeze;
    const dur = U.freeze.freezeSec;
    if (this.frostAge >= dur) {
      // The ice breaks: the second flash, only if there was ice.
      if (this.iced) {
        this.flash(f.shatterPeak, f.shatterSec);
        this.stage.shake(f.shatterShake);
      }
      this.frostAge = -1;
      this.frost.visible = this.frostSwirl.visible = this.frostEdge.visible = false;
      this.frostTerrain.hide();
      return;
    }
    const r = Math.max(0.01, frostRadius(this.frostAge));
    const on = Math.min(1, (dur - this.frostAge) / f.fadeSec);
    for (const d of [this.frost, this.frostSwirl, this.frostEdge]) {
      d.visible = true;
      d.scale.setScalar(r);
    }
    this.frostSwirl.rotation.z = this.frostAge * 0.05;
    this.frost.material.opacity = 0.4 * on;
    this.frostSwirl.material.opacity = 0.14 * on;
    this.frostEdge.material.opacity = (this.frostAge < 0.8 ? 0.8 : 0.45) * on;
    const p = this.frostEdge.position;
    this.frostTerrain.copy(this.frostEdge.material);
    this.frostEdge.visible = !this.frostTerrain.circle(p.x, p.z, r, Math.min(0.25, r * 0.08), 0, 0, 0);
  }
}

/** Five ice spikes leaning out round a block, as one geometry. */
function spikeGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const o = new THREE.Object3D();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.4;
    const h = 0.9 + (i % 3) * 0.3;
    const cone = new THREE.ConeGeometry(0.2, h, 5).toNonIndexed();
    o.position.set(Math.cos(a) * 0.6, h / 2 - 0.1, Math.sin(a) * 0.6);
    o.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
    o.updateMatrix();
    cone.applyMatrix4(o.matrix);
    pos.push(...(cone.getAttribute('position').array as Float32Array));
    cone.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
