import type { HeroId } from '@crossfire/shared/heroes';
import type { PickupId } from '@crossfire/shared/types';
import { CastLatch, debugCrateKey, debugHeroKey, isDebugIntermissionKey, passivePickKey } from './cast';
import { AttackLatch, isGameKey, isPauseKey, KeyState } from './keys';

/**
 * Keyboard and mouse listeners. Everything is released when the window loses focus or the tab
 * is hidden, so an alt-tabbed player stands still instead of running off.
 */
export class Controls {
  readonly keys = new KeyState();
  /** Q and E casts. */
  readonly cast = new CastLatch();
  /** Called for 1–4 in debug mode (?debug=1). */
  onDebugHero: ((hero: HeroId) => void) | null = null;
  /** Called once per Esc press (stage 1b.3). */
  onPause: (() => void) | null = null;
  /** Debug mode: 5–8 drop a crate, 9 starts an intermission (stage 1d.2). */
  onDebugCrate: ((kind: PickupId) => void) | null = null;
  onDebugIntermission: (() => void) | null = null;
  /** 1–3 during an intermission: pick that card (stage 1d.2). */
  onPickKey: ((index: number) => void) | null = null;
  /** Set by the game while an intermission is on: 1–3 pick instead of switching hero. */
  intermission = false;
  /** Mouse position in normalised device coordinates (−1..1). */
  readonly ndc = { x: 0, y: 0 };
  /** The attack button: held, plus a press latched until the next input (stage 1d.2). */
  readonly attack = new AttackLatch();
  private readonly off: (() => void)[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly debug = false,
  ) {
    const on = <K extends keyof WindowEventMap>(
      target: Window | HTMLElement | Document,
      type: K | string,
      fn: (e: never) => void,
    ): void => {
      target.addEventListener(type, fn as EventListener);
      this.off.push(() => target.removeEventListener(type, fn as EventListener));
    };

    on(window, 'keydown', (e: KeyboardEvent) => {
      // Ctrl/Cmd shortcuts stay the browser's: Ctrl+R / Ctrl+Shift+R reload the page (1d.2).
      if (e.ctrlKey || e.metaKey) return;
      if (isGameKey(e.code)) e.preventDefault();
      this.keys.down(e.code);
      this.cast.keyDown(e.code, e.repeat);
      if (isPauseKey(e.code, e.repeat)) this.onPause?.();
      if (e.repeat) return;
      const pick = passivePickKey(e.code, this.intermission);
      if (pick !== null) {
        this.onPickKey?.(pick);
        return;
      }
      const hero = debugHeroKey(e.code, this.debug);
      if (hero) this.onDebugHero?.(hero);
      const crate = debugCrateKey(e.code, this.debug);
      if (crate) this.onDebugCrate?.(crate);
      if (isDebugIntermissionKey(e.code, this.debug)) this.onDebugIntermission?.();
    });
    on(window, 'keyup', (e: KeyboardEvent) => {
      this.keys.up(e.code);
      this.cast.keyUp(e.code);
    });
    on(window, 'blur', () => this.releaseAll());
    on(document, 'visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });
    on(canvas, 'pointermove', (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      this.ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    });
    on(canvas, 'pointerdown', (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.focus();
      this.attack.down();
    });
    on(window, 'pointerup', (e: PointerEvent) => {
      if (e.button === 0) this.attack.up();
    });
    on(canvas, 'contextmenu', (e: MouseEvent) => e.preventDefault());
  }

  get reviveHeld(): boolean {
    return this.keys.isDown('KeyF');
  }

  releaseAll(): void {
    this.keys.clear();
    this.cast.cancel();
    this.attack.release();
  }

  dispose(): void {
    for (const f of this.off) f();
    this.off.length = 0;
    this.canvas.blur();
  }
}
