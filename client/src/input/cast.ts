import { HERO_IDS, type HeroId } from '@crossfire/shared/heroes';
import { PICKUP_IDS, type CastId, type PickupId } from '@crossfire/shared/types';

/**
 * Q and E as one-shot casts (NOTES.md 2026-11-09, 1b.2 default 4). Q is held to preview and
 * cast on release; E casts on press. Presses between two inputs are latched, so a quick tap
 * is never lost; Q goes out before E when both land in the same tick.
 */
export class CastLatch {
  private held = false;
  private eDown = false;
  private rDown = false;
  private q = false;
  private e = false;
  private r = false;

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
    }
  }

  keyUp(code: string): void {
    if (code === 'KeyQ' && this.held) {
      this.held = false;
      this.q = true;
    } else if (code === 'KeyE') this.eDown = false;
    else if (code === 'KeyR') this.rDown = false;
  }

  /** Window blur or hidden tab: a held Q is cancelled, latched casts are dropped. */
  cancel(): void {
    this.held = false;
    this.eDown = false;
    this.rDown = false;
    this.q = false;
    this.e = false;
    this.r = false;
  }

  /**
   * The cast for the next input. Not standing drops everything; an E the predictor says is
   * not ready is dropped (the server would refuse it, and the prediction would snap back).
   * R (stage 1d.2) goes out after Q and E, only when `rReady` says the slot can be used.
   */
  take(standing: boolean, eReady: boolean, rReady = false): CastId {
    if (!standing) {
      this.q = false;
      this.e = false;
      this.r = false;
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
    if (this.r) {
      this.r = false;
      return rReady ? 'r' : 'none';
    }
    return 'none';
  }
}

/** The debug hero switch (1 to 4) needs `?debug=1` on the page (and CROSSFIRE_DEBUG on the server). */
export function debugEnabled(search: string): boolean {
  return new URLSearchParams(search).get('debug') === '1';
}

const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];

/** The hero a debug key switches to, or null. */
export function debugHeroKey(code: string, debug: boolean): HeroId | null {
  if (!debug) return null;
  const i = DIGITS.indexOf(code);
  return i >= 0 ? HERO_IDS[i]! : null;
}

const CRATE_DIGITS = ['Digit5', 'Digit6', 'Digit7', 'Digit8'];

/** Debug only (?debug=1): 5–8 drop a gun, mortar, steroids or flak crate at my feet (1d.2). */
export function debugCrateKey(code: string, debug: boolean): PickupId | null {
  if (!debug) return null;
  const i = CRATE_DIGITS.indexOf(code);
  return i >= 0 ? PICKUP_IDS[i]! : null;
}

/** Debug only (?debug=1): 9 ends the wave and starts an intermission (1d.2). */
export function isDebugIntermissionKey(code: string, debug: boolean): boolean {
  return debug && code === 'Digit9';
}

const PICK_KEYS: Readonly<Record<string, number>> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
};

/** During an intermission, 1–3 pick the first, second or third card (1d.2 answer 2). */
export function passivePickKey(code: string, intermission: boolean): number | null {
  if (!intermission || !Object.prototype.hasOwnProperty.call(PICK_KEYS, code)) return null;
  return PICK_KEYS[code]!;
}
