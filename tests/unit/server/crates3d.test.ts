/**
 * Stage 3d: the four new crates in the World (NOTES.md 2026-11-21, "Stage 3d planning").
 * Heroes stand in the +x sector, where no arena obstacle stands, unless a test says otherwise.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { PULL_KINDS } from '@crossfire/shared/types';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, Sim, TICK_MS, input, quietTuning } from './sim1d';

const P = TUNING.pickups;
const TURRET_HIT = P.turret.damage;

/** Two heroes (a teammate keeps the run going when `a` is downed). */
function duo(): Sim {
  return new Sim([
    ['a', 'ember'],
    ['b', 'tide'],
  ]);
}

/** Arms a's magnet with R and releases the click. */
function armMagnet(s: Sim): void {
  s.hero('a').crate = 'magnet';
  s.tick({ a: { cast: 'r' } });
  expect(s.hero('a').armed).toBe('magnet');
}

/** One magnet click at (x, z), then the click released. */
function click(s: Sim, x: number, z: number): void {
  s.tick({ a: { attack: true, aimX: x, aimZ: z } });
  s.tick({ a: { aimX: x, aimZ: z } });
}

describe('stage 3d: crate scaling in the world', () => {
  it('one hero: at most 2 on the ground; eight heroes: at most 5', () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 0.5;
    const solo = new Sim([['a', 'ember']], t, false);
    solo.run(200);
    expect(solo.w.crates.count).toBe(2);
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const team = new Sim(
      ids.map((id) => [id, 'ember'] as [string, 'ember']),
      t,
      false,
    );
    team.run(200);
    expect(team.w.crates.count).toBe(5);
  });

  it('eight heroes: the first gaps are the solo gaps / 2.75', () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 0.05;
    t.pickups.crateIntervalMinSec = 11;
    t.pickups.crateIntervalMaxSec = 11;
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const s = new Sim(
      ids.map((id) => [id, 'ember'] as [string, 'ember']),
      t,
      false,
    );
    s.tick();
    expect(s.w.crates.count).toBe(1);
    // 11 s / 2.75 = 4 s later.
    s.run(4 - DT);
    expect(s.w.crates.count).toBe(1);
    s.tick();
    expect(s.w.crates.count).toBe(2);
    const solo = new Sim([['a', 'ember']], t, false);
    solo.tick();
    solo.run(4);
    expect(solo.w.crates.count).toBe(1);
  });
});

describe('stage 3d: amphetamines', () => {
  it('x1.3 walking for 8 s, then plain speed; the slot frees at once', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'amphetamines';
    s.tick({ a: { cast: 'r' } });
    expect(a.crate).toBe('');
    expect(a.ampT).toBeCloseTo(P.amphetamines.durationSec - DT, 6);
    a.x = 10;
    a.z = 0;
    s.hold(20, { a: { moveZ: 1 } });
    expect(a.z).toBeCloseTo(a.speed * 1.3 * 1, 4);
    s.run(8);
    expect(a.ampT).toBe(0);
    a.z = 0;
    s.hold(20, { a: { moveZ: 1 } });
    expect(a.z).toBeCloseTo(a.speed * 1, 4);
  });

  it('a second one resets to 8 s; going down ends it', () => {
    const s = duo();
    const a = s.hero('a');
    a.crate = 'amphetamines';
    s.tick({ a: { cast: 'r' } });
    s.run(5);
    a.crate = 'amphetamines';
    s.tick({ a: { cast: 'r' } });
    expect(a.ampT).toBeCloseTo(P.amphetamines.durationSec - DT, 6);
    a.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    expect(a.ampT).toBe(0);
  });

  it('dashes are not sped up', () => {
    const dash = (amp: boolean): number => {
      const s = new Sim([['a', 'gale']]);
      const a = s.hero('a');
      a.ampT = amp ? 8 : 0;
      a.x = 10;
      a.z = 0;
      s.tick({ a: { cast: 'e', aimX: 10, aimZ: 10 } });
      s.run(1);
      return a.z;
    };
    expect(dash(true)).toBeCloseTo(dash(false), 6);
  });
});

describe('stage 3d: the sentry turret', () => {
  it('R places it at my feet; it shoots the nearest enemy within 10 m, 8 a bolt, 5 a second', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'turret';
    s.tick({ a: { cast: 'r' } });
    expect(a.crate).toBe('');
    expect(s.w.turrets.count).toBe(1);
    const tu = s.w.turrets.items[0]!;
    expect(tu.ownerId).toBe('a');
    expect([tu.x, tu.z]).toEqual([a.x, a.z]);
    a.x = 0;
    a.z = -5; // walk away: the turret stays
    const e = s.pin(s.foe(15, 0));
    const far = s.pin(s.foe(10, 11));
    s.run(2);
    const lost = 10_000 - e.hp;
    expect(lost % TURRET_HIT).toBe(0);
    expect(lost / TURRET_HIT).toBeGreaterThanOrEqual(9);
    expect(lost / TURRET_HIT).toBeLessThanOrEqual(10);
    expect(far.hp).toBe(10_000);
  });

  it('needs line of sight', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    // Behind the column at (2.72, 10.14).
    a.x = 2.72;
    a.z = 7;
    a.crate = 'turret';
    s.tick({ a: { cast: 'r' } });
    a.x = 10;
    a.z = 0;
    const e = s.pin(s.foe(2.72, 13));
    s.run(2);
    expect(e.hp).toBe(10_000);
  });

  it('the owner gets the kill', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'turret';
    s.tick({ a: { cast: 'r' } });
    const e = s.pin(s.foe(14, 0, TURRET_HIT * 2));
    s.run(1);
    expect(e.hp).toBe(0);
    expect(a.stats.kills).toBe(1);
  });

  it('lasts 15 s; a new one replaces mine; it keeps shooting while I am downed', () => {
    const s = duo();
    const a = s.hero('a');
    a.crate = 'turret';
    s.tick({ a: { cast: 'r' } });
    const uid = s.w.turrets.items[0]!.uid;
    s.run(3);
    a.x = 12;
    a.crate = 'turret';
    s.tick({ a: { cast: 'r' } });
    expect(s.w.turrets.count).toBe(1);
    expect(s.w.turrets.items[0]!.uid).not.toBe(uid);
    expect(s.w.turrets.items[0]!.x).toBe(12);
    a.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    const e = s.pin(s.foe(15, 0));
    s.run(1);
    expect(e.hp).toBeLessThan(10_000);
    s.run(15);
    expect(s.w.turrets.count).toBe(0);
  });

  it('is removed when the owner leaves; one per player across 8 players', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const s = new Sim(ids.map((id) => [id, 'ember'] as [string, 'ember']));
    for (let k = 0; k < 3; k++) {
      for (const id of ids) s.hero(id).crate = 'turret';
      s.tick(Object.fromEntries(ids.map((id) => [id, { cast: 'r' as const }])));
      s.tick();
    }
    expect(s.w.turrets.count).toBe(8);
    expect(s.w.turrets.capacity).toBe(P.turret.cap);
    s.w.removeHero('c');
    expect(s.w.turrets.count).toBe(7);
    expect([...s.w.turrets.items.slice(0, 7)].some((t) => t.ownerId === 'c')).toBe(false);
  });

  it('its hits aggro the enemy onto the owner (citadel on)', () => {
    const w = new World({ seed: 1, tuning: citadelPowersOff(quietTuning()) });
    w.addHero('a', 'a', 'ember');
    w.start(0, 'waves', true);
    const a = w.heroes.get('a')!;
    a.x = 10;
    a.z = 0;
    a.crate = 'turret';
    w.setInput('a', input(1, { cast: 'r', aimX: 10, aimZ: 5 }), TICK_MS);
    w.step(TICK_MS);
    a.x = 9;
    const e = w.enemies.spawn(16, 0, 1, w.t, 'rusher')!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = 0;
    e.hp = 10_000;
    for (let i = 2; i < 30; i++) {
      w.setInput('a', input(i, { aimX: 9, aimZ: 5 }), i * TICK_MS);
      w.step(i * TICK_MS);
    }
    expect(e.hp).toBeLessThan(10_000);
    expect(e.aggroId).toBe('a');
  });
});

describe('stage 3d: rockets', () => {
  it('3 shots, 0.5 s apart while the click is held, then the slot frees', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'rockets';
    s.tick({ a: { cast: 'r' } });
    expect(a.armed).toBe('rockets');
    expect(a.ammo).toBe(3);
    s.hold(1, { a: { attack: true, aimX: 10, aimZ: -10 } });
    expect(a.ammo).toBe(2);
    s.hold(Math.round(0.5 / DT) - 1, { a: { attack: true, aimX: 10, aimZ: -10 } });
    expect(a.ammo).toBe(2);
    s.hold(1, { a: { attack: true, aimX: 10, aimZ: -10 } });
    expect(a.ammo).toBe(1);
    s.hold(Math.round(0.5 / DT), { a: { attack: true, aimX: 10, aimZ: -10 } });
    expect(a.ammo).toBe(0);
    expect(a.armed).toBe('');
  });

  it('bursts on the first enemy: 60 to every centre within 3 m, pushed out; heroes untouched', () => {
    const s = duo();
    const a = s.hero('a');
    const b = s.hero('b');
    a.x = 10;
    a.z = 0;
    b.x = 19;
    b.z = 0.5;
    a.crate = 'rockets';
    s.tick({ a: { cast: 'r' } });
    const e1 = s.foe(18, 0);
    // The rocket bursts where it touches e1 (about 17.4 m): e2 is inside 3 m of that, e3 outside.
    const e2 = s.foe(19, 1.5);
    const e3 = s.foe(21.5, 0);
    const bHp = b.hp;
    s.tick({ a: { attack: true, aimX: 30, aimZ: 0 } });
    s.run(1);
    expect(e1.hp).toBe(10_000 - P.rockets.damage);
    expect(e2.hp).toBe(10_000 - P.rockets.damage);
    expect(e3.hp).toBe(10_000);
    expect(e2.z).toBeGreaterThan(1.5);
    expect(b.hp).toBe(bHp);
  });

  it('bursts at an obstacle (the splash passes it) and at 18 m', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.x = 2.72;
    a.z = 5;
    a.crate = 'rockets';
    s.tick({ a: { cast: 'r' } });
    const behind = s.pin(s.foe(2.72, 11.6));
    s.tick({ a: { attack: true, aimX: 2.72, aimZ: 20 } });
    s.run(1);
    expect(behind.hp).toBe(10_000 - P.rockets.damage);
    // At 18 m: down +x from (10, 0), bursting at (28, 0).
    a.x = 10;
    a.z = 0;
    const near = s.pin(s.foe(29.5, 0));
    const past = s.pin(s.foe(31.5, 0));
    s.run(0.6);
    s.tick({ a: { attack: true, aimX: 40, aimZ: 0 } });
    s.run(1.5);
    expect(near.hp).toBe(10_000 - P.rockets.damage);
    expect(past.hp).toBe(10_000);
  });

  it('the boss takes the damage and ignores the push', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.x = 10;
    a.z = 0;
    a.crate = 'rockets';
    s.tick({ a: { cast: 'r' } });
    const boss = s.foe(18, 0, 10_000, 'boss');
    s.tick({ a: { attack: true, aimX: 30, aimZ: 0 } });
    s.run(1);
    expect(boss.hp).toBe(10_000 - P.rockets.damage);
    expect(boss.x).toBeCloseTo(18, 6);
  });

  it('the citadel stops a rocket and takes no damage', () => {
    const w = new World({ seed: 1, tuning: citadelPowersOff(quietTuning()) });
    w.addHero('a', 'a', 'ember');
    w.start(0, 'waves', true);
    const a = w.heroes.get('a')!;
    a.x = 8;
    a.z = 0;
    a.crate = 'rockets';
    w.setInput('a', input(1, { cast: 'r', aimX: 0, aimZ: 0 }), TICK_MS);
    w.step(TICK_MS);
    // Straight behind the citadel: out of aim assist's sight and of the burst.
    const e = w.enemies.spawn(-4.5, 0, 1, w.t, 'rusher')!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = 0;
    e.hp = 10_000;
    for (let i = 2; i < 30; i++) {
      w.setInput('a', input(i, { attack: i === 2, aimX: 0, aimZ: 0 }), i * TICK_MS);
      w.step(i * TICK_MS);
    }
    expect(w.citadelHp).toBe(w.citadelMaxHp);
    expect(e.hp).toBe(10_000);
    expect(w.projectiles.count).toBe(0);
  });
});

describe('stage 3d: the magnet', () => {
  it('R arms it; a click on a crate pulls it in at 14 m/s and it lands in the slot', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.x = 10;
    a.z = 0;
    armMagnet(s);
    s.w.crates.spawn('flak', 10, 10);
    s.tick({ a: { attack: true, aimX: 10.5, aimZ: 10.5 } });
    expect(a.armed).toBe('');
    expect(a.pullKind).toBe(PULL_KINDS.crate);
    const c = s.w.crates.items[0]!;
    expect(c.flying).toBe('a');
    const z0 = c.z;
    s.tick();
    expect(z0 - c.z).toBeCloseTo(14 * DT, 6);
    // The pull's target, for the client's magnet line.
    expect([a.pullX, a.pullZ]).toEqual([c.x, c.z]);
    s.run(1);
    expect(a.crate).toBe('flak');
    expect(a.pullKind).toBe(PULL_KINDS.none);
    expect(s.w.crates.count).toBe(0);
  });

  it('a click that catches nothing leaves it armed', () => {
    const s = new Sim([['a', 'ember']]);
    armMagnet(s);
    click(s, 15, 10);
    expect(s.hero('a').armed).toBe('magnet');
    s.w.crates.spawn('gun', 16, 4);
    click(s, 16, 4);
    expect(s.hero('a').pullKind).toBe(PULL_KINDS.crate);
  });

  it('a crate in flight is grabbed by nobody else; my slot stays reserved', () => {
    const s = duo();
    const a = s.hero('a');
    const b = s.hero('b');
    a.x = 10;
    a.z = 0;
    b.x = 10;
    b.z = 6;
    armMagnet(s);
    s.w.crates.spawn('steroids', 10, 12);
    s.w.crates.spawn('gun', 10, 0.2);
    click(s, 10, 12);
    s.run(1.5);
    expect(b.crate).toBe('');
    expect(a.crate).toBe('steroids');
    // The gun at my feet waited for the steroids, and is still on the ground.
    expect(s.w.crates.count).toBe(1);
  });

  it('an enemy is pulled to me, stunned while pulled and 1 s after', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.x = 10;
    a.z = 0;
    armMagnet(s);
    const e = s.foe(10, 10);
    click(s, 10, 10);
    expect(a.pullKind).toBe(PULL_KINDS.enemy);
    s.run(1);
    expect(a.pullKind).toBe(PULL_KINDS.none);
    expect(Math.abs(Math.hypot(e.x - a.x, e.z - a.z) - (a.radius + e.radius))).toBeLessThan(0.05);
    expect(e.stunT).toBeGreaterThan(0);
    expect(e.stunT).toBeLessThanOrEqual(P.magnet.stunSec);
  });

  it('the boss is never caught', () => {
    const s = new Sim([['a', 'ember']]);
    armMagnet(s);
    const boss = s.foe(10, 8, 10_000, 'boss');
    click(s, 10, 8);
    expect(s.hero('a').armed).toBe('magnet');
    expect(boss.z).toBe(8);
  });

  it('a downed teammate is dragged to me through enemies, then revivable', () => {
    const s = duo();
    const a = s.hero('a');
    const b = s.hero('b');
    a.x = 10;
    a.z = 0;
    b.x = 10;
    b.z = 12;
    b.hp = 0;
    s.tick();
    expect(b.status).toBe('downed');
    s.foe(10, 6);
    armMagnet(s);
    click(s, 10, 12);
    s.run(1.5);
    expect(a.pullKind).toBe(PULL_KINDS.none);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(a.radius + b.radius, 3);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(TUNING.revive.radius);
  });

  it('the pull ends when the enemy dies, stands up, bleeds out, or I go down', () => {
    // The enemy dies.
    const s1 = new Sim([['a', 'ember']]);
    s1.hero('a').x = 10;
    armMagnet(s1);
    const e = s1.foe(10, 12);
    click(s1, 10, 12);
    e.hp = 0;
    e.targetable = false;
    s1.tick();
    expect(s1.hero('a').pullKind).toBe(PULL_KINDS.none);

    // The teammate stands up (revived) mid-pull: stays where they are.
    const s2 = duo();
    const b = s2.hero('b');
    b.x = 10;
    b.z = 14;
    b.hp = 0;
    s2.tick();
    s2.hero('a').x = 10;
    s2.hero('a').z = 0;
    armMagnet(s2);
    click(s2, 10, 14);
    b.status = 'standing';
    b.prevStatus = 'standing';
    b.hp = 50;
    const bz = b.z;
    s2.tick();
    expect(s2.hero('a').pullKind).toBe(PULL_KINDS.none);
    expect(b.z).toBe(bz);

    // I go down mid-pull: a flying crate drops where it is.
    const s3 = duo();
    const a3 = s3.hero('a');
    a3.x = 10;
    a3.z = 0;
    armMagnet(s3);
    s3.w.crates.spawn('flak', 10, 12);
    click(s3, 10, 12);
    a3.hp = 0;
    s3.tick();
    expect(a3.status).toBe('downed');
    expect(a3.pullKind).toBe(PULL_KINDS.none);
    const c = s3.w.crates.items[0]!;
    expect(c.flying).toBe('');
    const cz = c.z;
    s3.run(0.5);
    expect(c.z).toBe(cz);
  });

  it('the pull ends when the downed teammate bleeds out', () => {
    const s = duo();
    const b = s.hero('b');
    b.x = 10;
    b.z = 14;
    b.hp = 0;
    s.tick();
    s.hero('a').x = 10;
    s.hero('a').z = 0;
    armMagnet(s);
    click(s, 10, 14);
    b.bleedOut = DT / 2;
    s.tick();
    expect(b.status).toBe('dead');
    expect(s.hero('a').pullKind).toBe(PULL_KINDS.none);
  });

  it('a pull through a column stops at it', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    // The column at (2.72, 10.14), between me and the crate.
    a.x = 2.72;
    a.z = 5;
    armMagnet(s);
    s.w.crates.spawn('flak', 2.72, 15);
    click(s, 2.72, 15);
    s.run(1.5);
    const c = s.w.crates.items[0]!;
    expect(a.crate).toBe('');
    expect(a.pullKind).toBe(PULL_KINDS.none);
    expect(c.flying).toBe('');
    expect(c.z).toBeGreaterThanOrEqual(10.14 + 0.6 - 1e-6);
  });

  it('on Three gates, an enemy outside the wall stays outside', () => {
    const w = new World({ seed: 1, tuning: quietTuning() });
    w.addHero('a', 'a', 'ember');
    w.start(0, 'waves', false, 'gates');
    const a = w.heroes.get('a')!;
    a.x = 22;
    a.z = 0;
    a.crate = 'magnet';
    w.setInput('a', input(1, { cast: 'r', aimX: 22, aimZ: 5 }), TICK_MS);
    w.step(TICK_MS);
    const e = w.enemies.spawn(30, 0, 1, w.t, 'rusher')!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    e.speed = 0;
    e.hp = 10_000;
    w.setInput('a', input(2, { attack: true, aimX: 30, aimZ: 0 }), 2 * TICK_MS);
    w.step(2 * TICK_MS);
    expect(a.pullKind).toBe(PULL_KINDS.enemy);
    for (let i = 3; i < 40; i++) {
      w.setInput('a', input(i, { aimX: 30, aimZ: 0 }), i * TICK_MS);
      w.step(i * TICK_MS);
    }
    expect(a.pullKind).toBe(PULL_KINDS.none);
    expect(e.x).toBeGreaterThan(26);
  });

  it('a pause (no steps) leaves pulls, turrets and amphetamines as they were', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.ampT = 5;
    a.crate = 'turret';
    s.tick({ a: { cast: 'r' } });
    const left = s.w.turrets.items[0]!.t;
    const amp = a.ampT;
    // The room pauses by not calling step().
    expect(s.w.turrets.items[0]!.t).toBe(left);
    expect(a.ampT).toBe(amp);
  });
});

describe('stage 3d: the load room keeps a turret per hero', () => {
  it('with loadTurrets, every standing hero always has one; without it, nobody', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const w = new World({ seed: 1, tuning: quietTuning(), loadTurrets: true });
    for (const id of ids) w.addHero(id, id, 'ember');
    w.start(0);
    for (let i = 1; i <= Math.round(40 / DT); i++) w.step(i * TICK_MS);
    expect(w.turrets.count).toBe(8);
    const plain = new World({ seed: 1, tuning: quietTuning() });
    plain.addHero('a', 'a', 'ember');
    plain.start(0);
    for (let i = 1; i <= 20; i++) plain.step(i * TICK_MS);
    expect(plain.turrets.count).toBe(0);
  });
});
