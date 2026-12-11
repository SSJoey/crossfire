import * as THREE from 'three';
import { groundY } from './ground';
import { TUNING } from '@crossfire/shared/tuning';
import { pullLineOn, turretRingFrac } from '../hud/crate';
import type { RoomState } from '../net/state';
import { ViewRegistry } from './views';

/**
 * Stage 3d (NOTES.md 2026-11-21): sentry turrets and magnet lines. A turret is KayKit's two-handed
 * crossbow on a post, turning to its aim, with a ring in its owner's colour running down its 15 s.
 * A magnet line joins a pulling hero to what is pulled. Both are pooled (one turret and one line
 * per seat), fed by each patch and drawn every frame.
 */

const K = TUNING.client.pickups;
const postGeo = new THREE.CylinderGeometry(0.07, 0.12, K.turretPost, 8);
const postMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 });
const footGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.12, 10);
/** The countdown ring's arc steps (a full ring is rebuilt only when the step changes). */
const RING_STEPS = 60;

interface TurretEntry {
  group: THREE.Group;
  bow: THREE.Object3D;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  step: number;
  facing: number;
  remaining: number;
}

const ringGeos: THREE.RingGeometry[] = [];
function ringGeo(step: number): THREE.RingGeometry {
  let g = ringGeos[step];
  if (!g) {
    const r = K.turretRing;
    g = new THREE.RingGeometry(r - 0.07, r, 40, 1, Math.PI / 2, (step / RING_STEPS) * Math.PI * 2);
    ringGeos[step] = g;
  }
  return g;
}

export class Turrets {
  readonly group = new THREE.Group();
  private readonly views: ViewRegistry<TurretEntry>;
  private readonly lines: THREE.Line[] = [];
  private readonly seen = new Set<string>();
  private readonly gone: string[] = [];

  constructor(bow: THREE.Object3D) {
    this.views = new ViewRegistry<TurretEntry>(
      () => {
        const group = new THREE.Group();
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.y = K.turretPost / 2;
        post.castShadow = true;
        const foot = new THREE.Mesh(footGeo, postMat);
        foot.position.y = 0.06;
        const b = bow.clone();
        b.scale.setScalar(K.turretBowScale);
        b.position.y = K.turretBowY;
        b.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) o.castShadow = true;
        });
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          toneMapped: false,
        });
        const ring = new THREE.Mesh(ringGeo(RING_STEPS), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.07;
        group.add(post, foot, b, ring);
        group.visible = false;
        this.group.add(group);
        return { group, bow: b, ring, ringMat, step: RING_STEPS, facing: 0, remaining: 0 };
      },
      {
        max: TUNING.pickups.turret.cap,
        onShow: (v) => (v.group.visible = true),
        onHide: (v) => (v.group.visible = false),
      },
    );
    for (let i = 0; i < TUNING.lobby.maxPlayers; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({
          color: K.magnetColor,
          transparent: true,
          opacity: 0.8,
          toneMapped: false,
        }),
      );
      line.frustumCulled = false;
      line.visible = false;
      this.lines.push(line);
      this.group.add(line);
    }
  }

  get count(): number {
    return this.views.activeCount;
  }

  /** `colorOf` gives an owner's ring colour (their player colour). */
  onPatch(s: RoomState, colorOf: (owner: string) => number): void {
    this.gone.length = 0;
    for (const id of this.seen) if (!s.turrets.get(id)) this.gone.push(id);
    for (const id of this.gone) {
      this.views.release(id);
      this.seen.delete(id);
    }
    s.turrets.forEach((tu, id) => {
      const known = this.views.get(id);
      const v = known ?? this.views.acquire(id);
      if (!v) return;
      if (!known) {
        v.group.position.set(tu.x, groundY(tu.x, tu.z), tu.z);
        v.ringMat.color.setHex(colorOf(tu.owner));
      }
      v.facing = tu.facing;
      v.remaining = tu.remaining;
      this.seen.add(id);
    });
  }

  /**
   * Turns each crossbow toward its aim and runs its ring down; draws a magnet line for each
   * pulling hero (`heroAt` gives a hero's drawn position, or null when it isn't drawn).
   */
  update(s: RoomState, heroAt: (id: string, out: THREE.Vector3) => boolean): void {
    this.views.forEachActive((v) => {
      v.bow.rotation.y = v.facing;
      const step = Math.round(turretRingFrac(v.remaining) * RING_STEPS);
      if (step !== v.step && step > 0) {
        v.step = step;
        v.ring.geometry = ringGeo(step);
      }
    });
    let n = 0;
    s.heroes.forEach((h, id) => {
      if (n >= this.lines.length || !pullLineOn(h.pullKind) || !heroAt(id, tmp)) return;
      const line = this.lines[n++]!;
      const a = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      a.setXYZ(0, tmp.x, groundY(tmp.x, tmp.z) + 1, tmp.z);
      a.setXYZ(1, h.pullX, groundY(h.pullX, h.pullZ) + 0.8, h.pullZ);
      a.needsUpdate = true;
      line.visible = true;
    });
    for (let i = n; i < this.lines.length; i++) this.lines[i]!.visible = false;
  }

  clear(): void {
    this.views.releaseAll();
    this.seen.clear();
    for (const l of this.lines) l.visible = false;
  }
}

const tmp = new THREE.Vector3();
