import type { Element } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';

/** Anything particles can be written into: `Particles` (particles.ts), or a recorder in tests. */
export interface Emitter {
  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    color: number,
    size: number,
    grav: number,
    drag: number,
  ): void;
}

const Z = TUNING.client.zoneFx;
const TAU = Math.PI * 2;

/**
 * One zone's particles this frame (stage 1g.1, look test `updateZones`): fire embers rise, water
 * drops and earth chips are thrown up and fall back, air swirls round the centre. About
 * `perSec` × `scale` a second; a fractional count carries over as a chance. dt 0 emits nothing.
 */
export function emitZone(
  p: Emitter,
  el: Element,
  cx: number,
  cz: number,
  dt: number,
  scale: number,
  rng: () => number,
): number {
  if (!(dt > 0) || !(scale > 0)) return 0;
  const want = Z.perSec * scale * dt;
  let n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
  const count = n;
  const R = TUNING.zones.radius;
  const rand = (a: number, b: number) => a + rng() * (b - a);
  while (n-- > 0) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * R;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    switch (el) {
      case 'fire':
        p.emit(
          x,
          0.1,
          z,
          0,
          rand(1.5, 3),
          0,
          rand(0.5, 0.9),
          rng() < 0.5 ? 0xff6a2b : 0xffc040,
          rand(0.3, 0.6),
          -0.5,
          0,
        );
        break;
      case 'water':
        p.emit(
          x,
          0.1,
          z,
          rand(-0.3, 0.3),
          rand(2, 3.5),
          rand(-0.3, 0.3),
          0.8,
          rng() < 0.5 ? 0x3fa7ff : 0xbfe6ff,
          rand(0.25, 0.45),
          6,
          0,
        );
        break;
      case 'earth':
        p.emit(
          x,
          0.1,
          z,
          rand(-0.5, 0.5),
          rand(2, 4),
          rand(-0.5, 0.5),
          0.7,
          rng() < 0.5 ? 0xc9934a : 0x8a6a40,
          rand(0.3, 0.5),
          9,
          0,
        );
        break;
      case 'air': {
        // Tangential: at right angles to the line from the centre.
        const ta = a + Math.PI / 2;
        p.emit(
          x,
          rand(0.2, 1.4),
          z,
          Math.cos(ta) * 3,
          0.4,
          Math.sin(ta) * 3,
          0.6,
          0xe8fbff,
          rand(0.25, 0.4),
          0,
          0,
        );
        break;
      }
    }
  }
  return count;
}

export interface ZoneAnim {
  /** Disc size factor: grows from `scaleFrom` to 1 over the fade-in. */
  scale: number;
  /** Turn (rad). */
  spin: number;
  /** Opacity factor, 1 − 2·shimmer … 1. */
  shimmer: number;
}

/** A zone's animation at `age` s since the cast and page time `t` s (writes into `out`). */
export function zoneAnim(age: number, t: number, out: ZoneAnim): ZoneAnim {
  const fin = Math.min(1, Math.max(0, age / Z.fadeInSec));
  out.scale = Z.scaleFrom + (1 - Z.scaleFrom) * fin;
  out.spin = age * Z.spin;
  out.shimmer = 1 - Z.shimmer + Z.shimmer * Math.sin(t * Z.shimmerRate);
  return out;
}
