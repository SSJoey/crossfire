import { describe, expect, it } from 'vitest';
import { simulateRun } from '../../tools/sim/runner';
import { judge, TARGETS_ACTIVE, teamFor } from '../../tools/sim/summary';

// Slice 1e.3: the run length tuned from bot runs (NOTES.md 2026-11-11). The default batch of
// `npm run sim` (seeds 1-5, mixed heroes) must stay inside each target band, so a later tuning
// change can't break the run length unnoticed. One seed alone is too noisy for a band.
// Paused while TARGETS_ACTIVE is false (JCCJ 2026-11-19: waves × 1.3, targets out of date).
describe.skipIf(!TARGETS_ACTIVE)('run length with bot teams (seeds 1-5, mixed heroes)', () => {
  it.each([1, 4, 8])(
    '%i bot(s) meet the target',
    (players) => {
      const runs = Array.from({ length: 5 }, (_, i) =>
        simulateRun({ players, seed: 1 + i, heroes: teamFor(players, i, 'mix') }),
      );
      const v = judge(players, runs);
      expect(v.pass, v.line).toBe(true);
    },
    60_000,
  );
});
