import { describe, expect, it } from 'vitest';
import { ENEMY_BOLT_LOOKS } from '@crossfire/shared/types';
import { boltLookAt, kindAt } from '../../client/src/render/enemyView';

/**
 * Stage 3h: the synced enemy kind (now 9 kinds, stage 3i) and the new enemy-bolt look are indices from the
 * server. A bad patch must never crash the client: anything unknown falls back to a rusher or an orb.
 */
describe('synced enemy indices fall back safely', () => {
  it('kindAt: past the last kind, negative, NaN and fractions are a rusher', () => {
    for (const v of [10, 255, -1, Number.NaN, 4.5]) expect(kindAt(v), String(v)).toBe('rusher');
  });

  it('boltLookAt: 1 is an arrow; anything else is the orb', () => {
    expect(boltLookAt(ENEMY_BOLT_LOOKS.arrow)).toBe('arrow');
    for (const v of [0, 2, 255, -1, Number.NaN, 0.5]) expect(boltLookAt(v), String(v)).toBe('orb');
  });
});
