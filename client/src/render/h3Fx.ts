import { decodeFx, FX } from '@crossfire/shared/rules/fx';
import { TUNING } from '@crossfire/shared/tuning';
import type { Emitter } from './zoneFx';

/**
 * Stage H3's simple cues, drawn from the server's effect events (the full looks are stage H3v):
 * a Flashpoint burst's ring, a Storm cell strike and its arcs, a Tidal pool's push ring and Flame
 * step's burning strip. All particles from the shared pool; the strips are a fixed ring of slots.
 */
const TAU = Math.PI * 2;
const TRAILS = 16;
/** Height the Storm cell's lightning falls from (m). */
const CLOUD_Y = 4.7;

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

  /** One tick's message. `scale`: the tier's particle factor. */
  add(p: Emitter, list: unknown, scale: number): void {
    const n = (base: number) => Math.max(1, Math.round(base * scale));
    for (const e of decodeFx(list)) {
      const [x = 0, z = 0, x2 = 0, z2 = 0] = e.p;
      switch (e.kind) {
        case FX.burst:
          ring(p, x, z, TUNING.zones.flashpoint.burstRadius, n(24), 0xff5a1a);
          break;
        case FX.push:
          ring(p, x, z, TUNING.zones.radius, n(36), 0xbfe6ff);
          break;
        case FX.strike: {
          const count = n(14);
          for (let i = 0; i < count; i++)
            p.emit(x, (CLOUD_Y * (i + 0.5)) / count, z, 0, 0, 0, 0.18, 0xeaf9ff, 0.35, 0, 0);
          break;
        }
        case FX.arc: {
          const count = n(8);
          for (let i = 0; i < count; i++) {
            const k = (i + 0.5) / count;
            p.emit(x + (x2 - x) * k, 0.8, z + (z2 - z) * k, 0, 0, 0, 0.18, 0xb8ecff, 0.25, 0, 0);
          }
          break;
        }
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
