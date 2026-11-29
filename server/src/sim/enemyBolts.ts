/** Ranged skeletons' bolts (stage 1e): points that hit the first standing hero they touch. */
export interface EnemyBolt {
  uid: number;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  speed: number;
  range: number;
  travelled: number;
  damage: number;
  hitRadius: number;
  /** Stage 3b: the uid of the skeleton that shot it (Stone ward slows it when the bolt lands). */
  shooterUid: number;
  /** Stage 3h: `ENEMY_BOLT_LOOKS` (0 a mage's orb, 1 an archer's arrow). */
  look: number;
}

function blank(): EnemyBolt {
  return {
    uid: 0,
    x: 0,
    z: 0,
    dirX: 0,
    dirZ: 1,
    speed: 0,
    range: 0,
    travelled: 0,
    damage: 0,
    hitRadius: 0,
    shooterUid: 0,
    look: 0,
  };
}

/** Fixed-size pool. Active bolts are items[0..count); release swaps with the last. */
export class EnemyBoltPool {
  readonly items: EnemyBolt[];
  count = 0;
  private nextUid = 1;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, blank);
  }

  spawn(
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    speed: number,
    range: number,
    damage: number,
    hitRadius: number,
    shooterUid = 0,
    look = 0,
  ): EnemyBolt | null {
    if (this.count >= this.capacity) return null;
    const b = this.items[this.count++]!;
    b.uid = this.nextUid++;
    b.x = x;
    b.z = z;
    b.dirX = dirX;
    b.dirZ = dirZ;
    b.speed = speed;
    b.range = range;
    b.travelled = 0;
    b.damage = damage;
    b.hitRadius = hitRadius;
    b.shooterUid = shooterUid;
    b.look = look;
    return b;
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
