import type { Element } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { Q } from './palette';
import type { Emitter } from './zoneFx';

const B = TUNING.client.bolts;
/** A bolt flies at this height (`BoltSprite.place`). */
const Y = 1.1;

/** About `perSec × dt` as a whole number; the fraction is a chance. */
function due(perSec: number, dt: number, rng: () => number): number {
  const want = perSec * dt;
  return Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
}

function jitter(rng: () => number): number {
  return (rng() - 0.5) * 0.6;
}

/**
 * Stage V1a: a bold bolt's trail this frame (Effects Lab): a glow in its own colour, plus embers
 * (fire), falling drops (water), dust (earth) or a helix (air). `t` is the time (s) that turns the
 * helix; `scale` is the tier's particle factor. dt 0 (paused) emits nothing.
 */
export function emitBoltTrail(
  p: Emitter,
  el: Element,
  x: number,
  z: number,
  t: number,
  dt: number,
  scale: number,
  rng: () => number,
): void {
  if (!(dt > 0) || !(scale > 0)) return;
  const { size, color } = B[el];
  for (let n = due(B.trailGlowPerSec * scale, dt, rng); n > 0; n--)
    p.emit(x, Y, z, 0, 0, 0, 0.22, color, size * 0.75, 0, 0);
  for (let n = due(B.trailPerSec * scale, dt, rng); n > 0; n--) {
    switch (el) {
      case 'fire':
        p.emit(
          x,
          Y,
          z,
          jitter(rng),
          0.2 + rng() * 0.7,
          jitter(rng),
          0.35,
          rng() < 0.5 ? Q.fire : Q.brightFire,
          0.4,
          -0.5,
          0.3,
        );
        break;
      case 'water':
        p.emit(
          x,
          Y,
          z,
          jitter(rng),
          rng() * 0.6 - 0.2,
          jitter(rng),
          0.4,
          rng() < 0.5 ? Q.ice : Q.water,
          0.35,
          4,
          0.3,
        );
        break;
      case 'earth':
        p.emit(x, Y, z, jitter(rng), rng() * 0.5, jitter(rng), 0.4, Q.dust, 0.45, 0, 0.8);
        break;
      case 'air': {
        const a = t * 26 + n;
        p.emit(
          x,
          Y + Math.sin(a) * 0.18,
          z + Math.cos(a) * 0.18,
          0,
          0,
          0,
          0.3,
          rng() < 0.5 ? Q.white : Q.air,
          0.3,
          0,
          0,
        );
        break;
      }
    }
  }
}
