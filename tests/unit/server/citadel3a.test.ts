/**
 * Stage 3a: Citadel mode in the World (NOTES.md 2026-11-21, "Phase 3 planning session").
 * Positions are in the +x sector, where no arena obstacle stands (TUNING.arena).
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { CITADEL_ID, citadelReachDist } from '@crossfire/shared/rules/citadel';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { EnemyKind, InputMessage, GameMode } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

const R = TUNING.ring.holdRadius;

/** A citadel World: heroes placed by hand, inputs every tick. */
class CitadelSim {
  readonly w: World;
  now = 0;
  private seq = 0;
  /** Per-hero input patches applied every tick. */
  readonly patch: Record<string, Partial<InputMessage>> = {};

  constructor(
    heroes: [string, HeroId, number, number][],
    t: Tuning = quietTuning(),
    citadel = true,
    mode: GameMode = 'waves',
  ) {
    // Stage 3b: the powers off, so these 3a numbers hold whatever heroes stand here.
    this.w = new World({ seed: 1, tuning: citadelPowersOff(t) });
    for (const [id, hero] of heroes) this.w.addHero(id, id, hero);
    this.w.start(0, mode, citadel);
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
    for (const h of this.w.heroes.values()) {
      this.w.setInput(
        h.id,
        input(this.seq, { aimX: h.x, aimZ: h.z + 5, ...(this.patch[h.id] ?? {}) }),
        this.now,
      );
    }
    this.w.step(this.now);
  }

  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      this.tick();
      each?.();
    }
  }

  /** A risen enemy at (x, z); `speed` 0 keeps it in place. */
  foe(x: number, z: number, kind: EnemyKind = 'rusher', speed?: number, hp = 10_000): SimEnemy {
    const e = this.w.enemies.spawn(x, z, 1, this.w.t, kind)!;
    e.state = 'moving';
    e.timer = 0;
    e.targetable = true;
    if (speed !== undefined) e.speed = speed;
    e.hp = hp;
    e.maxHp = hp;
    return e;
  }
}

/** quietTuning with rushers that hit (the citadel tests need damage). */
function hitting(dmg = 10): Tuning {
  const t = quietTuning();
  t.enemies.rusher.damage = dmg;
  return t;
}

/** A hero parked far away in −z, out of every enemy's way (the run needs one standing). */
const FAR: [string, HeroId, number, number] = ['far', 'bastion', 0, -36];

describe('Citadel mode: start', () => {
  it('health 2,000 + 400 per extra player; off by default', () => {
    const one = new World({ seed: 1, tuning: quietTuning() });
    one.addHero('a', 'a', 'ember');
    one.start(0);
    expect(one.citadelOn).toBe(false);
    one.start(0, 'waves', true);
    expect(one.citadelOn).toBe(true);
    expect(one.citadelMaxHp).toBe(2000);
    expect(one.citadelHp).toBe(2000);
    const four = new World({ seed: 1, tuning: quietTuning() });
    for (const id of ['a', 'b', 'c', 'd']) four.addHero(id, id, 'ember');
    four.start(0, 'endless', true);
    expect(four.citadelMaxHp).toBe(3200);
  });
});

describe('enemies attack the citadel', () => {
  it('a rusher walks straight in (no circling) and its swings land on the citadel', () => {
    const s = new CitadelSim([FAR], hitting(10));
    const e = s.foe(9, 0);
    let last = Math.hypot(e.x, e.z);
    let grew = false;
    s.run(8, () => {
      const d = Math.hypot(e.x, e.z);
      if (d > last + 0.02) grew = true;
      last = d;
    });
    expect(grew).toBe(false);
    expect(e.targetId).toBe(CITADEL_ID);
    // It stops once in reach, as it does in front of a hero (reach measured to the surface).
    expect(citadelReachDist(Math.hypot(e.x, e.z))).toBeLessThanOrEqual(
      TUNING.enemies.rusher.attackReach * e.scale + 1e-6,
    );
    expect(s.w.citadelHp).toBeLessThan(s.w.citadelMaxHp);
    // Whole swings of 10.
    expect((s.w.citadelMaxHp - s.w.citadelHp) % 10).toBeCloseTo(0, 6);
    expect(s.w.citadelHits).toBeGreaterThan(0);
    // The hit came from +x.
    expect(Math.cos(s.w.citadelHitAngle)).toBeGreaterThan(0.9);
  });

  it('a ranged skeleton stops about 9 m from the surface and its bolts damage the citadel', () => {
    const s = new CitadelSim([FAR]);
    const e = s.foe(20, 0, 'ranged');
    s.run(12);
    const surface = Math.hypot(e.x, e.z) - R;
    expect(surface).toBeGreaterThan(7.5);
    expect(surface).toBeLessThan(10);
    expect(s.w.citadelHp).toBeLessThan(s.w.citadelMaxHp);
  });

  it('a hero standing in a bolt line takes the bolt instead', () => {
    const s = new CitadelSim([['t', 'bastion', 5, 0], FAR]);
    const e = s.foe(13.5, 0, 'ranged', 0);
    const t = s.hero('t');
    s.run(6);
    expect(e.targetId).toBe(CITADEL_ID);
    expect(t.hp).toBeLessThan(t.maxHp);
    expect(s.w.citadelHp).toBe(s.w.citadelMaxHp);
  });

  it('the boss slam hits the citadel', () => {
    const t = quietTuning();
    t.enemies.boss.damage = 0;
    const s = new CitadelSim([FAR], t);
    s.foe(R + 2, 0, 'boss');
    // The boss's first slam waits out its `everySec` cooldown from the spawn.
    s.run(t.enemies.boss.slam.everySec + 2);
    const lost = s.w.citadelMaxHp - s.w.citadelHp;
    expect(lost).toBeGreaterThan(0);
    expect(lost % t.enemies.boss.slam.damage).toBeCloseTo(0, 6);
  });
});

describe('who an enemy targets', () => {
  // Stage 3j: the 5 m threat radius replaced "in the way", so a hero behind pulls it too
  // (citadel3j.test.ts has the threat's own tests).
  it('a hero just ahead pulls the enemy, and (stage 3j) one just behind it too', () => {
    const ahead = new CitadelSim([['h', 'bastion', 8.4, 0], FAR]);
    const a = ahead.foe(10, 0, 'rusher', 0);
    ahead.tick();
    expect(a.targetId).toBe('h');
    const behind = new CitadelSim([['h', 'bastion', 11.5, 0], FAR]);
    const b = behind.foe(10, 0, 'rusher', 0);
    behind.tick();
    expect(b.targetId).toBe('h');
  });

  it('a basic attack aggroes the enemy; from out of the zone, 3 s at most, then the next hit pulls again (3l)', () => {
    // Stage 3l (NOTES.md 2026-12-01): hits from the same hero no longer hold it; 3 s outside the
    // 3 m zone sends it back, and a hit after that pulls it again with a fresh 3 s.
    const s = new CitadelSim([['e', 'ember', 17, 0], FAR]);
    const e = s.foe(10, 0, 'rusher', 0);
    s.patch.e = { attack: true, aimX: 10, aimZ: 0 };
    s.run(1);
    expect(e.targetId).toBe('e');
    // Keep hitting for 5 s: it goes back at least once, and is pulled again.
    let backs = 0;
    let was = e.targetId;
    s.run(5, () => {
      if (was === 'e' && e.targetId === CITADEL_ID) backs++;
      was = e.targetId;
    });
    expect(backs).toBeGreaterThanOrEqual(1);
    // Stop: Kindle's burn ticks don't pull it; it is back on the citadel within 3 s.
    s.patch.e = {};
    s.run(TUNING.citadel.aggroOutSec + 0.8);
    expect(e.targetId).toBe(CITADEL_ID);
  });

  it('aggro ends when the hero is past the leash (14 m since 3j), downed or dead', () => {
    for (const end of ['leash', 'downed', 'dead'] as const) {
      const s = new CitadelSim([['e', 'ember', 17, 0], FAR]);
      const e = s.foe(10, 0, 'rusher', 0);
      s.patch.e = { attack: true, aimX: 10, aimZ: 0 };
      s.run(1);
      expect(e.targetId).toBe('e');
      s.patch.e = {};
      const h = s.hero('e');
      if (end === 'leash') {
        h.x = 10 + TUNING.citadel.aggroLeash + 1;
      } else {
        h.status = end;
        h.hp = 0;
      }
      s.run(0.5);
      expect(e.targetId, end).toBe(CITADEL_ID);
    }
  });

  it('damage over time never aggroes: a burn, Heat; a direct hit does; a combo hit goes to the nearer caster', () => {
    const t = quietTuning();
    t.heroes.ember.aura.dps = TUNING.heroes.ember.aura.dps;
    // Stage 3j: Heat (4 m) always sits inside the 5 m threat radius, which aggroes by itself, so
    // Ember now stands out of both; the burn and the direct hits below are what this checks.
    const s = new CitadelSim([['e', 'ember', 17, 0], ['b', 'bastion', 10, 9], FAR], t);
    const e = s.foe(10, 0, 'rusher', 0);
    e.burnT = 2;
    e.burnDps = 4;
    e.burnBy = 'b';
    s.run(1);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(e.aggroId).toBeNull();
    expect(e.targetId).toBe(CITADEL_ID);
    // The World's own damage call, as each source makes it.
    const dmg = (by: string, over: boolean, partner = '') =>
      (
        s.w as unknown as { damageEnemy(e: SimEnemy, a: number, by: string, o: boolean, p: string): void }
      ).damageEnemy(e, 1, by, over, partner);
    dmg('b', true);
    expect(e.aggroId).toBeNull();
    dmg('b', false);
    expect(e.aggroId).toBe('b');
    // Combo impact credited to b with e as partner: Ember is nearer.
    dmg('b', false, 'e');
    expect(e.aggroId).toBe('e');
  });

  it('a taunt beats aggro', () => {
    const s = new CitadelSim([['e', 'ember', 17, 0], ['b', 'bastion', 10, 6], FAR]);
    const e = s.foe(10, 0, 'rusher', 0);
    s.patch.e = { attack: true, aimX: 10, aimZ: 0 };
    s.run(1);
    expect(e.targetId).toBe('e');
    e.tauntId = 'b';
    e.tauntT = 4;
    s.tick();
    expect(e.targetId).toBe('b');
  });

  it('citadel off: no aggro, the nearest hero as before', () => {
    const s = new CitadelSim(
      [
        ['e', 'ember', 17, 0],
        ['n', 'bastion', 10, 3],
      ],
      quietTuning(),
      false,
    );
    const e = s.foe(10, 0, 'rusher', 0);
    s.patch.e = { attack: true, aimX: 10, aimZ: 0 };
    s.run(1);
    expect(e.aggroId).toBeNull();
    expect(e.targetId).toBe('n');
  });
});

describe('the citadel blocks shots only when on', () => {
  for (const on of [true, false]) {
    it(`citadel ${on ? 'on: an Ember bolt across it is stopped' : 'off: the bolt passes over the platform'}`, () => {
      const s = new CitadelSim([['e', 'ember', 5.5, 0.3], FAR], quietTuning(), on);
      const e = s.foe(-5.5, 0.3, 'rusher', 0);
      e.x = -5.5;
      s.patch.e = { attack: true, aimX: -5.5, aimZ: 0.3 };
      s.run(2, () => {
        e.x = -5.5;
        e.z = 0.3;
      });
      if (on) expect(e.hp).toBe(e.maxHp);
      else expect(e.hp).toBeLessThan(e.maxHp);
    });
  }
});

describe('how a citadel run ends', () => {
  it('the citadel falls with heroes standing: fell, logged once, later hits do nothing', () => {
    const s = new CitadelSim([FAR], hitting(10));
    s.foe(R + 0.5, 0);
    s.w.citadelHp = 15;
    const events: string[] = [];
    s.run(4, () => {
      for (const ev of s.w.events) events.push(ev.type);
    });
    expect(s.w.result).toBe('fell');
    expect(s.hero('far').status).toBe('standing');
    expect(s.w.citadelHp).toBe(0);
    expect(events.filter((t) => t === 'citadelFell')).toHaveLength(1);
    expect(events.filter((t) => t === 'runEnded')).toHaveLength(1);
    // Only the HP actually lost counts.
    expect(s.w.citadelDmgTotal).toBeCloseTo(15, 6);
  });

  it('a wipe still ends it as wiped', () => {
    const s = new CitadelSim([FAR]);
    const h = s.hero('far');
    h.status = 'dead';
    h.hp = 0;
    s.tick();
    expect(s.w.result).toBe('wiped');
  });

  it('the boss dies in the tick the citadel falls: won', () => {
    const s = new CitadelSim([FAR]);
    s.w.bossKills = 1;
    s.w.citadelHp = 0;
    s.tick();
    expect(s.w.result).toBe('won');
  });

  it('endless citadel never wins: a boss kill goes on, a fall ends it', () => {
    const s = new CitadelSim([FAR], quietTuning(), true, 'endless');
    s.w.bossKills = 3;
    s.tick();
    expect(s.w.result).toBeNull();
    s.w.citadelHp = 0;
    s.tick();
    expect(s.w.result).toBe('fell');
  });

  it('wave-cleared events carry the citadel damage of that wave (only with the citadel on)', () => {
    const t = quietTuning();
    t.waves.table = [{}, {}];
    for (const on of [true, false]) {
      const s = new CitadelSim([FAR], t, on);
      s.w.citadelDmgWave = 7;
      let cleared: number | undefined | null = null;
      s.run(3, () => {
        for (const ev of s.w.events)
          if (ev.type === 'waveCleared' && cleared === null) cleared = ev.citadelDamage;
      });
      expect(cleared).toBe(on ? 7 : undefined);
      expect(s.w.citadelDmgWave).toBe(0);
    }
  });
});

describe('edge: 120 enemies converging on the citadel', () => {
  it('none ends up inside the platform, and every enemy in contact swings', () => {
    const t = hitting(0.001);
    const s = new CitadelSim([FAR], t);
    s.w.citadelHp = s.w.citadelMaxHp = 1e9;
    const es: SimEnemy[] = [];
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const r = 12 + (i % 5) * 1.5;
      const e = s.foe(Math.cos(a) * r, Math.sin(a) * r, i % 5 === 0 ? 'brute' : 'rusher');
      if (e.kind === 'brute') e.damage = 0.001;
      es.push(e);
    }
    s.run(25);
    const contact = new Map<SimEnemy, number>();
    const wound = new Set<SimEnemy>();
    s.run(8, () => {
      for (const e of es) {
        const d = Math.hypot(e.x, e.z);
        expect(d - R - e.radius).toBeGreaterThan(-1e-6);
        const k = TUNING.enemies[e.kind];
        if (citadelReachDist(d) <= k.attackReach * e.scale) contact.set(e, (contact.get(e) ?? 0) + 1);
        if (e.state === 'winding') wound.add(e);
      }
    });
    const settled = [...contact].filter(([, n]) => n * DT > 5).map(([e]) => e);
    expect(settled.length).toBeGreaterThan(10);
    for (const e of settled) expect(wound.has(e)).toBe(true);
  });
});
