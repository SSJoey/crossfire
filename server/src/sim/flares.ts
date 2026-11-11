/** A support flare on the ground (stage 1f): a ping from a dead player, no gameplay effect. */
export interface SimFlare {
  uid: number;
  ownerId: string;
  /** The flarer's name at the time (it stays if they leave). */
  name: string;
  /** The flarer's colour (index into PLAYER_COLORS). */
  color: number;
  x: number;
  z: number;
  /** Seconds left. */
  remaining: number;
}

/** Fixed-size pool. Active items are items[0..count); release swaps with the last. */
export class FlarePool {
  readonly items: SimFlare[];
  count = 0;
  private nextUid = 1;

  constructor(readonly capacity: number) {
    this.items = Array.from({ length: capacity }, () => ({
      uid: 0,
      ownerId: '',
      name: '',
      color: 0,
      x: 0,
      z: 0,
      remaining: 0,
    }));
  }

  spawn(ownerId: string, name: string, color: number, x: number, z: number, life: number): SimFlare | null {
    if (this.count >= this.capacity) return null;
    const f = this.items[this.count++]!;
    f.uid = this.nextUid++;
    f.ownerId = ownerId;
    f.name = name;
    f.color = color;
    f.x = x;
    f.z = z;
    f.remaining = life;
    return f;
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
