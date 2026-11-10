import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { DT, Sim, quietTuning } from './sim1d';

const P = TUNING.pickups;

/** Shots the gun has fired after `k` ticks of holding the click (the first one on tick 1). */
function gunShotsAfter(k: number): number {
  let n = 0;
  for (let i = 0; i * P.gun.intervalSec <= (k - 1) * DT + 1e-9; i++) n++;
  return Math.min(n, P.gun.shots);
}

describe('crate spawning in the world', () => {
  it('first crate at 4 s, past the edge, at most 2 on the ground', () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 4;
    const s = new Sim([['a', 'ember']], t);
    s.run(4 - DT);
    expect(s.w.crates.count).toBe(0);
    s.tick();
    expect(s.w.crates.count).toBe(1);
    const c = s.w.crates.items[0]!;
    const d = Math.hypot(c.x, c.z);
    expect(d).toBeGreaterThanOrEqual(15.8 - 1e-6);
    expect(d).toBeLessThanOrEqual(18.2 + 1e-6);
    s.run(120);
    expect(s.w.crates.count).toBe(2);
  });

  it('crates stay until taken, through breaks', () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 0.05;
    const s = new Sim([['a', 'ember']], t);
    s.tick();
    const uid = s.w.crates.items[0]!.uid;
    s.run(60);
    expect([...s.w.crates.items.slice(0, s.w.crates.count)].map((c) => c.uid)).toContain(uid);
  });
});

describe('grabbing a crate', () => {
  it('walking onto it fills the slot and removes the crate', () => {
    const s = new Sim([['a', 'ember']]);
    s.w.crates.spawn('flak', 10.5, 0);
    s.tick();
    expect(s.hero('a').crate).toBe('flak');
    expect(s.w.crates.count).toBe(0);
    expect(s.w.events).toContainEqual({ type: 'pickedUp', id: 'a', kind: 'flak' });
  });

  it('two players grab one crate in the same tick: exactly one gets it (the nearer)', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    s.hero('a').x = 0;
    s.hero('a').z = 9;
    s.hero('b').x = 0;
    s.hero('b').z = 10.4;
    s.w.crates.spawn('gun', 0, 10);
    s.tick();
    expect(s.hero('b').crate).toBe('gun');
    expect(s.hero('a').crate).toBe('');
    expect(s.w.crates.count).toBe(0);
  });

  it('a tie goes to the earlier joiner', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    s.hero('a').x = 0.5;
    s.hero('a').z = 10;
    s.hero('b').x = -0.5;
    s.hero('b').z = 10;
    s.w.crates.spawn('gun', 0, 10);
    s.tick();
    expect(s.hero('a').crate).toBe('gun');
    expect(s.hero('b').crate).toBe('');
  });

  it('a dead player touches a crate: nothing happens', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const a = s.hero('a');
    a.status = 'dead';
    a.prevStatus = 'dead';
    a.hp = 0;
    s.w.crates.spawn('steroids', a.x, a.z);
    s.run(1);
    expect(a.crate).toBe('');
    expect(s.w.crates.count).toBe(1);
  });

  it('a downed player touches a crate: nothing happens', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const a = s.hero('a');
    a.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    s.w.crates.spawn('steroids', a.x, a.z);
    s.run(1);
    expect(a.crate).toBe('');
    expect(s.w.crates.count).toBe(1);
  });

  it('a full slot cannot pick up another crate', () => {
    const s = new Sim([['a', 'ember']]);
    s.hero('a').crate = 'mortar';
    s.w.crates.spawn('gun', 10, 0);
    s.run(1);
    expect(s.hero('a').crate).toBe('mortar');
    expect(s.w.crates.count).toBe(1);
  });

  it('an armed gun keeps the slot full', () => {
    const s = new Sim([['a', 'ember']]);
    s.hero('a').crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    expect(s.hero('a').armed).toBe('gun');
    s.w.crates.spawn('flak', 10, 0);
    s.run(0.5);
    expect(s.w.crates.count).toBe(1);
  });
});

describe('R uses the slot', () => {
  it('R with an empty slot is refused', () => {
    const s = new Sim([['a', 'ember']]);
    s.tick({ a: { cast: 'r' } });
    expect(s.w.events.some((e) => e.type === 'used')).toBe(false);
    expect(s.hero('a').armed).toBe('');
  });

  it('R while downed is refused, and the slot is lost', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const a = s.hero('a');
    a.crate = 'steroids';
    a.hp = 0;
    s.tick({ a: { cast: 'r' } });
    expect(a.status).toBe('downed');
    expect(a.crate).toBe('');
    expect(s.w.events.some((e) => e.type === 'used')).toBe(false);
  });

  it('steroids: +40% of max HP at once, capped; the slot frees', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.hp = 100;
    a.crate = 'steroids';
    s.tick({ a: { cast: 'r' } });
    expect(a.hp).toBeCloseTo(100 + 0.4 * a.maxHp, 6);
    expect(a.crate).toBe('');
    expect(s.w.events).toContainEqual({ type: 'used', id: 'a', kind: 'steroids' });
    a.hp = a.maxHp - 10;
    a.crate = 'steroids';
    s.tick({ a: { cast: 'r' } });
    expect(a.hp).toBe(a.maxHp);
  });

  it('flak vest: ×0.4 enemy damage for 8 s; the slot frees at once', () => {
    const t = quietTuning();
    t.minion.damage = 10;
    const s = new Sim([['a', 'ember']], t);
    const a = s.hero('a');
    a.crate = 'flak';
    s.tick({ a: { cast: 'r' } });
    expect(a.flakT).toBeCloseTo(P.flak.durationSec - DT, 6);
    expect(a.crate).toBe('');
    // A minion next to the hero: one landed swing deals 10 × 0.4.
    const e = s.pin(s.foe(a.x + 1, a.z));
    e.speed = 0;
    let before = a.hp;
    let hits = 0;
    for (let i = 0; i < 40 && hits === 0; i++) {
      s.tick();
      if (a.hp < before - 1e-9) {
        expect(before - a.hp).toBeCloseTo(4, 6);
        hits++;
      }
      before = a.hp;
    }
    expect(hits).toBe(1);
  });

  it('flak ends after 8 s', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'flak';
    s.tick({ a: { cast: 'r' } });
    s.run(8 - 2 * DT);
    expect(a.flakT).toBeGreaterThan(0);
    s.tick();
    expect(a.flakT).toBe(0);
  });

  it('R while a gun is armed is refused', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    a.crate = 'steroids';
    a.hp = 50;
    s.tick({ a: { cast: 'r' } });
    expect(a.crate).toBe('steroids');
    expect(a.hp).toBe(50);
  });
});

describe('gun: ammo counts', () => {
  it('30 shots, one per 0.11 s while held; then the slot frees and the basic attack is back', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    expect(a.armed).toBe('gun');
    expect(a.ammo).toBe(30);
    for (const k of [1, 2, 3, 10, 22, 40]) {
      const fresh = new Sim([['a', 'ember']]);
      const h = fresh.hero('a');
      h.crate = 'gun';
      fresh.tick({ a: { cast: 'r' } });
      fresh.hold(k, { a: { attack: true } });
      expect(30 - h.ammo).toBe(gunShotsAfter(k));
    }
    s.hold(80, { a: { attack: true } });
    expect(a.ammo).toBe(0);
    expect(a.armed).toBe('');
    expect(a.crate).toBe('');
    // No 31st shot: the next click is a fire bolt again.
    expect(s.w.projectiles.items.slice(0, s.w.projectiles.count).every((p) => !p.gun)).toBe(true);
  });

  it('gun bolts: 13 damage, 46 m/s, range 16, no Kindle', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    s.tick({ a: { attack: true } });
    const p = s.w.projectiles.items[0]!;
    expect(p.gun).toBe(true);
    expect(p.damage).toBe(13);
    expect(p.speed).toBe(46);
    expect(p.range).toBe(16);
    const e = s.pin(s.foe(a.x, a.z + 4.5));
    s.hold(3);
    expect(e.hp).toBeCloseTo(10_000 - 13, 6);
    expect(e.burnT).toBe(0);
  });

  it('spamming the click never beats the interval', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    const ticks = 40;
    for (let i = 0; i < ticks; i++) s.tick({ a: { attack: i % 2 === 0 } });
    expect(30 - a.ammo).toBeLessThanOrEqual(Math.floor((ticks * DT) / P.gun.intervalSec) + 1);
  });

  it('melee heroes get the gun too (Bastion shoots, no swing)', () => {
    const s = new Sim([['a', 'bastion']]);
    const a = s.hero('a');
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    s.tick({ a: { attack: true } });
    expect(s.w.projectiles.count).toBe(1);
    expect(a.ammo).toBe(29);
  });

  it('a click held across the R press does not fire until pressed again', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'gun';
    s.tick({ a: { cast: 'r', attack: true } });
    s.hold(5, { a: { attack: true } });
    expect(a.ammo).toBe(30);
    s.tick({ a: { attack: false } });
    s.tick({ a: { attack: true } });
    expect(a.ammo).toBe(29);
  });
});

describe('mortar: timing', () => {
  it('the next click marks; 3 shells hit 90 each at 1.1, 1.42 and 1.74 s', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'mortar';
    s.tick({ a: { cast: 'r' } });
    expect(a.armed).toBe('mortar');
    const e = s.pin(s.foe(20, 5));
    s.tick({ a: { attack: true, aimX: 20, aimZ: 5 } });
    expect(a.armed).toBe('');
    expect(a.crate).toBe('');
    expect(s.w.shells.count).toBe(3);
    const hp0 = e.hp;
    /** Damage taken so far; `k` counts the ticks after the mark tick. */
    const dealt = () => hp0 - e.hp;
    let k = 0;
    const until = (n: number) => {
      while (k < n) {
        s.tick();
        k++;
      }
    };
    until(21);
    expect(dealt()).toBe(0);
    until(22);
    expect(dealt()).toBeCloseTo(90, 6);
    until(28);
    expect(dealt()).toBeCloseTo(90, 6);
    until(29);
    expect(dealt()).toBeCloseTo(180, 6);
    until(34);
    expect(dealt()).toBeCloseTo(180, 6);
    until(35);
    expect(dealt()).toBeCloseTo(270, 6);
    expect(s.w.shells.count).toBe(0);
  });

  it('shells scatter within ±1.6 m of the mark', () => {
    const s = new Sim([['a', 'ember']]);
    for (let i = 0; i < 20; i++) {
      const a = s.hero('a');
      a.crate = 'mortar';
      s.tick({ a: { cast: 'r' } });
      s.tick({ a: { attack: true, aimX: 15, aimZ: -5 } });
      for (let j = 0; j < s.w.shells.count; j++) {
        const sh = s.w.shells.items[j]!;
        expect(Math.abs(sh.x - 15)).toBeLessThanOrEqual(1.6 + 1e-9);
        expect(Math.abs(sh.z + 5)).toBeLessThanOrEqual(1.6 + 1e-9);
      }
      s.run(2);
    }
  });

  it('90 damage within 2.9 m of a shell, none beyond; heroes are never hurt', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const a = s.hero('a');
    const b = s.hero('b');
    b.x = 20;
    b.z = 5;
    const hpB = b.hp;
    a.crate = 'mortar';
    s.tick({ a: { cast: 'r' } });
    s.tick({ a: { attack: true, aimX: 20, aimZ: 5 } });
    const sh = s.w.shells.items[0]!;
    // Two foes around the first shell only: one just inside, one just outside.
    s.w.shells.count = 1;
    const near = s.pin(s.foe(sh.x + 2.85, sh.z));
    const far = s.pin(s.foe(sh.x - 2.95, sh.z));
    s.run(1.2);
    expect(near.hp).toBeCloseTo(10_000 - 90, 6);
    expect(far.hp).toBe(10_000);
    expect(b.hp).toBe(hpB);
  });

  it('a mortar marked outside the map lands on the 40 m edge', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.x = 35;
    a.z = 0;
    a.crate = 'mortar';
    s.tick({ a: { cast: 'r' } });
    // The aim point is already clamped to the map by validation; World clamps again.
    s.tick({ a: { attack: true, aimX: 400, aimZ: 0 } });
    const xs = s.w.shells.items.slice(0, 3).map((sh) => sh.x);
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(40 - 1.6 - 1e-9);
      expect(x).toBeLessThanOrEqual(40 + 1.6 + 1e-9);
    }
  });

  it('a click held across the R press does not mark', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'mortar';
    s.tick({ a: { cast: 'r', attack: true } });
    s.hold(5, { a: { attack: true } });
    expect(s.w.shells.count).toBe(0);
    expect(a.armed).toBe('mortar');
    s.tick();
    s.tick({ a: { attack: true } });
    expect(s.w.shells.count).toBe(3);
  });

  it('while the mortar is armed the click fires no basic attack', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'mortar';
    s.tick({ a: { cast: 'r', attack: true } });
    s.hold(10, { a: { attack: true } });
    expect(s.w.projectiles.count).toBe(0);
  });
});

describe('going down loses everything', () => {
  it('empties the slot, ends the gun, an armed mortar and flak; falling shells still land', () => {
    // c stays standing, so the run doesn't end.
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
      ['c', 'gale'],
    ]);
    const a = s.hero('a');
    const b = s.hero('b');
    // b: a mortar already marked; a: flak running and a gun armed.
    b.crate = 'mortar';
    s.tick({ b: { cast: 'r' } });
    s.tick({ b: { attack: true, aimX: 20, aimZ: 5 } });
    a.crate = 'flak';
    s.tick({ a: { cast: 'r' } });
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    expect(a.flakT).toBeGreaterThan(0);
    expect(a.armed).toBe('gun');
    a.hp = 0;
    b.hp = 0;
    s.tick();
    expect(a.status).toBe('downed');
    expect(a.crate).toBe('');
    expect(a.armed).toBe('');
    expect(a.ammo).toBe(0);
    expect(a.flakT).toBe(0);
    expect(b.status).toBe('downed');
    expect(s.w.shells.count).toBe(3);
  });

  it('an armed, unused mortar ends on going down', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const a = s.hero('a');
    a.crate = 'mortar';
    s.tick({ a: { cast: 'r' } });
    a.hp = 0;
    s.tick();
    expect(a.armed).toBe('');
    expect(s.w.shells.count).toBe(0);
  });
});

describe('passives in the world', () => {
  it('Vigor: +10% max HP, and the same HP added now', () => {
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.hp = 300;
    s.w.grantPassive('a', 'vigor');
    expect(a.maxHp).toBeCloseTo(440, 6);
    expect(a.hp).toBeCloseTo(340, 6);
  });

  it('Swift: +8% move speed', () => {
    const s = new Sim([['a', 'ember']]);
    s.w.grantPassive('a', 'swift');
    const a = s.hero('a');
    expect(a.speed).toBeCloseTo(TUNING.heroes.ember.speed * 1.08, 9);
    const x0 = a.x;
    s.tick({ a: { moveX: 1 } });
    expect(a.x - x0).toBeCloseTo(TUNING.heroes.ember.speed * 1.08 * DT, 6);
  });

  it('Might: +10% basic-attack damage (bolt and melee), not the gun', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'bastion'],
    ]);
    s.w.grantPassive('a', 'might');
    s.w.grantPassive('b', 'might');
    s.tick({ a: { attack: true } });
    expect(s.w.projectiles.items[0]!.damage).toBeCloseTo(22, 6);
    const b = s.hero('b');
    // Off to the side, away from a's bolt (which flies along x = 10).
    const e = s.pin(s.foe(b.x + 1.5, b.z));
    s.tick({ b: { attack: true, aimX: b.x + 1.5, aimZ: b.z } });
    expect(10_000 - e.hp).toBeCloseTo(38 * 1.1, 6);
    const a = s.hero('a');
    s.w.projectiles.clear();
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    s.tick({ a: { attack: true } });
    expect(s.w.projectiles.items[0]!.damage).toBe(13);
  });

  it('Haste: Q and E cooldowns ×0.9', () => {
    const s = new Sim([['a', 'ember']]);
    s.w.grantPassive('a', 'haste');
    const a = s.hero('a');
    s.tick({ a: { cast: 'q', aimX: a.x, aimZ: a.z + 5 } });
    expect(a.qCd).toBeCloseTo(TUNING.zones.cooldownSec * 0.9, 6);
    s.tick({ a: { cast: 'e', aimX: a.x + 3, aimZ: a.z } });
    expect(a.eCd).toBeCloseTo(TUNING.heroes.ember.utility.cooldownSec * 0.9, 6);
  });

  it('Mend: +3 HP/s regen in the ring; Grit: ring drain ×0.85', () => {
    const t = quietTuning();
    t.ring.regenPerSec = 7;
    t.ring.drainPerSec = 26;
    const s = new Sim([['a', 'ember']], t);
    const a = s.hero('a');
    s.w.grantPassive('a', 'mend');
    a.hp = 100;
    s.run(1);
    expect(a.hp).toBeCloseTo(110, 4);
    s.w.grantPassive('a', 'grit');
    a.x = 20;
    a.z = 0;
    a.hp = 300;
    s.run(1);
    expect(a.hp).toBeCloseTo(300 - 26 * 0.85, 4);
  });

  it('Rescuer: a reviver with it brings a downed hero up 25% faster', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'tide'],
    ]);
    const a = s.hero('a');
    const b = s.hero('b');
    s.w.grantPassive('a', 'rescue');
    b.x = a.x + 1;
    b.z = a.z;
    b.hp = 0;
    s.tick();
    expect(b.status).toBe('downed');
    const ticks = Math.ceil(TUNING.revive.downedReviveSec / 1.25 / DT - 1e-9);
    s.hold(ticks - 1, { a: { revive: true } });
    expect(b.status).toBe('downed');
    s.tick({ a: { revive: true } });
    expect(b.status).toBe('standing');
  });

  it('Reach: that player’s zones grow 15%; the fuse distance stays', () => {
    const s = new Sim([['a', 'tide']]);
    s.w.grantPassive('a', 'reach');
    const a = s.hero('a');
    const r = TUNING.zones.radius * 1.15;
    const inside = s.pin(s.foe(a.x + r - 0.05, a.z + 5));
    const outside = s.pin(s.foe(a.x + r + 0.3, a.z + 5));
    s.tick({ a: { cast: 'q', aimX: a.x, aimZ: a.z + 5 } });
    expect(s.w.zones.items[0]!.radius).toBeCloseTo(r, 9);
    s.run(1);
    expect(inside.hp).toBeLessThan(10_000);
    expect(outside.hp).toBe(10_000);
    expect(TUNING.combos.fuseDistance).toBe(5.7);
  });

  it('a passive survives the debug hero switch', () => {
    const s = new Sim([['a', 'ember']]);
    s.w.grantPassive('a', 'swift');
    s.w.grantPassive('a', 'vigor');
    s.w.switchHero('a', 'gale');
    const a = s.hero('a');
    expect(a.speed).toBeCloseTo(TUNING.heroes.gale.speed * 1.08, 9);
    expect(a.maxHp).toBeCloseTo(TUNING.heroes.gale.maxHp * 1.1, 6);
  });

  it('a new run starts without passives or crates', () => {
    const s = new Sim([['a', 'ember']]);
    s.w.grantPassive('a', 'swift');
    s.hero('a').crate = 'gun';
    s.w.crates.spawn('gun', 20, 0);
    s.w.start(0);
    expect(s.hero('a').speed).toBeCloseTo(TUNING.heroes.ember.speed, 9);
    expect(s.hero('a').crate).toBe('');
    expect(s.w.crates.count).toBe(0);
  });
});

describe('pause', () => {
  it('a paused world (no steps) leaves crates, shells and flak as they were', () => {
    // The room pauses by not calling step(); nothing in the pickups runs on wall time.
    const s = new Sim([['a', 'ember']]);
    const a = s.hero('a');
    a.crate = 'flak';
    s.tick({ a: { cast: 'r' } });
    const flak = a.flakT;
    s.now += 60_000; // a minute of pause
    s.tick();
    expect(a.flakT).toBeCloseTo(flak - DT, 9);
  });
});
