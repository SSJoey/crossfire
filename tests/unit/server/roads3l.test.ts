/**
 * Stage 3l (NOTES.md 2026-12-01, "Stage 3l build notes"): found in the Three gates Citadel sim
 * (8 bots, seed 3, a 30-minute stall at wave 8). A brute pushed past its road's bend without
 * coming within `advanceDist` of it turned back toward the bend, into 25 rangeds walking the
 * other way, and nobody got through. Now an enemy already on the next stretch moves on.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { mapLayout } from '@crossfire/shared/rules/maps';
import type { EnemyKind, InputMessage } from '@crossfire/shared/types';
import type { SimEnemy } from '../../../server/src/sim/enemies';
import { World } from '../../../server/src/sim/world';
import { citadelPowersOff } from '../helpers';
import { DT, TICK_MS, input, quietTuning } from './sim1d';

describe('past a bend without touching it (Three gates, Citadel)', () => {
  it('a brute ahead of a crowd of rangeds at gate 90°’s bend walks on; the crowd gets through', () => {
    const w = new World({ seed: 1, tuning: citadelPowersOff(quietTuning()) });
    const far: [string, HeroId, number, number] = ['far', 'bastion', 0, -12];
    w.addHero(far[0], far[0], far[1]);
    w.start(0, 'waves', true, 'gates');
    const h = w.heroes.get('far')!;
    h.x = far[2];
    h.z = far[3];
    const net = mapLayout('gates', w.t, true).network!;
    expect(Math.round(Math.hypot(net.x[1]!, net.z[1]!))).toBe(36);
    const foe = (x: number, z: number, kind: EnemyKind, node: number, prev: number): SimEnemy => {
      // Wave 8: level 8 (their size and speed grow with it).
      const e = w.enemies.spawn(x, z, 8, w.t, kind)!;
      e.state = 'moving';
      e.timer = 0;
      e.targetable = true;
      e.hp = e.maxHp = 100_000;
      e.node = node;
      e.prev = prev;
      return e;
    };
    // The 27 enemies of the stalled run (kind, x, z, node), as they stood at 22 minutes.
    const stalled: [EnemyKind, number, number, number][] = [
      ['priest', -6.33, 34.04, 1],
      ['ranged', -6.82, 33.3, 2],
      ['brute', -7.57, 32.57, 1],
      ['ranged', -6.35, 34.93, 2],
      ['priest', -7.27, 33.78, 2],
      ['ranged', -7.02, 34.24, 2],
      ['ranged', -7.02, 34.76, 2],
      ['ranged', -7.73, 33.57, 2],
      ['archer', -6.78, 35.69, 2],
      ['archer', -7.7, 34.49, -1],
      ['priest', -8.21, 33.54, 2],
      ['ranged', -7.28, 35.23, 2],
      ['priest', -8.58, 32.86, 2],
      ['ranged', -8.17, 34.21, 2],
      ['ranged', -7.72, 35.46, 2],
      ['ranged', -8.18, 34.8, 2],
      ['archer', -8.74, 33.77, -1],
      ['archer', -7.54, 36.13, 2],
      ['archer', -9.26, 33.38, 2],
      ['priest', -8.25, 35.5, 2],
      ['ranged', -8.95, 34.28, 2],
      ['priest', -8.99, 34.75, 2],
      ['archer', -8.73, 35.23, 2],
      ['ranged', -8.41, 36.14, 2],
      ['priest', -9.69, 34.12, 2],
      ['ranged', -9.19, 35.75, 2],
      ['ranged', -9.63, 34.98, 2],
    ];
    let brute: SimEnemy | null = null;
    const crowd: SimEnemy[] = [];
    for (const [kind, x, z, node] of stalled) {
      const e = foe(x, z, kind, node, node === 2 ? 1 : node === 1 ? 0 : -1);
      if (kind === 'brute') brute = e;
      else crowd.push(e);
    }
    let now = 0;
    for (let i = 0; i < Math.round(40 / DT); i++) {
      now += TICK_MS;
      w.setInput('far', input(i + 1, { aimX: h.x, aimZ: h.z + 5 } as Partial<InputMessage>), now);
      w.step(now);
    }
    // The brute reaches the citadel; every ranged gets well past the bend (they stop ~9 m out).
    expect(Math.hypot(brute!.x, brute!.z)).toBeLessThan(6);
    for (const e of crowd) expect(Math.hypot(e.x, e.z)).toBeLessThan(22);
  });
});
