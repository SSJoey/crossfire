import { decodeFx, FX } from '@crossfire/shared/rules/fx';
import { TUNING } from '@crossfire/shared/tuning';
import { Q } from './palette';
import type { Emitter } from './zoneFx';

/**
 * What the server's effect events draw (stage H3, looks from H3v): a Flashpoint burst, a Storm
 * cell strike and its arcs, a Tidal pool's push and Flame step's burning strip.
 */
const TAU = Math.PI * 2;
const TRAILS = 16;
const L = TUNING.client.qLooks;

/** The parts of an effect that aren't particles. */
export interface CueStage {
  bolt(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, width: number): void;
  flash(x: number, y: number, z: number, color: number, peak: number, dur: number): void;
  shake(amount: number): void;
  /** A Tidal pool's wave: the zone's centre and the unit direction it pushes. */
  wave(x: number, z: number, dirX: number, dirZ: number): void;
  /** Stage H4v: an event an ultimate look draws (a dome hit, High tide, Jet stream, a Flurry blink). */
  ult?(kind: number, p: readonly number[]): void;
}

const NO_STAGE: CueStage = { bolt: () => {}, flash: () => {}, shake: () => {}, wave: () => {} };

interface Trail {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  left: number;
}

export class EffectCues {
  private readonly trails: Trail[] = Array.from({ length: TRAILS }, () => ({
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 0,
    left: 0,
  }));
  private next = 0;

  constructor(private readonly stage: CueStage = NO_STAGE) {}

  /** One tick's message. `scale`: the tier's particle factor. */
  add(p: Emitter, list: unknown, scale: number): void {
    const n = (base: number) => Math.max(1, Math.round(base * scale));
    for (const e of decodeFx(list)) {
      const [x = 0, z = 0, x2 = 0, z2 = 0] = e.p;
      switch (e.kind) {
        case FX.burst:
          ring(p, x, z, TUNING.zones.flashpoint.burstRadius, n(24), Q.brightFire);
          this.stage.flash(x, 0.8, z, Q.brightFire, 50, 0.25);
          this.stage.shake(L.burstShake);
          break;
        case FX.push: {
          // p: centre x, z, then where Tide stood.
          const dx = x - x2;
          const dz = z - z2;
          const d = Math.hypot(dx, dz);
          if (d < 1e-6) {
            ring(p, x, z, TUNING.zones.radius, n(36), Q.ice);
            break;
          }
          spray(p, x, z, dx / d, dz / d, n(90));
          this.stage.wave(x, z, dx / d, dz / d);
          break;
        }
        case FX.strike:
          this.stage.bolt(x + 0.6, L.cloudY, z - 0.4, x, 1.3, z, 0.09);
          this.stage.flash(x, 2.5, z, Q.ice, 80, 0.15);
          this.stage.shake(L.strikeShake);
          sparks(p, x, 1.3, z, n(16), 4.5);
          break;
        case FX.arc:
          this.stage.bolt(x, 1.3, z, x2, 1.2, z2, 0.05);
          sparks(p, x2, 1, z2, n(8), 3);
          break;
        case FX.flurry:
          // Stage H4b: one blink, from where Gale was to where Gale lands.
          this.stage.bolt(x, 1.1, z, x2, 1.1, z2, 0.07);
          this.stage.ult?.(e.kind, e.p);
          break;
        case FX.domeHit:
        case FX.revived:
        case FX.healed:
        case FX.reset:
          this.stage.ult?.(e.kind, e.p);
          break;
        case FX.trail: {
          const t = this.trails[this.next]!;
          this.next = (this.next + 1) % TRAILS;
          t.x1 = x;
          t.z1 = z;
          t.x2 = x2;
          t.z2 = z2;
          t.left = TUNING.heroes.ember.utility.trailSec;
          break;
        }
      }
    }
  }

  /** The live strips' flames for this frame. */
  step(p: Emitter, dt: number, scale: number, rng: () => number): void {
    if (!(dt > 0)) return;
    const half = TUNING.heroes.ember.utility.trailWidth / 2;
    for (const t of this.trails) {
      if (t.left <= 0) continue;
      t.left -= dt;
      const dx = t.x2 - t.x1;
      const dz = t.z2 - t.z1;
      const len = Math.hypot(dx, dz) || 1;
      const want = len * 12 * scale * dt;
      let n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
      while (n-- > 0) {
        const k = rng();
        const side = (rng() * 2 - 1) * half;
        p.emit(
          t.x1 + dx * k - (dz / len) * side,
          0.1,
          t.z1 + dz * k + (dx / len) * side,
          0,
          1.4,
          0,
          0.5,
          rng() < 0.5 ? 0xff6a2b : 0xffc040,
          0.35,
          -0.4,
          0,
        );
      }
    }
  }

  clear(): void {
    for (const t of this.trails) t.left = 0;
  }
}

/** Sparks on a circle of the effect's real radius: the edge is where it reaches. */
function ring(p: Emitter, x: number, z: number, r: number, count: number, color: number): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    p.emit(x + Math.cos(a) * r, 0.25, z + Math.sin(a) * r, 0, 0.6, 0, 0.4, color, 0.35, 0, 0);
  }
}

function sparks(p: Emitter, x: number, y: number, z: number, count: number, speed: number): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    p.emit(x, y, z, Math.cos(a) * speed, speed * 0.4, Math.sin(a) * speed, 0.35, Q.ice, 0.35, 8, 1.5);
  }
}

/** Foam thrown the way the pool pushes, from a front as wide as the zone. */
function spray(p: Emitter, x: number, z: number, dx: number, dz: number, count: number): void {
  const R = TUNING.zones.radius;
  for (let i = 0; i < count; i++) {
    const side = ((i + 0.5) / count) * 2 * R - R;
    const speed = 8 + (i % 7);
    p.emit(
      x - dx * R * 0.5 - dz * side,
      0.2 + (i % 4) * 0.2,
      z - dz * R * 0.5 + dx * side,
      dx * speed,
      1 + (i % 3),
      dz * speed,
      0.4 + (i % 4) * 0.08,
      i % 3 === 0 ? Q.white : i % 3 === 1 ? Q.ice : Q.water,
      0.5,
      5,
      1.2,
    );
  }
}
