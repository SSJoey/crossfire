/**
 * Stage 2g.1: endless mode on the server (JCCJ, NOTES.md 2026-11-18). The director runs past the
 * table and never reaches `done`; a boss kill doesn't end the run; only a wipe does. Every 10th
 * wave has one boss, its HP × 1.25 per earlier boss. The 10-wave mode is unchanged.
 */
import { describe, expect, it } from 'vitest';
import { enemyStats, playerFactor } from '@crossfire/shared/rules/scaling';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { GameMode } from '@crossfire/shared/types';
import { WaveDirector } from '../../../server/src/sim/waves';
import { World } from '../../../server/src/sim/world';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

/** A short table for fast runs: wave 2 has the boss, so "every 2nd wave" plays the 10th's part. */
function shortTuning(): Tuning {
  const t = quietTuning();
  t.waves.table = [{ rusher: 1 }, { rusher: 1, boss: 1 }];
  t.waves.endless = {
    bossEvery: 2,
    baseWave: 1,
    bossWave: 2,
    growthPerWave: 0.08,
    bossHpMulPerBoss: 1.25,
    mortarFrac: 0.25,
  };
  for (const k of ['rusher', 'brute', 'ranged', 'boss'] as const) t.enemies[k].damage = 0;
  t.enemies.boss.slam.damage = 0;
  t.enemies.boss.summon.atHpFrac = [];
  return t;
}

function makeRun(t: Tuning, mode: GameMode, heroes = ['a']) {
  const w = new World({ seed: 7, tuning: t });
  for (const id of heroes) w.addHero(id, id, 'bastion');
  w.start(0, mode);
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
  /** Kills every risen enemy (the boss too) each tick until `wave` has started, at most `sec`. */
  const killUntilWave = (wave: number, sec = 600) => {
    for (let i = 0; i < Math.round(sec / DT) && w.wave < wave && w.phase === 'running'; i++) {
      for (let k = 0; k < w.enemies.count; k++) {
        const e = w.enemies.items[k]!;
        if (e.state === 'moving') e.hp = 0;
      }
      step();
    }
  };
  return { w, step, events, killUntilWave };
}

describe('WaveDirector in endless', () => {
  it('goes from the last table wave into the next one and never reaches done', () => {
    const t = shortTuning();
    const d = new WaveDirector(t, () => 0.5);
    d.start(1, 'endless');
    let alive = 0;
    const kinds: string[] = [];
    for (let i = 0; i < Math.round(120 / DT) && d.wave < 7; i++) {
      d.step(DT, alive, 1, 1, (level, kind) => {
        kinds.push(`${level}:${kind}`);
        return true;
      });
      alive = 0; // everything dies at once
      expect(d.state).not.toBe('done');
    }
    expect(d.wave).toBe(7);
    // Every 2nd wave starts with its boss; the others have none.
    expect(kinds.filter((k) => k.endsWith(':boss'))).toEqual(['2:boss', '4:boss', '6:boss']);
  });

  it('the 10-wave mode still stops after the table', () => {
    const t = shortTuning();
    const d = new WaveDirector(t, () => 0.5);
    d.start(1);
    for (let i = 0; i < Math.round(60 / DT) && d.state !== 'done'; i++) d.step(DT, 0, 1, 1, () => true);
    expect(d.state).toBe('done');
    expect(d.wave).toBe(2);
  });
});

describe('World in endless', () => {
  it('a boss kill does not end the run; later waves keep coming', () => {
    const { w, events, killUntilWave } = makeRun(shortTuning(), 'endless');
    expect(w.mode).toBe('endless');
    killUntilWave(5);
    expect(w.phase).toBe('running');
    expect(w.result).toBeNull();
    expect(w.wave).toBe(5);
    expect(events.filter((e) => e === 'bossKilled').length).toBe(2);
    expect(w.bossKills).toBe(2);
  });

  it('ends only on a wipe, with the wave reached', () => {
    const t = shortTuning();
    t.ring.drainPerSec = TUNING.ring.drainPerSec;
    const { w, step, killUntilWave } = makeRun(t, 'endless');
    killUntilWave(3);
    const h = w.heroes.get('a')!;
    h.x = TUNING.ring.radius + 3;
    h.z = 0;
    h.hp = TUNING.ring.drainPerSec * DT * 0.5;
    step();
    expect(w.phase).toBe('ended');
    expect(w.result).toBe('wiped');
    const end = w.events.find((e) => e.type === 'runEnded');
    expect(end).toMatchObject({ type: 'runEnded', wave: 3, result: 'wiped' });
  });

  it("the second boss's HP is ×1.25 on top of its level growth", () => {
    const t = shortTuning();
    const { w, step, killUntilWave } = makeRun(t, 'endless', ['a', 'b']);
    killUntilWave(4);
    let boss = null;
    for (let i = 0; i < Math.round(10 / DT) && !boss; i++) {
      step();
      for (let k = 0; k < w.enemies.count; k++)
        if (w.enemies.items[k]!.kind === 'boss') boss = w.enemies.items[k]!;
    }
    expect(boss).not.toBeNull();
    expect(boss!.level).toBe(4);
    const base = enemyStats(4, t.enemies.boss).maxHp * playerFactor(2, t.waves);
    expect(boss!.maxHp).toBeCloseTo(base * 1.25, 6);
  });

  it('the 10-wave mode still wins on the boss kill (start without a mode)', () => {
    const t = shortTuning();
    const w = new World({ seed: 7, tuning: t });
    w.addHero('a', 'a', 'bastion');
    w.start(0);
    expect(w.mode).toBe('waves');
    let now = 0;
    for (let i = 0; i < Math.round(60 / DT) && w.phase === 'running'; i++) {
      for (let k = 0; k < w.enemies.count; k++) {
        const e = w.enemies.items[k]!;
        if (e.state === 'moving') e.hp = 0;
      }
      now += TICK_MS;
      w.setInput('a', input(i + 1), now);
      w.step(now);
    }
    expect(w.result).toBe('won');
    expect(w.wave).toBe(2);
    expect(w.bossKills).toBe(1);
  });

  it('a new run resets the boss count and takes the new mode', () => {
    const { w, killUntilWave } = makeRun(shortTuning(), 'endless');
    killUntilWave(3);
    expect(w.bossKills).toBe(1);
    w.start(0, 'waves');
    expect(w.mode).toBe('waves');
    expect(w.bossKills).toBe(0);
  });
});
