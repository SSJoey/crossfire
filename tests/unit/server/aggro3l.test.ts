/**
 * Stage 3l in the World (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" 4 and "Stage 3l
 * planning"): on every Citadel map, the threat gap is 3 m and the leash 10 m. An enemy more than
 * 3 s outside the 3 m zone of the hero holding its aggro goes back to the citadel, even while that
 * hero keeps hitting it. After that, a hit pulls it again with a fresh 3 s (JCCJ answer 3). The
 * zone resets the clock. The zone stops at The Coil's rock rows.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { CITADEL_ID } from '@crossfire/shared/rules/citadel';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage, MapId } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const C = TUNING.citadel;
const EDGE = 0.45 + 0.5;

class SimAggro {
  readonly w: World;
  now = 0;
  private seq = 0;

  constructor(heroes: [string, HeroId, number, number][], map: MapId, t: Tuning = quietTuning()) {
    this.w = new World({ seed: 1, tuning: citadelPowersOff(t) });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, 'waves', true, map);
    for (const [id, , x, z] of heroes) {
      const h = this.w.heroes.get(id)!;
      h.x = x;
      h.z = z;
    }
  }

  hero(id: string) {
    return this.w.heroes.get(id)!;
  }

  tick(): void {
    this.now += TICK_MS;
    this.seq++;
    for (const h of this.w.heroes.values())
      this.w.setInput(h.id, input(this.seq, { aimX: h.x, aimZ: h.z + 5 } as Partial<InputMessage>), this.now);
    this.w.step(this.now);
  }

  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      this.tick();
      each?.();
    }
  }

  foe(x: number, z: number, kind: EnemyKind = 'rusher', speed = 0): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = speed;
    e.hp = 100_000;
    e.maxHp = 100_000;
    e.node = -1;
    return e;
  }

  hit(e: SimEnemy, by: string): void {
    (
      this.w as unknown as { damageEnemy(e: SimEnemy, a: number, by: string, o: boolean, p: string): void }
    ).damageEnemy(e, 1, by, false, '');
  }
}

/**
 * Where the tests stand on each map: an open spot in Citadel mode, the axis the heroes line up
 * along, and a far hero for the run. Round 2 (the smaller Coil): The Coil's corridors are 3.2 m
 * wide, so its spot is in the inner open ground, with the heroes lined up along z.
 */
const SPOT: Record<
  'field' | 'gates' | 'coil',
  { x: number; z: number; ax: number; az: number; far: [string, HeroId, number, number] }
> = {
  field: { x: 10, z: 0, ax: 1, az: 0, far: ['far', 'bastion', 0, -12] },
  gates: { x: 10, z: 0, ax: 1, az: 0, far: ['far', 'bastion', 0, -12] },
  coil: { x: -6, z: 0, ax: 0, az: 1, far: ['far', 'bastion', 6, 6] },
};

for (const map of ['field', 'gates', 'coil'] as const) {
  const P = SPOT[map];
  /** The point `d` m from the spot along its axis. */
  const off = (d: number): [number, number] => [P.x + P.ax * d, P.z + P.az * d];
  const place = (s: SimAggro, d: number) => {
    [s.hero('h').x, s.hero('h').z] = off(d);
  };

  describe(`3l aggro on ${map} (Citadel)`, () => {
    it('within a 3 m edge gap the hero pulls it; at 3.2 m, no', () => {
      const s = new SimAggro([['h', 'bastion', ...off(EDGE + 2.9)], P.far], map);
      const e = s.foe(P.x, P.z);
      s.tick();
      expect(e.targetId).toBe('h');
      const s2 = new SimAggro([['h', 'bastion', ...off(EDGE + 3.2)], P.far], map);
      const e2 = s2.foe(P.x, P.z);
      s2.tick();
      expect(e2.targetId).toBe(CITADEL_ID);
    });

    it('more than 3 s outside the zone: back to the citadel, though its holder keeps hitting it', () => {
      // 6 m off: inside the 10 m leash, outside the 3 m zone; the enemy stands still.
      const s = new SimAggro([['h', 'bastion', ...off(EDGE + 6)], P.far], map);
      const e = s.foe(P.x, P.z);
      s.hit(e, 'h');
      s.tick();
      expect(e.targetId).toBe('h');
      let back = -1;
      let t = 0;
      s.run(4, () => {
        t += DT;
        // A hit every half second from the same hero.
        if (Math.round(t / DT) % 10 === 0 && back < 0) s.hit(e, 'h');
        if (back < 0 && e.targetId === CITADEL_ID) back = t;
      });
      expect(back).toBeGreaterThan(C.aggroOutSec - 0.1);
      expect(back).toBeLessThan(C.aggroOutSec + 0.2);
    });

    it('after it went back, a hit pulls it again with a fresh 3 s', () => {
      const s = new SimAggro([['h', 'bastion', ...off(EDGE + 6)], P.far], map);
      const e = s.foe(P.x, P.z);
      s.hit(e, 'h');
      s.run(C.aggroOutSec + 0.3);
      expect(e.targetId).toBe(CITADEL_ID);
      s.hit(e, 'h');
      s.tick();
      expect(e.targetId).toBe('h');
      s.run(C.aggroOutSec - 0.3);
      expect(e.targetId).toBe('h');
      s.run(0.5);
      expect(e.targetId).toBe(CITADEL_ID);
    });

    it('a hit from another hero takes it with a fresh 3 s', () => {
      const s = new SimAggro(
        [['h', 'bastion', ...off(EDGE + 6)], ['g', 'bastion', ...off(-EDGE - 6)], P.far],
        map,
      );
      const e = s.foe(P.x, P.z);
      s.hit(e, 'h');
      s.run(2);
      s.hit(e, 'g');
      s.run(2);
      expect(e.targetId).toBe('g');
      s.run(1.3);
      expect(e.targetId).toBe(CITADEL_ID);
    });

    it('inside the zone the clock resets: it holds for good while the hero stays close', () => {
      const s = new SimAggro([['h', 'bastion', ...off(EDGE + 6)], P.far], map);
      const e = s.foe(P.x, P.z);
      s.hit(e, 'h');
      s.run(2.5);
      // The hero steps into the zone for a moment, then out again.
      place(s, EDGE + 2);
      s.tick();
      place(s, EDGE + 6);
      s.run(2.5);
      expect(e.targetId).toBe('h');
      place(s, EDGE + 2);
      s.run(10);
      expect(e.targetId).toBe('h');
    });

    it('past the 10 m leash (11 m off): back to the citadel at once', () => {
      const s = new SimAggro([['h', 'bastion', ...off(9.5)], P.far], map);
      const e = s.foe(P.x, P.z);
      s.hit(e, 'h');
      s.tick();
      expect(e.targetId).toBe('h');
      place(s, 11);
      s.tick();
      expect(e.targetId).toBe(CITADEL_ID);
    });

    it('the bone priest still takes no aggro from the zone', () => {
      const s = new SimAggro([['h', 'bastion', ...off(EDGE + 1)], P.far], map);
      const e = s.foe(P.x, P.z, 'priest');
      s.tick();
      expect(e.targetId).toBe(CITADEL_ID);
    });
  });
}

describe('3l aggro: the zone stops at a rock row (The Coil)', () => {
  const R0 = TUNING.maps.coil.rows.radii[0]!;

  it('a hero just across the outer row (no gap at 30°) doesn’t pull an enemy', () => {
    const a = (30 * Math.PI) / 180;
    const s = new SimAggro(
      [
        ['h', 'bastion', Math.cos(a) * (R0 - 1.6), Math.sin(a) * (R0 - 1.6)],
        ['far', 'bastion', 6, 6],
      ],
      'coil',
    );
    const e = s.foe(Math.cos(a) * (R0 + 1.6), Math.sin(a) * (R0 + 1.6));
    s.tick();
    expect(e.targetId).toBe(CITADEL_ID);
  });

  it('through a gap it does', () => {
    const s = new SimAggro(
      [
        ['h', 'bastion', R0 - 1.6, 0],
        ['far', 'bastion', 6, 6],
      ],
      'coil',
    );
    const e = s.foe(R0 + 1.6, 0);
    s.tick();
    expect(e.targetId).toBe('h');
  });
});

describe('normal mode keeps its targeting (no clock)', () => {
  it('the nearest standing hero, whatever the distance and time', () => {
    const w = new World({ seed: 1, tuning: quietTuning() });
    w.addHero('h', 'h', 'bastion');
    w.start(0, 'waves', false, 'field');
    const h = w.heroes.get('h')!;
    h.x = 0;
    h.z = 0;
    const e = w.enemies.spawn(15, 0, 1, w.t, 'rusher')!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = 0;
    let now = 0;
    for (let i = 0; i < 100; i++) {
      now += TICK_MS;
      w.setInput('h', input(i + 1, { aimX: 0, aimZ: 5 } as Partial<InputMessage>), now);
      w.step(now);
    }
    expect(e.targetId).toBe('h');
  });
});
