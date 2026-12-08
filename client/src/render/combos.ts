import { COMBOS, type ComboId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { Emitter } from './zoneFx';

const K = TUNING.client.combo;
const TAU = Math.PI * 2;

/** A random number in [a, b). */
function rand(rng: () => number, a: number, b: number): number {
  return a + rng() * (b - a);
}

/** The fuse flash (look test): two bursts in the combo's colours at the fuse centre. */
export function emitFuse(p: Emitter, x: number, z: number, kind: ComboId, rng: () => number): void {
  const [a, b] = COMBOS[kind].colors;
  const [na, nb] = K.fuseBurst;
  particleBurst(p, x, z, a, na, 7, 1.0, 0.9, 0.7, 4, rng);
  particleBurst(p, x, z, b, nb, 5, 0.8, 1.1, 1.2, 2, rng);
}

export function particleBurst(
  p: Emitter,
  x: number,
  z: number,
  color: number,
  n: number,
  speed: number,
  size: number,
  life: number,
  up: number,
  grav: number,
  rng: () => number,
): void {
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU;
    const s = speed * rand(rng, 0.3, 1);
    p.emit(
      x,
      0.5,
      z,
      Math.cos(a) * s,
      rand(rng, 0.2, 1) * speed * up,
      Math.sin(a) * s,
      life * rand(rng, 0.6, 1.1),
      color,
      size * rand(rng, 0.6, 1.2),
      grav,
      1.5,
    );
  }
}
