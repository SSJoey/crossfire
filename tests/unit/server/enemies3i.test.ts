import { describe, expect, it } from 'vitest';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { ENEMY_FX } from '@crossfire/shared/types';
import { enemyFx, type SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { Sim, TICK_MS, input, quietTuning } from './sim1d';

/** Stage 3i (NOTES.md 2026-11-30, "Stage 3i planning"): the revenant and the bone priest. */
const R = TUNING.enemies.revenant;
const P = TUNING.enemies.priest;

function live(w: World): SimEnemy[] {
  return w.enemies.items.slice(0, w.enemies.count);
}

/** A counted hit from hero `by` (the World's own damage path). */
function hit(w: World, e: SimEnemy, amount: number, by = 'a'): void {
  (
    w as unknown as { damageEnemy(e: SimEnemy, a: number, by: string, o: boolean, p: string): void }
  ).damageEnemy(e, amount, by, false, '');
}

/** Ember a at (10, 0), Bastion b far away at (30, 0); XP only for revenant and priest kills. */
function setup(t: Tuning = quietTuning()) {
  t.xp.kill.revenant = 3;
  t.xp.kill.priest = 3;
  t.xp.kill.rusher = 1;
  t.enemies.revenant.damage = 0;
  const s = new Sim(
    [
      ['a', 'ember'],
      ['b', 'bastion'],
    ],
    t,
  );
  Object.assign(s.hero('a'), { x: 10, z: 0 });
  Object.assign(s.hero('b'), { x: 30, z: 0 });
  return s;
}

describe('revenant: collapses once, rises unless finished', () => {
  it('its first 0 HP is a collapse: remains 25%, still targetable, no kill, no XP', () => {
    const s = setup();
    const e = s.foe(14, 0, 100, 'revenant');
    hit(s.w, e, 150);
    expect(e.state).toBe('collapsed');
    expect(e.hp).toBeCloseTo(100 * R.remainsFrac);
    expect(e.targetable).toBe(true);
    expect(s.w.kills).toBe(0);
    expect(s.hero('a').xp).toBe(0);
    s.tick();
    expect(live(s.w)).toContain(e);
  });

  it('finished while collapsed: the kill and its XP go to the last hitter', () => {
    const s = setup();
    const e = s.foe(14, 0, 100, 'revenant');
    hit(s.w, e, 100, 'a');
    s.run(1);
    hit(s.w, e, 25, 'b');
    expect(s.w.kills).toBe(1);
    expect(s.hero('b').stats.kills).toBe(1);
    expect(s.hero('b').xp).toBe(3);
    expect(s.hero('a').xp).toBe(0);
    s.tick();
    expect(s.w.enemies.count).toBe(0);
  });

  it('unfinished, it rises once at 50% after 4 s; its next death is final', () => {
    const s = setup();
    const e = s.foe(14, 0, 100, 'revenant');
    hit(s.w, e, 100);
    s.run(R.collapseSec - 0.2);
    expect(e.state).toBe('collapsed');
    s.run(0.4);
    expect(e.state).toBe('moving');
    expect(e.hp).toBeCloseTo(100 * R.riseFrac);
    expect(e.rose).toBe(true);
    hit(s.w, e, 60);
    expect(s.w.kills).toBe(1);
    s.tick();
    expect(s.w.enemies.count).toBe(0);
  });

  it('collapsed, it doesn’t move or swing', () => {
    const t = quietTuning();
    const s = setup(t);
    t.enemies.revenant.damage = 14;
    const a = s.hero('a');
    const e = s.foe(11.2, 0, 100, 'revenant');
    e.speed = R.speed;
    hit(s.w, e, 100);
    const hp = a.hp;
    s.run(3);
    expect(a.hp).toBe(hp);
    expect(e.x).toBeCloseTo(11.2);
    expect(e.z).toBeCloseTo(0);
  });

  it('a collapse clears a taunt and aggro', () => {
    const s = setup();
    const e = s.foe(14, 0, 100, 'revenant');
    Object.assign(e, { tauntId: 'b', tauntT: 5, aggroId: 'b', aggroT: 5 });
    hit(s.w, e, 100);
    expect(e.tauntId).toBeNull();
    expect(e.aggroId).toBeNull();
  });

  it('a burn can finish it', () => {
    const s = setup();
    const e = s.foe(14, 0, 100, 'revenant');
    hit(s.w, e, 100);
    Object.assign(e, { burnT: 5, burnDps: 20, burnBy: 'a' });
    s.run(2);
    expect(s.w.enemies.count).toBe(0);
    expect(s.w.kills).toBe(1);
  });

  it('the wave waits for a collapsed revenant (it counts as alive)', () => {
    const t = quietTuning();
    t.waves.table = [{ revenant: 1 }, { rusher: 1 }];
    t.enemies.revenant.damage = 0;
    const s = new Sim([['a', 'ember']], t);
    s.run(5);
    const e = live(s.w).find((x) => x.kind === 'revenant')!;
    expect(e).toBeDefined();
    const wave = s.w.wave;
    hit(s.w, e, e.hp);
    s.run(1);
    expect(s.w.wave).toBe(wave);
    expect(live(s.w)).toContain(e);
  });

  it('a collapsed revenant is never a corpse', () => {
    const s = setup();
    const e = s.foe(14, 0, 100, 'revenant');
    hit(s.w, e, 100);
    s.tick();
    expect(s.w.corpses.count).toBe(0);
    hit(s.w, e, 25);
    s.tick();
    expect(s.w.corpses.count).toBe(1);
  });
});

describe('bone priest: heals and raises', () => {
  it('heals hurt skeletons within 6 m by 15% of max HP, then every 4 s; capped at max', () => {
    const s = setup();
    s.pin(s.foe(20, 0, 60, 'priest'));
    const near = s.foe(25, 0, 200);
    near.hp = 100;
    const far = s.foe(26.5, 0, 200);
    far.hp = 100;
    const full = s.foe(20, 3, 200);
    full.hp = 195;
    s.tick();
    expect(near.hp).toBeCloseTo(130);
    expect(far.hp).toBe(100);
    expect(full.hp).toBe(200);
    s.run(P.heal.everySec - 0.2);
    expect(near.hp).toBeCloseTo(130);
    s.run(0.4);
    expect(near.hp).toBeCloseTo(160);
  });

  it('never heals the boss or itself; another priest yes', () => {
    const s = setup();
    const p = s.pin(s.foe(20, 0, 60, 'priest'));
    p.hp = 30;
    const boss = s.foe(22, 0, 3500, 'boss');
    boss.hp = 1000;
    s.tick();
    expect(p.hp).toBe(30);
    expect(boss.hp).toBe(1000);
    const q = s.pin(s.foe(21, 0, 60, 'priest'));
    q.hp = 30;
    s.run(1);
    expect(p.hp).toBeCloseTo(39);
    expect(q.hp).toBeCloseTo(39);
  });

  it('waits for someone hurt, then pulses at once; the channel bit shows', () => {
    const s = setup();
    const p = s.pin(s.foe(20, 0, 60, 'priest'));
    const r = s.foe(22, 0, 200);
    s.run(1);
    expect(enemyFx(p) & ENEMY_FX.channel).toBe(0);
    r.hp = 100;
    s.tick();
    expect(r.hp).toBeCloseTo(130);
    expect(enemyFx(p) & ENEMY_FX.channel).not.toBe(0);
    s.run(P.channelSec + 0.1);
    expect(enemyFx(p) & ENEMY_FX.channel).toBe(0);
  });

  it('raises a skeleton that died within 6 m in the last 6 s, at 50% HP, rising; the corpse is used', () => {
    const s = setup();
    s.pin(s.foe(20, 0, 60, 'priest'));
    const r = s.w.enemies.spawn(23, 0, 2, s.w.t, 'brute')!;
    Object.assign(r, { state: 'moving', timer: 0, targetable: true, speed: 0 });
    hit(s.w, r, 1e6);
    s.tick(); // the corpse is recorded
    s.tick(); // the priest raises it
    expect(s.w.corpses.count).toBe(0);
    const raised = live(s.w).find((e) => e.kind === 'brute')!;
    expect(raised).toBeDefined();
    expect(raised.level).toBe(2);
    expect(raised.state).toBe('spawning');
    expect(raised.hp).toBeCloseTo(raised.maxHp * P.raise.hpFrac);
    expect(raised.x).toBeCloseTo(23);
  });

  it('raises at most one every 8 s', () => {
    const s = setup();
    s.pin(s.foe(20, 0, 60, 'priest'));
    for (const x of [22, 23]) hit(s.w, s.foe(x, 0, 50), 1e6);
    s.tick();
    s.tick();
    expect(live(s.w).filter((e) => e.kind === 'rusher')).toHaveLength(1);
    expect(s.w.corpses.count).toBe(1);
    // The other corpse is too old by the time the next raise is ready.
    s.run(P.raise.everySec);
    expect(live(s.w).filter((e) => e.kind === 'rusher')).toHaveLength(1);
  });

  it('a raise within the window: the second corpse rises after 8 s if still young enough', () => {
    const t = quietTuning();
    t.enemies.priest.raise.windowSec = 20;
    const s = setup(t);
    s.pin(s.foe(20, 0, 60, 'priest'));
    for (const x of [22, 23]) hit(s.w, s.foe(x, 0, 50), 1e6);
    s.tick();
    s.run(P.raise.everySec - 0.2);
    expect(live(s.w).filter((e) => e.kind === 'rusher')).toHaveLength(1);
    s.run(0.4);
    expect(live(s.w).filter((e) => e.kind === 'rusher')).toHaveLength(2);
  });

  it('a boss leaves no corpse', () => {
    const s = setup();
    hit(s.w, s.foe(22, 2, 3500, 'boss'), 1e6);
    s.tick();
    expect(s.w.corpses.count).toBe(0);
  });

  it('nothing beyond 6 m, nothing older than 6 s', () => {
    const s = setup();
    hit(s.w, s.foe(27, 0, 50), 1e6);
    const old = s.foe(22, 0, 50);
    hit(s.w, old, 1e6);
    s.run(P.raise.windowSec + 0.1);
    s.pin(s.foe(20, 0, 60, 'priest'));
    s.run(1);
    expect(live(s.w).filter((e) => e.kind !== 'priest')).toHaveLength(0);
    hit(s.w, s.foe(26.5, 0, 50), 1e6);
    s.run(1);
    expect(live(s.w).filter((e) => e.kind !== 'priest')).toHaveLength(0);
  });

  it('stays within the enemy cap: with the pool full, nothing rises and the corpse waits', () => {
    const t = quietTuning();
    t.waves.enemyCap = 2;
    const s = setup(t);
    s.pin(s.foe(20, 0, 60, 'priest'));
    hit(s.w, s.foe(22, 0, 50), 1e6);
    s.tick();
    s.foe(10, 10, 50);
    s.tick();
    expect(s.w.enemies.count).toBe(2);
    expect(s.w.corpses.count).toBe(1);
  });

  it('a raised skeleton pays kill XP again, and leaves a corpse again', () => {
    const s = setup();
    s.pin(s.foe(20, 0, 60, 'priest'));
    hit(s.w, s.foe(22, 0, 50), 1e6, 'a');
    expect(s.hero('a').xp).toBe(1);
    s.tick();
    s.tick();
    const raised = live(s.w).find((e) => e.kind === 'rusher')!;
    s.run(1);
    hit(s.w, raised, 1e6, 'a');
    expect(s.hero('a').xp).toBe(2);
    expect(s.w.kills).toBe(2);
    s.tick();
    expect(s.w.corpses.count).toBe(1);
  });

  it('a collapsed revenant within 6 m gets up at once, at 50%', () => {
    const s = setup();
    const e = s.foe(24, 0, 100, 'revenant');
    hit(s.w, e, 100);
    s.tick();
    expect(e.state).toBe('collapsed');
    s.pin(s.foe(20, 0, 60, 'priest'));
    s.tick();
    expect(e.state).toBe('moving');
    expect(e.hp).toBeCloseTo(50);
    expect(e.rose).toBe(true);
  });

  it('never attacks a hero and never hunts a downed one', () => {
    const t = quietTuning();
    t.enemies.priest.damage = 30;
    const s = setup(t);
    const a = s.hero('a');
    const b = s.hero('b');
    Object.assign(b, { x: 12, z: 0, status: 'downed', prevStatus: 'downed', hp: 0, bleedOut: 99 });
    const p = s.foe(11, 0, 60, 'priest');
    p.speed = P.speed;
    const hp = a.hp;
    const states = new Set<string>();
    for (let i = 0; i < 60; i++) {
      s.tick();
      states.add(p.state);
      expect(p.targetId).not.toBe('b');
    }
    expect(a.hp).toBe(hp);
    expect(s.w.enemyBolts.count).toBe(0);
    expect([...states]).toEqual(['moving']);
  });

  it('keeps its distance like a mage (backs off inside 7 m)', () => {
    const s = setup();
    const p = s.foe(14, 0, 60, 'priest');
    p.speed = P.speed;
    s.run(2);
    expect(p.x).toBeGreaterThan(14.5);
  });

  it('citadel on: never hits the citadel', () => {
    const t = citadelPowersOff(quietTuning());
    t.enemies.priest.damage = 30;
    const w = new World({ seed: 1, tuning: t });
    w.addHero('a', 'a', 'bastion');
    w.start(0, 'waves', true);
    Object.assign(w.heroes.get('a')!, { x: -15, z: 0 });
    const p = w.enemies.spawn(4, 0, 1, t, 'priest')!;
    Object.assign(p, { state: 'moving', timer: 0, targetable: true });
    const hp = w.citadelHp;
    for (let i = 1; i <= 200; i++) {
      w.setInput('a', input(i, { aimX: -15, aimZ: 5 }), i * TICK_MS);
      w.step(i * TICK_MS);
    }
    expect(w.citadelHp).toBe(hp);
    expect(w.enemyBolts.count).toBe(0);
  });
});
