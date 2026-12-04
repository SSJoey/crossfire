import { TUNING } from '@crossfire/shared/tuning';
import * as THREE from 'three';
import { Q } from '../palette';
import type { LookTextures } from './types';

/** Stage H3v: the pooled pictures that sit outside a zone's own look. */
const L = TUNING.client.qLooks;
const TAU = Math.PI * 2;
const STARS = 120;
const CHEVRONS = 60;
const GLOWS = 80;

function spriteMat(map: THREE.Texture | undefined, color: number): THREE.SpriteMaterial {
  return new THREE.SpriteMaterial({
    map: map ?? null,
    color,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
  });
}

class SpritePool {
  readonly items: THREE.Sprite[] = [];
  used = 0;

  constructor(parent: THREE.Group, count: number, size: number, mat: () => THREE.SpriteMaterial) {
    const shared = mat();
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(shared);
      s.scale.setScalar(size);
      s.visible = false;
      parent.add(s);
      this.items.push(s);
    }
  }

  take(): THREE.Sprite | null {
    const s = this.items[this.used];
    if (!s) return null;
    this.used++;
    s.visible = true;
    return s;
  }

  hideRest(): void {
    for (let i = this.used; i < this.items.length; i++) this.items[i]!.visible = false;
  }
}

/**
 * Marks over enemies, set again each frame: stun stars, Rockfall's chevron and the glow of an enemy
 * inside a fire zone. Which enemy gets one comes from the server's status bits and positions.
 */
export class Marks {
  readonly group = new THREE.Group();
  private readonly star: SpritePool;
  private readonly chev: SpritePool;
  private readonly red: SpritePool;
  private readonly orange: SpritePool;
  private readonly blue: SpritePool;

  constructor(tex: LookTextures | null) {
    this.star = new SpritePool(this.group, STARS, 0.3, () => spriteMat(tex?.glow, Q.star));
    this.chev = new SpritePool(this.group, CHEVRONS, 0.7, () => {
      const m = spriteMat(tex?.chevron, Q.mark);
      // The texture points right; turned to point down.
      m.rotation = -Math.PI / 2;
      return m;
    });
    const soft = (color: number) => () => {
      const m = spriteMat(tex?.glow, color);
      m.opacity = 0.45;
      return m;
    };
    this.red = new SpritePool(this.group, GLOWS, 1.3, soft(Q.red));
    this.orange = new SpritePool(this.group, GLOWS, 1.3, soft(Q.fire));
    this.blue = new SpritePool(this.group, 4, 3.2, soft(Q.water));
  }

  begin(): void {
    this.star.used = this.chev.used = this.red.used = this.orange.used = this.blue.used = 0;
  }

  /** Three stars circling a head. */
  stars(x: number, z: number, clock: number): void {
    for (let k = 0; k < 3; k++) {
      const a = clock * 6 + (k * TAU) / 3;
      this.star.take()?.position.set(x + Math.cos(a) * 0.4, 2.15, z + Math.sin(a) * 0.4);
    }
  }

  chevron(x: number, z: number): void {
    this.chev.take()?.position.set(x, 2.45, z);
  }

  glow(x: number, z: number, color: number): void {
    (color === Q.red ? this.red : color === Q.water ? this.blue : this.orange)
      .take()
      ?.position.set(x, 0.9, z);
  }

  end(): void {
    this.star.hideRest();
    this.chev.hideRest();
    this.red.hideRest();
    this.orange.hideRest();
    this.blue.hideRest();
  }

  counts(): { stars: number; chevrons: number; glows: number } {
    return { stars: this.star.used, chevrons: this.chev.used, glows: this.red.used + this.orange.used };
  }
}

const BOLTS = 24;
const SEG = 9;

interface Bolt {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  pos: THREE.BufferAttribute;
  t: number;
}

/** Lightning: two crossed jagged ribbons, so it reads from any angle. */
export class Bolts {
  readonly group = new THREE.Group();
  fired = 0;
  private readonly items: Bolt[] = [];
  private next = 0;

  constructor() {
    const index: number[] = [];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < SEG; i++) {
        const o = r * (SEG + 1) * 2 + i * 2;
        index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    for (let i = 0; i < BOLTS; i++) {
      const pos = new THREE.BufferAttribute(new Float32Array((SEG + 1) * 4 * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      );
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', pos);
      geo.setIndex(index);
      const mat = new THREE.MeshBasicMaterial({
        color: Q.air,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.group.add(mesh);
      this.items.push({ mesh, mat, pos, t: 0 });
    }
  }

  fire(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, width: number): void {
    const b = this.items[this.next]!;
    this.next = (this.next + 1) % BOLTS;
    this.fired++;
    const p = b.pos.array as Float32Array;
    const jag = width * 6;
    // The ribbons' widths: across the ground (x), then across z.
    for (let i = 0; i <= SEG; i++) {
      const k = i / SEG;
      const loose = i === 0 || i === SEG ? 0 : jag;
      const x = x1 + (x2 - x1) * k + (Math.random() * 2 - 1) * loose;
      const y = y1 + (y2 - y1) * k + (Math.random() * 2 - 1) * loose * 0.5;
      const z = z1 + (z2 - z1) * k + (Math.random() * 2 - 1) * loose;
      p.set([x - width, y, z, x + width, y, z], i * 6);
      p.set([x, y, z - width, x, y, z + width], (SEG + 1) * 6 + i * 6);
    }
    b.pos.needsUpdate = true;
    b.t = 0;
    b.mesh.visible = true;
  }

  update(dt: number): void {
    for (const b of this.items) {
      if (!b.mesh.visible) continue;
      b.t += dt;
      const k = b.t / L.boltSec;
      if (k >= 1) b.mesh.visible = false;
      else b.mat.opacity = 1 - k;
    }
  }

  clear(): void {
    for (const b of this.items) b.mesh.visible = false;
  }
}

const WAVES = 4;
const CHEVS = 4;

interface Wave {
  group: THREE.Group;
  front: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  chevrons: THREE.MeshBasicMaterial;
  t: number;
}

/** A Tidal pool's wave, and chevrons on the ground that point the way it pushes. */
export class Waves {
  readonly group = new THREE.Group();
  fired = 0;
  private readonly items: Wave[] = [];
  private next = 0;

  constructor(tex: LookTextures | null) {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = (map: THREE.Texture | undefined, color: number) =>
      new THREE.MeshBasicMaterial({
        map: map ?? null,
        color,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      });
    for (let i = 0; i < WAVES; i++) {
      // Local +x is the push direction.
      const group = new THREE.Group();
      const front = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(geo, mat(tex?.glow, Q.ice));
      front.rotation.x = -Math.PI / 2;
      front.scale.set(2.2, TUNING.zones.radius * 2.4, 1);
      front.position.y = 0.12;
      group.add(front);
      const chevrons = mat(tex?.chevron, Q.ice);
      for (let c = 0; c < CHEVS; c++) {
        const m = new THREE.Mesh(geo, chevrons);
        m.rotation.x = -Math.PI / 2;
        m.scale.setScalar(1.8);
        m.position.set(-2.5 + c * 2.4, 0.08, 0);
        group.add(m);
      }
      group.visible = false;
      this.group.add(group);
      this.items.push({ group, front, chevrons, t: 0 });
    }
  }

  fire(x: number, z: number, dirX: number, dirZ: number): void {
    const w = this.items[this.next]!;
    this.next = (this.next + 1) % WAVES;
    this.fired++;
    w.group.position.set(x, 0, z);
    w.group.rotation.y = Math.atan2(-dirZ, dirX);
    w.t = 0;
    w.group.visible = true;
    this.place(w);
  }

  update(dt: number): void {
    for (const w of this.items) {
      if (!w.group.visible) continue;
      w.t += dt;
      // The chevrons outlast the wave, so the direction can be read.
      if (w.t >= L.waveSec * 2) w.group.visible = false;
      else this.place(w);
    }
  }

  clear(): void {
    for (const w of this.items) w.group.visible = false;
  }

  private place(w: Wave): void {
    const k = Math.min(1, w.t / L.waveSec);
    w.front.position.x = -1.5 + 8 * (1 - (1 - k) ** 3);
    w.front.material.opacity = 0.8 * (1 - k);
    w.chevrons.opacity = 0.7 * Math.sin(Math.min(1, w.t / (L.waveSec * 2)) * Math.PI);
  }
}
