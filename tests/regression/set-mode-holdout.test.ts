/**
 * Stage 7: `setMode` with Holdout goes through the same check as every mode: only the exact keys,
 * only a known mode, never an inherited or extra field.
 */
import { describe, expect, it } from 'vitest';
import { sanitizeMode } from '@crossfire/shared/rules/validation';

describe('setMode with the Holdout modes', () => {
  it('accepts the two Holdout modes alone and with a citadel and a map', () => {
    for (const mode of ['holdout', 'holdoutEndless']) {
      expect(sanitizeMode({ mode })?.mode).toBe(mode);
      expect(sanitizeMode({ mode, citadel: false, map: 'coil' })).toEqual({
        mode,
        citadel: false,
        map: 'coil',
      });
    }
  });

  it('still refuses near misses, extra keys and the wrong types', () => {
    for (const bad of [
      { mode: 'Holdout' },
      { mode: 'holdout ' },
      { mode: 'holdout2' },
      { mode: 'holdout', limit: 5 },
      { mode: 'holdout', citadel: 1 },
      { mode: 'holdout', map: 'pit' },
      { mode: ['holdout'] },
      Object.create({ mode: 'holdout' }),
      null,
      'holdout',
    ])
      expect(sanitizeMode(bad), JSON.stringify(bad)).toBeNull();
  });
});
