import { HERO_RADIUS } from '../heroes';
import { TUNING } from '../tuning';
import { HOLD_HOME, type HoldPos } from './hold';
import { pushOutOfObstacles, type Solid } from './obstacles';
import { cliffStep, hasCliffs, levelList } from './plateau';

export interface Pos {
  x: number;
  z: number;
}

/**
 * Moves a hero one step. Shared by the server simulation and client prediction,
 * so both produce the same position for the same inputs.
 */
export function stepHero(
  p: Pos,
  moveX: number,
  moveZ: number,
  speed: number,
  dt: number,
  ring = TUNING.ring,
  radius = HERO_RADIUS,
  obstacles: readonly Solid[] = TUNING.arena.obstacles,
  hold: HoldPos = HOLD_HOME,
): void {
  const x0 = p.x;
  const z0 = p.z;
  const len = Math.hypot(moveX, moveZ);
  if (len > 1e-6) {
    const k = (speed * dt) / Math.max(1, len);
    p.x += moveX * k;
    p.z += moveZ * k;
  }
  // Stage 6a: a hero may walk off the Plateau's edge, never back up it.
  if (hasCliffs(obstacles)) cliffStep(p, x0, z0, true);
  constrainToArena(p, ring, radius, obstacles, hold);
}

/**
 * Keeps a hero circle out of the obstacles (it slides along them, stage 2b), off the hold
 * platform and inside the map edge.
 */
export function constrainToArena(
  p: Pos,
  ring = TUNING.ring,
  radius = HERO_RADIUS,
  obstacles: readonly Solid[] = TUNING.arena.obstacles,
  hold: HoldPos = HOLD_HOME,
): void {
  pushOutOfObstacles(p, radius, levelList(obstacles, p.x, p.z));
  const d = Math.hypot(p.x, p.z);
  if (d > ring.mapRadius) {
    p.x *= ring.mapRadius / d;
    p.z *= ring.mapRadius / d;
  }
  // The hold platform (stage 9: it may stand off the map centre).
  const hx = p.x - hold.x;
  const hz = p.z - hold.z;
  const hd = Math.hypot(hx, hz);
  if (hd < ring.holdRadius) {
    if (hd < 1e-6) {
      p.x = hold.x + ring.holdRadius;
      p.z = hold.z;
    } else {
      // (`hx * (r / hd)`, not `hx * r / hd`: at the map centre it matches the old `p.x *= r / d` to the bit.)
      p.x = hold.x + hx * (ring.holdRadius / hd);
      p.z = hold.z + hz * (ring.holdRadius / hd);
    }
  }
}
