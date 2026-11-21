import { HERO_IDS, type HeroId } from '@crossfire/shared/heroes';
import { PICKUP_IDS, type CastId, type PickupId } from '@crossfire/shared/types';

/**
 * Q, E, Space (the ultimate), G (the citadel overcharge, stage 3b) and R as one-shot casts (NOTES.md 2026-11-09, 1b.2 default 4). Q is held to preview and
 * cast on release; E casts on press. Presses between two inputs are latched, so a quick tap
 * is never lost; Q goes out before E when both land in the same tick.
 */
export class CastLatch {
  private held = false;
  private eDown = false;
  private rDown = false;
  private uDown = false;
  private gDown = false;
  private q = false;
  private e = false;
  private r = false;
  private u = false;
  private g = false;

  /** Q is held (zone preview). */
  get qHeld(): boolean {
    return this.held;
  }

  keyDown(code: string, repeat: boolean): void {
    if (code === 'KeyQ') this.held = true;
    else if (code === 'KeyE' && !repeat && !this.eDown) {
      this.eDown = true;
      this.e = true;
    } else if (code === 'KeyR' && !repeat && !this.rDown) {
      this.rDown = true;
      this.r = true;
    } else if (code === 'Space' && !repeat && !this.uDown) {
      this.uDown = true;
      this.u = true;
    } else if (code === 'KeyG' && !repeat && !this.gDown) {
      this.gDown = true;
      this.g = true;
    }
  }

  keyUp(code: string): void {
    if (code === 'KeyQ' && this.held) {
      this.held = false;
      this.q = true;
    } else if (code === 'KeyE') this.eDown = false;
    else if (code === 'KeyR') this.rDown = false;
    else if (code === 'Space') this.uDown = false;
    else if (code === 'KeyG') this.gDown = false;
  }

  /** Window blur or hidden tab: a held Q is cancelled, latched casts are dropped. */
  cancel(): void {
    this.held = false;
    this.eDown = false;
    this.rDown = false;
    this.uDown = false;
    this.gDown = false;
    this.q = false;
    this.e = false;
    this.r = false;
    this.u = false;
    this.g = false;
  }

  /**
   * The cast for the next input. Not standing drops everything; an E the predictor says is
   * not ready is dropped (the server would refuse it, and the prediction would snap back).
   * The ultimate (Space, stage 2e.2) goes out after Q and E and before R, only when `uReady`
   * (`canCastUlt`) says so; a press that isn't ready is dropped, like an E.
   * The overcharge (G, stage 3b) goes out after the ultimate, only when `gReady` (the cue's
   * `canOvercharge`) says so; a press that isn't ready is dropped.
   * R (stage 1d.2) goes out last, only when `rReady` says the slot can be used.
   */
  take(standing: boolean, eReady: boolean, rReady = false, uReady = false, gReady = false): CastId {
    if (!standing) {
      this.q = false;
      this.e = false;
      this.r = false;
      this.u = false;
      this.g = false;
      return 'none';
    }
    if (this.q) {
      this.q = false;
      return 'q';
    }
    if (this.e) {
      this.e = false;
      if (eReady) return 'e';
    }
    if (this.u) {
      this.u = false;
      if (uReady) return 'u';
    }
    if (this.g) {
      this.g = false;
      if (gReady) return 'g';
    }
    if (this.r) {
      this.r = false;
      return rReady ? 'r' : 'none';
    }
    return 'none';
  }
}

/** The debug hero switch (1 to 4, Shift+1 to 4) needs `?debug=1` on the page (and CROSSFIRE_DEBUG on the server). */
export function debugEnabled(search: string): boolean {
  return new URLSearchParams(search).get('debug') === '1';
}

const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];

/**
 * The hero a debug key switches to, or null: 1–4 Ember, Bastion, Tide, Gale; Shift+1–4 Brand,
 * Quarry, Surge, Zephyr (stage 2c.3, NOTES.md 2026-11-15 answer 7).
 */
export function debugHeroKey(code: string, debug: boolean, shift = false): HeroId | null {
  if (!debug) return null;
  const i = DIGITS.indexOf(code);
  return i >= 0 ? HERO_IDS[i + (shift ? 4 : 0)]! : null;
}

/** Debug only (?debug=1): L raises my hero one level, to 3 at most (stage 2d.2). */
export function debugLevelKey(code: string, debug: boolean): boolean {
  return debug && code === 'KeyL';
}

const CRATE_DIGITS = ['Digit5', 'Digit6', 'Digit7', 'Digit8'];

/**
 * Debug only (?debug=1): 5–8 drop a gun, mortar, steroids or flak crate at my feet (1d.2);
 * Shift+5–8 a magnet, sentry turret, rocket launcher or amphetamines (stage 3d).
 */
export function debugCrateKey(code: string, debug: boolean, shift = false): PickupId | null {
  if (!debug) return null;
  const i = CRATE_DIGITS.indexOf(code);
  return i >= 0 ? PICKUP_IDS[i + (shift ? 4 : 0)]! : null;
}
