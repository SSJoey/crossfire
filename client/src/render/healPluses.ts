import { TUNING } from '@crossfire/shared/tuning';
import { groundY } from './ground';
import { AURA_BITS } from '@crossfire/shared/types';
import { inComboDisc } from '@crossfire/shared/rules/combos';
import * as THREE from 'three';

const H = TUNING.client.healPlus;
/** Golden angle: spreads a burst round the hero. */
const GOLDEN = 2.39996;

interface Spot {
  x: number;
  z: number;
}

interface Vitals {
  hp: number;
  maxHp: number;
  status: string;
}

/**
 * Whether two patches show a heal: a standing hero's health rose. A revive (it was down) and a
 * level-up (the max rose too) are not heals.
 */
export function healSeen(was: Vitals, now: Vitals): boolean {
  if (was.status !== 'standing' || now.status !== 'standing') return false;
  return now.maxHp === was.maxHp && now.hp > was.hp + 1e-3;
}

/** Whether a hero stands in Wellspring, a Healing rain or a Deluge (`rains`, `deluges`: centres). */
export function inHealArea(
  hero: Spot & { auras: number },
  rains: readonly Spot[],
  deluges: readonly Spot[],
): boolean {
  if (hero.auras & AURA_BITS.wellspring) return true;
  const r = TUNING.zones.radius;
  for (const c of rains) if ((hero.x - c.x) ** 2 + (hero.z - c.z) ** 2 <= r * r) return true;
  for (const c of deluges) if (inComboDisc(Math.hypot(hero.x - c.x, hero.z - c.z))) return true;
  return false;
}

interface Plus {
  s: THREE.Sprite;
  t: number;
  y: number;
}

/** Stage V1a: the pooled green plus signs. When full, the oldest is taken. */
export class HealPluses {
  readonly group = new THREE.Group();
  /** Pluses started since the page opened. */
  spawned = 0;
  private readonly items: Plus[] = [];
  private next = 0;
  private clock = 0;
  /** When each hero may get its next one (s, my clock). */
  private readonly due = new Map<string, number>();

  /** `map` null: untextured (unit tests have no canvas). */
  constructor(map: THREE.Texture | null) {
    for (let i = 0; i < H.cap; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map,
          color: H.color,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      s.scale.setScalar(H.size);
      s.visible = false;
      this.group.add(s);
      this.items.push({ s, t: 0, y: 0 });
    }
  }

  /** One over a hero gaining health, at most one every `heroGapSec`. */
  hero(id: string, x: number, z: number): void {
    if (this.clock < (this.due.get(id) ?? 0)) return;
    this.due.set(id, this.clock + H.heroGapSec);
    const a = this.spawned * GOLDEN;
    this.start(x + Math.cos(a) * H.spread, H.height, z + Math.sin(a) * H.spread);
  }

  /** Mending wave: several at once on a healed hero. */
  burst(x: number, z: number): void {
    for (let i = 0; i < H.burst; i++) {
      const a = i * GOLDEN;
      this.start(x + Math.cos(a) * H.spread, H.height + i * 0.25, z + Math.sin(a) * H.spread);
    }
  }

  /**
   * A rain or Deluge of radius `r` this frame, scattered over it; `clock` (s) is the frame's time,
   * so every area keeps the full rate. dt 0 starts nothing.
   */
  area(x: number, z: number, r: number, clock: number, dt: number, rng: () => number): void {
    if (!(dt > 0)) return;
    let n = Math.floor(clock * H.areaPerSec) - Math.floor((clock - dt) * H.areaPerSec);
    for (; n > 0; n--) {
      const a = rng() * Math.PI * 2;
      const d = r * 0.8 * Math.sqrt(rng());
      this.start(x + Math.cos(a) * d, 0.7, z + Math.sin(a) * d);
    }
  }

  update(dt: number): void {
    if (!(dt > 0)) return;
    this.clock += dt;
    for (const p of this.items) {
      if (!p.s.visible) continue;
      p.t += dt;
      const k = p.t / H.lifeSec;
      if (k >= 1) {
        p.s.visible = false;
        continue;
      }
      p.s.position.y = p.y + k * H.rise;
      p.s.material.opacity = Math.sin(k * Math.PI);
    }
  }

  showing(): number {
    let n = 0;
    for (const p of this.items) if (p.s.visible) n++;
    return n;
  }

  clear(): void {
    for (const p of this.items) p.s.visible = false;
    this.due.clear();
  }

  private start(x: number, y: number, z: number): void {
    const p = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    this.spawned++;
    p.t = 0;
    const gy = y + groundY(x, z);
    p.y = gy;
    p.s.position.set(x, gy, z);
    p.s.material.opacity = 0;
    p.s.visible = true;
  }
}
