import { BOLT_LOOKS } from '@crossfire/shared/types';
import type { HeroId } from '@crossfire/shared/heroes';

export interface SimProjectile {
  uid: number;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  travelled: number;
  range: number;
  speed: number;
  damage: number;
  hitRadius: number;
  ownerId: string;
  /** The owner's hero when it fired (decides Kindle or Sapping bolts, even if the owner switches). */
  kit: HeroId;
  /** A gun shot (stage 1d): no passive. */
  gun: boolean;
  /** A Ricochet bolt (stage 2c): it never bounces again, and never hits `ignoreUid`. */
  bounced: boolean;
  /** The enemy this bolt can't hit (the one a Ricochet jumped from), or 0. */
  ignoreUid: number;
  /** Stage 2d: the shooter's level when it fired (its passive's numbers); the caller sets it. */
  level: number;
  /** Stage 3b: a Firebolt from the citadel (ownerless; its burn is `citadel.powers.fire`'s); the caller sets it. */
  citadel: boolean;
  /** Stage 3d: a rocket (it bursts) or a sentry turret's bolt (a plain hit); the caller sets them. */
  rocket: boolean;
  turret: boolean;
  /**
   * Stage H2, set by the caller for a hero's basic bolt: Kindled fury's bonus to a burning enemy
   * and to any other; Kindling's burn (0 seconds = none); Piercing winds' share for the second
   * hit (0 = no pierce). `pierced`: this bolt has passed through its first enemy.
   */
  furyBurn: number;
  furyOther: number;
  kindleDps: number;
  kindleSec: number;
  pierce: number;
  pierced: boolean;
  /** Stage H3: Wind wall's bonus, once a basic bolt has crossed a wall (0 before). */
  windBonus: number;
}

function blank(): SimProjectile {
  return {
    uid: 0,
    x: 0,
    z: 0,
    dirX: 0,
    dirZ: 1,
    travelled: 0,
    range: 0,
    speed: 0,
    damage: 0,
    hitRadius: 0,
    ownerId: '',
    kit: 'ember',
    gun: false,
    bounced: false,
    ignoreUid: 0,
    level: 1,
    citadel: false,
    rocket: false,
    turret: false,
    furyBurn: 0,
    furyOther: 0,
    kindleDps: 0,
    kindleSec: 0,
    pierce: 0,
    pierced: false,
    windBonus: 0,
  };
}

/** Fixed-size pool of bolts (points). Active ones are items[0..count). */
/** Stage V1a: the look a projectile syncs (`BOLT_LOOKS`). */
export function boltLookOf(p: SimProjectile): number {
  if (p.rocket) return BOLT_LOOKS.rocket;
  if (p.turret) return BOLT_LOOKS.turret;
  return p.citadel ? BOLT_LOOKS.citadel : BOLT_LOOKS.bolt;
}

export class ProjectilePool {
  readonly items: SimProjectile[];
  count = 0;
  private nextUid = 1;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, blank);
  }

  spawn(
    ownerId: string,
    kit: HeroId,
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    speed: number,
    range: number,
    damage: number,
    hitRadius: number,
    gun = false,
  ): SimProjectile | null {
    if (this.count >= this.capacity) return null;
    const p = this.items[this.count++]!;
    p.uid = this.nextUid++;
    p.ownerId = ownerId;
    p.kit = kit;
    p.hitRadius = hitRadius;
    p.x = x;
    p.z = z;
    p.dirX = dirX;
    p.dirZ = dirZ;
    p.speed = speed;
    p.range = range;
    p.damage = damage;
    p.travelled = 0;
    p.gun = gun;
    p.bounced = false;
    p.ignoreUid = 0;
    p.level = 1;
    p.citadel = false;
    p.rocket = false;
    p.turret = false;
    p.furyBurn = 0;
    p.furyOther = 0;
    p.kindleDps = 0;
    p.kindleSec = 0;
    p.pierce = 0;
    p.pierced = false;
    p.windBonus = 0;
    return p;
  }

  release(i: number): void {
    if (i < 0 || i >= this.count) return;
    const last = this.count - 1;
    if (i !== last) {
      const tmp = this.items[i]!;
      this.items[i] = this.items[last]!;
      this.items[last] = tmp;
    }
    this.count--;
  }

  clear(): void {
    this.count = 0;
  }
}
