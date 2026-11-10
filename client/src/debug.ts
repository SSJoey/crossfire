/**
 * A small read-only view of the client state on window.__crossfire, used by the Playwright
 * tests. It holds no secrets and controls nothing.
 */
export interface DebugView {
  phase: string;
  me: {
    x: number;
    z: number;
    status: string;
    hero: string;
    eCd: number;
    /** Stage 1d.2: the Crate slot, what is armed, gun shots, flak time, passives taken. */
    crate: string;
    armed: string;
    ammo: number;
    flakT: number;
    passives: number;
  } | null;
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
  /** Stage 1d.2: crates and shells in the state, shells seen landing, gun bolts seen. */
  crates: number;
  shells: number;
  shellsLanded: number;
  gunBolts: number;
  /** The intermission overlay, or null when it is not showing. */
  intermission: { seconds: number; cards: number; picked: boolean } | null;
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
  crates: 0,
  shells: 0,
  shellsLanded: 0,
  gunBolts: 0,
  intermission: null,
};
(window as unknown as { __crossfire: DebugView }).__crossfire = view;

export function debugView(): DebugView {
  return view;
}
