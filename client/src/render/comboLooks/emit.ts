import { COMBOS, type ComboId } from '@crossfire/shared/heroes';
import { burstRadius } from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';
import { comboAge } from '../fx';
import { Q } from '../palette';
import type { Emitter } from '../zoneFx';

const C = TUNING.combos;
const K = TUNING.client.comboLooks;
const TAU = Math.PI * 2;

/** Colours the combos' words name and the Q palette lacks. */
const BROWN = 0x4a3018;
const BLACK_EMBER = 0x3a1a0a;
const STEAM = 0xc8d4dc;
const WHITE_FIRE = 0xfff0c0;
const DEEP_WATER = 0x3a8aff;
const WIND = 0x9ccbd8;

const between = (rng: () => number, a: number, b: number): number => a + rng() * (b - a);

/**
 * One combo's particles this frame (stage V1c, the Effects Lab looks). `perSec` × `scale` a second;
 * a fractional count carries over as a chance. dt 0 emits nothing. Returns how many it emitted.
 */
export function emitComboLook(
  p: Emitter,
  id: ComboId,
  cx: number,
  cz: number,
  dirX: number,
  dirZ: number,
  remaining: number,
  dt: number,
  scale: number,
  rng: () => number,
): number {
  if (!(dt > 0) || !(scale > 0) || !(remaining > 0)) return 0;
  const shape = COMBOS[id].shape;
  const fade = shape === 'burst' ? 1 : Math.min(1, remaining / TUNING.client.combo.meshFadeOut);
  const want = K.perSec[id] * scale * fade * dt;
  const n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
  const R = C.zone.radius;
  // Steam burst's ring front; its particles stay inside it.
  const front = shape === 'burst' ? burstRadius(comboAge('burst', remaining)) : 0;
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // A random spot on the disc.
    const r = Math.sqrt(rng()) * R * 0.97;
    const x = cx + cos * r;
    const z = cz + sin * r;
    switch (id) {
      case 'steam': {
        if (rng() < 0.4) {
          // Sparks on the growing front.
          p.emit(cx + cos * front, 0.3, cz + sin * front, cos * 2, 1.2, sin * 2, 0.5, Q.white, 0.6, 3, 0);
        } else {
          const k = Math.sqrt(rng()) * front;
          p.emit(
            cx + cos * k,
            between(rng, 0.2, 0.8),
            cz + sin * k,
            between(rng, -0.5, 0.5),
            between(rng, 1.2, 2.6),
            between(rng, -0.5, 0.5),
            between(rng, 1.4, 2.4),
            STEAM,
            between(rng, 0.7, 1.2),
            -0.4,
            0.8,
          );
        }
        break;
      }
      case 'magma':
        if (rng() < 0.65)
          p.emit(
            x,
            0.08,
            z,
            0,
            between(rng, 0.3, 0.7),
            0,
            0.9,
            rng() < 0.5 ? Q.fire : BLACK_EMBER,
            0.5,
            -0.2,
            2,
          );
        // Embers lifting off.
        else p.emit(x, 0.2, z, 0, between(rng, 2, 3.5), 0, 1.1, Q.brightFire, 0.14, 1.2, 0.5);
        break;
      case 'firestorm':
        if (rng() < 0.8) {
          const k = between(rng, 0.4, 2.6);
          p.emit(
            cx + cos * k,
            between(rng, 0, 0.6),
            cz + sin * k,
            -sin * 5 - cos * 0.8,
            between(rng, 2.5, 5),
            cos * 5 - sin * 0.8,
            between(rng, 0.6, 1.1),
            rng() < 0.6 ? Q.fire : Q.brightFire,
            between(rng, 0.3, 0.55),
            -1,
            1.2,
          );
        } else {
          // The ember trail at its edge, left behind as it drifts.
          p.emit(cx + cos * R * 0.97, 0.15, cz + sin * R * 0.97, 0, 0.8, 0, 1.2, Q.brightFire, 0.18, 0.6, 1);
        }
        break;
      case 'mud':
        p.emit(x, 0.1, z, 0, between(rng, 0.2, 0.5), 0, between(rng, 0.7, 1.2), BROWN, 0.5, -0.1, 2);
        break;
      case 'squall': {
        const L = C.line;
        const rain = rng() < 0.7;
        const along = rng() * (rain ? L.length : 3) - L.backOffset;
        const side = between(rng, -L.width / 2, L.width / 2);
        const speed = rain ? 5 : between(rng, 9, 13);
        p.emit(
          cx + dirX * along + dirZ * side,
          rain ? between(rng, 4, 6) : between(rng, 0.4, 1.6),
          cz + dirZ * along - dirX * side,
          dirX * speed,
          rain ? -13 : 0,
          dirZ * speed,
          rain ? 0.45 : 0.9,
          rain ? Q.water : Q.white,
          rain ? 0.14 : 0.18,
          0,
          rain ? 0 : 0.3,
        );
        break;
      }
      case 'dustDevil':
        if (rng() < 0.6) {
          // Grit spiralling in along the ground.
          p.emit(
            cx + cos * R * 0.97,
            between(rng, 0.1, 0.5),
            cz + sin * R * 0.97,
            -cos * 4 - sin * 3,
            between(rng, 0, 0.6),
            -sin * 4 + cos * 3,
            1.2,
            Q.dust,
            between(rng, 0.2, 0.4),
            0,
            0.4,
          );
        } else {
          const h = between(rng, 0, K.funnelHeight);
          const k = 0.4 + h * 0.35;
          p.emit(
            cx + cos * k,
            h,
            cz + sin * k,
            -sin * 4,
            between(rng, 1, 2),
            cos * 4,
            0.7,
            Q.dust,
            0.4,
            -0.5,
            1,
          );
        }
        break;
      case 'conflagration':
        if (rng() < 0.65) {
          const k = rng() * 0.9;
          p.emit(
            cx + cos * k,
            between(rng, 0.2, 1),
            cz + sin * k,
            between(rng, -0.6, 0.6),
            between(rng, 5, 9),
            between(rng, -0.6, 0.6),
            between(rng, 0.5, 0.9),
            rng() < 0.5 ? WHITE_FIRE : Q.fire,
            between(rng, 0.4, 0.7),
            -1,
            0.8,
          );
        } else p.emit(x, 0.15, z, 0, between(rng, 1.5, 3), 0, between(rng, 0.5, 0.9), Q.red, 0.4, -0.5, 1.2);
        break;
      case 'landslide':
        p.emit(
          x,
          0.2,
          z,
          0,
          between(rng, 0.5, 2.2),
          0,
          between(rng, 0.8, 1.4),
          Q.dust,
          between(rng, 0.5, 0.9),
          0.8,
          1,
        );
        break;
      case 'deluge':
        if (rng() < 0.8) p.emit(x, between(rng, 5, 7), z, 0, -14, 0, 0.45, Q.ice, 0.12, 0, 0);
        // Splashes.
        else
          p.emit(
            x,
            0.05,
            z,
            between(rng, -0.6, 0.6),
            1.4,
            between(rng, -0.6, 0.6),
            0.35,
            DEEP_WATER,
            0.25,
            7,
            0.5,
          );
        break;
      case 'hurricaneCombo':
        if (rng() < 0.75) {
          const h = between(rng, 0, K.towerHeight);
          const k = Math.min(R * 0.9, 0.5 + h * 0.45);
          p.emit(
            cx + cos * k,
            h,
            cz + sin * k,
            -sin * 7,
            between(rng, 1.5, 3),
            cos * 7,
            between(rng, 0.4, 0.7),
            rng() < 0.5 ? Q.air : WIND,
            between(rng, 0.26, 0.45),
            -0.6,
            1.4,
          );
        } else {
          // Wind spiralling in.
          p.emit(
            cx + cos * R * 0.97,
            0.2,
            cz + sin * R * 0.97,
            -cos * 5 - sin * 4,
            0.2,
            -sin * 5 + cos * 4,
            1,
            Q.air,
            0.28,
            0,
            0.5,
          );
        }
        break;
    }
  }
  return n;
}
