import { describe, expect, it } from 'vitest';
import { ENEMY_KINDS } from '@crossfire/shared/types';
import { syncedKind } from '../../server/src/bots/brain';

/**
 * Found in stage 3h (NOTES.md 2026-11-29, "Stage 3h build notes"): the network bot client copied
 * the synced enemy kind (an index into ENEMY_KINDS) into a field typed as a kind name, so every
 * kind rule (step out of a slam, chase a mage, Zephyr's wall, stage 3h's strafe) never matched.
 */
describe('bots read the synced enemy kind as an index', () => {
  it('each index maps to its kind', () => {
    ENEMY_KINDS.forEach((k, i) => expect(syncedKind(i)).toBe(k));
  });

  it('anything unknown is a rusher', () => {
    for (const v of [10, -1, 2.5, Number.NaN, 'boss', undefined])
      expect(syncedKind(v), String(v)).toBe('rusher');
  });
});
