import type { ZoneId } from '@crossfire/shared/heroes';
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
 * drops and earth chips are thrown up and fall back, air swirls round the centre. Stage 2c.3, by
 * zone id: Scorch's embers over a dark char, Rockfall's stones and Healing rain's drops falling
 * from above, Updraft's gusts blowing outward and up. About `perSec` × `scale` a second; a
 * fractional count carries over as a chance. dt 0 emits nothing.
 */
export function emitZone(
  p: Emitter,
  el: ZoneId,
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
      // ---- stage 2c.3 ----
      case 'scorch':
        // Two in three are embers, darker and redder than Ember's; the rest a low black char.
        if (rng() < 0.67)
          p.emit(
            x,
            0.1,
            z,
            0,
            rand(1, 2.2),
            0,
            rand(0.4, 0.7),
            rng() < 0.5 ? 0xd2401c : 0xff8a2b,
            rand(0.3, 0.5),
            -0.3,
            0,
          );
        else p.emit(x, 0.05, z, 0, rand(0.1, 0.4), 0, rand(0.8, 1.2), 0x2a1a14, rand(0.4, 0.7), 0, 1.5);
        break;
      case 'rockfall':
        // Stones dropped from above, falling hard.
        p.emit(
          x,
          rand(3, 4.5),
          z,
          0,
          rand(-3, -1.5),
          0,
          0.6,
          rng() < 0.5 ? 0x7d6a55 : 0xa38a66,
          rand(0.35, 0.6),
          12,
          0,
        );
        break;
      case 'rain':
        // Thin drops from above, with a pale heal green in the mix.
        p.emit(
          x,
          rand(2.6, 3.6),
          z,
          0,
          rand(-6, -4),
          0,
          0.55,
          rng() < 0.7 ? 0x7cc4ff : 0x9ff0c8,
          rand(0.15, 0.25),
          4,
          0,
        );
        break;
      case 'updraft': {
        // Outward along the line from the centre, and rising.
        const dx = x - cx;
        const dz = z - cz;
        const len = Math.hypot(dx, dz) || 1;
        const sp = rand(2, 3.5);
        p.emit(
          x,
          rand(0.1, 0.8),
          z,
          (dx / len) * sp,
          rand(1, 2),
          (dz / len) * sp,
          0.6,
          rng() < 0.5 ? 0xd8f6ff : 0x9adfee,
          rand(0.2, 0.35),
          0,
          0,
        );
        break;
      }
    }
  }
  return count;
}

/**
 * Quarry's Spike line (stage 2c.3): earth chips thrown up along the aim, from (x, z) out to the
 * line's length, `spikePerMetre` per metre. `facing` is the hero's facing (rad, atan2(x, z)).
 * Returns how many it emitted.
 */
export function emitSpikeLine(p: Emitter, x: number, z: number, facing: number, rng: () => number): number {
  const u = TUNING.heroes.quarry.utility;
  const K = TUNING.client.heroE;
  const dx = Math.sin(facing);
  const dz = Math.cos(facing);
  const n = Math.round(u.length * K.spikePerMetre);
  for (let i = 0; i < n; i++) {
    const t = ((i + rng()) / n) * u.length;
    const side = (rng() - 0.5) * u.width;
    p.emit(
      x + dx * t - dz * side,
      0.05,
      z + dz * t + dx * side,
      (rng() - 0.5) * 0.6,
      2.5 + rng() * 3,
      (rng() - 0.5) * 0.6,
      0.6,
      rng() < 0.5 ? K.spikeColor : 0x8a6a40,
      0.35 + rng() * 0.3,
      10,
      0,
    );
  }
  return n;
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
