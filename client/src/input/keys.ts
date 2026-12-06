/** Keys the game reads, by KeyboardEvent.code (layout independent). */
const USED = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyR',
  // Stage 3b: the citadel overcharge.
  'KeyG',
  // Stage P1a: hide or show every HUD panel.
  'KeyH',
  // Stage 2e.2: the ultimate (and no page scroll).
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Escape',
]);

export function isGameKey(code: string): boolean {
  return USED.has(code);
}

/** Esc asks to pause the run (stage 1b.3): once per press, never on a held key's repeat. */
export function isPauseKey(code: string, repeat: boolean): boolean {
  return code === 'Escape' && !repeat;
}

/** M toggles the sound (stage 1g.2), once per press. */
export function isMuteKey(code: string, repeat: boolean): boolean {
  return code === 'KeyM' && !repeat;
}

/** V switches the camera between Close and Overview (stage 3f), once per press. */
export function isCameraToggleKey(code: string, repeat: boolean): boolean {
  return code === 'KeyV' && !repeat;
}

/** H hides or shows every HUD panel (stage P1a), once per press. */
export function isHudToggleKey(code: string, repeat: boolean): boolean {
  return code === 'KeyH' && !repeat;
}

/**
 * Held keys and the move vector they make. The camera never rotates and looks towards −Z,
 * so "up" on screen (W) is −Z and "right" (D) is +X.
 */
export class KeyState {
  private readonly held = new Set<string>();

  down(code: string): void {
    if (USED.has(code)) this.held.add(code);
  }

  up(code: string): void {
    this.held.delete(code);
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  /** Releases everything (window blur, tab hidden). */
  clear(): void {
    this.held.clear();
  }

  move(out: { x: number; z: number }): void {
    const h = this.held;
    let x = 0;
    let z = 0;
    if (h.has('KeyW') || h.has('ArrowUp')) z -= 1;
    if (h.has('KeyS') || h.has('ArrowDown')) z += 1;
    if (h.has('KeyA') || h.has('ArrowLeft')) x -= 1;
    if (h.has('KeyD') || h.has('ArrowRight')) x += 1;
    const len = Math.hypot(x, z);
    out.x = len > 0 ? x / len : 0;
    out.z = len > 0 ? z / len : 0;
  }
}

/** Input sequence numbers: start at 1 and increase with every input sent. */
export class InputSeq {
  private n = 0;

  next(): number {
    this.n = (this.n + 1) % 2 ** 31;
    return this.n;
  }
}

/**
 * The attack button (stage 1d.2). Inputs go out from the render loop, so on a slow frame a
 * short click could fall between two inputs; a press is latched and sent once even then.
 */
export class AttackLatch {
  held = false;
  /** Stage 1f.2: the auto-fire setting (a setting, not a button: a blur keeps it). */
  autoFire = false;
  private pressed = false;

  down(): void {
    this.held = true;
    this.pressed = true;
  }

  up(): void {
    this.held = false;
  }

  /** The attack flag for the next input. */
  take(): boolean {
    const a = this.autoFire || this.held || this.pressed;
    this.pressed = false;
    return a;
  }

  release(): void {
    this.held = false;
    this.pressed = false;
  }
}
