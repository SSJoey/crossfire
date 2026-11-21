import type { PickupId } from '@crossfire/shared/types';

/** A crate on the ground (stage 1d). */
export interface SimCrate {
  uid: number;
  kind: PickupId;
  x: number;
  z: number;
  /** Stage 3d: the id of the hero whose magnet is pulling it in, or '' on the ground. */
  flying: string;
}

/** Stage 3d: a sentry turret, placed at its owner's feet. */
export interface SimTurret {
  uid: number;
  ownerId: string;
  x: number;
  z: number;
  facing: number;
  /** Seconds left. */
  t: number;
  /** Time to the next shot (s); it waits at 0 while nothing is in range (no banked shots). */
  cd: number;
}

/** A mortar shell on its way down: it lands at (x, z) when `t` reaches 0. */
export interface SimShell {
  uid: number;
  ownerId: string;
  x: number;
  z: number;
  /** Seconds until it lands. */
  t: number;
}

/** Fixed-size pool. Active items are items[0..count); release swaps with the last. */
class Pool<T extends { uid: number }> {
  readonly items: T[];
  count = 0;
  private nextUid = 1;

  constructor(
    readonly capacity: number,
    blank: () => T,
  ) {
    this.items = Array.from({ length: capacity }, blank);
  }

  get full(): boolean {
    return this.count >= this.capacity;
  }

  protected take(): T | null {
    if (this.count >= this.capacity) return null;
    const it = this.items[this.count++]!;
    it.uid = this.nextUid++;
    return it;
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

export class CratePool extends Pool<SimCrate> {
  constructor(capacity: number) {
    super(capacity, () => ({ uid: 0, kind: 'gun', x: 0, z: 0, flying: '' }));
  }

  spawn(kind: PickupId, x: number, z: number): SimCrate | null {
    const c = this.take();
    if (!c) return null;
    c.kind = kind;
    c.x = x;
    c.z = z;
    c.flying = '';
    return c;
  }
}

/** Stage 3d: sentry turrets, one per owner (a new one replaces the old). */
export class TurretPool extends Pool<SimTurret> {
  constructor(capacity: number) {
    super(capacity, () => ({ uid: 0, ownerId: '', x: 0, z: 0, facing: 0, t: 0, cd: 0 }));
  }

  /** Places `ownerId`'s turret, replacing theirs if one stands; null if the pool is full. */
  place(ownerId: string, x: number, z: number, facing: number, seconds: number): SimTurret | null {
    this.removeOwner(ownerId);
    const tu = this.take();
    if (!tu) return null;
    tu.ownerId = ownerId;
    tu.x = x;
    tu.z = z;
    tu.facing = facing;
    tu.t = seconds;
    tu.cd = 0;
    return tu;
  }

  removeOwner(ownerId: string): void {
    for (let i = this.count - 1; i >= 0; i--) if (this.items[i]!.ownerId === ownerId) this.release(i);
  }
}

export class ShellPool extends Pool<SimShell> {
  constructor(capacity: number) {
    super(capacity, () => ({ uid: 0, ownerId: '', x: 0, z: 0, t: 0 }));
  }

  spawn(ownerId: string, x: number, z: number, t: number): SimShell | null {
    const s = this.take();
    if (!s) return null;
    s.ownerId = ownerId;
    s.x = x;
    s.z = z;
    s.t = t;
    return s;
  }
}
