import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_KEY } from '../../../client/src/settings';
import { TIER_KEY, type Store } from '../../../client/src/render/tiers';

function memStore(init: Record<string, string> = {}): Store & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

const throwing: Store = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('player settings (1f.2)', () => {
  it('defaults: Medium, aim assist on, auto-fire off, camera shake on', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      tier: 'medium',
      assist: true,
      autoFire: false,
      shake: true,
      volume: 0.7,
      muted: false,
      helpOpen: true,
      damageNumbers: true,
      camera: 'close',
      // Stage 3l: the minimap, on by default.
      minimap: true,
      // Stage P1a: the HUD switches and the number size.
      hudKit: true,
      hudXp: true,
      hudTeam: true,
      hudCitadel: true,
      hudCombo: true,
      numberSize: 'medium',
    });
    expect(loadSettings('', memStore())).toEqual(DEFAULT_SETTINGS);
  });

  it('saved settings come back', () => {
    const s = memStore();
    const v = {
      tier: 'low',
      assist: false,
      autoFire: true,
      shake: false,
      volume: 0.25,
      muted: true,
      helpOpen: false,
      damageNumbers: false,
      camera: 'overview',
      minimap: false,
      hudKit: false,
      hudXp: true,
      hudTeam: false,
      hudCitadel: true,
      hudCombo: false,
      numberSize: 'small',
    } as const;
    saveSettings(s, { ...v });
    expect(loadSettings('', s)).toEqual(v);
  });

  it('the tier keeps its old key, so a tier saved before 1f.2 still applies', () => {
    expect(loadSettings('', memStore({ [TIER_KEY]: 'high' })).tier).toBe('high');
    const s = memStore();
    saveSettings(s, { ...DEFAULT_SETTINGS, tier: 'low' });
    expect(s.data[TIER_KEY]).toBe('low');
  });

  it('?gfx= still beats the saved tier', () => {
    const s = memStore({ [TIER_KEY]: 'high' });
    expect(loadSettings('?gfx=low', s).tier).toBe('low');
  });

  it('bad saved values fall back to the default one by one', () => {
    const s = memStore({ [SETTINGS_KEY]: JSON.stringify({ assist: 'no', autoFire: true, shake: 3 }) });
    expect(loadSettings('', s)).toEqual({ ...DEFAULT_SETTINGS, autoFire: true });
    expect(loadSettings('', memStore({ [SETTINGS_KEY]: 'not json' }))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings('', memStore({ [SETTINGS_KEY]: 'null' }))).toEqual(DEFAULT_SETTINGS);
  });

  it('storage errors are ignored', () => {
    expect(loadSettings('', throwing)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings('', undefined)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(throwing, DEFAULT_SETTINGS)).not.toThrow();
  });

  it('returns a fresh object (callers may change it)', () => {
    const a = loadSettings('', memStore());
    a.assist = false;
    expect(DEFAULT_SETTINGS.assist).toBe(true);
  });

  it('sound (1g.2): volume 0–1 (out of range clamped, junk ignored), mute a boolean', () => {
    const at = (o: object) => loadSettings('', memStore({ [SETTINGS_KEY]: JSON.stringify(o) }));
    expect(at({ volume: 0.3 }).volume).toBeCloseTo(0.3, 9);
    expect(at({ volume: 2 }).volume).toBe(1);
    expect(at({ volume: -1 }).volume).toBe(0);
    expect(at({ volume: 'x' }).volume).toBe(DEFAULT_SETTINGS.volume);
    expect(at({ volume: null }).volume).toBe(DEFAULT_SETTINGS.volume);
    expect(at({ muted: true }).muted).toBe(true);
    expect(at({ muted: 1 }).muted).toBe(false);
  });
});

describe('the controls list toggle (2a.2)', () => {
  it('open by default; a saved "closed" comes back', () => {
    expect(loadSettings('', memStore()).helpOpen).toBe(true);
    const s = memStore();
    saveSettings(s, { ...DEFAULT_SETTINGS, helpOpen: false });
    expect(loadSettings('', s).helpOpen).toBe(false);
  });

  it('junk falls back to open', () => {
    const s = memStore({ [SETTINGS_KEY]: JSON.stringify({ helpOpen: 'no' }) });
    expect(loadSettings('', s).helpOpen).toBe(true);
  });

  it('blocked storage: open, and saving does not throw', () => {
    expect(loadSettings('', throwing).helpOpen).toBe(true);
    expect(() => saveSettings(throwing, { ...DEFAULT_SETTINGS, helpOpen: false })).not.toThrow();
  });
});

describe('the damage numbers switch (2h.2)', () => {
  it('on by default; a saved "off" comes back', () => {
    expect(loadSettings('', memStore()).damageNumbers).toBe(true);
    const s = memStore();
    saveSettings(s, { ...DEFAULT_SETTINGS, damageNumbers: false });
    expect(JSON.parse(s.data[SETTINGS_KEY]!).damageNumbers).toBe(false);
    expect(loadSettings('', s).damageNumbers).toBe(false);
  });

  it('junk or blocked storage: on', () => {
    const s = memStore({ [SETTINGS_KEY]: JSON.stringify({ damageNumbers: 0 }) });
    expect(loadSettings('', s).damageNumbers).toBe(true);
    expect(loadSettings('', throwing).damageNumbers).toBe(true);
  });
});
