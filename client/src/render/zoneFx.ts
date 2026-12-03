import type { ZoneId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { Q } from './palette';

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

const TAU = Math.PI * 2;

/**
 * One zone's particles this frame (stage H3v, the Effects Lab looks): Ember's flames and sparks,
 * Flashpoint's low embers, Quake's and Rockfall's dust, the pool's drops, Healing rain, Cyclone's
 * inward spiral and the sparks under Storm cell. About `perSec` × `scale` a second; a fractional
 * count carries over as a chance. dt 0 emits nothing. Returns how many it emitted.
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
  const want = TUNING.client.qLooks.perSec[el] * scale * dt;
  let n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
  const count = n;
  const R = TUNING.zones.radius;
  const rand = (a: number, b: number) => a + rng() * (b - a);
  const pick = (a: number, b: number) => (rng() < 0.5 ? a : b);
  while (n-- > 0) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * R;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    switch (el) {
      case 'fire':
        if (rng() < 0.9)
          p.emit(
            x,
            0.1,
            z,
            0,
            rand(1.2, 2.8),
            0,
            rand(0.7, 1.2),
            pick(Q.fire, rng() < 0.5 ? Q.brightFire : Q.red),
            rand(0.5, 0.95),
            -0.5,
            0.4,
          );
        // A spark that climbs high.
        else
          p.emit(
            x,
            0.3,
            z,
            rand(-0.5, 0.5),
            rand(3, 5),
            rand(-0.5, 0.5),
            rand(1.2, 1.8),
            Q.brightFire,
            0.22,
            0,
            0.2,
          );
        break;
      case 'flashpoint':
        p.emit(
          x,
          0.08,
          z,
          0,
          rand(0.2, 0.7),
          0,
          rand(0.8, 1.4),
          pick(Q.red, Q.darkEmber),
          rand(0.3, 0.55),
          -0.2,
          0.5,
        );
        break;
      case 'earth':
      case 'rockfall':
        p.emit(
          x,
          0.2,
          z,
          rand(-0.2, 0.2),
          rand(0.4, 1),
          rand(-0.2, 0.2),
          rand(1, 1.6),
          el === 'rockfall' && rng() < 0.5 ? Q.rock : Q.dust,
          rand(0.5, 0.8),
          0,
          0.5,
        );
        break;
      case 'water':
        p.emit(x, 0.1, z, 0, rand(1.5, 3), 0, rand(0.4, 0.7), Q.ice, rand(0.25, 0.4), 6, 0.3);
        break;
      case 'rain':
        // Streaks from above, and one in five a splash on the ground.
        if (rng() < 0.8) p.emit(x, 6.5, z, 0, -15, 0, 0.42, pick(Q.ice, Q.water), 0.16, 0, 0);
        else p.emit(x, 0.05, z, rand(-0.6, 0.6), rand(1, 1.8), rand(-0.6, 0.6), 0.35, Q.ice, 0.22, 7, 0.5);
        break;
      case 'air': {
        // Round the centre and closing on it, higher the closer it gets.
        const nx = (x - cx) / (r || 1);
        const nz = (z - cz) / (r || 1);
        p.emit(
          x,
          0.1 + (1 - r / R) * 3.4,
          z,
          -nz * 3 - nx * 1.5,
          0.6,
          nx * 3 - nz * 1.5,
          0.4,
          pick(Q.white, rng() < 0.5 ? Q.air : Q.dust),
          rand(0.25, 0.5),
          0,
          0.3,
        );
        break;
      }
      case 'storm':
        p.emit(x, 0.05, z, rand(-1.4, 1.4), rand(0.2, 0.8), rand(-1.4, 1.4), 0.25, Q.ice, 0.18, 0, 0);
        break;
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
