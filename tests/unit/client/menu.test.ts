/** Stage 2a.2: the Esc menu (JCCJ, NOTES.md 2026-11-13): pause for everyone, or leave the game. */
import { describe, expect, it } from 'vitest';
import { LEAVE_CONFIRM, LEFT_STATUS, menuView } from '../../../client/src/hud/menu';

describe('Esc menu view', () => {
  const base = { view: 'main' as const, paused: false, pauseCooldownSec: 0 };

  it('main view: pause for everyone, leave, back', () => {
    const v = menuView(base);
    expect(v.main).toBe(true);
    expect(v.confirm).toBe(false);
    expect(v.pauseLabel).toBe('Pause for everyone');
    expect(v.pauseDisabled).toBe(false);
  });

  it('while paused the pause button is off and says why', () => {
    const v = menuView({ ...base, paused: true });
    expect(v.pauseDisabled).toBe(true);
    expect(v.pauseLabel).toBe('Paused: the host resumes');
  });

  it('during my own pause cooldown it counts down (seconds rounded up)', () => {
    const v = menuView({ ...base, pauseCooldownSec: 4.2 });
    expect(v.pauseDisabled).toBe(true);
    expect(v.pauseLabel).toBe('Pause available in 5 s');
  });

  it('confirm view', () => {
    const v = menuView({ ...base, view: 'confirm' });
    expect(v.main).toBe(false);
    expect(v.confirm).toBe(true);
  });

  it('texts', () => {
    expect(LEAVE_CONFIRM).toBe('Leave this run? You can join again at the next run.');
    expect(LEFT_STATUS).toBe('You left the run. Press Join to get in at the next run.');
  });
});
