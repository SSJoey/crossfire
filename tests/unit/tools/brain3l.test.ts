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
  it('a bot at 24 m chasing a rusher across row 19 (at −80°, no gap) heads for a gap, not straight at it', () => {
    // The bot at −80° in lane 24; the rusher straight inward at 15 m, across row 19.
    const a = -80 * RAD;
    const bx = Math.cos(a) * 21;
    const bz = Math.sin(a) * 21;
    const rx = Math.cos(a) * 15;
    const rz = Math.sin(a) * 15;
    const out = decide(view(bx, bz, 'coil', [['rusher', rx, rz]]), TUNING);
    const len = Math.hypot(out.moveX, out.moveZ);
    expect(len).toBeGreaterThan(0.5);
    // Straight in would be along −(bx, bz); a gap at −60° or −120° is mostly sideways.
    const inward = (-(bx * out.moveX) - bz * out.moveZ) / (21 * len);
    expect(inward).toBeLessThan(0.7);
  });

  it('on Three gates in Citadel mode nothing changes: straight at it', () => {
    const out = decide(view(0, -21, 'gates', [['rusher', 0, -15]]), TUNING);
    expect(out.moveZ).toBeGreaterThan(0.9);
  });
});
