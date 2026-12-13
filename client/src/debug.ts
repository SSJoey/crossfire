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
    /** Stage 1d.2: the Crate slot, what is armed, gun shots, flak time. */
    crate: string;
    armed: string;
    ammo: number;
    flakT: number;
    /** Stage 1d.3: the ally auras I stand in (`AURA_BITS`). */
    auras: number;
    /** Stage 2c.3: Tidal guard's shield points left. */
    shield: number;
    /** Stage 2d.2: my level and total XP. */
    level: number;
    xp: number;
    uCd: number;
    ultT: number;
    /** Stage 3d: amphetamines time left and what my magnet pulls. */
    ampT: number;
    pullKind: number;
  } | null;
  /** Stage 2e.2: placed ultimates drawn, Meteors seen landing, ultimate toasts shown. */
  ults: { meteor: number; fortress: number; pillar: number };
  meteorsLanded: number;
  /** Stage M2: lob marks drawn now, and lobs seen landing. */
  lobs: number;
  lobsLanded: number;
  /** Stage H4v: the most of each ultimate-look part seen at once, and the placed ones' parts. */
  ultSeen: Record<string, number>;
  ultParts: string[];
  /** Meteor marks drawn so far (a mark lasts 1.5 s; tests on slow machines can miss it live). */
  meteorMarks: number;
  ultToasts: number;
  /** Stage H4b: risen pillars my prediction blocks on. */
  pillars: number;
  /** Stage 3j: citadel repair toasts shown. */
  repairToasts: number;
  /** Zones on the ground. */
  zones: number;
  /** Stage 2c.3: the zone id of each zone drawn, Wind walls drawn, my Tidal guard bubble is
   * drawn, and Spike line bursts seen since the page opened. */
  zoneIds: string[];
  walls: number;
  shieldBubble: boolean;
  spikeBursts: number;
  /** Stage V1a: the most bold bolts drawn at once, plus signs and Spike lines since the page opened. */
  boldBolts: number;
  healPluses: number;
  spikeLines: number;
  /** The Q preview is showing. */
  qPreview: boolean;
  /** The run is paused (stage 1b.3). */
  paused: boolean;
  /** Combos on the ground, and the last one that fused (stage 1c.2). */
  combos: number;
  lastCombo: { kind: string; shape: string } | null;
  /** Stage V1c: each live combo's look as `kind:part+part`, the most marks seen, Hurricane's throws. */
  comboParts: string[];
  comboMarks: { white: number; mud: number; weak: number; drag: number; heal: number };
  hurricaneThrows: number;
  /** The combo my Q would fuse right now, or ''. */
  cue: string;
  /** Where the hold point is on the canvas (CSS px from its top left). */
  holdScreen: { x: number; y: number };
  /** Stage 3d: where my hero is drawn on the canvas (CSS px), for aiming at my own feet. */
  meScreen: { x: number; y: number };
  /** Stage 6b1: the drawn ground's height under my hero and the camera's look point (m). */
  height: { me: number; look: number };
  /** Stage 6b2: two-level edges drawn this frame, and skeleton falls landed since the page loaded. */
  plateau: { terrainEdges: number; falls: number };
  /**
   * Stage 3f: the camera (Close or Overview), Overview's fit radius and distance (m), the HUD
   * band it keeps free (a fraction of the height; 0 in Close), my aim point.
   */
  camera: { mode: string; fitRadius: number; dist: number; reserve: number; aimX: number; aimZ: number };
  /** Stage 1d.2: crates and shells in the state, shells seen landing, gun bolts seen. */
  crates: number;
  shells: number;
  shellsLanded: number;
  gunBolts: number;
  /** Stage 3d: sentry turrets drawn now, rockets seen bursting. */
  turrets: number;
  rocketBursts: number;
  /** Stage 1d.3: the aura rings drawn now, by style. */
  auraRings: string[];
  /** Stage 1e.2: telegraph marks and enemies drawn now (by kind), enemy bolts, the boss bar's
   * HP fraction (null when hidden), and the run result. */
  telegraphs: number;
  enemyKinds: Record<string, number>;
  enemyBolts: number;
  boss: number | null;
  result: string;
  /** Stage 3a: Citadel mode as drawn: on, health share, the castle or the ruin, the arrow, the brazier. */
  citadel: { on: boolean; frac: number; model: '' | 'castle' | 'ruin'; arrow: boolean; pulses: number };
  /** Stage V1b: bodies with an indicator, their pillars, and the indicator's canvas redraws. */
  downed: { shown: number; pillars: number; redraws: number };
  /** Stage P1b: the alerts (bar flashes and horns by tier, the grey screen, markers, heartbeats, crate icons). */
  alerts: {
    barFlashes: number;
    horns: [number, number, number];
    greyed: boolean;
    markers: number;
    heartbeats: number;
    crateIcons: number;
    pings: number;
  };
  /** Stage 3c: the map drawn and its wall pieces (0 on Open field). */
  /** Stage 3j: `roads`, the enemy roads are drawn (Citadel mode). */
  arena: { map: string; wallPieces: number; roads?: boolean; spiralWalls?: number };
  /** Stage 3l: the minimap is shown (the setting), its static layer's builds, the rocks it draws. */
  minimap: { shown: boolean; builds: number; rocks: number };
  brazierLit: boolean;
  /** Stage 9: where the hold point stands, whether this run's moves, and whether the next site's marker shows. */
  hold: { x: number; z: number; moves: boolean; marker: boolean };
  /** Stage 1f.2: my colour index, name tags on screen, team panel rows, who I spectate (''),
   * flares drawn, the connection is down and retrying, and my settings. */
  myColor: number | null;
  tags: number;
  team: number;
  spectating: string;
  flares: number;
  dropped: boolean;
  settings: { tier: string; assist: boolean; autoFire: boolean; shake: boolean; damageNumbers: boolean };
  /** Stage 2h.2: damage numbers spawned (by kind), on screen now, the cap and the last text. */
  numbers: {
    spawned: number;
    dealt: number;
    taken: number;
    healed: number;
    live: number;
    cap: number;
    last: string;
  };
  /** Stage 1g.1: the arena (props placed, flame points), live particles, draw calls last frame,
   * and the aura motif of each hero drawn (-1 before the player's colour is known). */
  env: { props: number; flames: number };
  particles: number;
  /** Zone particles emitted so far (a steadier signal than the live count, which hits also fill). */
  zoneParticles: number;
  /** Stage H3v: each zone's drawn parts (`zone:part+part`), enemy marks, bolts and waves fired. */
  looks: {
    parts: string[];
    stars: number;
    /** The most stars drawn in one frame since the page opened (a stun can pass between polls). */
    starsSeen: number;
    chevrons: number;
    glows: number;
    bolts: number;
    waves: number;
  };
  drawCalls: number;
  motifs: number[];
  /** Stage 1g.2: the audio state ('none' before the first gesture), volume, mute, sounds started. */
  sound: {
    state: string;
    volume: number;
    muted: boolean;
    played: Record<string, number>;
    /** Stage 3e: sounds played from a file, and the bank's decoded and failed files. */
    fromFile: Record<string, number>;
    bank: { loaded: number; failed: number };
  };
  /** Stage 2f.2: the pick screen's preview: the hero shown, frames drawn, and its tier settings. */
  preview: { hero: string; frames: number; shadows: boolean; pixelRatio: number };
}

const view: DebugView = {
  phase: 'none',
  me: null,
  zones: 0,
  zoneIds: [],
  walls: 0,
  ults: { meteor: 0, fortress: 0, pillar: 0 },
  meteorsLanded: 0,
  lobs: 0,
  lobsLanded: 0,
  ultSeen: {},
  ultParts: [],
  meteorMarks: 0,
  ultToasts: 0,
  pillars: 0,
  repairToasts: 0,
  shieldBubble: false,
  spikeBursts: 0,
  boldBolts: 0,
  healPluses: 0,
  spikeLines: 0,
  qPreview: false,
  paused: false,
  combos: 0,
  lastCombo: null,
  comboParts: [],
  comboMarks: { white: 0, mud: 0, weak: 0, drag: 0, heal: 0 },
  hurricaneThrows: 0,
  cue: '',
  holdScreen: { x: 0, y: 0 },
  meScreen: { x: 0, y: 0 },
  height: { me: 0, look: 0 },
  plateau: { terrainEdges: 0, falls: 0 },
  camera: { mode: 'close', fitRadius: 0, dist: 0, reserve: 0, aimX: 0, aimZ: 0 },
  crates: 0,
  shells: 0,
  shellsLanded: 0,
  gunBolts: 0,
  turrets: 0,
  rocketBursts: 0,
  auraRings: [],
  telegraphs: 0,
  enemyKinds: {},
  enemyBolts: 0,
  boss: null,
  result: '',
  citadel: { on: false, frac: 1, model: '', arrow: false, pulses: 0 },
  downed: { shown: 0, pillars: 0, redraws: 0 },
  alerts: {
    barFlashes: 0,
    horns: [0, 0, 0],
    greyed: false,
    markers: 0,
    heartbeats: 0,
    crateIcons: 0,
    pings: 0,
  },
  arena: { map: 'field', wallPieces: 0 },
  minimap: { shown: true, builds: 0, rocks: 0 },
  brazierLit: true,
  hold: { x: 0, z: 0, moves: false, marker: false },
  env: { props: 0, flames: 0 },
  particles: 0,
  zoneParticles: 0,
  looks: { parts: [], stars: 0, starsSeen: 0, chevrons: 0, glows: 0, bolts: 0, waves: 0 },
  drawCalls: 0,
  motifs: [],
  sound: { state: 'none', volume: 0, muted: false, played: {}, fromFile: {}, bank: { loaded: 0, failed: 0 } },
  myColor: null,
  tags: 0,
  team: 0,
  spectating: '',
  flares: 0,
  dropped: false,
  settings: { tier: '', assist: true, autoFire: false, shake: true, damageNumbers: true },
  numbers: { spawned: 0, dealt: 0, taken: 0, healed: 0, live: 0, cap: 0, last: '' },
  preview: { hero: '', frames: 0, shadows: false, pixelRatio: 0 },
};
(window as unknown as { __crossfire: DebugView }).__crossfire = view;

export function debugView(): DebugView {
  return view;
}
