/**
 * Stage 3j: normal mode must not change. The fingerprints below were taken on the code before
 * 3j (2026-11-30, commit 230fb28): every enemy's position on every tick of a 3-minute 2-bot run,
 * hashed, plus the run's wave, kills and result. Citadel mode alone gets the 3j changes, with one
 * exception JCCJ chose (2026-11-30): the gate-jam fix (no formation in a gate's passage or across
 * the wall) applies to both modes, so Three gates' hash was taken again with it (wave and kills
 * unchanged; before: 269608389).
 */
import { describe, expect, it } from 'vitest';
import type { MapId } from '@crossfire/shared/types';
import { simulateRun } from '../../../tools/sim/runner';

const BEFORE_3J: Record<MapId, { hash: number; wave: number; kills: number }> = {
  field: { hash: 26919362, wave: 6, kills: 263 },
  gates: { hash: 943416426, wave: 6, kills: 233 },
};

describe('normal mode is unchanged by 3j', () => {
  for (const map of ['field', 'gates'] as MapId[]) {
    it(`${map}: the same enemy positions, tick by tick, as before 3j (gates: with the jam fix)`, () => {
      let h = 0;
      const r = simulateRun({
        players: 2,
        seed: 11,
        heroes: ['ember', 'bastion'],
        maxMinutes: 3,
        map,
        onTick: (w) => {
          for (let i = 0; i < w.enemies.count; i++) {
            const e = w.enemies.items[i]!;
            h = (h * 31 + Math.round(e.x * 1000) + Math.round(e.z * 1000)) % 1000000007;
          }
        },
      });
      expect({ hash: h, wave: r.wave, kills: r.kills }).toEqual(BEFORE_3J[map]);
      expect(r.result).toBe('timeout');
    });
  }
});
