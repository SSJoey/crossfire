import type { HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { auraOff, xpOff } from '../helpers';

export const TICK_MS = 1000 / TUNING.tickHz;
export const DT = 1 / TUNING.tickHz;

/** No waves, harmless minions, no ring drain or regen, no random crates, no auras, no XP (1d tests). */
export function quietTuning(): Tuning {
  const t = structuredClone(TUNING);
  t.waves.table = [];
  t.enemies.rusher.damage = 0;
  t.ring.regenPerSec = 0;
  t.ring.drainPerSec = 0;
  t.pickups.firstCrateSec = 1e9;
  return xpOff(auraOff(t));
}

export function input(seq: number, patch: Partial<InputMessage> = {}): InputMessage {
  return {
    seq,
    moveX: 0,
    moveZ: 0,
    aimX: 10,
    aimZ: 5,
    attack: false,
    revive: false,
    cast: 'none',
    qHeld: false,
    ...patch,
  };
}

/** A World driven tick by tick; every hero gets a fresh input each tick. */
export class Sim {
  readonly w: World;
  now = 0;
  private seq = 0;
  private readonly pins: [SimEnemy, number, number][] = [];

  constructor(heroes: [string, HeroId][], t = quietTuning(), place = true) {
    this.w = new World({ seed: 1, tuning: t });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0);
    if (place) {
      let i = 0;
      for (const h of this.w.heroes.values()) {
        h.x = 10;
        h.z = i * 3;
        h.facing = 0;
        i++;
      }
    }
  }

  hero(id: string) {
    return this.w.heroes.get(id)!;
  }

  tick(patches: Record<string, Partial<InputMessage>> = {}): void {
    this.now += TICK_MS;
    this.seq++;
    for (const h of this.w.heroes.values()) {
      this.w.setInput(
        h.id,
        input(this.seq, { aimX: h.x, aimZ: h.z + 5, ...(patches[h.id] ?? {}) }),
        this.now,
      );
    }
    this.w.step(this.now);
    for (const [e, x, z] of this.pins) {
      e.x = x;
      e.z = z;
      e.kvx = 0;
      e.kvz = 0;
    }
  }

  /** `ticks` ticks with the same patches. */
  hold(ticks: number, patches: Record<string, Partial<InputMessage>> = {}): void {
    for (let i = 0; i < ticks; i++) this.tick(patches);
  }

  run(seconds: number): void {
    this.hold(Math.round(seconds / DT));
  }

  pin(e: SimEnemy): SimEnemy {
    this.pins.push([e, e.x, e.z]);
    return e;
  }

  /** A risen, motionless enemy at (x, z) (a rusher unless `kind` says otherwise). */
  foe(x: number, z: number, hp = 10_000, kind: EnemyKind = 'rusher'): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = 0;
    e.hp = hp;
    e.maxHp = hp;
    return e;
  }
}
