/**
 * Stage 3l (NOTES.md 2026-12-01, "Stage 3l build notes"): found in The Coil's sim, bots chasing an
 * enemy across a rock row stood against the row for minutes. A bot's move toward a point across a
 * row now heads for a gap in it, like the enemies. Elsewhere bots move as before.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind, MapId } from '@crossfire/shared/types';
import { decide, type BotView } from '../../../server/src/bots/brain';

const RAD = Math.PI / 180;

function view(
  x: number,
  z: number,
  map: MapId,
  enemies: [EnemyKind, number, number][],
  citadel = true,
): BotView {
  return {
    meId: 'z',
    heroes: [
      {
        id: 'z',
        x,
        z,
        status: 'standing',
        hero: 'bastion',
        hp: 400,
        maxHp: 400,
        qCd: 9,
        eCd: 9,
        level: 1,
        uCd: 99,
      },
    ],
    enemies: enemies.map(([kind, ex, ez]) => ({ x: ex, z: ez, state: 'moving', kind })),
    timeSec: 10,
    seed: 1,
    chasing: false,
    map,
    ...(citadel ? { citadel: { up: true, ocCd: [99, 99, 99, 99] } } : {}),
  };
}

describe('bots and The Coil’s rock rows', () => {
  it('a bot in the inner lane chasing a rusher across the inner row (at −80°, no gap) heads for a gap, not straight at it', () => {
    // Round 2: the bot at −80° just outside the inner row; the rusher straight inward, across it.
    const a = -80 * RAD;
    const R2 = TUNING.maps.coil.rows.radii[2]!;
    const B = R2 + 1.6;
    const bx = Math.cos(a) * B;
    const bz = Math.sin(a) * B;
    const rx = Math.cos(a) * (R2 - 4);
    const rz = Math.sin(a) * (R2 - 4);
    const out = decide(view(bx, bz, 'coil', [['rusher', rx, rz]]), TUNING);
    const len = Math.hypot(out.moveX, out.moveZ);
    expect(len).toBeGreaterThan(0.5);
    // Straight in would be along −(bx, bz); the gaps are at 0° and 180°, mostly sideways.
    const inward = (-(bx * out.moveX) - bz * out.moveZ) / (B * len);
    expect(inward).toBeLessThan(0.7);
  });

  it('round 2: in a gap, it heads steadily for a priest 2.6 m inside (its look-ahead flip-flopped it there for 30 minutes)', () => {
    // As in the stalled run: Gale in the inner row's 180° gap, a priest 3 m away inside the row.
    for (const chasing of [false, true]) {
      const v = view(-12.32, 1.67, 'coil', [['priest', -11.18, 4.07]]);
      v.heroes[0]!.hero = 'gale';
      v.chasing = chasing;
      const a = decide(v, TUNING);
      v.heroes[0]!.x = -12.62;
      v.heroes[0]!.z = 1.5;
      const b = decide(v, TUNING);
      // Both spots head the same way (no flip-flop), and not out of the gap (−x).
      expect(a.moveX * b.moveX + a.moveZ * b.moveZ, `chasing ${chasing}`).toBeGreaterThan(0);
      expect(a.moveX, `chasing ${chasing}`).toBeGreaterThan(-0.5);
    }
  });

  it('on Three gates in Citadel mode nothing changes: straight at it', () => {
    const out = decide(view(0, -21, 'gates', [['rusher', 0, -15]]), TUNING);
    expect(out.moveZ).toBeGreaterThan(0.9);
  });
});
