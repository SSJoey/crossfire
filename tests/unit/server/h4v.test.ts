/**
 * Stage H4v on the server: what the ultimate looks are drawn from (the frozen bit and the new
 * `fx` events). No rule changes. Heroes stand at (10, 0), (10, 3)… facing +z (sim1d).
 */
import { FX, FX_CAP, decodeFx, type FxKind } from '@crossfire/shared/rules/fx';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_FX } from '@crossfire/shared/types';
import { describe, expect, it } from 'vitest';
import { enemyFx } from '../../../server/src/sim/enemies';
import { DT, Sim, quietTuning } from './sim1d';

const U = TUNING.ultimates;
const ult = { cast: 'u' as const };
const frozen = (e: Parameters<typeof enemyFx>[0]) => (enemyFx(e) & ENEMY_FX.frozen) !== 0;

function sim(heroes: ConstructorParameters<typeof Sim>[0], t = quietTuning()): Sim {
  const s = new Sim(heroes, t);
  for (const h of s.w.heroes.values()) h.level = 3;
  return s;
}

/** Steps `ticks` and returns every effect of `kind` sent on the way. */
function collect(s: Sim, kind: FxKind, ticks: number, patches: Parameters<Sim['tick']>[0] = {}) {
  const out: number[][] = [];
  for (let i = 0; i < ticks; i++) {
    s.tick(i === 0 ? patches : {});
    for (const e of decodeFx(s.w.fx)) if (e.kind === kind) out.push(e.p);
  }
  return out;
}

describe('the frozen bit', () => {
  it('is a bit of its own, above the eight old ones', () => {
    expect(ENEMY_FX.frozen).toBe(256);
  });

  it('is set for a frozen skeleton until the freeze ends', () => {
    const s = sim([['a', 'surge']]);
    const e = s.pin(s.foe(10, 4));
    expect(frozen(e)).toBe(false);
    s.tick({ a: ult });
    expect(frozen(e)).toBe(true);
    s.run(U.freeze.freezeSec - 0.2);
    expect(frozen(e)).toBe(true);
    s.run(0.4);
    expect(frozen(e)).toBe(false);
  });

  it('stays on the boss through the slow, and on a locked-out boss', () => {
    const t = quietTuning();
    t.enemies.boss.damage = 0;
    t.enemies.boss.slam.damage = 0;
    const s = sim([['a', 'surge']], t);
    const b = s.pin(s.foe(10, 4, 10_000, 'boss'));
    s.tick({ a: ult });
    s.run(U.freeze.freezeSec * U.bossControlMul + 0.2);
    expect(b.freezeT).toBe(0);
    expect(frozen(b)).toBe(true);
    s.run(U.freeze.freezeSec);
    expect(frozen(b)).toBe(false);
    expect(b.ultLockT).toBeGreaterThan(0);
    s.hero('a').uCd = 0;
    // The boss's slam knocked Surge out of range.
    s.hero('a').z = 0;
    s.tick({ a: ult });
    expect(b.freezeT).toBe(0);
    expect(frozen(b)).toBe(true);
  });
});

describe('High tide and Jet stream say whom they reached', () => {
  it('High tide: revived where a downed hero stood up, healed where a standing one gained HP', () => {
    const s = sim([
      ['a', 'tide'],
      ['b', 'ember'],
      ['c', 'gale'],
      ['d', 'brand'],
    ]);
    const c = s.hero('c');
    c.hp = 100;
    const b = s.hero('b');
    b.hp = 0;
    s.tick();
    expect(b.status).toBe('downed');
    s.tick({ a: ult });
    const of = (kind: FxKind) =>
      decodeFx(s.w.fx)
        .filter((e) => e.kind === kind)
        .map((e) => e.p);
    expect(of(FX.revived)).toEqual([[10, 3, 10, 0]]);
    // Tide and Brand are at full HP: nothing to show on them.
    expect(of(FX.healed)).toEqual([[10, 6, 10, 0]]);
  });

  it('Jet stream: one reset per standing hero in range, Zephyr too', () => {
    const s = sim([
      ['a', 'zephyr'],
      ['b', 'ember'],
      ['c', 'gale'],
    ]);
    s.hero('c').x = 10 + U.jetStream.radius + 5;
    expect(collect(s, FX.reset, 1, { a: ult })).toEqual([
      [10, 0, 10, 0],
      [10, 3, 10, 0],
    ]);
  });
});

describe('hits on a Fortress dome', () => {
  const hitting = () => {
    const t = quietTuning();
    t.enemies.rusher.damage = 5;
    const s = sim([['a', 'bastion']], t);
    s.tick({ a: ult });
    return s;
  };

  it('carry the dome centre and where the hit came from', () => {
    const s = hitting();
    const e = s.pin(s.foe(10, 1));
    const hits = collect(s, FX.domeHit, Math.round(2 / DT));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]).toEqual([10, 0, 10, 1]);
    expect(e.hp).toBeGreaterThan(0);
  });

  it('at most one event per protected hero per 0.2 s, however many hit', () => {
    const s = hitting();
    for (let i = 0; i < 12; i++) s.pin(s.foe(10 + Math.cos(i) * 0.9, Math.sin(i) * 0.9));
    const hits = collect(s, FX.domeHit, Math.round(2 / DT));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(11);
  });

  it('none without a dome', () => {
    const t = quietTuning();
    t.enemies.rusher.damage = 5;
    const s = sim([['a', 'bastion']], t);
    s.pin(s.foe(10, 1));
    expect(collect(s, FX.domeHit, Math.round(2 / DT))).toEqual([]);
  });
});

describe('the new kinds in the list', () => {
  it('round trip, and the cap holds', () => {
    const list = [
      FX.domeHit,
      1,
      2,
      3,
      4,
      FX.revived,
      5,
      6,
      0,
      0,
      FX.healed,
      7,
      8,
      0,
      0,
      FX.reset,
      9,
      10,
      0,
      0,
    ];
    expect(decodeFx(list).map((e) => [e.kind, ...e.p])).toEqual([
      [FX.domeHit, 1, 2, 3, 4],
      [FX.revived, 5, 6, 0, 0],
      [FX.healed, 7, 8, 0, 0],
      [FX.reset, 9, 10, 0, 0],
    ]);
    expect(FX_CAP).toBe(400);
  });
});
