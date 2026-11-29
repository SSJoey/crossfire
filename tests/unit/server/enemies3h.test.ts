import { describe, expect, it } from 'vitest';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { ENEMY_FX, ENEMY_BOLT_LOOKS } from '@crossfire/shared/types';
import { enemyFx, type SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, Sim, TICK_MS, input, quietTuning } from './sim1d';

/** Stage 3h (NOTES.md 2026-11-29, "Stage 3h planning"): shieldbearer, archer, assassin. */
const E = TUNING.enemies;

function live(w: World): SimEnemy[] {
  return w.enemies.items.slice(0, w.enemies.count);
}

describe('shieldbearer: stops projectiles from the front', () => {
  /** Ember a at (10, 0); a pinned shieldbearer at (14, 0) facing a (or its taunter). */
  function setup(t: Tuning = quietTuning()) {
    t.enemies.shield.damage = 0;
    const s = new Sim(
      [
        ['a', 'ember'],
        ['b', 'bastion'],
      ],
      t,
    );
    Object.assign(s.hero('a'), { x: 10, z: 0 });
    Object.assign(s.hero('b'), { x: 30, z: 0 });
    const e = s.pin(s.foe(14, 0, 1000, 'shield'));
    return { s, e };
  }

  /** A hero projectile from (x, z) along (dx, dz), as `spawn` makes them. */
  function shoot(s: Sim, x: number, z: number, dx: number, dz: number) {
    // Kit bastion: no bolt passive, so the HP checks are exact.
    return s.w.projectiles.spawn('a', 'bastion', x, z, dx, dz, 22, 14, 20, 0.15)!;
  }

  it('Ember’s bolt from the front: no damage, no burn, the bolt is gone, the spark bit is set', () => {
    const { s, e } = setup();
    s.tick(); // it turns to face a
    let blocked = false;
    for (let i = 0; i < 10; i++) {
      s.tick({ a: { attack: i === 0, aimX: 14, aimZ: 0 } });
      if ((enemyFx(e) & ENEMY_FX.blocked) !== 0) blocked = true;
    }
    expect(e.hp).toBe(1000);
    expect(e.burnT).toBe(0);
    expect(s.w.projectiles.count).toBe(0);
    expect(blocked).toBe(true);
    // The spark fades after blockFxSec.
    s.run(E.shield.blockFxSec + 0.1);
    expect(enemyFx(e) & ENEMY_FX.blocked).toBe(0);
  });

  it('a gun shot, a turret bolt and a citadel Firebolt from the front are stopped too', () => {
    for (const flag of ['gun', 'turret', 'citadel'] as const) {
      const { s, e } = setup();
      s.tick();
      const p = shoot(s, 11, 0, 1, 0);
      p[flag] = true;
      s.hold(5);
      expect(e.hp, flag).toBe(1000);
      expect(s.w.projectiles.count, flag).toBe(0);
    }
  });

  it('from the side and from behind, bolts hit', () => {
    const { s, e } = setup();
    // Taunted by b at (30, 0): it turns (45°/s) to face +x, away from a.
    e.tauntId = 'b';
    e.tauntT = 99;
    s.run(180 / E.shield.turnDegPerSec + 0.5);
    shoot(s, 11, 0, 1, 0); // into its back
    s.hold(5);
    expect(e.hp).toBe(980);
    shoot(s, 14, -3, 0, 1); // from its side (90°)
    s.hold(5);
    expect(e.hp).toBe(960);
  });

  it('it turns toward its target at turnDegPerSec, so its side opens to a hero who moves round', () => {
    const { s, e } = setup();
    s.tick();
    const f0 = e.facing; // facing a, along −x
    // a jumps to its side (+z): after one tick it has turned by at most turnDegPerSec × dt.
    Object.assign(s.hero('a'), { x: 14, z: 4 });
    s.tick();
    const step = Math.abs(e.facing - f0);
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThanOrEqual((E.shield.turnDegPerSec * Math.PI) / 180 / 20 + 1e-9);
    // Straight away, a shot from that side gets in.
    shoot(s, 14, 3, 0, -1);
    s.hold(5);
    expect(e.hp).toBe(980);
    // Given time, it faces a again and blocks.
    s.run(90 / E.shield.turnDegPerSec + 0.5);
    shoot(s, 14, 3, 0, -1);
    s.hold(5);
    expect(e.hp).toBe(980);
  });

  it('other kinds still turn at once', () => {
    const t = quietTuning();
    const s = new Sim([['a', 'bastion']], t);
    Object.assign(s.hero('a'), { x: 10, z: 0 });
    const e = s.pin(s.foe(14, 0, 1000, 'brute'));
    s.tick();
    Object.assign(s.hero('a'), { x: 14, z: 4 });
    s.tick();
    expect(e.facing).toBeCloseTo(0, 6);
  });

  it('a rocket from the front still bursts at the shield, and the burst hurts it', () => {
    const { s, e } = setup();
    s.tick();
    const p = shoot(s, 11, 0, 1, 0);
    p.rocket = true;
    p.damage = 0;
    s.hold(5);
    expect(e.hp).toBe(1000 - TUNING.pickups.rockets.damage);
  });

  it('melee from the front hits as normal', () => {
    const t = quietTuning();
    t.enemies.shield.damage = 0;
    const s = new Sim([['a', 'bastion']], t);
    Object.assign(s.hero('a'), { x: 10, z: 0 });
    const e = s.pin(s.foe(11.5, 0, 1000, 'shield'));
    s.tick();
    s.hold(3, { a: { attack: true, aimX: 11.5, aimZ: 0 } });
    expect(e.hp).toBeLessThan(1000);
  });

  it('a Q zone on it hurts it from the front', () => {
    const { s, e } = setup();
    s.tick();
    s.tick({ a: { cast: 'q', aimX: 14, aimZ: 0 } });
    s.run(2);
    expect(e.hp).toBeLessThan(1000);
  });
});

describe('archer: an aim line, then a fast straight bolt', () => {
  function setup() {
    const t = quietTuning();
    t.enemies.archer.damage = 10;
    const s = new Sim([['a', 'bastion']], t);
    Object.assign(s.hero('a'), { x: 10, z: 0 });
    const e = s.pin(s.foe(22, 0, 1000, 'archer'));
    return { s, e };
  }

  it('aims for swingWindupSec, then shoots an arrow at boltSpeed', () => {
    const { s, e } = setup();
    let aimTicks = 0;
    let bolt = null as null | { speed: number; look: number };
    for (let i = 0; i < Math.round(3 / DT) && !bolt; i++) {
      s.tick();
      if (e.state === 'aiming') aimTicks++;
      if (s.w.enemyBolts.count > 0) bolt = s.w.enemyBolts.items[0]!;
    }
    expect(aimTicks * DT).toBeCloseTo(E.archer.swingWindupSec, 1);
    expect(bolt).not.toBeNull();
    expect(bolt!.speed).toBe(E.archer.boltSpeed);
    expect(bolt!.look).toBe(ENEMY_BOLT_LOOKS.arrow);
  });

  it('the arrow lands on a hero who stands still', () => {
    const { s } = setup();
    const a = s.hero('a');
    s.run(2.5);
    expect(a.hp).toBeLessThan(a.maxHp);
  });

  it('the facing locks during the aim: a sidestep dodges the arrow', () => {
    const { s, e } = setup();
    const a = s.hero('a');
    for (let i = 0; i < 200 && e.state !== 'aiming'; i++) s.tick();
    expect(e.state).toBe('aiming');
    // Walk 3 m sideways while it aims (Bastion's speed), then stand.
    for (let i = 0; i < 40; i++) s.tick({ a: { moveX: 0, moveZ: 1 } });
    s.run(1);
    expect(a.z).toBeGreaterThan(2);
    expect(a.hp).toBe(a.maxHp);
  });

  it('a Wind wall stops the arrow', () => {
    const { s, e } = setup();
    const a = s.hero('a');
    s.w.walls.spawn(16, -3, 16, 3, 10);
    s.run(3);
    expect(e.swingCd).toBeGreaterThan(0); // it did shoot
    expect(a.hp).toBe(a.maxHp);
  });

  it('a stun cancels the aim', () => {
    const { s, e } = setup();
    for (let i = 0; i < 200 && e.state !== 'aiming'; i++) s.tick();
    e.stunT = 1;
    s.tick();
    expect(e.state).toBe('moving');
    s.run(0.5);
    expect(s.w.enemyBolts.count).toBe(0);
  });

  it('holds behind a shieldbearer, like a mage behind a brute', () => {
    const t = quietTuning();
    t.enemies.archer.damage = 0;
    t.enemies.shield.damage = 0;
    const s = new Sim([['a', 'bastion']], t);
    Object.assign(s.hero('a'), { x: 10, z: 0 });
    s.pin(s.foe(10, 6, 1000, 'shield'));
    const r = s.foe(14, 10, 1000, 'archer');
    r.speed = 1.75;
    s.run(8);
    // Spot: on the line hero → shield at max(keepDist 12, 6 + 2) = 12 m: (10, 12).
    expect(Math.hypot(r.x - 10, r.z - 12)).toBeLessThan(E.behaviour.formation.arrive + 0.5);
  });

  it('mages also hold behind a shieldbearer', () => {
    const t = quietTuning();
    t.enemies.ranged.damage = 0;
    t.enemies.shield.damage = 0;
    const s = new Sim([['a', 'bastion']], t);
    Object.assign(s.hero('a'), { x: 10, z: 0 });
    s.pin(s.foe(10, 6, 1000, 'shield'));
    const r = s.foe(14, 8, 1000, 'ranged');
    r.speed = 1.75;
    s.run(6);
    expect(Math.hypot(r.x - 10, r.z - 9)).toBeLessThan(E.behaviour.formation.arrive + 0.5);
  });
});

describe('assassin: the weakest, else the loneliest; a tell, then a dash', () => {
  function setup(t: Tuning = quietTuning()) {
    t.enemies.assassin.damage = 0;
    const s = new Sim(
      [
        ['a', 'bastion'],
        ['b', 'bastion'],
        ['c', 'bastion'],
      ],
      t,
    );
    Object.assign(s.hero('a'), { x: 10, z: 0 });
    Object.assign(s.hero('b'), { x: 11, z: 0 });
    Object.assign(s.hero('c'), { x: 10, z: 8 });
    return s;
  }

  it('goes for a hero below 40% HP over a nearer, lonelier healthy one', () => {
    const s = setup();
    const b = s.hero('b');
    b.hp = b.maxHp * 0.3;
    const e = s.foe(10, 10, 1000, 'assassin');
    s.tick();
    expect(e.targetId).toBe('b');
  });

  it('with nobody low, the hero farthest from any teammate', () => {
    const s = setup();
    const e = s.foe(11, 1, 1000, 'assassin');
    s.tick();
    expect(e.targetId).toBe('c');
  });

  it('keeps its pick for repickSec, then picks again', () => {
    const s = setup();
    const e = s.foe(10, 20, 1000, 'assassin');
    s.tick();
    expect(e.targetId).toBe('c');
    const a = s.hero('a');
    a.hp = a.maxHp * 0.2;
    s.run(E.assassin.repickSec - 0.5);
    expect(e.targetId).toBe('c');
    s.run(1);
    expect(e.targetId).toBe('a');
  });

  it('within dash range: lunging for tellSec, then a dash that hits its target once for the dash damage', () => {
    const s = setup();
    const c = s.hero('c');
    const e = s.foe(10, 8 + 6, 1000, 'assassin');
    e.speed = 0;
    let lungeTicks = 0;
    let dashed = false;
    for (let i = 0; i < Math.round(2 / DT); i++) {
      s.tick();
      if (e.state === 'lunging') lungeTicks++;
      if (e.state === 'dashing') dashed = true;
    }
    expect(lungeTicks * DT).toBeCloseTo(E.assassin.dash.tellSec, 1);
    expect(dashed).toBe(true);
    // Bastion's Steadfast and Bulwark lower enemy hits; one hit, never two.
    const lost = c.maxHp - c.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThanOrEqual(E.assassin.dash.damage);
    expect(e.dashCd).toBeGreaterThan(E.assassin.dash.cooldownSec - 2.1);
  });

  it('no second dash before the cooldown', () => {
    const s = setup();
    const e = s.foe(10, 14, 1000, 'assassin');
    e.speed = 0;
    let dashes = 0;
    let prev = e.state;
    for (let i = 0; i < Math.round((E.assassin.dash.cooldownSec - 0.5) / DT); i++) {
      s.tick();
      // Back off each tick so it stays in dash range without swinging.
      if (prev !== 'dashing' && e.state === 'dashing') dashes++;
      prev = e.state;
      if (e.state === 'moving') Object.assign(e, { x: 10, z: 14 });
    }
    expect(dashes).toBe(1);
  });

  it('a stun cancels the tell', () => {
    const s = setup();
    const e = s.foe(10, 14, 1000, 'assassin');
    e.speed = 0;
    for (let i = 0; i < 100 && e.state !== 'lunging'; i++) s.tick();
    expect(e.state).toBe('lunging');
    e.stunT = 1;
    s.tick();
    expect(e.state).toBe('moving');
  });

  it('a taunt still wins', () => {
    const s = setup();
    const e = s.foe(11, 1, 1000, 'assassin');
    e.tauntId = 'a';
    e.tauntT = 5;
    s.tick();
    expect(e.targetId).toBe('a');
  });

  it('ignores the hunt of the downed', () => {
    const s = setup();
    const b = s.hero('b');
    Object.assign(b, { status: 'downed', prevStatus: 'downed', hp: 0, bleedOut: 20 });
    const c = s.hero('c');
    c.hp = c.maxHp * 0.3;
    const e = s.foe(11, 2, 1000, 'assassin');
    s.tick({ a: { revive: true } });
    // a revives b (a hunter's pick); the assassin wants the low c.
    expect(e.targetId).toBe('c');
  });

  it('citadel on: goes for a hero, never the citadel, and aggro doesn’t hold it', () => {
    const t = citadelPowersOff(quietTuning());
    t.enemies.assassin.damage = 0;
    const w = new World({ seed: 1, tuning: t });
    for (const id of ['a', 'b']) w.addHero(id, id, 'bastion');
    w.start(0, 'waves', true);
    Object.assign(w.heroes.get('a')!, { x: 10, z: 0 });
    Object.assign(w.heroes.get('b')!, { x: -15, z: 0 });
    const e = w.enemies.spawn(12, 0, 1, t, 'assassin')!;
    // b holds its aggro; a is in its way.
    Object.assign(e, { state: 'moving', timer: 0, targetable: true, aggroId: 'b', aggroT: 5 });
    w.heroes.get('a')!.hp = w.heroes.get('a')!.maxHp * 0.3;
    w.setInput('a', input(1), TICK_MS);
    w.setInput('b', input(1), TICK_MS);
    w.step(TICK_MS);
    expect(e.targetId).toBe('a');
    // With a out of the way and b not low, still a hero (the tie goes to the earlier joiner).
    Object.assign(w.heroes.get('a')!, { x: 0, z: 18, hp: w.heroes.get('a')!.maxHp });
    for (let i = 2; i < 2 + Math.round(E.assassin.repickSec / DT) + 1; i++) {
      w.setInput('a', input(i), i * TICK_MS);
      w.setInput('b', input(i), i * TICK_MS);
      w.step(i * TICK_MS);
    }
    expect(e.targetId).toBe('a');
  });
});

describe('the wider game', () => {
  it('boss summons are still rushers', () => {
    const s = new Sim([['a', 'bastion']], quietTuning());
    Object.assign(s.hero('a'), { x: -15, z: 0 });
    const boss = s.foe(15, 0, 1000, 'boss');
    boss.hp = 0.5 * boss.maxHp;
    s.tick();
    const kinds = new Set(
      live(s.w)
        .filter((e) => e !== boss)
        .map((e) => e.kind),
    );
    expect([...kinds]).toEqual(['rusher']);
  });

  it('wave 2 at 1 player spawns 11 rushers, a brute, a shieldbearer and an assassin', () => {
    const t = quietTuning();
    // Row 2 of the real table, played as wave 1 (the level doesn't matter here).
    t.waves.table = [structuredClone(TUNING.waves.table[1]!)];
    t.waves.spawnIntervalSec = DT;
    const w = new World({ seed: 3, tuning: t });
    w.addHero('a', 'a', 'bastion');
    w.start(0);
    let now = 0;
    for (let i = 1; i < 400 && w.enemies.count < 14; i++) {
      now += TICK_MS;
      w.setInput('a', input(i), now);
      w.step(now);
    }
    const count: Record<string, number> = {};
    for (const e of live(w)) count[e.kind] = (count[e.kind] ?? 0) + 1;
    expect(count).toEqual({ rusher: 11, brute: 1, shield: 1, assassin: 1 });
  });
});
