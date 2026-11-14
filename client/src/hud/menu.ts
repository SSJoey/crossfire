/**
 * The Esc menu (stage 2a.2, JCCJ NOTES.md 2026-11-13): "Pause for everyone" (the team pause as
 * before, with its cooldown) and "Leave game" with a confirm step. It does not pause the game by
 * itself; my hero stands still while it is open, as with the settings panel.
 */

export const LEAVE_CONFIRM = 'Leave this run? You can join again at the next run.';
export const LEFT_STATUS = 'You left the run. Press Join to get in at the next run.';

export type MenuScreen = 'main' | 'confirm';

export interface MenuInput {
  view: MenuScreen;
  /** The run is paused (only the host resumes). */
  paused: boolean;
  /** My own pause cooldown left (s; 0 = none). */
  pauseCooldownSec: number;
}

export interface MenuView {
  main: boolean;
  confirm: boolean;
  pauseLabel: string;
  pauseDisabled: boolean;
}

export function menuView(m: MenuInput): MenuView {
  let pauseLabel = 'Pause for everyone';
  let pauseDisabled = false;
  if (m.paused) {
    pauseLabel = 'Paused: the host resumes';
    pauseDisabled = true;
  } else if (m.pauseCooldownSec > 0) {
    pauseLabel = `Pause available in ${Math.ceil(m.pauseCooldownSec - 1e-9)} s`;
    pauseDisabled = true;
  }
  return { main: m.view === 'main', confirm: m.view === 'confirm', pauseLabel, pauseDisabled };
}
