/**
 * Stage 8: `setMode` with the new map goes through the same check as every map: the exact id only,
 * with every mode, the citadel on or off; near misses and inherited ids are refused.
 */
import { describe, expect, it } from 'vitest';
import { sanitizeMode } from '@crossfire/shared/rules/validation';

describe('setMode with The Spiral', () => {
  it('accepts it with every mode and the citadel on or off', () => {
    for (const mode of ['waves', 'endless', 'holdout', 'holdoutEndless'])
      for (const citadel of [true, false])
        expect(sanitizeMode({ mode, citadel, map: 'spiral' })).toEqual({ mode, citadel, map: 'spiral' });
  });

  it('refuses near misses and the wrong types', () => {
    for (const map of ['Spiral', 'spiral ', 'spirals', 'square', ['spiral'], 1, null])
      expect(sanitizeMode({ mode: 'waves', map }), JSON.stringify(map)).toBeNull();
  });
});
