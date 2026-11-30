/**
 * Stage 3k: 3j's Citadel runs must not change. The fingerprints below were taken on the code at
 * the end of 3j (2026-11-30, commit 8d570d7), before any 3k code: every enemy's position on every
 * tick of a 3-minute 2-bot Citadel run, hashed, plus the run's wave, kills and result. 3k's
 * junctions, traffic and speed only act on The Coil.
 */
import { describe, expect, it } from 'vitest';
import { simulateRun } from '../../../tools/sim/runner';

const AT_3J: Record<'field' | 'gates', { hash: number; wave: number; kills: number }> = {
  field: { hash: 708074069, wave: 4, kills: 145 },
  gates: { hash: 939636433, wave: 4, kills: 93 },
};

describe('Citadel mode on the 3j maps is unchanged by 3k', () => {
  for (const map of ['field', 'gates'] as const) {
    it(`${map}: the same enemy positions, tick by tick, as at the end of 3j`, () => {
      let h = 0;
      const r = simulateRun({
        players: 2,
        seed: 11,
        heroes: ['ember', 'bastion'],
        maxMinutes: 3,
        map,
        citadel: true,
        onTick: (w) => {
          for (let i = 0; i < w.enemies.count; i++) {
            const e = w.enemies.items[i]!;
            h = (h * 31 + Math.round(e.x * 1000) + Math.round(e.z * 1000)) % 1000000007;
          }
        },
      });
      expect({ hash: h, wave: r.wave, kills: r.kills }).toEqual(AT_3J[map]);
      expect(r.result).toBe('timeout');
    });
  }
});

/**
 * Stage 3k: The Coil's own fingerprint, the same with and without the wall-band short lists of
 * solids (`solidsNear`, taken both ways on 2026-11-30): the speed-up changes nothing.
 */
describe('The Coil is unchanged by the wall-band speed-up', () => {
  it('coil: the same enemy positions, tick by tick, with and without the short lists', () => {
    let h = 0;
    const r = simulateRun({
      players: 2,
      seed: 11,
      heroes: ['ember', 'bastion'],
      maxMinutes: 3,
      map: 'coil',
      citadel: true,
      onTick: (w) => {
        for (let i = 0; i < w.enemies.count; i++) {
          const e = w.enemies.items[i]!;
          h = (h * 31 + Math.round(e.x * 1000) + Math.round(e.z * 1000)) % 1000000007;
        }
      },
    });
    expect({ hash: h, wave: r.wave, kills: r.kills }).toEqual({ hash: 305704751, wave: 2, kills: 31 });
  });
});
