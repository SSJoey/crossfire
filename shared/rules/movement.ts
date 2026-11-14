import { HERO_RADIUS } from '../heroes';
import { TUNING } from '../tuning';
import { pushOutOfObstacles, type Obstacle } from './obstacles';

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
  obstacles: readonly Obstacle[] = TUNING.arena.obstacles,
): void {
  const len = Math.hypot(moveX, moveZ);
  if (len > 1e-6) {
    const k = (speed * dt) / Math.max(1, len);
    p.x += moveX * k;
    p.z += moveZ * k;
  }
  constrainToArena(p, ring, radius, obstacles);
}

/**
 * Keeps a hero circle out of the obstacles (it slides along them, stage 2b), off the hold
 * platform and inside the map edge.
 */
export function constrainToArena(
  p: Pos,
  ring = TUNING.ring,
  radius = HERO_RADIUS,
  obstacles: readonly Obstacle[] = TUNING.arena.obstacles,
): void {
  pushOutOfObstacles(p, radius, obstacles);
  const d = Math.hypot(p.x, p.z);
  if (d > ring.mapRadius) {
    p.x *= ring.mapRadius / d;
    p.z *= ring.mapRadius / d;
  } else if (d < ring.holdRadius) {
    if (d < 1e-6) {
      p.x = ring.holdRadius;
      p.z = 0;
    } else {
      p.x *= ring.holdRadius / d;
      p.z *= ring.holdRadius / d;
    }
  }
}
