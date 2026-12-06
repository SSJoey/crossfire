import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind, HeroStatus } from '@crossfire/shared/types';
import { Rng } from '../../../server/src/sim/rng';
import { decide, type BotEnemy, type BotUnit, type BotView } from '../../../server/src/bots/brain';

function unit(
  id: string,
  x: number,
  z: number,
  status: HeroStatus = 'standing',
  more: Partial<BotUnit> = {},
): BotUnit {
  return { id, x, z, status, hero: 'ember', hp: 400, maxHp: 400, qCd: 0, eCd: 0, level: 1, uCd: 0, ...more };
}
function enemy(x: number, z: number, state = 'moving', kind: EnemyKind = 'rusher'): BotEnemy {
  return { x, z, state, kind };
}
function view(me: BotUnit, others: BotUnit[] = [], enemies: BotEnemy[] = [], timeSec = 0): BotView {
  return { meId: me.id, heroes: [me, ...others], enemies, timeSec, seed: 1, chasing: false };
}
/** Cosine of the angle between the move vector and the direction to (tx, tz). */
function heading(c: { moveX: number; moveZ: number }, from: BotUnit, tx: number, tz: number): number {
  const dx = tx - from.x;
  const dz = tz - from.z;
  return (c.moveX * dx + c.moveZ * dz) / (Math.hypot(c.moveX, c.moveZ) * Math.hypot(dx, dz));
}

describe('bot brain', () => {
  it('heads back into the ring from outside it', () => {
    const me = unit('a', TUNING.ring.radius - 1, 0);
    const c = decide(view(me), TUNING);
    expect(heading(c, me, 0, 0)).toBeGreaterThan(0.9);
  });

  it('aims at and attacks the nearest enemy within bolt range', () => {
    const me = unit('a', 0, 4);
    const c = decide(view(me, [], [enemy(0, 14), enemy(6, 4), enemy(-20, 4)]), TUNING);
    expect(c.attack).toBe(true);
    expect(c.aimX).toBeCloseTo(6);
    expect(c.aimZ).toBeCloseTo(4);
  });

  it('does not attack when nothing is in range, or only spawning enemies are', () => {
    const me = unit('a', 0, 4);
    expect(decide(view(me, [], [enemy(0, 4 + TUNING.heroes.ember.bolt.range + 3)]), TUNING).attack).toBe(
      false,
    );
    expect(decide(view(me, [], [enemy(3, 4, 'spawning')]), TUNING).attack).toBe(false);
    expect(decide(view(me), TUNING).attack).toBe(false);
  });

  it('ignores telegraph marks (stage 1e): not yet there, not targets, no backing off', () => {
    const me = unit('a', 0, 4);
    const c = decide(view(me, [], [enemy(1, 4, 'telegraph')]), TUNING);
    expect(c.attack).toBe(false);
    expect(c).toEqual(decide(view(me), TUNING));
  });

  it('backs away from an enemy closer than 2 m', () => {
    const me = unit('a', 0, 5);
    const c = decide(view(me, [], [enemy(1, 5)]), TUNING);
    expect(c.moveX).toBeLessThan(0);
    expect(c.attack).toBe(true);
  });

  it.each(['downed', 'dead'] as const)(
    'walks to a %s teammate, then stands inside the revive radius (no key)',
    (st) => {
      const far = unit('a', 0, 4);
      const body = unit('b', 6, 4, st);
      const walking = decide(view(far, [body]), TUNING);
      expect(heading(walking, far, 6, 4)).toBeGreaterThan(0.9);

      const near = unit('a', 6 - TUNING.revive.radius * 0.3, 4);
      const standing = decide(view(near, [body]), TUNING);
      expect(Math.hypot(standing.moveX, standing.moveZ)).toBe(0);
      expect(standing).not.toHaveProperty('revive');
    },
  );

  it('ignores a body far outside the ring', () => {
    const me = unit('a', 0, 4);
    const c = decide(view(me, [unit('b', 0, TUNING.ring.radius + 15, 'downed')]), TUNING);
    expect(Math.hypot(me.x + c.moveX, me.z + c.moveZ)).toBeLessThan(TUNING.ring.radius);
  });

  it('always returns finite numbers and a move vector of length at most 1', () => {
    const rng = new Rng(9);
    const statuses: HeroStatus[] = ['standing', 'downed', 'dead'];
    for (let n = 0; n < 2000; n++) {
      const r = (s: number) => (rng.next() - 0.5) * 2 * s;
      // Stage 2c.2: every hero's kit rules, all 8.
      const me = unit('a', r(45), r(45), 'standing', {
        hero: HERO_IDS[n % HERO_IDS.length]!,
        hp: 50 + rng.next() * 350,
      });
      const others = Array.from({ length: Math.floor(rng.next() * 8) }, (_, i) =>
        unit(`h${i}`, r(30), r(30), statuses[Math.floor(rng.next() * 3)]),
      );
      const kinds: EnemyKind[] = ['rusher', 'brute', 'ranged', 'boss'];
      const foes = Array.from({ length: Math.floor(rng.next() * 30) }, () =>
        enemy(r(30), r(30), 'moving', kinds[Math.floor(rng.next() * 4)]),
      );
      // Includes enemies exactly on top of the bot.
      if (n % 10 === 0) foes.push(enemy(me.x, me.z));
      const c = decide(view(me, others, foes, rng.next() * 900), TUNING);
      for (const v of [c.moveX, c.moveZ, c.aimX, c.aimZ]) expect(Number.isFinite(v)).toBe(true);
      expect(Math.hypot(c.moveX, c.moveZ)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});

// Stage 1e.3: bots play their hero's kit.
const T = TUNING;
const Z = T.zones;
/** Three rushers packed within one zone radius around (x, z). */
function pack(x: number, z: number, n = 3): BotEnemy[] {
  return Array.from({ length: n }, (_, i) => enemy(x + (i % 2) * 0.8, z + Math.floor(i / 2) * 0.8));
}

describe('bot brain: Q (stage 1e.3)', () => {
  it.each(['ember', 'bastion', 'tide', 'gale'] as const)(
    '%s casts Q on a pack of 3 within cast range',
    (hero) => {
      const me = unit('a', 0, -4, 'standing', { hero });
      const c = decide(view(me, [], pack(0, 3)), T);
      expect(c.cast).toBe('q');
      // Aimed into the pack: every member within the zone radius of the aim point.
      for (const e of pack(0, 3))
        expect(Math.hypot(e.x - c.aimX, e.z - c.aimZ)).toBeLessThanOrEqual(Z.radius);
    },
  );

  it('picks the biggest pack', () => {
    const me = unit('a', 0, 0);
    const c = decide(view(me, [], [...pack(-6, 0, 3), ...pack(6, 0, 5)]), T);
    expect(c.cast).toBe('q');
    expect(c.aimX).toBeGreaterThan(4);
  });

  it('no Q on 2 enemies, on cooldown, beyond cast range, or on marks and rising enemies', () => {
    const me = unit('a', 0, -4);
    expect(decide(view(me, [], pack(0, 3, 2)), T).cast).not.toBe('q');
    expect(decide(view(unit('a', 0, -4, 'standing', { qCd: 1 }), [], pack(0, 3)), T).cast).not.toBe('q');
    expect(decide(view(me, [], pack(0, -4 + Z.castRange + 2)), T).cast).not.toBe('q');
    const marks = [enemy(0, 3, 'telegraph'), enemy(0.5, 3, 'spawning'), enemy(1, 3, 'telegraph')];
    expect(decide(view(me, [], marks), T).cast).toBe('none');
  });

  it('the boss alone is worth a Q', () => {
    const me = unit('a', 0, -4);
    expect(decide(view(me, [], [enemy(0, 4, 'moving', 'boss')]), T).cast).toBe('q');
  });

  it('a downed or dead bot casts nothing', () => {
    for (const st of ['downed', 'dead'] as const)
      expect(decide(view(unit('a', 0, -4, st), [], pack(0, 3)), T).cast).toBe('none');
  });
});

describe('bot brain: E (stage 1e.3)', () => {
  it('Ember steps toward the centre when hurt with an enemy within 2 m', () => {
    const me = unit('a', 8, 0, 'standing', { hp: 150, qCd: 5 });
    const c = decide(view(me, [], [enemy(9, 0)]), T);
    expect(c.cast).toBe('e');
    expect(Math.hypot(c.aimX, c.aimZ)).toBeLessThan(Math.hypot(me.x, me.z));
    // Healthy: no step.
    expect(decide(view(unit('a', 8, 0, 'standing', { qCd: 5 }), [], [enemy(9, 0)]), T).cast).toBe('none');
  });

  it('Bastion uses Stone skin with 3 enemies within the taunt radius, or next to the boss', () => {
    const k = T.heroes.bastion.utility;
    const me = unit('a', 0, 0, 'standing', { hero: 'bastion', qCd: 5 });
    const around = [enemy(k.tauntRadius - 1, 0), enemy(0, k.tauntRadius - 1), enemy(-(k.tauntRadius - 1), 0)];
    expect(decide(view(me, [], around), T).cast).toBe('e');
    expect(decide(view(me, [], around.slice(0, 2)), T).cast).toBe('none');
    expect(decide(view(me, [], [enemy(2, 0, 'moving', 'boss')]), T).cast).toBe('e');
  });

  it('Tide heals when it or a standing ally within the radius is below 60%', () => {
    const r = T.heroes.tide.utility.radius;
    const tide = (more: Partial<BotUnit> = {}) =>
      unit('a', 0, 0, 'standing', { hero: 'tide', qCd: 5, ...more });
    const hurt = (x: number) => unit('b', x, 0, 'standing', { hp: 150 });
    expect(decide(view(tide(), [hurt(r - 1)]), T).cast).toBe('e');
    expect(decide(view(tide(), [hurt(r + 2)]), T).cast).toBe('none');
    expect(decide(view(tide({ hp: 200 })), T).cast).toBe('e');
    expect(decide(view(tide({ hp: 380 }), [unit('b', 2, 0, 'standing', { hp: 380 })]), T).cast).toBe('none');
    // A downed ally is revived, not healed.
    expect(decide(view(tide(), [unit('b', 2, 0, 'downed', { hp: 0 })]), T).cast).toBe('none');
  });

  it('Tide heals before casting Q', () => {
    const me = unit('a', 0, -4, 'standing', { hero: 'tide', hp: 150 });
    expect(decide(view(me, [], pack(0, 3)), T).cast).toBe('e');
  });

  it('Gale dashes into a pack of 3 only when the dash ends inside the ring', () => {
    const d = T.heroes.gale.utility.distance;
    const inside = unit('a', 0, -4, 'standing', { hero: 'gale', qCd: 5 });
    const c = decide(view(inside, [], pack(0, -4 + d - 2)), T);
    expect(c.cast).toBe('e');
    expect(c.aimZ).toBeGreaterThan(inside.z);
    // From near the edge, toward the outside: the dash would end past the ring.
    const edge = unit('a', 0, T.ring.radius - 3, 'standing', { hero: 'gale', qCd: 5 });
    expect(decide(view(edge, [], pack(0, T.ring.radius + 1)), T).cast).toBe('none');
  });

  it('E on cooldown is never sent', () => {
    const me = unit('a', 8, 0, 'standing', { hp: 100, qCd: 5, eCd: 2 });
    expect(decide(view(me, [], [enemy(9, 0)]), T).cast).toBe('none');
  });
});

// Stage 2c.2 (NOTES.md 2026-11-15, 2c planning "Bots"): the four new heroes' E rules.
describe('bot brain: E (stage 2c)', () => {
  it('Brand charges into a pack of 3 when the charge ends inside the ring', () => {
    const d = T.heroes.brand.utility.distance;
    const me = unit('a', 0, -4, 'standing', { hero: 'brand', qCd: 5 });
    const c = decide(view(me, [], pack(0, -4 + d - 2)), T);
    expect(c.cast).toBe('e');
    expect(c.aimZ).toBeGreaterThan(me.z);
    // Two enemies are not a pack.
    expect(decide(view(me, [], pack(0, -4 + d - 2, 2)), T).cast).toBe('none');
    // Toward the outside from near the edge: the charge would end past the ring.
    const edge = unit('a', 0, T.ring.radius - 3, 'standing', { hero: 'brand', qCd: 5 });
    expect(decide(view(edge, [], pack(0, T.ring.radius + 1)), T).cast).toBe('none');
  });

  it('Brand never charges into a column (the charge would stop short)', () => {
    const col = T.arena.obstacles.find((o) => o.kind === 'column' && o.x < -8)!;
    // A pack straight behind the column, the bot 3.5 m in front of it.
    const me = unit('a', col.x, col.z + 3.5, 'standing', { hero: 'brand', qCd: 5 });
    expect(decide(view(me, [], pack(col.x, col.z - 2)), T).cast).toBe('none');
    // The same shape with no column in the way (the +x sector is free): it charges.
    const free = unit('a', -col.x, col.z + 3.5, 'standing', { hero: 'brand', qCd: 5 });
    expect(decide(view(free, [], pack(-col.x, col.z - 2)), T).cast).toBe('e');
  });

  it('Quarry throws a Spike line at an enemy within its length', () => {
    const len = T.heroes.quarry.utility.length;
    const me = unit('a', 0, 0, 'standing', { hero: 'quarry', qCd: 5 });
    const c = decide(view(me, [], [enemy(len - 2, 0)]), T);
    expect(c.cast).toBe('e');
    expect(c.aimX).toBeCloseTo(len - 2);
    expect(c.aimZ).toBeCloseTo(0);
    expect(decide(view(me, [], [enemy(len + 1, 0)]), T).cast).toBe('none');
    expect(decide(view(me, [], [enemy(4, 0, 'telegraph'), enemy(5, 0, 'spawning')]), T).cast).toBe('none');
  });

  it('Surge raises Tidal guard below 70% HP with an enemy within 3 m', () => {
    const surge = (hp: number) => unit('a', 0, 0, 'standing', { hero: 'surge', hp, maxHp: 460, qCd: 5 });
    expect(decide(view(surge(300), [], [enemy(2, 0)]), T).cast).toBe('e');
    expect(decide(view(surge(380), [], [enemy(2, 0)]), T).cast).toBe('none');
    expect(decide(view(surge(300), [], [enemy(4, 0)]), T).cast).toBe('none');
  });

  it('Surge guards before casting Q', () => {
    const me = unit('a', 0, -4, 'standing', { hero: 'surge', hp: 300, maxHp: 460 });
    expect(decide(view(me, [], pack(0, -2)), T).cast).toBe('e');
  });

  it('Zephyr raises a Wind wall toward the nearest skeleton mage within 14 m', () => {
    const me = unit('a', 0, 0, 'standing', { hero: 'zephyr', qCd: 5 });
    const c = decide(
      view(me, [], [enemy(3, 0), enemy(0, 12, 'moving', 'ranged'), enemy(0, -13, 'moving', 'ranged')]),
      T,
    );
    expect(c.cast).toBe('e');
    expect(c.aimX).toBeCloseTo(0);
    expect(c.aimZ).toBeCloseTo(12);
    // Rushers only, or the mage too far, or still rising: no wall.
    expect(decide(view(me, [], [enemy(10, 0), enemy(0, 10, 'moving', 'brute')]), T).cast).toBe('none');
    expect(decide(view(me, [], [enemy(0, 15, 'moving', 'ranged')]), T).cast).toBe('none');
    expect(decide(view(me, [], [enemy(0, 10, 'spawning', 'ranged')]), T).cast).toBe('none');
  });

  it.each(HERO_IDS)('%s never sends E on cooldown', (hero) => {
    const me = unit('a', 0, 0, 'standing', { hero, hp: 100, qCd: 5, eCd: 2 });
    const foes = [
      ...pack(2, 0, 5),
      enemy(1, 0),
      enemy(0, 8, 'moving', 'ranged'),
      enemy(-2, 0, 'moving', 'boss'),
    ];
    expect(decide(view(me, [unit('b', 1, 1, 'standing', { hp: 50 })], foes), T).cast).not.toBe('e');
  });
});

describe('bot brain: melee and range per hero (stage 1e.3)', () => {
  it.each(['bastion', 'gale', 'brand', 'surge'] as const)(
    '%s walks up to the nearest enemy and swings in reach',
    (hero) => {
      const reach = T.heroes[hero].melee.reach;
      const far = unit('a', 0, 0, 'standing', { hero, qCd: 5, eCd: 5 });
      const walking = decide(view(far, [], [enemy(6, 0)]), T);
      expect(heading(walking, far, 6, 0)).toBeGreaterThan(0.9);
      expect(walking.attack).toBe(false);
      const near = unit('a', 6 - reach + 0.3, 0, 'standing', { hero, qCd: 5, eCd: 5 });
      expect(decide(view(near, [], [enemy(6, 0)]), T).attack).toBe(true);
    },
  );

  it('melee bots stay within 0.85 of the ring radius', () => {
    const leash = T.ring.radius * 0.85;
    const me = unit('a', 0, leash, 'standing', { hero: 'bastion', qCd: 5, eCd: 5 });
    const c = decide(view(me, [], [enemy(0, T.ring.radius + 6)]), T);
    expect(c.moveZ).toBeLessThanOrEqual(0.05);
  });

  it('melee bots go for an enemy they can reach before one past the leash', () => {
    const me = unit('a', 0, 15, 'standing', { hero: 'bastion', qCd: 5, eCd: 5 });
    // Nearer, but outside the ring past the leash; the other is inside.
    const c = decide(view(me, [], [enemy(0, T.ring.radius + 2, 'moving', 'brute'), enemy(0, 6)]), T);
    expect(c.moveZ).toBeLessThan(-0.9);
  });

  it('melee bots chase a ranged skeleton a little past the ring while healthy', () => {
    const me = unit('a', 0, T.ring.radius - 1, 'standing', { hero: 'gale', qCd: 5, eCd: 5 });
    const foe = [enemy(0, T.ring.radius + 3, 'moving', 'ranged')];
    expect(decide(view(me, [], foe), T).moveZ).toBeGreaterThan(0.9);
    // Hurt: back to the leash.
    const hurt = unit('a', 0, T.ring.radius - 1, 'standing', { hero: 'gale', qCd: 5, eCd: 5, hp: 100 });
    expect(decide(view(hurt, [], foe), T).moveZ).toBeLessThan(0);
    // Not a ranged skeleton: no chase out.
    expect(decide(view(me, [], [enemy(0, T.ring.radius + 3, 'moving', 'rusher')]), T).moveZ).toBeLessThan(0);
  });

  it('a chase out of the ring starts above 60% HP and goes on down to 30% (hysteresis)', () => {
    const at = (hp: number) =>
      unit('a', 0, T.ring.radius - 1, 'standing', { hero: 'gale', qCd: 5, eCd: 5, hp });
    const foe = [enemy(0, T.ring.radius + 3, 'moving', 'ranged')];
    const fresh = (hp: number) => decide(view(at(hp), [], foe), T);
    const going = (hp: number) => decide({ ...view(at(hp), [], foe), chasing: true }, T);
    expect(fresh(260).chasing).toBe(true);
    expect(fresh(200).chasing).toBe(false);
    expect(fresh(200).moveZ).toBeLessThan(0);
    expect(going(200).chasing).toBe(true);
    expect(going(200).moveZ).toBeGreaterThan(0.9);
    expect(going(100).chasing).toBe(false);
  });

  it('Tide shoots at its own longer range', () => {
    const r = (T.heroes.ember.bolt.range + T.heroes.tide.bolt.range) / 2;
    const foe = [enemy(0, r)];
    expect(
      decide(view(unit('a', 0, 0, 'standing', { hero: 'tide', qCd: 5, eCd: 5 }), [], foe), T).attack,
    ).toBe(true);
    expect(decide(view(unit('a', 0, 0, 'standing', { qCd: 5, eCd: 5 }), [], foe), T).attack).toBe(false);
  });
});

describe('bot brain: boss slam (stage 1e.3)', () => {
  it('walks straight out of a winding-up slam', () => {
    const slam = T.enemies.boss.slam;
    const me = unit('a', 0, 4, 'standing', { hero: 'bastion', qCd: 5, eCd: 5 });
    const c = decide(view(me, [], [enemy(slam.radius - 1, 4, 'slamming', 'boss')]), T);
    expect(heading(c, me, -10, 4)).toBeGreaterThan(0.95);
    expect(Math.hypot(c.moveX, c.moveZ)).toBeCloseTo(1);
  });

  it('a slam far away changes nothing', () => {
    const me = unit('a', 0, 4, 'standing', { qCd: 5, eCd: 5 });
    const boss = enemy(T.enemies.boss.slam.radius + 6, 4, 'slamming', 'boss');
    const moving = enemy(T.enemies.boss.slam.radius + 6, 4, 'moving', 'boss');
    expect(decide(view(me, [], [boss]), T)).toEqual(decide(view(me, [], [moving]), T));
  });

  describe('obstacles (stage 2b.1)', () => {
    function withRock(x: number, z: number, r = 1.4) {
      const t = structuredClone(TUNING);
      t.arena.obstacles = [{ x, z, r, kind: 'rock' }];
      return t;
    }

    it('walks home around a rock in the way', () => {
      const t = withRock(0, 15);
      const me = unit('a', 0.1, 18.5);
      const c = decide(view(me), t);
      expect(Math.abs(c.moveX)).toBeGreaterThan(0.3);
      expect(c.moveZ).toBeLessThan(0);
      // Without the rock: straight home.
      expect(heading(decide(view(me), withRock(30, 30)), me, 0, 0)).toBeGreaterThan(0.99);
    });

    it("Ember doesn't Flame step into a rock", () => {
      const me = unit('a', 8, 0, 'standing', { hp: 150, qCd: 5 });
      expect(decide(view(me, [], [enemy(9, 0)]), withRock(5, 0)).cast).toBe('none');
    });

    it("Gale doesn't dash into a rock", () => {
      const d = TUNING.heroes.gale.utility.distance;
      const me = unit('a', 0, -4, 'standing', { hero: 'gale', qCd: 5 });
      expect(decide(view(me, [], pack(0, -4 + d - 2)), withRock(0, -1)).cast).toBe('none');
    });
  });
});
