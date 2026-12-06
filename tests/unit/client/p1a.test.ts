/**
 * Stage P1a (NOTES.md 2026-12-07, "Stage P1 planning"): bigger damage numbers and their size
 * setting, the HUD switches and H, the lobby's role labels, the XP text.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { HERO_IDS } from '@crossfire/shared/heroes';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_KEY } from '../../../client/src/settings';
import type { Store } from '../../../client/src/render/tiers';
import { isNumberSize, numberPx } from '../../../client/src/hud/numbers';
import { HUD_CLASSES, hudClasses } from '../../../client/src/hud/panels';
import { roleLabel } from '../../../client/src/hud/roles';
import { reviveIndicator } from '../../../client/src/hud/reviveIndicator';
import { xpText } from '../../../client/src/hud/levels';
import { isHudToggleKey, isGameKey } from '../../../client/src/input/keys';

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

describe('damage number size (JCCJ 2026-12-06 point 3)', () => {
  it('Medium, the default, runs 18 to 30 px', () => {
    expect(DEFAULT_SETTINGS.numberSize).toBe('medium');
    expect(numberPx(1, 'medium')).toBe(18);
    expect(numberPx(5, 'medium')).toBe(18);
    expect(numberPx(1000, 'medium')).toBe(30);
    expect(numberPx(99999, 'medium')).toBe(30);
    const mid = numberPx(100, 'medium');
    expect(mid).toBeGreaterThan(18);
    expect(mid).toBeLessThan(30);
  });

  it('Small is smaller and Large larger, at every amount', () => {
    for (const a of [1, 12, 100, 1000]) {
      expect(numberPx(a, 'small')).toBeLessThan(numberPx(a, 'medium'));
      expect(numberPx(a, 'large')).toBeGreaterThan(numberPx(a, 'medium'));
    }
  });

  it('omitting the size reads as Medium; only the three names are sizes', () => {
    expect(numberPx(100)).toBe(numberPx(100, 'medium'));
    expect(isNumberSize('small') && isNumberSize('medium') && isNumberSize('large')).toBe(true);
    expect(isNumberSize('huge')).toBe(false);
    expect(isNumberSize(3)).toBe(false);
  });
});

describe('settings: HUD switches and the size (remembered per browser)', () => {
  it('every HUD panel is on by default', () => {
    for (const k of ['hudKit', 'hudXp', 'hudTeam', 'hudCitadel', 'hudCombo'] as const)
      expect(DEFAULT_SETTINGS[k]).toBe(true);
    expect(loadSettings('', memStore())).toEqual(DEFAULT_SETTINGS);
  });

  it('switches and the size come back after a save', () => {
    const s = memStore();
    const v = {
      ...DEFAULT_SETTINGS,
      hudKit: false,
      hudXp: false,
      hudTeam: false,
      hudCitadel: false,
      hudCombo: false,
      minimap: false,
      helpOpen: false,
      damageNumbers: false,
      numberSize: 'large' as const,
    };
    saveSettings(s, { ...v });
    expect(loadSettings('', s)).toEqual(v);
  });

  it('junk values fall back; blocked storage fails safely', () => {
    const s = memStore({ [SETTINGS_KEY]: JSON.stringify({ hudKit: 'no', hudTeam: 3, numberSize: 'huge' }) });
    const got = loadSettings('', s);
    expect(got.hudKit).toBe(true);
    expect(got.hudTeam).toBe(true);
    expect(got.numberSize).toBe('medium');
    expect(loadSettings('', throwing)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(throwing, { ...DEFAULT_SETTINGS })).not.toThrow();
  });
});

describe('which panels are hidden', () => {
  it('nothing is hidden by default', () => {
    expect(hudClasses(DEFAULT_SETTINGS, false)).toEqual([]);
  });

  it('a switch off hides that panel only', () => {
    expect(hudClasses({ ...DEFAULT_SETTINGS, hudTeam: false }, false)).toEqual(['hide-team']);
    expect(hudClasses({ ...DEFAULT_SETTINGS, hudKit: false, hudCombo: false }, false).sort()).toEqual([
      'hide-combo',
      'hide-kit',
    ]);
  });

  it('the existing switches (minimap, numbers) count as panels; the controls list keeps its own tab (only H hides it)', () => {
    const got = hudClasses(
      { ...DEFAULT_SETTINGS, minimap: false, damageNumbers: false, helpOpen: false },
      false,
    );
    expect(got.sort()).toEqual(['hide-minimap', 'hide-numbers']);
  });

  it('H hides all eight, whatever the switches say', () => {
    expect(HUD_CLASSES).toHaveLength(8);
    expect(hudClasses(DEFAULT_SETTINGS, true).sort()).toEqual([...HUD_CLASSES].sort());
  });
});

describe('the H key', () => {
  it('is H, once per press, and a game key (no page action)', () => {
    expect(isHudToggleKey('KeyH', false)).toBe(true);
    expect(isHudToggleKey('KeyH', true)).toBe(false);
    expect(isHudToggleKey('KeyG', false)).toBe(false);
    expect(isGameKey('KeyH')).toBe(true);
  });
});

describe('role and element beside each name', () => {
  it('reads "Ranged · Fire" in the element colour', () => {
    const r = roleLabel('ember');
    expect(r.text).toBe('Ranged · Fire');
    expect(r.color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('gives all eight heroes a label; an unknown hero gets none', () => {
    for (const id of HERO_IDS)
      expect(roleLabel(id).text).toMatch(/^(Ranged|Melee) · (Fire|Water|Earth|Air)$/);
    expect(roleLabel('')).toEqual({ text: '', color: '' });
    expect(roleLabel('nobody')).toEqual({ text: '', color: '' });
  });
});

describe('XP to the next level on the XP bar', () => {
  const [, l2, l3] = TUNING.levels.xpToLevel as [number, number, number];
  it('shows XP over the next threshold', () => {
    expect(xpText(1, 0)).toBe(`0 / ${l2} XP`);
    expect(xpText(1, 40.9)).toBe(`40 / ${l2} XP`);
    expect(xpText(2, l2 + 30)).toBe(`${l2 + 30} / ${l3} XP`);
  });

  it('says Max at the top level', () => {
    expect(xpText(3, l3 + 500)).toBe('Max');
  });
});

describe('the revive and bleed-out indicator numbers (points 2 and 12)', () => {
  const B = TUNING.revive.bleedOutSec;
  it('standing: nothing to draw', () => {
    expect(reviveIndicator('standing', 0, 0).hidden).toBe(true);
  });

  it('downed: the red ring drains with the bleed-out, the green one fills with the revive', () => {
    expect(reviveIndicator('downed', B, 0)).toEqual({ drain: 1, fill: 0, seconds: B, hidden: false });
    const r = reviveIndicator('downed', B / 2, 0.4);
    expect(r.drain).toBeCloseTo(0.5);
    expect(r.fill).toBeCloseTo(0.4);
    expect(r.seconds).toBe(Math.ceil(B / 2));
    expect(reviveIndicator('downed', 4.2, 0).seconds).toBe(5);
  });

  it('clamps junk, and a full death has no drain (only the 5 s fill)', () => {
    expect(reviveIndicator('downed', -3, 2)).toMatchObject({ drain: 0, fill: 1, seconds: 0 });
    expect(reviveIndicator('downed', 999, 0).drain).toBe(1);
    expect(reviveIndicator('dead', 0, 0.6)).toEqual({ drain: 0, fill: 0.6, seconds: 0, hidden: false });
  });
});
