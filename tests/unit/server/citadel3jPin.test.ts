/**
 * Stage 3k: 3j's Citadel runs must not change. The fingerprints were taken on the code at the end
 * of 3j (2026-11-30, commit 8d570d7), before any 3k code: every enemy's position on every tick of
 * a 3-minute 2-bot Citadel run, hashed, plus the run's wave, kills and result. 3k's junctions,
 * traffic and speed only act on The Coil.
 *
 * Re-pinned on purpose in stage 3l (2026-12-01): the new aggro numbers (a 3 m zone, a 10 m leash,
 * 3 s outside the zone) change every Citadel map. Before re-pinning, 3l's code with 3j's aggro
 * numbers put back (5 m, 14 m, no clock) still gave 3j's fingerprints (field 708074069 / 4 / 145,
 * gates 939636433 / 4 / 93): its other changes (the rows, the shot list, the bands) leave these
 * maps as they were. The pins below also carry 3l's road fix found in the Three gates sim (an
 * enemy already on the stretch after a bend moves on, `pastNode`), which changes Citadel roads.
 *
 * Re-pinned again in Phase 4 stage H1 (2026-12-02): the hero rework moved Ember's and Bastion's stats.
 * Before: field 634899685 / 4 / 145, gates 424215981 / 4 / 134, coil 920110057 / 3 / 85.
 *
 * Re-pinned again in Phase 4 stage H2 (2026-12-02): the passives and auras changed (Heat and
 * Steadfast are gone; Retribution, Bulwark for allies only). Before: field -541139030 / 4 / 144,
 * gates 513258237 / 4 / 122, coil 941014957 / 3 / 78.
 *
 * Re-pinned 2026-12-04: Ember's aura damages enemies again. Before: field 878886070 / 4 / 145,
 * gates 90686348 / 4 / 129.
 *
 * Re-pinned in stage H4a (2026-12-04): the strongest burn wins and the ultimates changed. Before:
 * field 650564889 / 4 / 145; gates unchanged.
 *
 * Re-pinned in stage C2 (2026-12-07): the combos' numbers change the bots' fights. Before: field
 * 84511164 / 4 / 145; gates unchanged.
 *
 * Re-pinned in stage M1 (2026-12-07): the Mortar Mage joins the wave table (spawn order and fights
 * change). Before: field 581517631 / 4 / 151, gates 485026849 / 4 / 120.
 * Re-pinned again on 2026-12-08 (JCCJ: HP +6% a level, capped at 150%; fights end sooner). Before:
 * field 615763692 / 4 / 148, gates 6520583 / 4 / 123, Coil 54651596 / 3 / 85.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { simulateRun } from '../../../tools/sim/runner';

/**
 * Stage 9 (2026-12-13): the Open field's hold point now moves after wave 3 and 6. These pins check that
 * nothing else changed, so the run uses a tuning with the move off (`everyWaves: 0`), as before.
 */
const NO_MOVE = (() => {
  const t = structuredClone(TUNING);
  t.movingHold.everyWaves = 0;
  return t;
})();

const AT_3L: Record<'field' | 'gates', { hash: number; wave: number; kills: number }> = {
  field: { hash: 215968707, wave: 4, kills: 150 },
  gates: { hash: 583379686, wave: 4, kills: 127 },
};

describe('Citadel mode on the 3j maps (pinned at 3l)', () => {
  for (const map of ['field', 'gates'] as const) {
    it(`${map}: the same enemy positions, tick by tick, as at 3l`, () => {
      let h = 0;
      const r = simulateRun({
        players: 2,
        seed: 11,
        heroes: ['ember', 'bastion'],
        maxMinutes: 3,
        tuning: NO_MOVE,
        map,
        citadel: true,
        onTick: (w) => {
          for (let i = 0; i < w.enemies.count; i++) {
            const e = w.enemies.items[i]!;
            h = (h * 31 + Math.round(e.x * 1000) + Math.round(e.z * 1000)) % 1000000007;
          }
        },
      });
      expect({ hash: h, wave: r.wave, kills: r.kills }).toEqual(AT_3L[map]);
      expect(r.result).toBe('timeout');
    });
  }
});

/**
 * Stage 3k: The Coil's own fingerprint, the same with and without the wall-band short lists of
 * solids (`solidsNear`, taken both ways on 2026-11-30): the speed-up changes nothing. Stage 3l:
 * the lanes and rows give a new one, again taken both ways (2026-12-01, one band per wall or row);
 * re-taken both ways for 3l round 2 (the smaller Coil).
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
    expect({ hash: h, wave: r.wave, kills: r.kills }).toEqual({ hash: 304640347, wave: 3, kills: 81 });
  });
});
