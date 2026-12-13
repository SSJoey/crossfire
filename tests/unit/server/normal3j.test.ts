/**
 * Stage 3j: normal mode must not change. The fingerprints below were taken on the code before
 * 3j (2026-11-30, commit 230fb28): every enemy's position on every tick of a 3-minute 2-bot run,
 * hashed, plus the run's wave, kills and result. Citadel mode alone gets the 3j changes, with one
 * exception JCCJ chose (2026-11-30): the gate-jam fix (no formation in a gate's passage or across
 * the wall) applies to both modes, so Three gates' hash was taken again with it (wave and kills
 * unchanged; before: 269608389).
 *
 * Re-pinned on purpose in Phase 4 stage H1 (2026-12-02): the hero rework moved Ember's and
 * Bastion's stats (Health, basic attack, Range), so these runs differ. Before: field 26919362 / 6 /
 * 263, gates 943416426 / 6 / 233.
 *
 * Re-pinned again in Phase 4 stage H2 (2026-12-02): Heat, Steadfast and the new auras and passives
 * change what Ember and Bastion do (Ember's Heat damage is gone, Bastion reflects). Before: field
 * 550191797 / 5 / 233, gates 6875635 / 5 / 225.
 *
 * Re-pinned in Phase 4 stage H3 (2026-12-03): Ember's Flame step passes solids and leaves a burning
 * trail. Before: field 284936322 / 5 / 220 (wiped); the field run ends timeout again; gates unchanged.
 *
 * Re-pinned 2026-12-04: Ember's aura damages enemies again. Before: field 226119408 / 6 / 247,
 * gates 163995080 / 5 / 231.
 *
 * Re-pinned in stage H4a (2026-12-04): the strongest burn wins and the ultimates changed. Before:
 * gates 981533282 / 6 / 261; field unchanged.
 *
 * Re-pinned in stage P1a (2026-12-07): revive by standing; bots stand next to a body (no F hold),
 * so the Open-field run's bot play differs. Before: field 438146897 / 6 / 237; gates unchanged.
 *
 * Re-pinned in stage C2 (2026-12-07): the combos' numbers and the four signatures' effects change
 * the bots' fights. Before: field 910879848 / 6 / 240, gates 268029076 / 6 / 261.
 *
 * Re-pinned in stage M1 (2026-12-07): the Mortar Mage joins the wave table from wave 4 (one per
 * player, out of the Mages), which changes the spawn order and the fights. Before: field
 * 797375595 / 6 / 233, gates 423240221 / 5 / 234.
 *
 * Re-pinned on 2026-12-08 (JCCJ: HP +6% a level, capped at 150%; fights end sooner). Before: field
 * 825845849 / 6 / 237, gates 878377136 / 5 / 237.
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

const BEFORE_3J: Record<'field' | 'gates', { hash: number; wave: number; kills: number }> = {
  field: { hash: 269499899, wave: 6, kills: 236 },
  gates: { hash: 270073245, wave: 6, kills: 234 },
};
/** H2 had the Open-field run end wiped; since H3 both last the 3 minutes. */
const RESULT: Record<'field' | 'gates', string> = { field: 'timeout', gates: 'timeout' };

describe('normal mode is unchanged by 3j', () => {
  for (const map of ['field', 'gates'] as const) {
    it(`${map}: the same enemy positions, tick by tick, as before 3j (gates: with the jam fix)`, () => {
      let h = 0;
      const r = simulateRun({
        players: 2,
        seed: 11,
        heroes: ['ember', 'bastion'],
        maxMinutes: 3,
        tuning: NO_MOVE,
        map,
        onTick: (w) => {
          for (let i = 0; i < w.enemies.count; i++) {
            const e = w.enemies.items[i]!;
            h = (h * 31 + Math.round(e.x * 1000) + Math.round(e.z * 1000)) % 1000000007;
          }
        },
      });
      expect({ hash: h, wave: r.wave, kills: r.kills }).toEqual(BEFORE_3J[map]);
      expect(r.result).toBe(RESULT[map]);
    });
  }
});
