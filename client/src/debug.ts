/**
 * A small read-only view of the client state on window.__crossfire, used by the Playwright
 * tests. It holds no secrets and controls nothing.
 */
export interface DebugView {
  phase: string;
  me: { x: number; z: number; status: string; hero: string; eCd: number } | null;
  /** Zones on the ground. */
  zones: number;
  /** The Q preview is showing. */
  qPreview: boolean;
  /** The run is paused (stage 1b.3). */
  paused: boolean;
  /** Combos on the ground, and the last one that fused (stage 1c.2). */
  combos: number;
  lastCombo: { kind: string; shape: string } | null;
  /** The combo my Q would fuse right now, or ''. */
  cue: string;
  /** Where the hold point is on the canvas (CSS px from its top left). */
  holdScreen: { x: number; y: number };
}

const view: DebugView = {
  phase: 'none',
  me: null,
  zones: 0,
  qPreview: false,
  paused: false,
  combos: 0,
  lastCombo: null,
  cue: '',
  holdScreen: { x: 0, y: 0 },
};
(window as unknown as { __crossfire: DebugView }).__crossfire = view;

export function debugView(): DebugView {
  return view;
}
