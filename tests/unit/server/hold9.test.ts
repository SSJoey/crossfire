/**
 * Stage 9 (NOTES.md 2026-12-13, "Stage 9 planning") in the World: on Open field in Waves and
 * Endless the hold point is announced as the 3rd, 6th and 9th wave starts and moves in the break
 * after it; the citadel keeps its health; nothing moves on the other maps or in Holdout.
 */
import { describe, expect, it } from 'vitest';
import { holdSites } from '@crossfire/shared/rules/hold';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { GameMode, MapId } from '@crossfire/shared/types';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { TICK_MS, quietTuning } from './sim1d';

interface Waves {
  wave: number;
  state: string;
  spawned: number;
  total: number;
  breakTimer: number;
}

function tuning(): Tuning {
  const t = citadelPowersOff(quietTuning());
  t.waves.table = structuredClone(TUNING.waves.table);
  return t;
}

class Sim {
  readonly w: World;
  now = 0;
  constructor(map: MapId = 'field', mode: GameMode = 'waves', citadel = true) {
    this.w = new World({ seed: 1, tuning: tuning() });
    this.w.addHero('a', 'a', 'ember');
    this.w.start(0, mode, citadel, map);
    const h = this.w.heroes.get('a')!;
    h.x = 10;
    h.z = 10;
  }
  get waves(): Waves {
    return (this.w as unknown as { waves: Waves }).waves;
  }
  step(n = 1): void {
    for (let i = 0; i < n; i++) {
      this.now += TICK_MS;
      this.w.step(this.now);
    }
  }
  /** Starts wave `n` (from a break that ends at once). */
  startWave(n: number): void {
    this.w.enemies.clear();
    this.waves.wave = n - 1;
    this.waves.state = 'break';
    this.waves.breakTimer = 0.01;
    this.step();
  }
  /** Ends the running wave: everything spawned, nobody alive. */
  clearWave(): void {
    this.w.enemies.clear();
    this.waves.spawned = this.waves.total;
    this.step();
  }
  types(): string[] {
    return this.w.events.map((e) => e.type);
  }
}

describe('starting state', () => {
  it('the hold point is the map centre and nothing is announced', () => {
    const s = new Sim();
    expect(s.w.hold).toEqual({ x: 0, z: 0 });
    expect(s.w.nextHold).toBeNull();
  });
});

describe('the announcement', () => {
  it('waves 1 and 2 announce nothing; wave 3 announces a site that is not the current one', () => {
    const s = new Sim();
    s.startWave(2);
    expect(s.w.nextHold).toBeNull();
    s.startWave(3);
    expect(s.types()).toContain('holdAnnounced');
    expect(s.w.nextHold).not.toBeNull();
    expect(holdSites(s.w.t)).toContainEqual(s.w.nextHold);
    expect(s.w.hold).toEqual({ x: 0, z: 0 });
  });
});

describe('the move', () => {
  it('happens when wave 3 ends: the citadel solid moves, its health is kept, the break is longer', () => {
    const s = new Sim();
    s.startWave(3);
    const next = { ...s.w.nextHold! };
    s.w.citadelHp -= 100;
    const hp = s.w.citadelHp;
    s.clearWave();
    expect(s.types()).toContain('holdMoved');
    expect(s.w.hold).toEqual(next);
    expect(s.w.nextHold).toBeNull();
    expect(s.w.citadelHp).toBeGreaterThanOrEqual(hp); // only the usual wave-end repair
    expect(s.w.obstacles[s.w.obstacles.length - 1]).toMatchObject({ x: next.x, z: next.z, kind: 'citadel' });
    expect(s.waves.breakTimer).toBeGreaterThan(s.w.t.citadel.breakSec);
  });

  it('a hero cannot stand on the moved platform, and can stand on the old one', () => {
    const s = new Sim();
    s.startWave(3);
    const next = { ...s.w.nextHold! };
    s.clearWave();
    const h = s.w.heroes.get('a')!;
    h.x = next.x + 0.5;
    h.z = next.z;
    s.step();
    expect(Math.hypot(h.x - next.x, h.z - next.z)).toBeGreaterThanOrEqual(s.w.t.ring.holdRadius - 1e-6);
    h.x = 0.5;
    h.z = 0;
    s.step();
    expect(h.x).toBeCloseTo(0.5, 1);
  });

  it('does not move after waves 1, 2 or 4, and moves again after wave 6, to another site', () => {
    const s = new Sim();
    s.startWave(4);
    s.clearWave();
    expect(s.types()).not.toContain('holdMoved');
    s.startWave(3);
    s.clearWave();
    const first = { ...s.w.hold };
    s.startWave(6);
    s.clearWave();
    expect(s.w.hold).not.toEqual(first);
  });

  it('works with the citadel off too', () => {
    const s = new Sim('field', 'waves', false);
    s.startWave(3);
    s.clearWave();
    expect(s.w.hold).not.toEqual({ x: 0, z: 0 });
  });

  it('the same seed gives the same sites', () => {
    const a = new Sim();
    const b = new Sim();
    for (const s of [a, b]) {
      s.startWave(3);
      s.clearWave();
    }
    expect(a.w.hold).toEqual(b.w.hold);
  });
});

describe('where it does not move', () => {
  it.each([
    ['gates', 'waves'],
    ['coil', 'waves'],
    ['plateau', 'waves'],
    ['spiral', 'waves'],
    ['field', 'holdout'],
  ] as [MapId, GameMode][])('%s in %s', (map, mode) => {
    const s = new Sim(map, mode);
    s.startWave(3);
    s.clearWave();
    expect(s.w.hold).toEqual({ x: 0, z: 0 });
    expect(s.w.nextHold).toBeNull();
    expect(s.types()).not.toContain('holdMoved');
  });

  it('Endless on Open field moves too', () => {
    const s = new Sim('field', 'endless');
    s.startWave(3);
    s.clearWave();
    expect(s.w.hold).not.toEqual({ x: 0, z: 0 });
  });
});

describe('enemies go for the moved citadel', () => {
  it('a rusher walks to the new platform, not the old one', () => {
    const s = new Sim();
    s.startWave(3);
    s.clearWave();
    const c = s.w.hold;
    const e = s.w.enemies.spawn(
      c.x + 10 * Math.sign(c.x || 1),
      c.z + 10 * Math.sign(c.z || 1),
      1,
      s.w.t,
      'rusher',
    )!;
    e.state = 'moving';
    e.targetable = true;
    e.hp = e.maxHp = 100_000;
    const d0 = Math.hypot(e.x - c.x, e.z - c.z);
    s.w.heroes.get('a')!.hp = 1e9;
    s.step(40);
    expect(Math.hypot(e.x - c.x, e.z - c.z)).toBeLessThan(d0 - 1);
  });
});
