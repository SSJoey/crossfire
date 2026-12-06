import type { HeroId } from '@crossfire/shared/heroes';
import type { PickupId } from '@crossfire/shared/types';
import type { HeroStatus } from '@crossfire/shared/types';
import { isCycleKey, pointerAction } from '../hud/spectate';
import { CastLatch, debugCrateKey, debugHeroKey, debugLevelKey } from './cast';
import {
  AttackLatch,
  isCameraToggleKey,
  isGameKey,
  isHudToggleKey,
  isMuteKey,
  isPauseKey,
  KeyState,
} from './keys';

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
  /** Debug mode: 5–8 drop a crate (stage 1d.2). */
  onDebugCrate: ((kind: PickupId) => void) | null = null;
  /** Stage 2d.2: debug L, one level up for my hero. */
  onDebugLevel: (() => void) | null = null;
  /** Stage 1f.2: my hero's status, so a dead player's clicks cycle the camera and flare. */
  status: HeroStatus | null = null;
  /** A dead player's click or Tab: the next teammate to watch. */
  onCycle: (() => void) | null = null;
  /** M (stage 1g.2): toggle the sound. */
  onMute: (() => void) | null = null;
  /** V (stage 3f): switch the camera. */
  onCamera: (() => void) | null = null;
  /** Stage P1a: H hides or shows every HUD panel. */
  onHud: (() => void) | null = null;
  /** A right click in any state (stage 2a.2): a flare at the mouse (read `ndc`). */
  onFlare: (() => void) | null = null;
  /** Mouse position in normalised device coordinates (−1..1). */
  readonly ndc = { x: 0, y: 0 };
  /** The attack button: held, plus a press latched until the next input (stage 1d.2). */
  readonly attack = new AttackLatch();
  private readonly off: (() => void)[] = [];
  private on = true;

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
      // The settings panel is open (stage 1f.2): its keys (Esc closes it) are not the game's.
      if (!this.on) return;
      // Ctrl/Cmd shortcuts stay the browser's: Ctrl+R / Ctrl+Shift+R reload the page (1d.2).
      if (e.ctrlKey || e.metaKey) return;
      if (isGameKey(e.code)) e.preventDefault();
      this.keys.down(e.code);
      this.cast.keyDown(e.code, e.repeat);
      if (isPauseKey(e.code, e.repeat)) this.onPause?.();
      if (isMuteKey(e.code, e.repeat)) this.onMute?.();
      if (isCameraToggleKey(e.code, e.repeat)) this.onCamera?.();
      if (isHudToggleKey(e.code, e.repeat)) this.onHud?.();
      // Tab cycles the spectate camera only while dead; otherwise it moves the focus as usual.
      if (e.code === 'Tab' && this.status === 'dead') {
        e.preventDefault();
        if (isCycleKey(e.code, e.repeat)) this.onCycle?.();
      }
      if (e.repeat) return;
      const hero = debugHeroKey(e.code, this.debug, e.shiftKey);
      if (hero) this.onDebugHero?.(hero);
      const crate = debugCrateKey(e.code, this.debug, e.shiftKey);
      if (crate) this.onDebugCrate?.(crate);
      if (debugLevelKey(e.code, this.debug)) this.onDebugLevel?.();
    });
    on(window, 'keyup', (e: KeyboardEvent) => {
      this.keys.up(e.code);
      this.cast.keyUp(e.code);
    });
    on(window, 'blur', () => this.releaseAll());
    on(document, 'visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });
    const toNdc = (e: PointerEvent): void => {
      const r = canvas.getBoundingClientRect();
      this.ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    };
    on(canvas, 'pointermove', toNdc);
    on(canvas, 'pointerdown', (e: PointerEvent) => {
      const act = pointerAction(e.button, this.status);
      if (act === 'none') return;
      canvas.focus();
      if (act === 'attack') this.attack.down();
      else if (act === 'cycle') this.onCycle?.();
      else {
        // A flare lands where the click was, even without a move before it.
        toNdc(e);
        this.onFlare?.();
      }
    });
    on(window, 'pointerup', (e: PointerEvent) => {
      if (e.button === 0) this.attack.up();
    });
    on(canvas, 'contextmenu', (e: MouseEvent) => e.preventDefault());
  }

  /** Off while the settings panel is open; everything held is released. */
  set enabled(on: boolean) {
    this.on = on;
    if (!on) this.releaseAll();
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
