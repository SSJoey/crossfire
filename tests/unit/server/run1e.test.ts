import { describe, expect, it } from 'vitest';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import { World } from '../../../server/src/sim/world';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

/** The full run (stage 1e.1, NOTES.md 2026-11-11): 10 waves, the boss, the team win. */

function harmless(): Tuning {
  const t = quietTuning();
  t.waves.table = structuredClone(TUNING.waves.table);
  for (const k of ['rusher', 'brute', 'ranged', 'boss'] as const) t.enemies[k].damage = 0;
  t.enemies.boss.slam.damage = 0;
  return t;
}

function makeRun(t: Tuning, heroes: string[] = ['a']) {
  const w = new World({ seed: 11, tuning: t });
  for (const id of heroes) w.addHero(id, id, 'bastion');
  w.start(0);
  let now = 0;
  let seq = 0;
  const events: string[] = [];
  const step = () => {
    now += TICK_MS;
    seq++;
    for (const h of w.heroes.values()) w.setInput(h.id, input(seq, { aimX: 0, aimZ: 5 }), now);
    w.step(now);
    for (const e of w.events) events.push(e.type === 'waveStarted' ? `wave ${e.wave}` : e.type);
  };
  return { w, step, events };
}

describe('the 10-wave run', () => {
  it('waves 1–10 in order; the boss kill wins while escorts are still alive', () => {
    const { w, step, events } = makeRun(harmless());
    let bossSeen = false;
    for (let i = 0; i < Math.round(1200 / DT) && w.phase === 'running'; i++) {
      step();
      const es = w.enemies.items.slice(0, w.enemies.count);
      const boss = es.find((e) => e.kind === 'boss');
      const escorts = es.filter((e) => e.kind !== 'boss' && e.state === 'moving');
      if (boss) bossSeen = true;
      if (boss && boss.state === 'moving' && escorts.length >= 2) {
        boss.hp = 0;
        continue;
      }
      // Kill every risen non-boss enemy so waves clear quickly (keep two escorts on wave 10).
      const keep = w.wave === 10 ? 2 : 0;
      let kept = 0;
      for (const e of es) {
        if (e.kind === 'boss' || e.state !== 'moving') continue;
        if (kept < keep) {
          kept++;
          continue;
        }
        e.hp = 0;
      }
    }
    expect(bossSeen).toBe(true);
    expect(w.phase).toBe('ended');
    expect(w.result).toBe('won');
    expect(w.wave).toBe(10);
    expect(events.filter((e) => e.startsWith('wave '))).toEqual(
      [2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `wave ${n}`),
    );
    expect(events.filter((e) => e === 'runEnded')).toHaveLength(1);
    expect(w.enemies.count).toBeGreaterThan(0);
  });

  it('the boss is the first enemy of wave 10, never in waves 1–9', () => {
    const t = harmless();
    t.waves.table = [{ rusher: 1 }, { rusher: 2, boss: 1 }];
    const { w, step } = makeRun(t);
    const kinds: string[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < Math.round(60 / DT) && kinds.length < 4; i++) {
      step();
      for (let k = 0; k < w.enemies.count; k++) {
        const e = w.enemies.items[k]!;
        if (!seen.has(e.uid)) {
          seen.add(e.uid);
          // By the enemy's own level: since 2a.1 the next wave's first marks appear in the break.
          kinds.push(`${e.level}:${e.kind}`);
        }
        if (e.state === 'moving' && e.kind !== 'boss') e.hp = 0;
      }
    }
    expect(kinds).toEqual(['1:rusher', '2:boss', '2:rusher', '2:rusher']);
  });
});

describe('BRIEF.md 1e: the boss dying in the same tick as the last hero going down', () => {
  it('counts as a team win', () => {
    const t = harmless();
    t.waves.table = [{ boss: 1 }];
    t.ring.drainPerSec = TUNING.ring.drainPerSec;
    const { w, step } = makeRun(t);
    for (let i = 0; i < Math.round(5 / DT); i++) step();
    const boss = w.enemies.items[0]!;
    expect(boss.kind).toBe('boss');
    expect(boss.state).toBe('moving');
    const h = w.heroes.get('a')!;
    // This tick: the ring drain takes the hero to 0, and a burn finishes the boss.
    h.x = TUNING.ring.radius + 3;
    h.z = 0;
    h.hp = TUNING.ring.drainPerSec * DT * 0.5;
    boss.hp = 1;
    boss.burnT = 1;
    boss.burnDps = 1000;
    step();
    expect(h.status).toBe('downed');
    expect(w.phase).toBe('ended');
    expect(w.result).toBe('won');
  });

  it('without the boss kill the same wipe is a loss', () => {
    const t = harmless();
    t.waves.table = [{ boss: 1 }];
    t.ring.drainPerSec = TUNING.ring.drainPerSec;
    const { w, step } = makeRun(t);
    step();
    const h = w.heroes.get('a')!;
    h.x = TUNING.ring.radius + 3;
    h.hp = TUNING.ring.drainPerSec * DT * 0.5;
    step();
    expect(w.phase).toBe('ended');
    expect(w.result).toBe('wiped');
  });
});

describe('BRIEF.md 1e: a wave starting while everyone is spectating (NOTES.md 2026-11-11)', () => {
  it('the last hero going down in the tick the break ends: a wipe, and wave 2 never starts', () => {
    const t = harmless();
    t.waves.table = [{}, { rusher: 5 }];
    t.ring.drainPerSec = TUNING.ring.drainPerSec;
    const { w, step, events } = makeRun(t, ['a', 'b']);
    step();
    expect(w.waveState).toBe('break');
    while (w.breakLeftSec > DT + 1e-9) step();
    // The break ends on the next tick; both heroes go down on it too.
    for (const h of w.heroes.values()) {
      h.x = TUNING.ring.radius + 3;
      h.hp = TUNING.ring.drainPerSec * DT * 0.5;
    }
    step();
    expect(w.phase).toBe('ended');
    expect(w.result).toBe('wiped');
    expect(w.wave).toBe(1);
    expect(events).not.toContain('wave 2');
    // Since 2a.1 wave 2's first telegraph marks show during the break; none of them rose.
    for (let i = 0; i < w.enemies.count; i++) expect(w.enemies.items[i]!.state).toBe('telegraph');
  });
});

describe('after the run ends', () => {
  it('a won run steps nothing more', () => {
    const t = harmless();
    t.waves.table = [{ boss: 1, rusher: 3 }];
    const { w, step } = makeRun(t);
    for (let i = 0; i < Math.round(4 / DT); i++) step();
    w.enemies.items.find((e) => e.kind === 'boss')!.hp = 0;
    step();
    expect(w.result).toBe('won');
    const snap = w.enemies.items.slice(0, w.enemies.count).map((e) => [e.x, e.z, e.hp]);
    for (let i = 0; i < 40; i++) step();
    expect(w.enemies.items.slice(0, w.enemies.count).map((e) => [e.x, e.z, e.hp])).toEqual(snap);
  });

  it('a table without a boss (test tunings) just stops after its last wave', () => {
    const t = harmless();
    t.waves.table = [{}];
    const { w, step } = makeRun(t);
    for (let i = 0; i < Math.round(20 / DT); i++) step();
    expect(w.phase).toBe('running');
    expect(w.wave).toBe(1);
    expect(w.waveState).toBe('done');
  });
});
