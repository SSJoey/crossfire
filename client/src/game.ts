import * as THREE from 'three';
import {
  COMBOS,
  ELEMENT_COLOR,
  elementAt,
  HEROES,
  heroKit,
  isHeroId,
  ZONE_IDS,
  type ComboId,
  type Element,
  type HeroId,
  type ZoneId,
} from '@crossfire/shared/heroes';
import { assistRange, clampCast } from '@crossfire/shared/rules/abilities';
import { assistTarget, type AimTarget } from '@crossfire/shared/rules/aim';
import { pauseCooldownLeft } from '@crossfire/shared/rules/pause';
import { TUNING } from '@crossfire/shared/tuning';
import {
  BOLT_LOOKS,
  ENEMY_KINDS,
  MSG,
  SERVER_MSG,
  type EnemyKind,
  type HeroStatus,
  type InputMessage,
  type MapId,
  type NumbersMessage,
  ENEMY_FX,
} from '@crossfire/shared/types';
import { debugView } from './debug';
import {
  comboCue,
  isComboId,
  isComboShape,
  isCueZone,
  popupText,
  type CueMe,
  type CueZone,
} from './hud/combo';
import { bossBarView, type BossBarEnemy } from './hud/boss';
import { BossBar } from './hud/bossBar';
import {
  citadelBarView,
  citadelRepairToast,
  edgeArrow,
  markerActive,
  overchargeCue,
  powerChips,
} from './hud/citadel';
import { CitadelBar } from './hud/citadelBar';
import { applyHudClasses, hudClasses } from './hud/panels';
import { canSendR, pickupBanner } from './hud/crate';
import { bossWaveBanner, holdoutClock, waveKey } from './hud/mode';
import { FpsOverlay, fpsEnabled } from './hud/fps';
import { playerColor } from './hud/colors';
import {
  canSendFlare,
  flareCooldownLeft,
  flareRefusedByCooldown,
  nextSpectate,
  spectateLine,
  spectating,
  type SpectateCandidate,
} from './hud/spectate';
import { TeamPanel } from './hud/teamPanel';
import { levelToast, levelUpTo } from './hud/levels';
import { el, setText, show } from './dom';
import { EscMenu } from './hud/escMenu';
import { Hud, type HudView } from './hud/hud';
import { clampToMap, rayToHeight } from './input/aim';
import { debugEnabled } from './input/cast';
import { Controls } from './input/controls';
import { InputSeq } from './input/keys';
import type { GameRoom } from './net/connection';
import { SnapshotBuffer, type Sample } from './net/interpolation';
import { PerfReporter } from './net/perfReport';
import { Predictor } from './net/prediction';
import type { EnemyStateName, HeroView, RoomState } from './net/state';
import type { Models } from './render/assets';
import { farthestDrawn, fitRadiusFor, type CameraMode } from './render/camera';
import { inComboDisc } from '@crossfire/shared/rules/combos';
import { ComboLook } from './render/comboLooks/comboLook';
import { emitComboLook } from './render/comboLooks/emit';
import { comboMark, hurricaneThrew, MARK, type ComboSpot } from './render/comboLooks/rules';
import { emitFuse, particleBurst } from './render/combos';
import { emitBrazier } from './render/env';
import { HoldMarker } from './render/holdMarker';
import { CitadelView } from './render/citadel';
import { WallsView } from './render/mapWalls';
import { RowsView } from './render/rows';
import { EnemyDots } from './render/overview';
import { Minimap, type MinimapCtx, type MinimapFrame } from './hud/minimap';
import { beatDue, citadelHorn, CrateTracker, type HornTier } from './hud/alerts';
import { DownedMarkers } from './hud/downedMarkers';
import { RoadView } from './render/road';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import type { Solid } from '@crossfire/shared/rules/obstacles';
import { upList } from '@crossfire/shared/rules/plateau';
import { PlateauView } from './render/plateau';
import { SpiralWallsView } from './render/spiralWalls';
import { groundY, setGroundMap } from './render/ground';
import { terrainEdgesShown } from './render/terrainEdge';
import { mapLayout, type MapLayout } from '@crossfire/shared/rules/maps';
import { asMap } from './hud/mode';
import type { Sfx } from './sound/audio';
import { attackSound, endSound } from './sound/recipes';
import { HitFx, hpDropped } from './render/hitFx';
import { EffectCues } from './render/h3Fx';
import { emitSpikeLine, emitZone } from './render/zoneFx';
import { emitBoltTrail } from './render/boltTrails';
import { HealPluses, healSeen, inHealArea } from './render/healPluses';
import { SpikeLines } from './render/spikeLine';
import { DownedLooks, downedLook, reviveState, type ReviveBody } from './render/downed';
import { Q } from './render/palette';
import { LookLights } from './render/qLooks/lights';
import { Bolts, Marks, Waves } from './render/qLooks/marks';
import { lookTextures } from './render/qLooks/textures';
import type { LookTextures } from './render/qLooks/types';
import { isFreshCast, lookOpacity, particleCount } from './render/qLooks/timeline';
import { castBeat, ZoneLook } from './render/qLooks/zoneLook';
import { WallMesh } from './render/walls';
import { UltMesh } from './render/ults';
import { LobMesh, lobShake, nearestCaster } from './render/lobs';
import { FX } from '@crossfire/shared/rules/fx';
import { arrivalSec } from './render/ultLooks/timeline';
import { UltLooks } from './render/ultLooks/ultLooks';
import { inFlurry, ultSound, ultToast } from './hud/ultimates';
import { canCastUlt } from '@crossfire/shared/rules/ultimates';
import { Flares } from './render/flares';
import { NameTags } from './render/tags';
import { DamageNumbers } from './render/numbers';
import { numberCap, unpackNumbers, type NumberSink } from './hud/numbers';
import { BoltSprite, Pulses, Reticle, ZoneCue, ZonePreview } from './render/effects';
import { boltLookAt, kindAt } from './render/enemyView';
import { Stage } from './render/scene';
import { Particles } from './render/particles';
import { emitSteroids } from './render/pickups';
import { PowerUps } from './render/powerups';
import { Turrets } from './render/turrets';
import { ringGlowTexture, zoneTexture } from './render/textures';
import type { Tier } from './render/tiers';
import type { Settings } from './settings';
import { EnemyUnit, HeroUnit, isHeroAct } from './render/units';
import { KindViews, ViewRegistry } from './render/views';

const TICK = 1 / TUNING.tickHz;
const BOSS_INDEX = ENEMY_KINDS.indexOf('boss');
const MAX_BOLTS = 256;

interface HeroEntry {
  unit: HeroUnit;
  buf: SnapshotBuffer;
  status: HeroStatus;
  reviveProgress: number;
  lastActSeq: number;
  /** Last synced position (where a Flame step started). */
  lastX: number;
  lastZ: number;
  dashing: boolean;
  /** Last synced HP (steroids show when an R raises it). */
  hp: number;
  /** Stage V1a: last synced max HP (a level-up's rise is not a heal). */
  maxHp: number;
  /** Stage 1f.2: the name tag's text and colour, and where the hero was drawn this frame. */
  name: string;
  color: number;
  /** Dead, or the player's connection is down: the tag is greyed. */
  dim: boolean;
  drawX: number;
  drawZ: number;
  drawn: boolean;
  /** Stage 2d.2: last synced level (the pips; a rise is a level-up moment). */
  level: number;
  /** Stage 2e.2: Inferno or Flurry time left (synced). */
  ultT: number;
  flurryX: number;
  flurryZ: number;
  /** Stage P1b: the bleed-out left (s, synced) and when my client last played its heartbeat. */
  bleedOut: number;
  beatAt: number;
}

interface EnemyEntry {
  unit: EnemyUnit;
  buf: SnapshotBuffer;
  hp: number;
  maxHp: number;
  /** Synced kind index (for the boss bar). */
  kind: number;
  state: EnemyStateName;
  scale: number;
  fx: number;
  /** Stage H4v: s since the ice began (-1: none), and how long the frost takes to reach it. */
  iceT: number;
  iceDelay: number;
  /** Position drawn this frame (for aim assist). */
  x: number;
  z: number;
}

interface BoltEntry {
  sprite: BoltSprite;
  buf: SnapshotBuffer;
  dirX: number;
  dirZ: number;
  /** Stage 3d: the look (`BOLT_LOOKS`) and the last synced place (a rocket bursts there). */
  look: number;
  lx: number;
  lz: number;
}

interface ZoneEntry {
  cue: ZoneCue;
  /** Stage H3v: the zone's picture. */
  look: ZoneLook;
  x: number;
  z: number;
  el: Element;
  /** Stage 2c.3: the zone id, for its particles. */
  zone: ZoneId;
  /** Seconds left at the last patch, and when that patch arrived (ms). */
  remaining: number;
  at: number;
  owner: string;
  fused: boolean;
}

/** Zephyr's Wind wall (stage 2c.3). */
/** Stage 2e.2: a placed ultimate (Meteor mark or Fortress dome). */
interface UltEntry {
  mesh: UltMesh;
  kind: string;
  x: number;
  z: number;
  remaining: number;
  /** When `remaining` arrived (ms). */
  at: number;
}

interface LobEntry {
  mesh: LobMesh;
  x: number;
  z: number;
  remaining: number;
  /** When `remaining` arrived (ms). */
  at: number;
}

interface WallEntry {
  wall: WallMesh;
  remaining: number;
  /** When `remaining` arrived (ms). */
  at: number;
}

/** A synced zone id, or the element's own zone for anything unknown (an old or bad patch). */
function zoneIdOf(raw: string, el: Element): ZoneId {
  return (ZONE_IDS as readonly string[]).includes(raw) ? (raw as ZoneId) : el;
}

interface ComboEntry {
  look: ComboLook;
  /** The centre moves (Firestorm drifts): interpolated like an enemy. */
  buf: SnapshotBuffer;
  dirX: number;
  dirZ: number;
  /** Seconds left at the last patch, and when that patch arrived (ms). */
  remaining: number;
  at: number;
}

/**
 * The game view for one player: renders the synced state, predicts the player's own hero and
 * sends its input once per server tick. Lives for the whole connection; runs are reset in place.
 */
export class Game {
  readonly root: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  private readonly stage: Stage;
  private readonly debug = debugEnabled(location.search);
  private readonly hud = new Hud(this.debug);
  private readonly controls: Controls;
  private readonly predictor = new Predictor();
  private readonly seq = new InputSeq();
  private readonly reticle = new Reticle();
  private readonly preview: ZonePreview;
  private readonly pulses = new Pulses();
  private readonly heroes = new Map<string, HeroEntry>();
  private readonly enemies: KindViews<EnemyKind, EnemyEntry>;
  private readonly bolts: ViewRegistry<BoltEntry>;
  /** Ranged skeletons' bolts (stage 1e.2). */
  private readonly enemyBolts: ViewRegistry<BoltEntry>;
  private readonly bossBar = new BossBar();
  /** Stage 3a: the citadel's bar and arrow, its look, and what the last state said. */
  private readonly citadelBar = new CitadelBar();
  private readonly citadelView: CitadelView;
  private citadelOnNow = false;
  /** Stage 9: where the hold point stands, the announced next site, and the marker on it. */
  private readonly hold = { x: 0, z: 0 };
  private readonly holdMarker = new HoldMarker();
  private nextHoldOn = false;
  private readonly nextHold = { x: 0, z: 0 };
  /** Stage 3c: the drawn wall and the map this view plays on (prediction and aim assist use it). */
  private readonly wallsView: WallsView;
  /** Stage 3h: the archer's arrow model, cloned into each arrow sprite. */
  private readonly arrowModel: THREE.Object3D;
  /** Stage 3d: sentry turrets and magnet lines. */
  private readonly turretsView: Turrets;
  // ---- stage H4v: the ultimate looks ----
  private readonly ultLooks: UltLooks;
  private readonly screenFlash = el('div', { id: 'screen-flash', attrs: { 'aria-hidden': 'true' } });
  private flashShown = 0;
  /** The last Freeze cast: its spot and when (`clock`), so the ice forms as the frost arrives. */
  private readonly freezeCast = { x: 0, z: 0, at: -Infinity };
  /** Stage H4b: my own Flurry (its return point). */
  private myFlurry = false;
  private readonly flurryAt = { x: 0, z: 0 };
  /** Stage H4b: the run's solids with any risen Rampart, and which pillars they hold. */
  private solids: readonly Solid[] = TUNING.arena.obstacles;
  private pillarKey = '';
  /** Stage 3d: the last turret tick sound (ms), so 8 turrets don't chatter. */
  private turretSoundAt = 0;
  private readonly heroAt = (id: string, out: THREE.Vector3): boolean => {
    const e = this.heroes.get(id);
    if (!e || !e.drawn) return false;
    out.set(e.drawX, 0, e.drawZ);
    return true;
  };
  private layout: MapLayout = mapLayout('field');
  private citadelFrac = 1;
  private citadelLastHits = -1;
  private citadelHitAt = -1;
  /** Stage P1b: the last horn's time and tier, the downed markers and the crates' minimap places. */
  private hornAt = -1;
  private hornTier: HornTier = 0;
  private readonly downedMarkers = new DownedMarkers();
  /** Stage V1b: the indicator, circle and pillar over each body, and the reused list it reads. */
  private readonly downedLooks = new DownedLooks(() => {
    const px = TUNING.client.downed.px;
    const canvas = Object.assign(document.createElement('canvas'), { width: px, height: px });
    return { canvas, ctx: canvas.getContext('2d')! };
  });
  private readonly reviveBodies: (ReviveBody & { e: HeroEntry | null })[] = [];
  private readonly crateTracker = new CrateTracker();
  private cratesPrimed = false;
  /** Stage 3b: the synced overcharge cooldowns (by element), the counters seen last, the ring of fire, the G cue. */
  private readonly ocCdNow = [0, 0, 0, 0];
  private readonly ocSeen = [-1, -1, -1, -1];
  private readonly ocCountNow = [0, 0, 0, 0];
  private galeSeen = -1;
  private fireRingOn = false;
  private ocReady = false;
  // ---- stage 1f.2: team panel, name tags, flares, spectate, drop ----
  private readonly team = new TeamPanel();
  private readonly tags: NameTags;
  /** Stage 2h.2: my own damage numbers (the server's private `numbers` message). */
  private readonly dmgNums: DamageNumbers;
  private readonly offNumbers: () => void;
  private readonly offFx: () => void;
  /** Stage H3: what the server's effect events draw. */
  private readonly cues: EffectCues;
  // ---- stage H3v: the Q looks ----
  private readonly lookTex: LookTextures;
  private readonly lookLights = new LookLights();
  private readonly marks: Marks;
  private readonly strikes = new Bolts();
  /** Stage V1a: the green plus signs, the Spike lines, and this patch's heal places. */
  private readonly healPluses: HealPluses;
  private readonly spikeLines = new SpikeLines((x, z) => this.spikeErupt(x, z));
  private readonly rainSpots: { x: number; z: number }[] = [];
  private readonly delugeSpots: { x: number; z: number }[] = [];
  private readonly mendSpots: { x: number; z: number }[] = [];
  private readonly waves: Waves;
  /** The Q looks' particle factor on this tier (the spec's, not `fxScale`). */
  private qScale = 1;
  private readonly numberSink: NumberSink = {
    dealt: (uid, a) => {
      const e = this.enemies.get(uid);
      if (!e) return;
      const k = TUNING.client.enemies.height[e.unit.kind] * e.scale;
      this.dmgNums.spawn('dealt', a, e.x, groundY(e.x, e.z) + k, e.z, performance.now() / 1000);
    },
    taken: (a) => {
      const me = this.heroes.get(this.room.sessionId);
      if (me?.drawn)
        this.dmgNums.spawn(
          'taken',
          a,
          me.drawX,
          groundY(me.drawX, me.drawZ) + me.unit.tagHeight,
          me.drawZ,
          performance.now() / 1000,
        );
    },
    healed: (id, a) => {
      const h = this.heroes.get(id);
      if (h?.drawn)
        this.dmgNums.spawn(
          'healed',
          a,
          h.drawX,
          groundY(h.drawX, h.drawZ) + h.unit.tagHeight,
          h.drawZ,
          performance.now() / 1000,
        );
    },
  };
  private readonly flares: Flares;
  private readonly spectateEl = el('div', { id: 'hud-spectate', className: 'hud panel spectate' });
  private readonly dropEl = el('div', {
    id: 'hud-drop',
    className: 'hud panel drop',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  /** Stage 1g.2: "Sound off" / "Sound on" after M, for a moment. */
  private readonly soundEl = el('div', {
    id: 'hud-sound',
    className: 'hud panel sound-toast',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  private soundUntil = 0;
  /** Stage 2d.2: "Ana reached level 2", for everyone, for a moment. */
  private readonly levelEl = el('div', {
    id: 'hud-level',
    className: 'hud panel level-toast',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  private levelUntil = 0;
  /** Stage 2e.2: "Ana: Meteor", for everyone, just below the level toast. */
  private readonly ultEl = el('div', {
    id: 'hud-ult',
    className: 'hud panel ult-toast',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  private ultUntil = 0;
  /** Stage 3j: "Citadel repaired +5%" at a wave's end in Citadel mode. */
  private readonly repairEl = el('div', {
    id: 'hud-repair',
    className: 'hud panel repair-toast',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  private repairUntil = 0;
  /** Stage 3j: the last synced wave state and citadel health (the repair shows as a rise at the break). */
  private repairWave = '';
  private repairHp = -1;
  /** Stage 3j: the enemy roads on the ground (Citadel mode). */
  private readonly roads = new RoadView();
  /** Stage 3l: The Coil's rock rows, the Overview enemy dots, and the minimap. */
  private readonly rowsView = new RowsView();
  /** Stage 6a: the Plateau's ground and cliff line. */
  private readonly plateauView = new PlateauView();
  private readonly spiralView = new SpiralWallsView();
  private readonly enemyDots = new EnemyDots();
  private readonly minimap = new Minimap();
  private minimapOn = true;
  /** When the minimap is redrawn next (performance.now() ms). */
  private minimapAt = 0;
  private readonly mmFrame: MinimapFrame = { heroes: [], enemies: [], flares: [], citadelFrac: 1 };
  private mmStatic: MinimapCtx | null = null;
  private mmUnits: MinimapCtx | null = null;
  /** My level and ultimate cooldown left (synced), for the Space gate. */
  private myLevel = 1;
  private myUCd = 0;
  /** M pressed in game (stage 1g.2): the join screen flips the saved setting and calls `showMute`. */
  onMute: (() => void) | null = null;
  /** V pressed in game (stage 3f): the join screen flips the saved camera and calls `showCamera`. */
  onCamera: (() => void) | null = null;
  /** Stage 2a.2: "Leave game" was confirmed in the Esc menu (the app leaves the room). */
  onLeaveGame: (() => void) | null = null;
  private readonly menu = new EscMenu();
  /** The settings panel or the Esc menu is open: the game ignores its keys. */
  private settingsOpen = false;
  /** Stage 2a.2: the controls list was hidden or shown in the HUD (the app saves it). */
  onHelpToggle: ((open: boolean) => void) | null = null;
  /** Stage 1g.2: what the last patch saw, to hear changes (wave, boss, shells, flares). */
  private soundWave = '';
  private soundBoss = false;
  private soundShells = 0;
  private soundFlares = 0;
  private readonly spectatePool: SpectateCandidate[] = [];
  /** The hero my camera follows while I am dead, or null. */
  private spectateId: string | null = null;
  /** When I last sent a flare (performance.now ms; -Infinity: not this run). */
  private lastFlareAt = -Infinity;
  /** Stage 2a.2: show "Flare in N s" until this time (ms). */
  private flareHintUntil = 0;
  /** The connection is down and the SDK is retrying (stage 1f.2), until this time (ms). */
  private droppedUntil = 0;
  private dropped = false;
  /** The boss bar's input, reused every patch. */
  private readonly bossScan: BossBarEnemy[] = [];
  private result = '';
  private readonly zones: ViewRegistry<ZoneEntry>;
  private readonly walls: ViewRegistry<WallEntry>;
  private readonly ults: ViewRegistry<UltEntry>;
  /** Stage M2: the Mortar Mages' lob marks, in their own pool (the ultimates' is shared with Meteors). */
  private readonly lobs: ViewRegistry<LobEntry>;
  private readonly lobCasters: EnemyEntry[] = [];
  private readonly combos: ViewRegistry<ComboEntry>;
  private readonly particles = new Particles(Math.max(...Object.values(TUNING.client.combo.particles)), null);
  /** Hit, death, spawn and hurt bursts (stage 1g.1). */
  private readonly hitFx = new HitFx(this.particles, Math.random);
  /** Zone and hit particles × this on the current tier (stage 1g.1). */
  private fxScale = 1;
  /** Zone particles emitted since the page opened (debug view). */
  private zoneEmitted = 0;
  /** Zones as the combo cue sees them, rebuilt each frame into this fixed pool (stage 1c.2). */
  private readonly cueZones: CueZone[] = [];
  private readonly cueDiscs: ZoneCue[] = [];
  private readonly cueMe: CueMe = {
    id: '',
    x: 0,
    z: 0,
    element: 'fire',
    standing: false,
    qReady: false,
    paused: false,
  };
  private readonly holdNdc = new THREE.Vector3();
  /** Combos already on the ground when I first saw the run get no popup (a mid-run join). */
  private combosPrimed = false;
  /** Stage V1c: the fused zones this frame, for the marks (a fixed pool). */
  private readonly comboSpots: ComboSpot[] = Array.from({ length: TUNING.combos.cap }, () => ({
    kind: 'steam',
    x: 0,
    z: 0,
  }));
  private comboSpotCount = 0;
  private clock = 0;
  private readonly seenNow = new Set<string>();
  /** Enemies drawn this frame per kind (debug view), reused. */
  private readonly kindCount: Record<EnemyKind, number> = {
    rusher: 0,
    brute: 0,
    ranged: 0,
    boss: 0,
    shield: 0,
    archer: 0,
    assassin: 0,
    revenant: 0,
    priest: 0,
    mortarMage: 0,
  };
  private readonly seenBefore = new Set<string>();
  private readonly aimTargets: (AimTarget & { e: EnemyEntry | null })[] = [];
  private readonly input: InputMessage = {
    seq: 0,
    moveX: 0,
    moveZ: 0,
    aimX: 0,
    aimZ: 0,
    attack: false,
    cast: 'none',
    qHeld: false,
  };
  private readonly move = { x: 0, z: 0 };
  private readonly aim = { x: 0, z: 4 };
  private readonly sample: Sample = { x: 0, z: 0, facing: 0 };
  private readonly drawPos = { x: 0, z: 0 };
  private readonly castPos = { x: 0, z: 0 };
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly hudView: HudView = {
    wave: 0,
    waveText: '',
    waveKey: 'Wave',
    bossMsg: '',
    waveBreak: false,
    horde: 0,
    hp: 0,
    maxHp: 0,
    status: 'standing',
    bleedOut: 0,
    revivedFrac: 0,
    outsideRing: false,
    canRevive: '',
    revivingFrac: 0,
    standing: 0,
    hero: 'ember',
    qCd: 0,
    eCd: 0,
    qHeld: false,
    paused: false,
    pausedBy: '',
    myName: '',
    pauseHintSec: 0,
    flareHintSec: 0,
    cue: null,
    popTitle: '',
    popLine: '',
    popGlow: 0xffffff,
    popT: -1,
    crate: '',
    armed: '',
    ammo: 0,
    flakT: 0,
    ampT: 0,
    pickupMsg: '',
    level: 1,
    xp: 0,
    uCd: 0,
    auras: 0,
  };
  // ---- power-ups (stage 1d.2) ----
  private readonly powerUps: PowerUps;
  /** The crate in my slot at the last patch (a change from '' is a pickup). */
  private myCrate = '';
  private pickupUntil = 0;
  /** Stage 2g.2: the boss-wave banner's end, and the last wave it was checked for. */
  private bossUntil = 0;
  private bossWaveSeen = 0;
  private myStanding = false;
  private myArmed = '';
  private gunBolts = 0;
  /** Stage 3d: rockets seen bursting this run (for the browser tests). */
  private rocketBursts = 0;
  // ---- pause (stage 1b.3) ----
  private paused = false;
  /** Who paused the open pause ('' = the host page); remembered for the resume. */
  private pausedBy = '';
  private myName = '';
  /** My own pause cooldown ends here (performance.now ms). Cosmetic: the server decides. */
  private pauseBlockedUntil = 0;
  /** Show the "Pause available in N s" hint until here. */
  private pauseHintUntil = 0;
  private myStatus: HeroStatus | null = null;
  private myHero: HeroId = 'ember';
  private sendAcc = 0;
  private sinceSend = 0;
  private lastFrame = 0;
  private raf = 0;
  private running = false;
  private readonly onResize = () => this.stage.resize();
  /** A hidden tab draws no frames: tell the perf reporter to skip the gap frame that follows. */
  private readonly onVisibility = () => {
    if (document.hidden) this.perf.hidden();
  };

  constructor(
    private readonly models: Models,
    private readonly room: GameRoom,
    private readonly settings: Settings,
    private readonly sfx: Sfx,
  ) {
    this.canvas = el('canvas', { id: 'game-canvas', attrs: { tabindex: '0', 'aria-label': 'Game view' } });
    this.root = el('div', { className: 'game' }, this.canvas, this.hud.root, this.menu.dialog);
    if (this.fps) this.root.append(this.fps.root);
    this.stage = new Stage(this.canvas);
    const zoneTex = zoneTexture();
    this.preview = new ZonePreview(zoneTex);
    this.particles.setTexture(this.stage.glow);
    this.stage.scene.add(
      this.reticle.group,
      this.preview.mesh,
      this.preview.edge.mesh,
      this.pulses.group,
      this.particles.points,
    );
    this.lookTex = lookTextures(this.stage.glow, ringGlowTexture());
    this.marks = new Marks(this.lookTex);
    this.waves = new Waves(this.lookTex);
    this.cues = new EffectCues({
      bolt: (x1, y1, z1, x2, y2, z2, w) => this.strikes.fire(x1, y1, z1, x2, y2, z2, w),
      flash: (x, y, z, color, peak, dur) => this.lookLights.flash(x, y, z, color, peak, dur),
      shake: (a) => this.stage.shake(a),
      wave: (x, z, dx, dz) => this.waves.fire(x, z, dx, dz),
      ult: (kind, p) => this.ultFx(kind, p),
    });
    this.ultLooks = new UltLooks(this.lookTex, {
      particles: this.particles,
      pulses: this.pulses,
      lights: this.lookLights,
      shake: (a) => this.stage.shake(a),
    });
    this.stage.scene.add(this.ultLooks.group);
    this.healPluses = new HealPluses(this.lookTex.plus);
    this.stage.scene.add(this.healPluses.group, this.spikeLines.mesh);
    this.stage.scene.add(this.lookLights.group, this.marks.group, this.strikes.group, this.waves.group);
    debugView().env = { props: this.stage.env.propCount, flames: this.stage.env.flameCount };
    this.controls = new Controls(this.canvas, this.debug);
    // The server also needs CROSSFIRE_DEBUG=1; otherwise it ignores this.
    this.controls.onDebugHero = (hero) => this.room.send(MSG.debugHero, { hero });
    this.controls.onDebugLevel = () => this.room.send(MSG.debugLevel, {});
    // Stage 2a.2: Esc opens the menu; its "Pause for everyone" is the old Esc pause.
    this.controls.onPause = () => this.openMenu();
    this.menu.onPause = () => this.requestPause();
    this.menu.onLeave = () => this.onLeaveGame?.();
    this.menu.onOpen = (open) => {
      this.controls.enabled = !open && !this.settingsOpen;
      if (!open) this.canvas.focus();
    };
    this.controls.onMute = () => this.onMute?.();
    this.controls.onCamera = () => this.onCamera?.();
    this.controls.onHud = () => {
      this.hudAllHidden = !this.hudAllHidden;
      this.applyHudPanels();
    };
    this.hud.onHelpToggle = (open) => this.onHelpToggle?.(open);
    this.controls.onDebugCrate = (kind) => this.room.send(MSG.debugCrate, { kind });
    this.powerUps = new PowerUps(this.stage, this.particles, this.canvas);
    this.root.insertBefore(this.powerUps.tags, this.hud.root);
    this.root.append(
      this.bossBar.root,
      this.citadelBar.root,
      this.citadelBar.arrow,
      this.citadelBar.cue,
      ...this.downedMarkers.roots,
    );
    this.citadelView = new CitadelView(models.citadel);
    this.stage.scene.add(this.citadelView.group, this.downedLooks.group, this.holdMarker.group);
    this.stage.addShadowCasters(this.citadelView.shadowCasters());
    this.wallsView = new WallsView(models.walls);
    this.stage.scene.add(this.wallsView.group);
    this.stage.scene.add(this.roads.group);
    this.stage.scene.add(
      this.rowsView.group,
      this.plateauView.group,
      this.spiralView.group,
      this.enemyDots.mesh,
    );
    this.initMinimap();
    this.turretsView = new Turrets(models.sentry);
    this.arrowModel = models.arrow;
    this.stage.scene.add(this.turretsView.group);
    debugView().arena = { map: 'field', wallPieces: 0 };
    this.tags = new NameTags(
      this.stage.camera,
      this.canvas,
      TUNING.lobby.maxPlayers + TUNING.flare.cap,
      'name-tag',
    );
    this.root.insertBefore(this.tags.root, this.hud.root);
    this.dmgNums = new DamageNumbers(this.stage.camera, this.canvas);
    this.root.insertBefore(this.dmgNums.root, this.hud.root);
    // Under the HUD, which stays readable through a flash.
    this.root.insertBefore(this.screenFlash, this.hud.root);
    this.offFx = room.onMessage(SERVER_MSG.fx, (m: unknown) => this.cues.add(this.particles, m, this.qScale));
    this.offNumbers = room.onMessage(SERVER_MSG.numbers, (m: NumbersMessage) =>
      unpackNumbers(m, this.numberSink),
    );
    this.flares = new Flares(this.stage.scene);
    this.spectateEl.hidden = true;
    this.dropEl.hidden = true;
    this.soundEl.hidden = true;
    this.levelEl.hidden = true;
    this.ultEl.hidden = true;
    this.repairEl.hidden = true;
    this.root.append(
      this.team.root,
      this.spectateEl,
      this.dropEl,
      this.soundEl,
      this.levelEl,
      this.ultEl,
      this.repairEl,
    );
    for (let i = 0; i < TUNING.lobby.maxPlayers; i++)
      this.spectatePool.push({ id: '', name: '', color: 0, x: 0, z: 0, standing: false });
    this.controls.onCycle = () => this.cycleSpectate();
    this.controls.onFlare = () => this.sendFlare();

    const enemyMax = TUNING.waves.enemyCap + TUNING.client.deathViewSlack;
    // One pool per kind, created lazily (stage 1e.2); at most two bosses' views (one dying).
    this.enemies = new KindViews<EnemyKind, EnemyEntry>(ENEMY_KINDS, (kind) => ({
      create: () => {
        const unit = new EnemyUnit(models.enemies[kind], kind, this.stage.glow);
        unit.setShadows(this.enemyShadows);
        this.stage.scene.add(unit.holder);
        return {
          unit,
          buf: new SnapshotBuffer(TUNING.client.snapshotBuffer),
          hp: 0,
          maxHp: 0,
          kind: 0,
          state: 'spawning',
          scale: 1,
          fx: 0,
          iceT: -1,
          iceDelay: 0,
          x: 0,
          z: 0,
        };
      },
      max: kind === 'boss' ? 2 : enemyMax,
      onShow: (v) => {
        v.buf.clear();
        v.iceT = -1;
        v.unit.show();
      },
      onHide: (v) => v.unit.hide(),
      onDie: (v) => v.unit.die(),
    }));
    this.bolts = new ViewRegistry<BoltEntry>(
      () => {
        const sprite = new BoltSprite(this.stage.glow);
        this.stage.scene.add(sprite.group);
        return {
          sprite,
          buf: new SnapshotBuffer(TUNING.client.snapshotBuffer),
          dirX: 0,
          dirZ: 1,
          look: 0,
          lx: 0,
          lz: 0,
        };
      },
      {
        max: MAX_BOLTS,
        onShow: (v) => {
          v.buf.clear();
          v.sprite.group.visible = true;
        },
        onHide: (v) => {
          v.sprite.group.visible = false;
        },
      },
    );
    this.enemyBolts = new ViewRegistry<BoltEntry>(
      () => {
        const sprite = new BoltSprite(this.stage.glow);
        sprite.setEnemy();
        this.stage.scene.add(sprite.group);
        return {
          sprite,
          buf: new SnapshotBuffer(TUNING.client.snapshotBuffer),
          dirX: 0,
          dirZ: 1,
          look: 0,
          lx: 0,
          lz: 0,
        };
      },
      {
        max: TUNING.enemies.ranged.boltCap,
        onShow: (v) => {
          v.buf.clear();
          v.sprite.group.visible = true;
        },
        onHide: (v) => {
          v.sprite.group.visible = false;
        },
      },
    );
    this.zones = new ViewRegistry<ZoneEntry>(
      () => {
        const cue = new ZoneCue();
        const look = new ZoneLook(this.lookTex);
        look.onLand = (x, z) => this.rockLanded(x, z);
        this.stage.scene.add(cue.mesh, look.group);
        return {
          cue,
          look,
          x: 0,
          z: 0,
          el: 'fire',
          zone: 'fire',
          remaining: 0,
          at: 0,
          owner: '',
          fused: false,
        };
      },
      {
        max: TUNING.zones.cap,
        onShow: () => {},
        onHide: (v) => {
          v.look.hide();
          v.cue.setCue(false, 0);
        },
      },
    );
    this.ults = new ViewRegistry<UltEntry>(
      () => {
        const mesh = new UltMesh(this.lookTex);
        this.stage.scene.add(mesh.group);
        return { mesh, kind: '', x: 0, z: 0, remaining: 0, at: 0 };
      },
      {
        max: TUNING.ultimates.cap,
        onShow: () => {},
        onHide: (v) => v.mesh.hide(),
      },
    );
    this.lobs = new ViewRegistry<LobEntry>(
      () => {
        const mesh = new LobMesh(this.lookTex);
        this.stage.scene.add(mesh.group);
        return { mesh, x: 0, z: 0, remaining: 0, at: 0 };
      },
      {
        max: TUNING.enemies.mortarMage.lob.poolCap,
        onShow: () => {},
        onHide: (v) => v.mesh.hide(),
      },
    );
    this.walls = new ViewRegistry<WallEntry>(
      () => {
        const wall = new WallMesh();
        this.stage.scene.add(wall.mesh);
        return { wall, remaining: 0, at: 0 };
      },
      {
        max: TUNING.heroes.zephyr.utility.cap,
        onShow: (v) => {
          v.wall.mesh.visible = true;
        },
        onHide: (v) => {
          v.wall.mesh.visible = false;
        },
      },
    );
    for (let i = 0; i < TUNING.zones.cap; i++)
      this.cueZones.push({ id: '', x: 0, z: 0, element: 'fire', owner: '', fused: false, remaining: 0 });
    let comboLayer = 0;
    this.combos = new ViewRegistry<ComboEntry>(
      () => {
        const look = new ComboLook(this.lookTex, comboLayer++);
        this.stage.scene.add(look.group);
        return {
          look,
          buf: new SnapshotBuffer(TUNING.client.snapshotBuffer),
          dirX: 0,
          dirZ: 1,
          remaining: 0,
          at: 0,
        };
      },
      {
        max: TUNING.combos.cap,
        onShow: (v) => v.buf.clear(),
        onHide: (v) => v.look.hide(),
      },
    );
    for (let i = 0; i < enemyMax; i++) this.aimTargets.push({ x: 0, z: 0, targetable: false, e: null });

    this.applySettings(settings);
    room.onStateChange((s) => this.onPatch(s));
  }

  private enemyShadows = false;
  private tierName: Tier = 'medium';
  /** Performance readout, only with ?fps=1. */
  private readonly fps = fpsEnabled(location.search) ? new FpsOverlay() : null;
  /** Tier and fps report for the match log, sent every 10 s during a run. */
  private readonly perf = new PerfReporter();
  private phase = '';

  /** Applies the settings panel's choices at once (stage 1f.2; the assist flag is read per frame). */
  applySettings(s: Settings): void {
    if (s.tier !== this.tierName || !this.tierSet) this.setTier(s.tier);
    this.tierSet = true;
    this.controls.attack.autoFire = s.autoFire;
    this.sfx.setVolume(s.volume, s.muted);
    this.stage.shakeOn = s.shake;
    if (!s.shake) this.stage.clearShake();
    this.hud.setHelpOpen(s.helpOpen);
    this.dmgNums.enabled = s.damageNumbers;
    this.dmgNums.pool.numberSize = s.numberSize;
    // Stage P1a: the HUD switches (H hides them all).
    this.settingsNow = s;
    this.applyHudPanels();
    // Stage 3l: the minimap switch.
    this.minimapOn = s.minimap;
    this.hud.setMinimapShown(s.minimap);
    debugView().minimap.shown = s.minimap;
    // Stage 3f: the first time it snaps; a later change (the panel, V) eases over.
    if (s.camera !== this.stage.cameraMode || !this.cameraSet)
      this.stage.setCameraMode(s.camera, !this.cameraSet);
    this.cameraSet = true;
    debugView().camera.mode = s.camera;
  }

  private cameraSet = false;
  /** Stage P1a: the settings last applied, and H (hide every HUD panel; not saved). */
  private settingsNow: Settings | null = null;
  private hudAllHidden = false;

  private applyHudPanels(): void {
    if (this.settingsNow) applyHudClasses(document.body, hudClasses(this.settingsNow, this.hudAllHidden));
  }
  /** Stage 3f: when the kit bar is measured next (performance.now() ms). */
  private hudBandAt = 0;

  private tierSet = false;

  /** The settings panel is open: the game ignores its keys. */
  setInputEnabled(on: boolean): void {
    this.settingsOpen = !on;
    this.controls.enabled = on && !this.menu.isOpen;
  }

  /** Esc during a run (stage 2a.2). */
  private openMenu(): void {
    if (this.phase !== 'running') return;
    this.controls.releaseAll();
    this.menu.open(this.paused, this.pauseCooldownSec());
  }

  private pauseCooldownSec(): number {
    return pauseCooldownLeft(performance.now(), this.pauseBlockedUntil);
  }

  /** The connection dropped (the SDK retries) or came back (stage 1f.2). */
  setDropped(on: boolean): void {
    this.dropped = on;
    this.droppedUntil = on ? performance.now() + TUNING.lobby.reconnectSec * 1000 : 0;
    if (on) this.controls.releaseAll();
    else this.myStatus = null; // restart prediction from the server's position
    show(this.dropEl, on);
    debugView().dropped = on;
  }

  /** Enemies cast shadows on High only (as in the look test); the arena and heroes on Medium too. */
  setTier(tier: Tier): void {
    this.stage.applyTier(tier);
    this.tierName = tier;
    this.enemyShadows = tier === 'high';
    this.particles.setCap(TUNING.client.combo.particles[tier]);
    this.dmgNums.setCap(numberCap(tier));
    this.fxScale = TUNING.client.fxScale[tier];
    this.qScale = TUNING.client.qLooks.particles[tier];
    this.ultLooks.setScale(this.qScale);
    this.lookLights.setEnabled(tier !== 'low');
    const heroShadows = this.stage.shadows;
    for (const h of this.heroes.values()) h.unit.setShadows(heroShadows);
    this.powerUps?.setShadows(heroShadows);
    this.enemies.forEachActive((v) => v.unit.setShadows(this.enemyShadows));
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.stage.resize();
    this.lastFrame = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(t);
    };
    this.raf = requestAnimationFrame(loop);
    this.canvas.focus();
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.menu.close();
    this.controls.releaseAll();
  }

  /** Clears everything from the last run (back to the lobby). */
  resetRun(): void {
    this.enemies.releaseAll();
    this.bolts.releaseAll();
    this.enemyBolts.releaseAll();
    this.bossBar.update(null);
    this.root.classList.remove('boss-on');
    this.setCitadel(false);
    this.citadelBar.update(null);
    this.citadelBar.placeArrow(null);
    this.citadelView.reset();
    this.holdSeen = false;
    this.nextHoldOn = false;
    this.citadelLastHits = -1;
    this.citadelHitAt = -1;
    this.hornAt = -1;
    this.hornTier = 0;
    this.crateTracker.reset();
    this.cratesPrimed = false;
    this.downedMarkers.hideFrom(0);
    this.downedLooks.clear();
    this.root.classList.remove('downed-self');
    this.citadelFrac = 1;
    this.ocSeen.fill(-1);
    this.galeSeen = -1;
    this.fireRingOn = false;
    this.ocReady = false;
    this.citadelBar.setCue(null);
    this.result = '';
    this.zones.releaseAll();
    this.walls.releaseAll();
    this.ults.releaseAll();
    this.lobs.releaseAll();
    this.ultEl.hidden = true;
    this.repairEl.hidden = true;
    this.myLevel = 1;
    this.myUCd = 0;
    this.combos.releaseAll();
    this.particles.clear();
    this.cues.clear();
    this.ultLooks.clear();
    this.healPluses.clear();
    this.spikeLines.clear();
    this.rainSpots.length = 0;
    this.delugeSpots.length = 0;
    this.showFlash();
    this.freezeCast.at = -Infinity;
    this.strikes.clear();
    this.waves.clear();
    this.lookLights.clear();
    this.marks.begin();
    this.marks.end();
    this.stage.clearShake();
    this.combosPrimed = false;
    this.hudView.popT = -1;
    this.hudView.cue = null;
    this.pulses.clear();
    this.preview.hide();
    this.powerUps.clear();
    this.turretsView.clear();
    this.myCrate = '';
    this.pickupUntil = 0;
    this.bossUntil = 0;
    this.bossWaveSeen = 0;
    this.hudView.bossMsg = '';
    this.gunBolts = 0;
    this.rocketBursts = 0;
    this.hudView.auras = 0;
    this.flares.clear();
    this.tags.hideAll();
    this.dmgNums.clear();
    this.spectateId = null;
    this.lastFlareAt = -Infinity;
    this.flareHintUntil = 0;
    show(this.spectateEl, false);
    for (const [id, h] of this.heroes) {
      this.stage.scene.remove(h.unit.holder);
      this.heroes.delete(id);
    }
    this.seenBefore.clear();
    this.myStatus = null;
    this.paused = false;
    this.pausedBy = '';
    this.pauseBlockedUntil = 0;
    this.pauseHintUntil = 0;
    this.controls.releaseAll();
  }

  /** Esc: ask the server to pause, unless my own cooldown is still running (then show a hint). */
  private requestPause(): void {
    if (this.phase !== 'running' || this.paused || !this.myStatus) return;
    const now = performance.now();
    if (pauseCooldownLeft(now, this.pauseBlockedUntil) > 0) {
      this.pauseHintUntil = now + TUNING.pause.hintSec * 1000;
      return;
    }
    this.room.send(MSG.pause, {});
  }

  /** Pause and resume, before this patch's positions are pushed. */
  private onPauseChange(s: RoomState, now: number): void {
    const paused = s.phase === 'running' && s.paused;
    if (paused) this.pausedBy = s.pausedBy;
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) {
      // Nothing is sent while paused; held keys and a latched cast are dropped.
      this.controls.releaseAll();
      return;
    }
    if (s.phase !== 'running') return;
    // Resumed.
    if (this.pausedBy !== '' && this.pausedBy === this.myName)
      this.pauseBlockedUntil = now + TUNING.pause.cooldownSec * 1000;
    this.pausedBy = '';
    this.controls.cast.cancel();
    // Nothing slides across the paused gap; my hero restarts prediction from the server.
    const before = now - TICK * 1000;
    for (const h of this.heroes.values()) h.buf.rebase(before);
    this.enemies.forEachActive((v) => v.buf.rebase(before));
    this.bolts.forEachActive((v) => v.buf.rebase(before));
    this.combos.forEachActive((v) => v.buf.rebase(before));
    this.myStatus = null;
  }

  dispose(): void {
    this.stop();
    this.offNumbers();
    this.offFx();
    this.controls.dispose();
    this.stage.dispose();
    this.root.remove();
  }

  // ---- network ----

  private newHeroEntry(h: HeroView, id: string, myId: string): HeroEntry {
    const hero = isHeroId(h.hero) ? h.hero : 'ember';
    const unit = new HeroUnit(this.models.heroes[hero], hero, this.stage.glow);
    unit.setMine(id === myId);
    unit.setShadows(this.stage.shadows);
    this.stage.scene.add(unit.holder);
    return {
      unit,
      buf: new SnapshotBuffer(TUNING.client.snapshotBuffer),
      status: h.status,
      reviveProgress: 0,
      lastActSeq: h.actSeq,
      lastX: h.x,
      lastZ: h.z,
      dashing: false,
      hp: h.hp,
      maxHp: h.maxHp,
      name: h.name,
      color: 0,
      dim: false,
      drawX: h.x,
      drawZ: h.z,
      drawn: false,
      level: h.level,
      ultT: h.ultT,
      flurryX: h.flurryX,
      flurryZ: h.flurryZ,
      bleedOut: 0,
      beatAt: -1,
    };
  }

  private onPatch(s: RoomState): void {
    const now = performance.now();
    const myId = this.room.sessionId;
    this.myName = s.heroes.get(myId)?.name ?? s.players.get(myId)?.name ?? '';
    this.onPauseChange(s, now);
    this.findHealPlaces(s);

    s.heroes.forEach((h, id) => {
      let e = this.heroes.get(id);
      let keptLevel = 0;
      if (e && e.unit.hero !== h.hero) {
        // Debug hero switch: a new body for the new hero (the level and XP stay).
        this.stage.scene.remove(e.unit.holder);
        keptLevel = e.level;
        e = undefined;
      }
      if (!e) {
        e = this.newHeroEntry(h, id, myId);
        if (keptLevel > 0) e.level = keptLevel;
        this.heroes.set(id, e);
      }
      // Stage 2d.2: a level-up (from XP, catch-up or the debug key) gets a gold burst, a chime
      // and a toast for everyone. First sight and a run reset don't.
      const reached = levelUpTo(e.level, h.level);
      if (reached > 0 && s.phase === 'running') this.onLevelUp(h, reached, now);
      e.level = h.level;
      if (h.actSeq !== e.lastActSeq) {
        e.lastActSeq = h.actSeq;
        if (isHeroAct(h.act)) this.onAct(e, h, id === myId);
      }
      if (s.phase === 'running' && hpDropped(e.hp, h.hp)) {
        this.hitFx.heroHit(h.x, h.z);
        if (id === myId) this.sfx.play('heroHurt');
        else this.sfx.play('heroHurt', h.x, h.z);
      }
      if (s.phase === 'running' && healSeen(e, h)) this.onHealed(id, h);
      // Stage 1g.2: a teammate (or I) went down or got back up: a team cue.
      if (s.phase === 'running') {
        if (e.status === 'standing' && h.status === 'downed')
          this.sfx.play(id === myId ? 'downed.self' : 'downed');
        else if (e.status === 'downed' && h.status === 'dead') this.sfx.play('bleedout.toll');
        else if (e.status !== 'standing' && h.status === 'standing') this.sfx.play('revived');
      }
      e.hp = h.hp;
      e.maxHp = h.maxHp;
      e.bleedOut = h.status === 'downed' ? h.bleedOut : 0;
      const pl = s.players.get(id);
      e.name = h.name;
      e.color = playerColor(pl?.color ?? 0);
      e.dim = h.status === 'dead' || pl?.connected === false;
      e.unit.setColor(e.color);
      if (pl) e.unit.setMotif(pl.color);
      e.unit.setFlak(h.flakT > 0);
      e.unit.setAuras(h.auras);
      e.buf.push(now, h.x, h.z, h.facing);
      e.lastX = h.x;
      e.lastZ = h.z;
      e.status = h.status;
      e.dashing = h.dashing;
      e.unit.setStoneSkin(h.stoneSkin);
      e.unit.setShield(h.shield);
      e.ultT = h.status === 'standing' ? h.ultT : 0;
      e.flurryX = h.flurryX;
      e.flurryZ = h.flurryZ;
      const need = h.status === 'dead' ? TUNING.revive.deadReviveSec : TUNING.revive.downedReviveSec;
      e.reviveProgress = h.status === 'standing' ? 0 : Math.min(1, h.reviveProgress / need);
      if (id === myId) this.reconcileMe(h);
    });
    for (const [id, e] of this.heroes) {
      if (!s.heroes.get(id)) {
        this.stage.scene.remove(e.unit.holder);
        this.heroes.delete(id);
      }
    }

    // Enemies: new ids take a pooled view; ids that vanished during a run died.
    this.seenNow.clear();
    s.enemies.forEach((en, id) => {
      this.seenNow.add(id);
      const v = this.enemies.acquire(id, kindAt(en.kind));
      if (!v) return;
      v.buf.push(now, en.x, en.z, en.facing);
      // Stage 1g.1: bursts from the patches (the server is unchanged).
      if (s.phase === 'running') {
        const known = this.seenBefore.has(id);
        // The dirt puff when it starts climbing out (after the telegraph).
        if (en.state === 'spawning' && (!known || v.state !== 'spawning')) {
          this.hitFx.spawn(en.x, en.z);
          this.sfx.play('spawn', en.x, en.z);
        }
        if (known && hpDropped(v.hp, en.hp)) {
          this.hitFx.enemyHit(en.x, en.z);
          this.sfx.play('enemyHit', en.x, en.z);
        }
      }
      v.hp = en.hp;
      v.maxHp = en.maxHp;
      v.kind = en.kind;
      v.state = en.state;
      v.scale = en.scale;
      v.fx = en.fx;
    });
    for (const id of this.seenBefore) {
      if (this.seenNow.has(id)) continue;
      if (s.phase === 'running') {
        const dying = this.enemies.get(id);
        if (dying) {
          // Stage H4v: a frozen skeleton's ice breaks with it.
          if (dying.iceT >= 0) this.ultLooks.shatter(dying.x, dying.z);
          dying.iceT = -1;
          this.hitFx.death(dying.x, dying.z);
          this.sfx.play('enemyDeath', dying.x, dying.z);
        }
        this.enemies.kill(id, TUNING.client.deathAnimSec);
      } else this.enemies.release(id);
    }
    this.seenBefore.clear();
    for (const id of this.seenNow) this.seenBefore.add(id);

    s.bolts.forEach((b, id) => {
      const known = this.bolts.get(id);
      const v = known ?? this.bolts.acquire(id);
      if (!v) return;
      if (!known) {
        v.dirX = b.dirX;
        v.dirZ = b.dirZ;
        v.look = b.look;
        if (b.look === BOLT_LOOKS.rocket) v.sprite.setRocket();
        else if (b.look === BOLT_LOOKS.turret) {
          v.sprite.setTurret();
          // Stage 3d: a soft tick at the turret, at most one every 90 ms for all of them.
          if (now - this.turretSoundAt > 90) {
            this.turretSoundAt = now;
            this.sfx.play('turret', b.x, b.z);
          }
        } else if (b.gun) {
          v.sprite.setGun();
          this.gunBolts++;
        } else if (b.look === BOLT_LOOKS.citadel) v.sprite.setPlain(elementAt(b.element));
        else v.sprite.setElement(elementAt(b.element));
      }
      v.lx = b.x;
      v.lz = b.z;
      v.buf.push(now, b.x, b.z, 0);
    });
    this.bolts.forEachActive((v, id) => {
      if (s.bolts.get(id)) return;
      // Stage 3d: a rocket that goes during a run has burst where it was last seen.
      if (v.look === BOLT_LOOKS.rocket && s.phase === 'running') {
        this.powerUps.rocketBurst(v.lx, v.lz);
        this.rocketBursts++;
        this.sfx.play('rocketBlast', v.lx, v.lz);
      }
      this.bolts.release(id);
    });

    // Enemy bolts (stage 1e.2): violet, interpolated like hero bolts.
    s.enemyBolts.forEach((b, id) => {
      const known = this.enemyBolts.get(id);
      const v = known ?? this.enemyBolts.acquire(id);
      if (!v) return;
      if (!known) {
        v.dirX = b.dirX;
        v.dirZ = b.dirZ;
        // Stage 3h: an archer's arrow or a mage's orb (pooled sprites are reset either way).
        if (boltLookAt(b.look) === 'arrow') v.sprite.setArrow(this.arrowModel);
        else v.sprite.setEnemy();
      }
      v.buf.push(now, b.x, b.z, 0);
    });
    this.enemyBolts.forEachActive((_v, id) => {
      if (!s.enemyBolts.get(id)) this.enemyBolts.release(id);
    });

    // The boss bar (stage 1e.2).
    this.bossScan.length = 0;
    this.enemies.forEachActive((e) => {
      if (e.kind === BOSS_INDEX) this.bossScan.push(e);
    });
    const bar = bossBarView(this.bossScan);
    const bossNow = this.bossScan.length > 0;
    if (bossNow && !this.soundBoss && s.phase === 'running') this.sfx.play('boss');
    this.soundBoss = bossNow;
    this.bossBar.update(bar);
    this.root.classList.toggle('boss-on', bar !== null);

    // Stage 3c: the map (its props, its wall, and what blocks prediction and aim assist).
    this.setMap(asMap(s.map));
    // Stage 3a: the citadel's bar, the brazier and prediction's obstacles, and hits for the arrow.
    const cit = s.citadel === true;
    this.setCitadel(cit);
    this.applyHold(s);
    this.citadelBar.update(citadelBarView(cit, s.citadelHp, s.citadelMaxHp));
    this.citadelFrac = cit && s.citadelMaxHp > 0 ? s.citadelHp / s.citadelMaxHp : 1;
    this.repairToast(s, cit);
    if (s.citadelHits !== this.citadelLastHits) {
      if (this.citadelLastHits >= 0 && cit) {
        this.citadelHitAt = this.clock;
        this.citadelView.hitFlash(s.citadelHitAngle, this.particles, this.fxScale, Math.random);
        this.onCitadelHit();
      }
      this.citadelLastHits = s.citadelHits;
    }
    // Stage 3b: the power chips, my G cue, and the overcharge and Gale pulse looks and sounds.
    const cd = this.ocCdNow;
    cd[0] = s.ocCdFire;
    cd[1] = s.ocCdEarth;
    cd[2] = s.ocCdWater;
    cd[3] = s.ocCdAir;
    this.citadelBar.updateChips(powerChips(cit, s.citadelTiers, cd));
    const meNow = s.heroes.get(myId);
    const cue =
      cit && meNow && s.phase === 'running' && !s.paused
        ? overchargeCue(true, s.citadelHp, this.myHero, meNow.status, meNow.x, meNow.z, cd)
        : null;
    this.ocReady = cue !== null;
    this.citadelBar.setCue(cue);
    this.fireRingOn = cit && s.fireRingT > 0;
    const counts = this.ocCountNow;
    counts[0] = s.ocCountFire;
    counts[1] = s.ocCountEarth;
    counts[2] = s.ocCountWater;
    counts[3] = s.ocCountAir;
    for (let i = 0; i < 4; i++) {
      const n = counts[i]!;
      if (n === this.ocSeen[i]) continue;
      if (this.ocSeen[i]! >= 0 && cit) {
        const el = elementAt(i);
        this.citadelView.overchargeBurst(el, this.particles, this.fxScale, Math.random);
        this.sfx.play(`oc.${el}`);
      }
      this.ocSeen[i] = n;
    }
    if (s.galePulses !== this.galeSeen) {
      if (this.galeSeen >= 0 && cit) {
        this.citadelView.galePulse(this.particles, this.fxScale, Math.random);
        this.sfx.play('galePulse', 0, 0);
      }
      this.galeSeen = s.galePulses;
    }

    // A team win: the standing heroes cheer (stage 1e.2).
    if (s.result !== this.result) {
      this.result = s.result;
      if (s.result === 'won') for (const h of this.heroes.values()) h.unit.cheer();
      // Stage 3e fix: a wipe or a fall plays the lose sound (the server never sends 'lost').
      if (s.result === 'won' || s.result === 'wiped' || s.result === 'fell')
        this.sfx.play(endSound(s.result));
    }

    // Zones do not move: no interpolation, only their time left.
    s.zones.forEach((zn, id) => {
      const fresh = !this.zones.get(id);
      const v = this.zones.acquire(id);
      if (!v) return;
      v.x = zn.x;
      v.z = zn.z;
      v.el = zn.element;
      v.zone = zoneIdOf(zn.zone, zn.element);
      if (fresh) {
        v.look.show(v.zone);
        v.cue.place(zn.x, zn.z);
        if (isFreshCast(zn.remaining)) this.zoneCast(v.zone, v.el, zn.x, zn.z);
      }
      v.remaining = zn.remaining;
      v.at = now;
      v.owner = zn.owner;
      v.fused = zn.fused;
    });
    this.zones.forEachActive((_v, id) => {
      if (!s.zones.get(id)) this.zones.release(id);
    });
    // Wind walls (stage 2c.3): fixed in place, only the time left changes.
    s.walls.forEach((w, id) => {
      const v = this.walls.acquire(id);
      if (!v) return;
      v.wall.place(w.x1, w.z1, w.x2, w.z2);
      v.remaining = w.remaining;
      v.at = now;
    });
    this.walls.forEachActive((_v, id) => {
      if (!s.walls.get(id)) this.walls.release(id);
    });
    // Placed ultimates (stage 2e.2). A Meteor mark only goes by landing while the run runs (a run
    // end or reset changes the phase). Not the mortar's "under 2 ticks left" rule: a slow client
    // can miss the last patches before the mark goes.
    this.ults.forEachActive((v, id) => {
      if (s.ults.get(id)) return;
      if (s.phase === 'running') {
        if (v.kind === 'meteor') this.meteorImpact(v.x, v.z);
        else if (v.kind === 'pillar' && v.mesh.risen > 0) this.ultLooks.pillarSink(v.x, v.z);
      }
      this.ults.release(id);
    });
    // Stage M2: a lob only goes by landing while the run runs, as a Meteor mark does.
    this.lobs.forEachActive((v, id) => {
      if (s.ults.get(id)) return;
      if (s.phase === 'running') this.lobImpact(v.x, v.z);
      this.lobs.release(id);
    });
    s.ults.forEach((u, id) => {
      if (u.kind === 'lob') {
        const known = this.lobs.get(id);
        const l = known ?? this.lobs.acquire(id);
        if (!l) return;
        if (!known) {
          const from = this.lobCaster(u.x, u.z);
          l.mesh.show(u.x, u.z, from ? from.x : null, from ? from.z : null);
          l.x = u.x;
          l.z = u.z;
          this.sfx.play('lob.cast', from ? from.x : u.x, from ? from.z : u.z);
        }
        l.remaining = u.remaining;
        l.at = now;
        return;
      }
      const known = this.ults.get(id);
      const v = known ?? this.ults.acquire(id);
      if (!v) return;
      if (!known) {
        v.mesh.show(u.kind, u.x, u.z);
        if (u.kind === 'meteor') debugView().meteorMarks++;
        // A pillar's place along its arc: those of its cast with a lower id came first.
        if (u.kind === 'pillar')
          s.ults.forEach((o, other) => {
            if (o.kind === 'pillar' && o.group === u.group && Number(other) < Number(id)) v.mesh.index++;
          });
        v.kind = u.kind;
        v.x = u.x;
        v.z = u.z;
      }
      v.mesh.setSolid(u.solid);
      v.remaining = u.remaining;
      v.at = now;
    });
    this.updatePillars(s);

    // Combos (stage 1c.2). Combo uids only grow: an id without a view is a new fuse.
    let lastCombo: { kind: string; shape: string } | null = null;
    s.combos.forEach((c, id) => {
      if (!isComboId(c.kind) || !isComboShape(c.shape)) return;
      const fresh = !this.combos.get(id);
      const v = this.combos.acquire(id);
      if (!v) return;
      if (fresh) {
        v.look.show(c.kind);
        if (this.combosPrimed) this.onFuse(s, c.kind, c.x, c.z, c.nameA, c.nameB);
        lastCombo = { kind: c.kind, shape: c.shape };
      }
      v.buf.push(now, c.x, c.z, 0);
      v.dirX = c.dirX;
      v.dirZ = c.dirZ;
      v.remaining = c.remaining;
      v.at = now;
    });
    this.combos.forEachActive((v, id) => {
      if (s.combos.get(id)) return;
      if (hurricaneThrew(v.look.kind, v.remaining, s.phase)) this.hurricaneThrow(v.look.x, v.look.z);
      this.combos.release(id);
    });
    if (s.phase === 'running') this.combosPrimed = true;
    this.powerUps.onPatch(s, now);
    this.turretsView.onPatch(s, (owner) => playerColor(s.players.get(owner)?.color ?? 0));

    const dbg = debugView();
    dbg.phase = s.phase;
    this.phase = s.phase;
    const me = s.heroes.get(myId);
    dbg.me = me
      ? {
          x: me.x,
          z: me.z,
          status: me.status,
          hero: me.hero,
          eCd: me.eCd,
          crate: me.crate,
          armed: me.armed,
          ammo: me.ammo,
          flakT: me.flakT,
          ampT: me.ampT,
          pullKind: me.pullKind,
          auras: me.auras,
          shield: me.shield,
          level: me.level,
          xp: me.xp,
          uCd: me.uCd,
          ultT: me.ultT,
        }
      : null;
    dbg.crates = s.crates.size;
    dbg.shells = s.shells.size;
    dbg.shellsLanded = this.powerUps.landed;
    dbg.gunBolts = this.gunBolts;
    dbg.turrets = this.turretsView.count;
    dbg.rocketBursts = this.rocketBursts;
    dbg.zones = s.zones.size;
    dbg.zoneIds = [];
    this.zones.forEachActive((z) => dbg.zoneIds.push(z.zone));
    dbg.walls = this.walls.activeCount;
    dbg.ults.meteor = 0;
    dbg.ults.fortress = 0;
    dbg.ults.pillar = 0;
    this.ults.forEachActive((u) => {
      if (u.kind === 'fortress') dbg.ults.fortress++;
      else if (u.kind === 'pillar') dbg.ults.pillar++;
      else dbg.ults.meteor++;
    });
    dbg.lobs = this.lobs.activeCount;
    dbg.pillars = this.pillarKey ? this.pillarKey.split(',').length : 0;
    dbg.shieldBubble = this.heroes.get(myId)?.unit.shieldShown ?? false;
    dbg.combos = this.combos.activeCount;
    if (lastCombo) dbg.lastCombo = lastCombo;
    dbg.paused = this.paused;
    dbg.boss = bar ? bar.frac : null;
    dbg.result = s.result;

    const v = this.hudView;
    v.wave = s.wave;
    v.waveText = holdoutClock(s.mode, s.runSec);
    v.waveBreak = s.waveState === 'break';
    v.waveKey = waveKey(s.mode);
    // Stage 2g.2: once per wave, as it starts spawning; only endless boss waves have a line (stage 7: Holdout, one each minute).
    if (s.phase === 'running' && s.waveState === 'spawning' && s.wave !== this.bossWaveSeen) {
      this.bossWaveSeen = s.wave;
      const msg = bossWaveBanner(s.wave, s.mode);
      if (msg) {
        v.bossMsg = msg;
        this.bossUntil = now + TUNING.client.bossBannerSec * 1000;
      }
    }
    v.horde = s.enemies.size;
    if (me) {
      v.hp = me.hp;
      v.maxHp = me.maxHp;
      v.status = me.status;
      v.bleedOut = me.bleedOut;
      v.hero = this.myHero;
      v.qCd = me.qCd;
      v.eCd = me.eCd;
      v.auras = me.auras;
      v.level = me.level;
      v.xp = me.xp;
      v.uCd = me.uCd;
      this.myLevel = me.level;
      this.myUCd = me.uCd;
      this.onMyPowerUps(me, now);
    }
    let standing = 0;
    s.heroes.forEach((h) => {
      if (h.status === 'standing') standing++;
    });
    v.standing = standing;
    this.findReviveTarget(s, myId);

    // Stage 1f.2: the team panel, flares, spectate.
    this.team.update(s.players, s.heroes, myId);
    this.flares.onPatch(s, now);
    this.patchSounds(s);
    this.controls.status = this.myStatus;
    this.updateSpectate(s, myId, 0);
    const mine = s.players.get(myId);
    dbg.myColor = mine ? mine.color : null;
    dbg.team = this.team.count;
    dbg.flares = this.flares.count;
  }

  /** Team cues from changes between patches (stage 1g.2): waves, mortar shells, flares. */
  private patchSounds(s: RoomState): void {
    const running = s.phase === 'running';
    const wave = running ? `${s.wave}:${s.waveState}` : '';
    if (running && wave !== this.soundWave && this.soundWave !== '') {
      if (s.waveState === 'break') this.sfx.play('waveClear');
      else if (s.waveState === 'spawning') this.sfx.play('waveStart');
    } else if (running && this.soundWave === '' && s.waveState === 'spawning') this.sfx.play('waveStart');
    this.soundWave = wave;
    if (this.flares.count > this.soundFlares && running) this.sfx.play('flare');
    this.soundFlares = this.flares.count;
  }

  /** Stage 2d.2: the level-up moment, the same for every hero and every cause. */
  private onLevelUp(h: HeroView, level: number, now: number): void {
    const K = TUNING.client.levelUp;
    for (const r of K.rings) this.pulses.fire(h.x, h.z, K.color, r.r0, r.r1, r.life);
    particleBurst(
      this.particles,
      h.x,
      h.z,
      K.color,
      Math.round(K.sparks * this.fxScale),
      K.sparkSpeed,
      0.8,
      1,
      1.6,
      -0.5,
      Math.random,
    );
    this.sfx.play('levelUp', h.x, h.z);
    setText(this.levelEl, levelToast(h.name, level));
    this.levelEl.hidden = false;
    this.levelUntil = now + K.toastSec * 1000;
  }

  /**
   * Stage 2e.2: a hero cast its ultimate. Everyone gets the toast ("Ana: Meteor"), its sound
   * (mine at full volume) and its cast beat (stage H4v). The rest of each look follows the synced
   * state and the server's events.
   */
  private onUlt(h: HeroView, hero: HeroId, mine: boolean): void {
    this.pulses.fire(h.x, h.z, ELEMENT_COLOR[HEROES[hero].element], 0.3, 2.2, 0.45);
    if (hero === 'tide') this.ultLooks.highTide(h.x, h.z);
    else if (hero === 'zephyr') this.ultLooks.jetStream(h.x, h.z);
    else if (hero === 'surge') {
      this.ultLooks.freeze(h.x, h.z);
      this.freezeCast.x = h.x;
      this.freezeCast.z = h.z;
      this.freezeCast.at = this.clock;
    } else if (hero === 'bastion') this.stage.shake(0.3);
    else if (hero === 'quarry') this.stage.shake(0.6);
    const snd = ultSound(hero);
    if (mine) this.sfx.play(snd);
    else this.sfx.play(snd, h.x, h.z);
    setText(this.ultEl, ultToast(h.name, hero));
    this.ultEl.hidden = false;
    this.ultUntil = performance.now() + TUNING.client.ult.toastSec * 1000;
    debugView().ultToasts++;
  }

  /** Stage 2e.2: the Meteor lands (its look: stage H4v). */
  /** Stage M2: the nearest live Mortar Mage to a new mark, which is the one that cast it. */
  private lobCaster(x: number, z: number): { x: number; z: number } | null {
    const mortars = this.lobCasters;
    mortars.length = 0;
    this.enemies.forEachActive((e) => {
      if (ENEMY_KINDS[e.kind] === 'mortarMage') mortars.push(e);
    });
    return nearestCaster(mortars, x, z);
  }

  /** Stage 6b2: a skeleton lands after falling off the Plateau: a dust ring, pebbles, a thud. */
  private fallLanding(x: number, z: number): void {
    const F = TUNING.client.plateau.fall;
    this.pulses.fire(x, z, F.dustColor, F.dustR0, F.dustR1, F.dustSec);
    const n = Math.max(1, Math.round(F.pebbles * this.fxScale));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 1.2 + Math.random() * 1.8;
      this.particles.emit(
        x,
        0.15,
        z,
        Math.cos(a) * v,
        1.5 + Math.random() * 1.5,
        Math.sin(a) * v,
        0.5,
        Q.rock,
        0.35,
        9,
        1,
      );
    }
    this.sfx.play('plateau.fall', x, z);
    debugView().plateau.falls++;
  }

  /** Stage M2: a lob lands: rings, a spray, the thud, and a shake for a hero inside the blast. */
  private lobImpact(x: number, z: number): void {
    const I = TUNING.client.lob.impact;
    const R = TUNING.enemies.mortarMage.lob.radius;
    this.pulses.fire(x, z, Q.white, 0.3, R * 0.6, I.ringLife * 0.7);
    this.pulses.fire(x, z, TUNING.client.lob.color, 0.4, R, I.ringLife);
    const n = Math.max(1, Math.round(I.sparks * this.fxScale));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 2 + Math.random() * 4;
      this.particles.emit(
        x,
        0.3,
        z,
        Math.cos(a) * v,
        2 + Math.random() * 3,
        Math.sin(a) * v,
        0.6,
        i % 2 ? Q.fire : Q.brightFire,
        0.6,
        9,
        1,
      );
    }
    const d = Math.max(1, Math.round(I.dust * this.fxScale));
    for (let i = 0; i < d; i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.emit(x, 0.2, z, Math.cos(a) * 2, 0.8, Math.sin(a) * 2, 0.9, Q.dust, 1.1, -0.2, 1.5);
    }
    this.sfx.play('lob.hit', x, z);
    const me = this.heroes.get(this.room.sessionId);
    if (me) {
      const amp = lobShake(me.drawX, me.drawZ, x, z);
      if (amp > 0) this.stage.shake(amp);
    }
    debugView().lobsLanded++;
  }

  private meteorImpact(x: number, z: number): void {
    this.ultLooks.meteorImpact(x, z);
    this.sfx.play('ult.meteorHit', x, z);
    debugView().meteorsLanded++;
  }

  /** Stage H4v: the server's events that an ultimate look draws. */
  private ultFx(kind: number, p: readonly number[]): void {
    const [x = 0, z = 0, x2 = 0, z2 = 0] = p;
    if (kind === FX.domeHit) this.ultLooks.domeHit(x, z, x2, z2);
    else if (kind === FX.revived) this.ultLooks.revived(x, z, x2, z2);
    else if (kind === FX.healed) this.ultLooks.healed(x, z, x2, z2);
    else if (kind === FX.flurry) {
      // One blink: a ring where it started, a slash where it lands.
      this.pulses.fire(x, z, Q.air, 0.2, 1.1, 0.25);
      this.ultLooks.slash(x2, z2);
    } else if (kind === FX.reset) {
      this.ultLooks.reset(x, z, x2, z2);
      if (this.nearestHero(x, z) === this.room.sessionId) this.hud.pulseReset();
    }
  }

  private nearestHero(x: number, z: number): string {
    let best = '';
    let d = Infinity;
    for (const [id, h] of this.heroes) {
      const at = (h.drawX - x) ** 2 + (h.drawZ - z) ** 2;
      if (at < d) {
        d = at;
        best = id;
      }
    }
    return best;
  }

  /** Stage H4v: an enemy's ice, from the server's frozen bit. */
  private iceEnemy(e: EnemyEntry, dt: number): void {
    const frozen = (e.fx & ENEMY_FX.frozen) !== 0;
    if (e.unit.kind === 'boss') {
      if (!frozen) return;
      this.ultLooks.frostBoss(e.x, e.z);
      this.marks.glow(e.x, e.z, Q.water);
      return;
    }
    if (!frozen) {
      if (e.iceT >= e.iceDelay) this.ultLooks.shatter(e.x, e.z);
      e.iceT = -1;
      return;
    }
    if (e.iceT < 0) {
      const F = this.freezeCast;
      const spread = TUNING.client.ultLooks.freeze.spreadSec;
      e.iceT = 0;
      e.iceDelay =
        this.clock - F.at < spread
          ? arrivalSec(Math.hypot(e.x - F.x, e.z - F.z), TUNING.ultimates.freeze.radius, spread)
          : 0;
    } else e.iceT += dt;
    if (e.iceT >= e.iceDelay) this.ultLooks.ice(e.x, e.z, (e.iceT - e.iceDelay) / 0.2, e.scale);
  }

  private showFlash(): void {
    const a = Math.round(this.ultLooks.screen * 100) / 100;
    if (a === this.flashShown) return;
    this.flashShown = a;
    this.screenFlash.style.opacity = String(a);
  }

  /** M in game (stage 1g.2): shows "Sound off" / "Sound on" for a moment. */
  showMute(muted: boolean): void {
    this.soundEl.textContent = muted ? 'Sound off (M)' : 'Sound on (M)';
    this.soundEl.hidden = false;
    this.soundUntil = performance.now() + TUNING.client.sound.bannerSec * 1000;
  }

  /** V in game (stage 3f): shows the camera's name for a moment, in the sound banner's place. */
  showCamera(mode: CameraMode): void {
    this.soundEl.textContent = mode === 'overview' ? 'Camera: Overview (V)' : 'Camera: Close (V)';
    this.soundEl.hidden = false;
    this.soundUntil = performance.now() + TUNING.client.sound.bannerSec * 1000;
  }

  /** Who my camera follows while I am dead (stage 1f.2); `step` 1 is a click or Tab. */
  private updateSpectate(s: RoomState, myId: string, step: 0 | 1): void {
    const dead = spectating(this.myStatus) && s.phase === 'running';
    if (!dead) {
      this.spectateId = null;
      show(this.spectateEl, false);
      debugView().spectating = '';
      return;
    }
    let n = 0;
    s.heroes.forEach((h, id) => {
      const c = this.spectatePool[n];
      if (!c || id === myId) return;
      n++;
      const e = this.heroes.get(id);
      c.id = id;
      c.name = h.name;
      c.color = s.players.get(id)?.color ?? 0;
      c.x = e?.drawn ? e.drawX : h.x;
      c.z = e?.drawn ? e.drawZ : h.z;
      c.standing = h.status === 'standing';
    });
    this.spectateId = nextSpectate(
      this.spectatePool,
      n,
      this.spectateId,
      step,
      this.stage.focusX,
      this.stage.focusZ,
    );
    const target = this.spectateId ? (s.heroes.get(this.spectateId)?.name ?? null) : null;
    const flareLeft = canSendFlare({
      status: this.myStatus,
      phase: s.phase,
      paused: this.paused,
      cooldownLeft: flareCooldownLeft(performance.now(), this.lastFlareAt, TUNING.flare.cooldownSec),
    });
    setText(this.spectateEl, spectateLine(target, flareLeft));
    show(this.spectateEl, true);
    debugView().spectating = target ?? '';
  }

  private cycleSpectate(): void {
    this.updateSpectate(this.room.state, this.room.sessionId, 1);
  }

  /** A right click, in any state (2a.2): a flare where the mouse points (the server checks it). */
  private sendFlare(): void {
    const now = performance.now();
    const gate = {
      status: this.myStatus,
      phase: this.phase,
      paused: this.paused,
      cooldownLeft: flareCooldownLeft(now, this.lastFlareAt, TUNING.flare.cooldownSec),
    };
    if (this.dropped) return;
    if (!canSendFlare(gate)) {
      if (flareRefusedByCooldown(gate)) this.flareHintUntil = now + TUNING.pause.hintSec * 1000;
      return;
    }
    this.updateAim();
    this.room.send(MSG.flare, { x: this.aim.x, z: this.aim.z });
    this.lastFlareAt = performance.now();
    this.updateSpectate(this.room.state, this.room.sessionId, 0);
  }

  /** My Crate slot and flak (stage 1d.2). */
  private onMyPowerUps(me: HeroView, now: number): void {
    const v = this.hudView;
    if (me.crate !== '' && this.myCrate === '') {
      this.sfx.play('crate');
      v.pickupMsg = pickupBanner(me.crate);
      this.pickupUntil = now + TUNING.client.pickups.bannerSec * 1000;
    }
    // Used (or lost on going down): the "Press R" banner goes too.
    if (me.crate === '') v.pickupMsg = '';
    this.myCrate = me.crate;
    this.myArmed = me.armed;
    this.myStanding = me.status === 'standing';
    v.crate = me.crate;
    v.armed = me.armed;
    v.ammo = me.ammo;
    v.flakT = me.flakT;
    v.ampT = me.ampT;
  }

  /** A new combo fused: the popup, the flash, the shake and both casters cheer (stage 1c.2). */
  private onFuse(s: RoomState, kind: ComboId, x: number, z: number, nameA: string, nameB: string): void {
    const t = popupText(kind, nameA, nameB, this.myName);
    const v = this.hudView;
    v.popTitle = t.title;
    v.popLine = t.line;
    v.popGlow = COMBOS[kind].colors[0];
    v.popT = 0;
    emitFuse(this.particles, x, z, kind, Math.random);
    this.sfx.play('fuse');
    this.stage.shake(TUNING.client.combo.shake);
    // Names are unique in a room (the duplicate suffix); a caster who left simply doesn't cheer.
    s.heroes.forEach((h, id) => {
      if (h.name === nameA || h.name === nameB) this.heroes.get(id)?.unit.cheer();
    });
  }

  /** Something a hero just did: its animation, and the placeholder effect for an E. */
  /**
   * Stage V1a: where this patch can heal: rains not yet fused, Deluges, and Mending waves cast
   * now (found before the hero loop, so a hero listed before Tide counts too).
   */
  private findHealPlaces(s: RoomState): void {
    this.rainSpots.length = 0;
    this.delugeSpots.length = 0;
    this.mendSpots.length = 0;
    s.zones.forEach((z) => {
      if (z.zone === 'rain' && !z.fused) this.rainSpots.push(z);
    });
    s.combos.forEach((c) => {
      if (c.kind === 'deluge') this.delugeSpots.push(c);
    });
    s.heroes.forEach((h, id) => {
      const e = this.heroes.get(id);
      if (e && h.hero === 'tide' && h.act === 'e' && h.actSeq !== e.lastActSeq) this.mendSpots.push(h);
    });
  }

  /** Stage V1a: a hero's health rose: pluses if one of the heals that show them did it. */
  private onHealed(id: string, h: HeroView): void {
    const r = TUNING.heroes.tide.utility.radius;
    if (this.mendSpots.some((c) => (h.x - c.x) ** 2 + (h.z - c.z) ** 2 <= r * r))
      this.healPluses.burst(h.x, h.z);
    else if (inHealArea(h, this.rainSpots, this.delugeSpots)) this.healPluses.hero(id, h.x, h.z);
  }

  /** Stage V1a: dust where a station of a Spike line breaks the ground. */
  private spikeErupt(x: number, z: number): void {
    const n = Math.max(1, Math.round(TUNING.client.spikeLine.dust * this.qScale));
    particleBurst(this.particles, x, z, Q.dust, n, 2.6, 0.7, 0.7, 1, 4, Math.random);
  }

  private onAct(e: HeroEntry, h: HeroView, mine: boolean): void {
    if (!isHeroAct(h.act)) return;
    const act = h.act;
    e.unit.act(act);
    // Stage 1g.2: my own act at full volume, another hero's by distance.
    const el = HEROES[h.hero].element;
    const snd =
      act === 'attack'
        ? attackSound(h.hero)
        : act === 'q'
          ? (`q.${el}` as const)
          : act === 'e'
            ? 'e'
            : act === 'gun'
              ? 'gun'
              : act === 'rocket'
                ? 'rocket'
                : act === 'magnet'
                  ? 'magnet'
                  : null;
    if (snd) {
      if (mine) this.sfx.play(snd);
      else this.sfx.play(snd, h.x, h.z);
    }
    if (act === 'u' && isHeroId(h.hero)) this.onUlt(h, h.hero, mine);
    if (act === 'r' && h.hp > e.hp + 1e-3) {
      // Steroids: a green pulse and sparks (stage 1d.2).
      const k = TUNING.client.pickups;
      this.pulses.fire(h.x, h.z, k.steroidsColor, 0.4, 2.2, 0.6);
      emitSteroids(this.particles, h.x, h.z, Math.random);
    }
    if (act !== 'e') return;
    if (h.hero === 'ember') {
      // Flame step: puffs at both ends; another player's hero jumps instead of sliding.
      this.pulses.fire(e.lastX, e.lastZ, ELEMENT_COLOR.fire, 0.3, 1.4, 0.45);
      this.pulses.fire(h.x, h.z, ELEMENT_COLOR.fire, 0.3, 1.6, 0.5);
      if (!mine) e.buf.clear();
    } else if (h.hero === 'tide') {
      this.pulses.fire(h.x, h.z, ELEMENT_COLOR.water, 0.5, heroKit('tide').utility.radius, 0.7);
    } else if (h.hero === 'bastion') {
      this.pulses.fire(h.x, h.z, ELEMENT_COLOR.earth, 0.5, heroKit('bastion').utility.tauntRadius, 0.6);
    } else if (h.hero === 'brand') {
      // Charge (2c.3): a fire puff where it starts; the dash trail follows while it runs.
      this.pulses.fire(h.x, h.z, ELEMENT_COLOR.fire, 0.3, 1.4, 0.45);
    } else if (h.hero === 'quarry') {
      // Spike line (2c.3): earth chips burst up along the aim, from Quarry out to its length.
      emitSpikeLine(this.particles, h.x, h.z, h.facing, Math.random);
      this.spikeLines.fire(h.x, h.z, h.facing);
      if (mine) this.stage.shake(TUNING.client.spikeLine.shake);
      debugView().spikeBursts++;
    } else if (h.hero === 'surge') {
      this.pulses.fire(h.x, h.z, ELEMENT_COLOR.water, 0.3, 1.5, 0.5);
    }
  }

  /** The body I am reviving by standing next to it (P1a): the nearest downed or dead hero within reach. */
  private findReviveTarget(s: RoomState, myId: string): void {
    const v = this.hudView;
    v.canRevive = '';
    v.revivingFrac = 0;
    v.revivedFrac = this.heroes.get(myId)?.reviveProgress ?? 0;
    const me = s.heroes.get(myId);
    if (!me || me.status !== 'standing') return;
    let bestD = TUNING.revive.radius ** 2;
    s.heroes.forEach((h, id) => {
      if (id === myId || h.status === 'standing') return;
      const d = (h.x - me.x) ** 2 + (h.z - me.z) ** 2;
      if (d <= bestD) {
        bestD = d;
        v.canRevive = h.name;
        v.revivingFrac = this.heroes.get(id)?.reviveProgress ?? 0;
      }
    });
  }

  private reconcileMe(h: HeroView): void {
    if (isHeroId(h.hero) && h.hero !== this.myHero) {
      this.myHero = h.hero;
      this.predictor.setHero(h.hero);
    }
    // Stage 2c.3: Mist speeds the predicted E cooldown, as it does on the server.
    this.predictor.setAuras(h.auras);
    // Stage 3d: amphetamines speed my predicted walk, as on the server.
    this.predictor.setAmp(h.ampT);
    // Stage H4b: in a Flurry the server moves me; nothing is predicted.
    const flurry = inFlurry(h.hero, h.status, h.ultT);
    const back = this.myFlurry && !flurry;
    this.myFlurry = flurry;
    this.flurryAt.x = h.flurryX;
    this.flurryAt.z = h.flurryZ;
    if (flurry || back) this.predictor.reset(h.x, h.z);
    if (flurry) {
      this.predictor.reconcile(h.x, h.z, h.lastSeq, h.eCd);
      this.predictor.reset(h.x, h.z);
    } else if (h.status !== 'standing') {
      this.predictor.reset(h.x, h.z);
    } else if (this.myStatus !== 'standing') {
      // Run start or just revived: start predicting from the server position.
      this.predictor.reset(h.x, h.z);
      this.predictor.reconcile(h.x, h.z, h.lastSeq, h.eCd);
      this.stage.snapCamera(h.x, h.z);
    } else {
      this.predictor.reconcile(h.x, h.z, h.lastSeq, h.eCd);
    }
    this.myStatus = h.status;
  }

  private sendInput(): void {
    const inp = this.input;
    // In a Flurry no cast is sent and nothing is predicted.
    const standing = this.myStatus === 'standing' && !this.myFlurry;
    this.controls.keys.move(this.move);
    inp.seq = this.seq.next();
    inp.moveX = this.move.x;
    inp.moveZ = this.move.z;
    inp.aimX = this.aim.x;
    inp.aimZ = this.aim.z;
    inp.attack = this.controls.attack.take();
    inp.qHeld = standing && this.controls.cast.qHeld;
    inp.cast = this.controls.cast.take(
      standing,
      this.predictor.eReady(),
      canSendR(this.myStatus ?? 'standing', this.myCrate, this.myArmed),
      // Stage 2e.2: Space only when the server would take it (level 3, off cooldown).
      canCastUlt(this.myStatus ?? 'dead', this.myLevel, this.myUCd),
      // Stage 3b: G only when the cue shows (the server's own overcharge check).
      this.ocReady,
    );
    this.room.send(MSG.input, inp);
    if (standing) this.predictor.applyInput(inp.seq, inp.moveX, inp.moveZ, inp.cast, inp.aimX, inp.aimZ);
    this.sinceSend = 0;
  }

  // ---- frame ----

  private frame(t: number): void {
    this.fps?.frame(t - this.lastFrame, this.hudView.horde, this.tierName);
    const report = this.perf.frame(
      t - this.lastFrame,
      // A pause counts like the lobby: the report window restarts (stage 1b.3).
      this.phase === 'running' && !this.paused,
      this.tierName,
      this.canvas.width,
      this.canvas.height,
      this.stage.renderer.getPixelRatio(),
    );
    if (report && !this.dropped) this.room.send(MSG.perf, report);
    const frameDt = Math.min(0.1, (t - this.lastFrame) / 1000);
    const now = performance.now();
    this.lastFrame = t;
    // Paused: the camera and the page keep working, but every animation and effect is frozen.
    const paused = this.paused;
    const dt = paused ? 0 : frameDt;
    if (this.menu.isOpen) {
      if (this.phase !== 'running') this.menu.close();
      else this.menu.refresh(paused, this.pauseCooldownSec());
    }
    this.hitFx.beginFrame(this.fxScale, paused);
    this.sfx.setPaused(paused);
    this.sfx.setListener(this.stage.focusX, this.stage.focusZ);
    if (!this.soundEl.hidden && now >= this.soundUntil) this.soundEl.hidden = true;
    if (!this.levelEl.hidden && now >= this.levelUntil) this.levelEl.hidden = true;
    if (!this.ultEl.hidden && now >= this.ultUntil) this.ultEl.hidden = true;
    if (!this.repairEl.hidden && now >= this.repairUntil) this.repairEl.hidden = true;
    if (this.powerUps.landed > this.soundShells) this.sfx.play('mortar');
    this.soundShells = this.powerUps.landed;
    if (this.hudView.pickupMsg && now >= this.pickupUntil) this.hudView.pickupMsg = '';
    if (this.hudView.bossMsg && now >= this.bossUntil) this.hudView.bossMsg = '';
    const renderTime = now - TUNING.client.interpDelayMs;
    const myId = this.room.sessionId;

    this.updateAim();

    // One input per server tick.
    this.sendAcc += dt;
    this.sinceSend += dt;
    let sends = 0;
    while (this.sendAcc >= TICK && sends < 3) {
      this.sendAcc -= TICK;
      if (this.myStatus && !paused && !this.dropped) this.sendInput();
      sends++;
    }
    if (this.sendAcc > TICK) this.sendAcc = 0;

    // Heroes: mine predicted, the others interpolated.
    let meX = 0;
    let meZ = 0;
    // Stage 3l: in Overview, bigger glowing hero rings, red enemy dots and ×3 flares.
    const overview = this.stage.cameraMode === 'overview';
    this.flares.setOverview(overview);
    for (const [id, h] of this.heroes) {
      h.unit.setOverview(overview);
      if (id === myId && h.status === 'standing' && !paused && !this.myFlurry) {
        this.controls.keys.move(this.move);
        this.predictor.decay(dt);
        this.predictor.renderPos(this.drawPos, this.sinceSend, this.move.x, this.move.z);
        this.predictor.setFacingFromAim(this.aim.x, this.aim.z);
        h.unit.setDashing(this.predictor.dashing || h.dashing);
        h.unit.update(dt, this.drawPos.x, this.drawPos.z, this.predictor.facing, h.status);
        meX = this.drawPos.x;
        meZ = this.drawPos.z;
        h.drawX = meX;
        h.drawZ = meZ;
        h.drawn = true;
      } else if (h.buf.sample(id === myId ? Infinity : renderTime, this.sample)) {
        h.unit.setDashing(h.dashing);
        h.unit.update(dt, this.sample.x, this.sample.z, this.sample.facing, h.status);
        h.drawX = this.sample.x;
        h.drawZ = this.sample.z;
        h.drawn = true;
        if (id === myId) {
          meX = this.sample.x;
          meZ = this.sample.z;
        }
      }
    }

    this.updateDownedLooks(overview);

    const rings = debugView().auraRings;
    const motifs = debugView().motifs;
    rings.length = 0;
    motifs.length = 0;
    for (const h of this.heroes.values()) {
      const style = h.unit.auraShown;
      if (style) {
        rings.push(style);
        motifs.push(h.unit.motif);
      }
    }

    let n = 0;
    let telegraphs = 0;
    const kinds = this.kindCount;
    kinds.rusher = kinds.brute = kinds.ranged = kinds.boss = 0;
    this.enemyDots.begin();
    this.marks.begin();
    // Stage V1c: where the fused zones are (as drawn last frame), and Deluge's ring under heroes.
    this.comboSpotCount = 0;
    this.combos.forEachActive(this.addComboSpot);
    for (const h of this.heroes.values()) {
      if (!h.drawn || h.status !== 'standing') continue;
      for (let i = 0; i < this.comboSpotCount; i++) {
        const c = this.comboSpots[i]!;
        if (c.kind !== 'deluge' || !inComboDisc(Math.hypot(h.drawX - c.x, h.drawZ - c.z))) continue;
        this.marks.healRing(h.drawX, h.drawZ);
        break;
      }
    }
    // Inferno's ring of fire and Flurry's halo and return ring, while they run (stage H4v).
    this.ultLooks.begin();
    for (const h of this.heroes.values()) {
      if (!(h.ultT > 0) || !h.drawn || h.status !== 'standing') continue;
      if (h.unit.hero === 'brand')
        this.ultLooks.inferno(h.drawX, h.drawZ, TUNING.ultimates.inferno.durationSec - h.ultT);
      else if (h.unit.hero === 'gale') this.ultLooks.flurry(h.drawX, h.drawZ, h.flurryX, h.flurryZ);
    }
    this.enemies.forEachActive((e) => {
      if (!e.buf.sample(renderTime, this.sample)) return;
      e.x = this.sample.x;
      e.z = this.sample.z;
      if (e.state !== 'telegraph') this.enemyDots.add(e.x, e.z);
      let facing = this.sample.facing;
      if (e.state !== 'telegraph') {
        facing += this.markEnemy(e);
        this.iceEnemy(e, dt);
      }
      e.unit.update(dt, e.x, e.z, facing, e.state, e.hp, e.maxHp, e.scale, e.fx);
      if (e.unit.slamLanded) {
        e.unit.slamLanded = false;
        const k = TUNING.client.enemies.slam;
        this.pulses.fire(e.x, e.z, k.color, 0.6, TUNING.enemies.boss.slam.radius, k.shockLife);
        this.stage.shake(k.shake);
        this.sfx.play('bossSlam', e.x, e.z);
      }
      if (e.unit.fall.landed) this.fallLanding(e.x, e.z);
      if (e.state === 'telegraph') telegraphs++;
      else kinds[e.unit.kind]++;
      const a = this.aimTargets[n++];
      if (a) {
        a.x = e.x;
        a.z = e.z;
        a.targetable = e.state !== 'spawning' && e.state !== 'telegraph';
        a.e = e;
      }
    });
    this.enemyDots.end(overview);
    this.enemies.update(dt);
    this.enemies.forEachDying((e) => e.unit.updateDying(dt));

    let bold = 0;
    this.bolts.forEachActive((b) => {
      if (!b.buf.sample(renderTime, this.sample)) return;
      const { x, z } = this.sample;
      b.sprite.place(x, z, b.dirX, b.dirZ);
      if (!b.sprite.bold) return;
      bold++;
      if (paused) return;
      b.sprite.animate(this.clock);
      emitBoltTrail(this.particles, b.sprite.element, x, z, this.clock, dt, this.qScale, Math.random);
    });
    debugView().boldBolts = Math.max(debugView().boldBolts, bold);
    this.enemyBolts.forEachActive((b) => {
      if (b.buf.sample(renderTime, this.sample)) b.sprite.place(this.sample.x, this.sample.z, b.dirX, b.dirZ);
    });
    const dv = debugView();
    dv.telegraphs = telegraphs;
    dv.enemyKinds = kinds;
    dv.enemyBolts = this.enemyBolts.activeCount;

    const standingNow = this.myStatus === 'standing';
    let nz = 0;
    this.lookLights.begin();
    this.zones.forEachActive((z, id) => {
      // Paused: the time left stays at the last patch's value.
      if (paused) z.at = now;
      const left = z.remaining - (now - z.at) / 1000;
      const age = TUNING.zones.durationSec - left;
      const step = paused ? 0 : dt;
      z.look.update(z.x, z.z, age, left, z.fused, step, this.clock);
      const op = lookOpacity(left, z.fused);
      if (op > 0) {
        this.zoneEmitted += emitZone(this.particles, z.zone, z.x, z.z, step, this.qScale * op, Math.random);
        this.zoneLight(z, age, op);
      }
      const c = this.cueZones[nz];
      if (!c) return;
      c.id = id;
      c.x = z.x;
      c.z = z.z;
      c.element = z.el;
      c.owner = z.owner;
      c.fused = z.fused;
      c.remaining = left;
      this.cueDiscs[nz] = z.cue;
      nz++;
    });

    // The combo-ready cue: the Q slot glow, "Q now" and the gold ring (stage 1c.2).
    this.clock += dt;
    const cm = this.cueMe;
    cm.id = myId;
    cm.x = meX;
    cm.z = meZ;
    cm.element = HEROES[this.myHero].element;
    cm.standing = standingNow;
    cm.qReady = this.hudView.qCd <= 1e-9;
    cm.paused = paused;
    for (let i = 0; i < nz; i++) this.cueDiscs[i]!.setCue(isCueZone(this.cueZones[i]!, cm), this.clock);
    const cue = comboCue(this.cueZones, nz, cm).combo;
    this.hudView.cue = cue;
    debugView().cue = cue ?? '';

    this.combos.forEachActive((c) => {
      if (paused) c.at = now;
      if (!c.buf.sample(renderTime, this.sample)) return;
      const { x, z } = this.sample;
      const left = c.remaining - (now - c.at) / 1000;
      const step = paused ? 0 : dt;
      const kind = c.look.kind;
      c.look.update(x, z, c.dirX, c.dirZ, left, step, this.clock);
      emitComboLook(this.particles, kind, x, z, c.dirX, c.dirZ, left, step, this.qScale, Math.random);
      const light = TUNING.client.comboLooks.lights[kind] ?? 0;
      const age = TUNING.combos.zone.lifeSec - left;
      if (light > 0 && left > 0) this.lookLights.long(x, 1.5, z, COMBOS[kind].colors[0], light, age);
    });
    if (!this.citadelOnNow)
      emitBrazier(this.particles, dt, this.fxScale, Math.random, this.hold.x, this.hold.z);
    this.holdMarker.update(
      this.nextHoldOn,
      this.nextHold.x,
      this.nextHold.z,
      groundY(this.nextHold.x, this.nextHold.z),
      this.clock,
    );
    this.citadelView.update(
      this.citadelOnNow,
      this.citadelFrac,
      dt,
      this.particles,
      this.fxScale,
      Math.random,
    );
    if (this.citadelOnNow && this.fireRingOn)
      this.citadelView.fireRing(dt, this.particles, this.fxScale, Math.random);
    this.marks.end();
    this.lookLights.end(paused ? 0 : dt);
    this.strikes.update(paused ? 0 : dt);
    // Stage V1a: a rain and a Deluge scatter pluses over their ground.
    const healDt = paused ? 0 : dt;
    for (const c of this.rainSpots)
      this.healPluses.area(c.x, c.z, TUNING.zones.radius, this.clock, healDt, Math.random);
    for (const c of this.delugeSpots)
      this.healPluses.area(c.x, c.z, TUNING.combos.zone.radius, this.clock, healDt, Math.random);
    this.healPluses.update(healDt);
    this.spikeLines.update(healDt);
    debugView().healPluses = this.healPluses.spawned;
    debugView().spikeLines = this.spikeLines.fired;
    this.waves.update(paused ? 0 : dt);
    this.cues.step(this.particles, paused ? 0 : dt, this.fxScale, Math.random);
    this.particles.setViewHeight(this.canvas.height);
    this.particles.update(dt);
    if (this.hudView.popT >= 0) {
      this.hudView.popT += dt;
      if (this.hudView.popT > TUNING.client.combo.popupSec) this.hudView.popT = -1;
    }
    this.pulses.update(dt);
    this.walls.forEachActive((w) => {
      if (paused) w.at = now;
      w.wall.update(dt, w.remaining - (now - w.at) / 1000);
    });
    this.lobs.forEachActive((l) => {
      if (paused) l.at = now;
      l.mesh.update(l.remaining - (now - l.at) / 1000, this.clock, dt, this.particles, this.qScale);
    });
    this.ults.forEachActive((u) => {
      if (paused) u.at = now;
      const left = u.remaining - (now - u.at) / 1000;
      if (u.mesh.update(left, this.clock, dt, this.particles, this.qScale))
        this.ultLooks.pillarDust(u.x, u.z);
    });
    this.ultLooks.end(dt, this.clock);
    this.showFlash();
    this.powerUps.update(dt, now, paused, this.clock);
    this.turretsView.update(this.room.state, this.heroAt);

    // Reticle, aim line and the aim-assist target (same rule as the server).
    const standing = this.myStatus === 'standing';
    this.reticle.setVisible(standing);
    this.reticle.setMortar(standing && this.myArmed === 'mortar');
    if (standing) {
      const range =
        this.myArmed === 'gun'
          ? TUNING.pickups.gun.range
          : this.myArmed === 'rockets'
            ? TUNING.pickups.rockets.range
            : assistRange(this.myHero, TUNING);
      this.reticle.update(meX, meZ, this.aim.x, this.aim.z, range);
      const i =
        TUNING.aim.assistOn && this.settings.assist
          ? assistTarget(
              meX,
              meZ,
              this.aim.x,
              this.aim.z,
              range,
              TUNING.aim.assistCone,
              this.aimTargets,
              n,
              // Stage 6a: cliffs don't block shots or the assist.
              upList(this.solids),
            )
          : -1;
      const tgt = i >= 0 ? this.aimTargets[i] : undefined;
      this.reticle.setTarget(!!tgt, tgt?.x, tgt?.z);
    }

    // Q preview: where the zone would land, dim while Q cools down.
    const qHeld = standing && !paused && !this.myFlurry && this.controls.cast.qHeld;
    if (qHeld) {
      clampCast(meX, meZ, this.aim.x, this.aim.z, TUNING.zones.castRange, this.castPos);
      this.preview.show(
        this.castPos.x,
        this.castPos.z,
        HEROES[this.myHero].element,
        this.hudView.qCd <= 1e-9,
      );
    } else this.preview.hide();
    debugView().qPreview = this.preview.visible;

    // Stage 3f: Overview fits the ring, or every drawn hero when one is farther out, above the
    // kit bar (measured twice a second: its height changes with the hero and the window).
    if (now >= this.hudBandAt) {
      this.hudBandAt = now + TUNING.client.camera.overview.hudMeasureMs;
      const top = this.hud.kitTop();
      if (!Number.isNaN(top))
        this.stage.setHudBand(
          this.canvas.getBoundingClientRect().bottom - top + TUNING.client.camera.overview.hudGapPx,
        );
    }
    this.stage.setCameraFit(fitRadiusFor(farthestDrawn(this.heroes.values()), TUNING, this.layout.ring));
    // Dead: follow the spectated teammate; with nobody standing the camera holds (1f.2).
    const spec = this.spectateId ? this.heroes.get(this.spectateId) : undefined;
    if (spec?.drawn) this.stage.follow(spec.drawX, spec.drawZ, frameDt);
    else if (this.myStatus && !spectating(this.myStatus)) {
      // Stage H4b: during my Flurry the camera holds on the cast point.
      if (this.myFlurry) this.stage.follow(this.flurryAt.x, this.flurryAt.z, frameDt);
      else this.stage.follow(meX, meZ, frameDt);
    }
    const cv = debugView().camera;
    cv.mode = this.stage.cameraMode;
    cv.fitRadius = this.stage.cameraFit;
    cv.dist = this.stage.cameraDist;
    cv.reserve = this.stage.cameraReserve;
    cv.aimX = this.aim.x;
    cv.aimZ = this.aim.z;
    this.projectHold();
    this.updateAlerts(myId, paused);

    // Name tags over every hero and flare (after the camera moved).
    this.tags.begin();
    for (const h of this.heroes.values()) {
      if (h.drawn)
        this.tags.place(
          h.drawX,
          groundY(h.drawX, h.drawZ) + h.unit.tagHeight,
          h.drawZ,
          h.name,
          h.color,
          h.dim,
          h.level,
        );
    }
    this.flares.update(now, paused, this.clock, this.tags);
    this.tags.end();
    if (now >= this.minimapAt) {
      this.minimapAt = now + 1000 / TUNING.client.minimap.hz;
      this.drawMinimap(myId);
    }
    debugView().tags = this.tags.shown;
    const nv = debugView().numbers;
    nv.live = this.dmgNums.update(now / 1000);
    nv.spawned = this.dmgNums.pool.spawned;
    nv.dealt = this.dmgNums.counts.dealt;
    nv.taken = this.dmgNums.counts.taken;
    nv.healed = this.dmgNums.counts.healed;
    nv.cap = this.dmgNums.pool.cap;
    nv.last = this.dmgNums.last;
    if (this.dropped) {
      const left = Math.max(0, Math.ceil((this.droppedUntil - now) / 1000));
      setText(this.dropEl, `Connection lost, reconnecting… ${left} s`);
    }
    const v = this.hudView;
    v.outsideRing = Math.hypot(meX, meZ) > this.layout.ring.radius;
    v.qHeld = qHeld;
    v.paused = paused;
    v.pausedBy = this.pausedBy;
    v.myName = this.myName;
    v.pauseHintSec = now < this.pauseHintUntil ? pauseCooldownLeft(now, this.pauseBlockedUntil) : 0;
    v.flareHintSec =
      now < this.flareHintUntil ? flareCooldownLeft(now, this.lastFlareAt, TUNING.flare.cooldownSec) : 0;
    this.hud.update(v);
    this.stage.render(dt);
    const dbg = debugView();
    dbg.drawCalls = this.stage.drawCalls;
    dbg.particles = this.particles.alive();
    dbg.zoneParticles = this.zoneEmitted;
    const lk = dbg.looks;
    const mk = this.marks.counts();
    lk.stars = mk.stars;
    lk.starsSeen = Math.max(lk.starsSeen, mk.stars);
    lk.chevrons = mk.chevrons;
    lk.glows = mk.glows;
    lk.bolts = this.strikes.fired;
    lk.waves = this.waves.fired;
    lk.parts.length = 0;
    this.zones.forEachActive((z) => lk.parts.push(`${z.zone}:${z.look.parts().join('+')}`));
    dbg.comboParts.length = 0;
    this.combos.forEachActive((c) => dbg.comboParts.push(`${c.look.kind}:${c.look.parts().join('+')}`));
    const cmk = this.marks.comboCounts();
    for (const k of Object.keys(cmk) as (keyof typeof cmk)[])
      dbg.comboMarks[k] = Math.max(dbg.comboMarks[k], cmk[k]);
    const seen = dbg.ultSeen;
    for (const [k, n] of Object.entries(this.ultLooks.counts()))
      seen[k] = Math.max(seen[k] ?? 0, n as number);
    seen.screen = Math.max(seen.screen ?? 0, this.ultLooks.screen);
    dbg.ultParts.length = 0;
    this.ults.forEachActive((u) => dbg.ultParts.push(`${u.kind}:${u.mesh.parts().join('+')}`));
    const snd = dbg.sound;
    snd.state = this.sfx.state;
    snd.played = this.sfx.played;
    snd.fromFile = this.sfx.fromFile;
  }

  /** Stage H3v: a zone was just cast: the impact plays now, as the server hits. */
  private zoneCast(zone: ZoneId, el: Element, x: number, z: number): void {
    const R = TUNING.zones.radius;
    this.pulses.fire(x, z, Q.white, 0.5, R * 1.2, 0.3);
    this.pulses.fire(x, z, ELEMENT_COLOR[el], 0.3, R * 1.4, 0.55);
    const shake = castBeat(zone, this.particles, this.lookLights, x, z, this.qScale);
    if (shake > 0) this.stage.shake(shake);
  }

  /** Stage H3v: a Rockfall rock hit the ground. */
  private rockLanded(x: number, z: number): void {
    this.pulses.fire(x, z, Q.dust, 0.2, 1.3, 0.35);
    for (let i = particleCount(14, this.qScale); i > 0; i--) {
      const a = i * 2.39996;
      this.particles.emit(x, 0.3, z, Math.cos(a) * 3, 1.5, Math.sin(a) * 3, 0.7, Q.dust, 0.7, 5, 1.5);
    }
    this.stage.shake(TUNING.client.qLooks.rockShake);
  }

  /** The zones that light their surroundings while they last. */
  private zoneLight(z: ZoneEntry, age: number, op: number): void {
    const k = TUNING.client.qLooks.lights[z.zone];
    if (k <= 0) return;
    const flicker = z.zone === 'fire' ? 0.85 + 0.15 * Math.sin(this.clock * 9) : 1;
    this.lookLights.long(z.x, 1.3, z.z, ELEMENT_COLOR[z.el], k * op * flicker, age);
  }

  /**
   * Stage H3v: the marks over one enemy: stars while stunned and Rockfall's chevron (both from the
   * server's bits), and the glow inside a fire zone. Returns Cyclone's display-only turn (rad).
   */
  private markEnemy(e: EnemyEntry): number {
    // A frozen skeleton has its ice instead of stars.
    if (e.fx & ENEMY_FX.stunned && !(e.fx & ENEMY_FX.frozen)) this.marks.stars(e.x, e.z, this.clock);
    this.markAt.x = e.x;
    this.markAt.z = e.z;
    this.markAt.glow = 0;
    this.markAt.turn = 0;
    this.zones.forEachActive(this.insideZone);
    this.markCombo(e);
    if (this.markAt.glow === 0 && this.ultLooks.inInferno(e.x, e.z)) this.markAt.glow = Q.fire;
    if (this.markAt.glow !== 0) this.marks.glow(e.x, e.z, this.markAt.glow);
    return this.markAt.turn;
  }

  private readonly markAt = { x: 0, z: 0, glow: 0, turn: 0 };

  /**
   * Stage V1c: what the combos put on one enemy. Inside a Landslide the amber weak point stands in
   * for Rockfall's chevron.
   */
  private markCombo(e: EnemyEntry): void {
    const boss = e.unit.kind === 'boss';
    const m = comboMark(e.fx, e.x, e.z, this.comboSpots, this.comboSpotCount, boss);
    if (m & MARK.weak) this.marks.weak(e.x, e.z, this.clock);
    else if (e.fx & ENEMY_FX.vulnerable) this.marks.chevron(e.x, e.z);
    if (m & MARK.white) this.marks.glow(e.x, e.z, Q.white);
    if (m & MARK.mud) this.marks.mud(e.x, e.z);
    if (m & MARK.drag) this.marks.drag(e.x, e.z);
    // One coloured glow per enemy: a Q zone's (set above) wins.
    if (m & MARK.red) this.markAt.glow ||= Q.red;
    if (m & MARK.orange) this.markAt.glow ||= Q.fire;
    if (m & MARK.turn) this.markAt.turn = this.clock * TUNING.client.comboLooks.enemyTurn;
  }

  private readonly addComboSpot = (c: ComboEntry): void => {
    // A line and a burst put nothing on units by position.
    if (COMBOS[c.look.kind].shape !== 'zone') return;
    const spot = this.comboSpots[this.comboSpotCount];
    if (!spot) return;
    spot.kind = c.look.kind;
    spot.x = c.look.x;
    spot.z = c.look.z;
    this.comboSpotCount++;
  };

  /** Stage V1c: a Hurricane ends and throws everything out. */
  private hurricaneThrow(x: number, z: number): void {
    const R = TUNING.combos.zone.radius;
    this.pulses.fire(x, z, Q.air, 1, R * 1.15, 0.5);
    const n = particleCount(40, this.qScale);
    particleBurst(this.particles, x, z, Q.white, n, 7, 0.5, 0.5, 0.6, 2, Math.random);
    this.stage.shake(TUNING.client.comboLooks.throwShake);
    debugView().hurricaneThrows++;
  }

  /** One function for every enemy and zone, so the frame loop allocates nothing. */
  private readonly insideZone = (z: ZoneEntry): void => {
    const m = this.markAt;
    const r = TUNING.zones.radius;
    if (z.fused || (m.x - z.x) ** 2 + (m.z - z.z) ** 2 > r * r) return;
    if (z.zone === 'flashpoint') m.glow = Q.red;
    else if (z.zone === 'fire') m.glow ||= Q.fire;
    else if (z.zone === 'air') m.turn = this.clock * TUNING.client.qLooks.enemyTurn;
  };

  /** Where the hold point is on the canvas, for the Playwright tests (read-only). */
  /** Stage P1b (point 10): a hit on the citadel: the bar flashes and shakes, and the horn may sound. */
  private onCitadelHit(): void {
    this.citadelBar.flash(this.stage.shakeOn);
    debugView().alerts.barFlashes = this.citadelBar.flashes;
    const tier = citadelHorn(this.citadelFrac, this.hornAt, this.hornTier, this.clock);
    if (tier === 0) return;
    this.hornAt = this.clock;
    this.hornTier = tier;
    const name = tier === 3 ? 'citadel.hornCritical' : tier === 2 ? 'citadel.hornUrgent' : 'citadel.horn';
    this.sfx.play(name);
    debugView().alerts.horns[tier - 1]!++;
  }

  /**
   * Stage P1b (points 11 and 12), every frame: the grey screen while I am downed, an edge marker
   * for each downed teammate off screen, and each downed hero's heartbeat in its last 5 s.
   */
  private updateAlerts(myId: string, paused: boolean): void {
    const w = this.canvas.clientWidth;
    const ht = this.canvas.clientHeight;
    const dv = debugView().alerts;
    const grey = this.phase === 'running' && this.heroes.get(myId)?.status === 'downed';
    this.root.classList.toggle('downed-self', grey);
    dv.greyed = grey;
    let n = 0;
    for (const [id, e] of this.heroes) {
      if (e.status !== 'downed' || !e.drawn || this.phase !== 'running') continue;
      const secs = Math.max(0, Math.ceil(e.bleedOut - 1e-9));
      if (!paused && beatDue(e.bleedOut, e.beatAt, this.clock)) {
        e.beatAt = this.clock;
        if (id === myId) this.sfx.play('heartbeat');
        else this.sfx.play('heartbeat.mate', e.drawX, e.drawZ);
        dv.heartbeats++;
      }
      if (id === myId || n >= this.downedMarkers.els.length) continue;
      this.holdNdc.set(e.drawX, groundY(e.drawX, e.drawZ), e.drawZ).project(this.stage.camera);
      const behind = this.holdNdc.z > 1;
      const sx = ((behind ? -this.holdNdc.x : this.holdNdc.x) + 1) * 0.5 * w;
      const sy = (1 - (behind ? -this.holdNdc.y : this.holdNdc.y)) * 0.5 * ht;
      const arrow = edgeArrow(
        behind ? sx + (sx - w / 2) * 1e3 : sx,
        behind ? sy + (sy - ht / 2) * 1e3 : sy,
        w,
        ht,
        TUNING.client.citadel.arrowMargin,
      );
      if (!arrow) continue;
      this.downedMarkers.place(n, arrow, e.color, secs);
      n++;
    }
    this.downedMarkers.hideFrom(n);
    dv.markers = n;
  }

  /** Stage V1b, every frame: the indicator, circle and pillar over each downed or dead hero. */
  private updateDownedLooks(overview: boolean): void {
    const list = this.reviveBodies;
    let n = 0;
    if (this.phase === 'running') {
      for (const e of this.heroes.values()) {
        if (!e.drawn) continue;
        const b = (list[n] ??= { status: 'standing', x: 0, z: 0, flurry: false, e: null });
        n++;
        b.status = e.status;
        b.x = e.drawX;
        b.z = e.drawZ;
        b.flurry = inFlurry(e.unit.hero, e.status, e.ultT);
        b.e = e;
      }
    }
    list.length = n;
    const looks = this.downedLooks;
    let pillars = 0;
    looks.begin();
    for (let i = 0; i < n; i++) {
      const e = list[i]!.e!;
      if (e.status === 'standing') continue;
      const r = reviveState(i, list);
      const k = downedLook(e.status, e.bleedOut, e.reviveProgress, r.helping, r.near);
      looks.place(e.drawX, e.drawZ, e.color, k, overview);
      if (k.pillar > 0) pillars++;
    }
    looks.end();
    const dv = debugView().downed;
    dv.shown = looks.showing;
    dv.pillars = pillars;
    dv.redraws = looks.redraws;
  }

  private projectHold(): void {
    this.holdNdc.set(0, groundY(0, 0), 0).project(this.stage.camera);
    const h = debugView().holdScreen;
    const w = this.canvas.clientWidth;
    const ht = this.canvas.clientHeight;
    h.x = ((this.holdNdc.x + 1) / 2) * w;
    h.y = ((1 - this.holdNdc.y) / 2) * ht;
    const me = this.heroes.get(this.room.sessionId);
    debugView().height.look = this.stage.lookHeight;
    debugView().plateau.terrainEdges = terrainEdgesShown();
    if (me?.drawn) {
      debugView().height.me = groundY(me.drawX, me.drawZ);
      this.holdNdc.set(me.drawX, groundY(me.drawX, me.drawZ), me.drawZ).project(this.stage.camera);
      const m = debugView().meScreen;
      m.x = ((this.holdNdc.x + 1) / 2) * w;
      m.y = ((1 - this.holdNdc.y) / 2) * ht;
      this.holdNdc.set(0, groundY(0, 0), 0).project(this.stage.camera);
    }
    // Stage 3a: the under-attack arrow while the citadel is hit off screen. A point behind the
    // camera projects mirrored, so it is flipped back first.
    let arrow = null;
    if (this.citadelOnNow && markerActive(this.citadelHitAt, this.clock)) {
      const behind = this.holdNdc.z > 1;
      const sx = behind ? w - h.x : h.x;
      const sy = behind ? ht - h.y : h.y;
      arrow = edgeArrow(
        behind ? sx + (sx - w / 2) * 1e3 : sx,
        behind ? sy + (sy - ht / 2) * 1e3 : sy,
        w,
        ht,
        TUNING.client.citadel.arrowMargin,
      );
    }
    this.citadelBar.placeArrow(arrow);
    const dc = debugView().citadel;
    dc.on = this.citadelOnNow;
    dc.frac = this.citadelFrac;
    dc.model = this.citadelView.shown();
    dc.pulses = this.citadelView.pulseCount;
    dc.arrow = arrow !== null;
  }

  /** Stage 3a: Citadel mode on or off for this view (the brazier, prediction, the boss bar's spot). */
  private setCitadel(on: boolean): void {
    if (on === this.citadelOnNow) return;
    this.citadelOnNow = on;
    this.stage.setBrazier(!on);
    debugView().brazierLit = !on;
    // Stage 3j: Citadel mode has its own layout (×1.5, with roads).
    this.applyLayout(mapLayout(this.layout.id, TUNING, on));
    this.root.classList.toggle('citadel-on', on);
  }

  /** Stage 3l: the minimap's two canvases at the screen's pixel ratio. */
  private initMinimap(): void {
    const size = TUNING.client.minimap.sizePx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ctxOf = (c: HTMLCanvasElement): MinimapCtx | null => {
      c.width = Math.round(size * dpr);
      c.height = Math.round(size * dpr);
      const ctx = c.getContext('2d');
      ctx?.scale(dpr, dpr);
      return ctx;
    };
    this.mmStatic = ctxOf(this.hud.minimapStatic);
    this.mmUnits = ctxOf(this.hud.minimapUnits);
  }

  /** Stage 3l: the minimap's units, about 10 times a second (the objects are reused). */
  private drawMinimap(myId: string): void {
    if (!this.minimapOn || !this.mmStatic || !this.mmUnits || this.phase !== 'running') {
      // Off or not running: the next draw starts afresh, so crates already there don't ping.
      this.crateTracker.reset();
      this.cratesPrimed = false;
      return;
    }
    const f = this.mmFrame;
    let nh = 0;
    for (const [id, h] of this.heroes) {
      if (!h.drawn || h.status === 'dead') continue;
      const o = (f.heroes[nh] ??= { x: 0, z: 0, color: 0, me: false, standing: true });
      o.x = h.drawX;
      o.z = h.drawZ;
      o.color = h.color;
      o.me = id === myId;
      o.standing = h.status === 'standing';
      nh++;
    }
    let ne = 0;
    this.enemies.forEachActive((e) => {
      if (e.state === 'telegraph') return;
      const o = (f.enemies[ne] ??= { x: 0, z: 0 });
      o.x = e.x;
      o.z = e.z;
      ne++;
    });
    f.heroCount = nh;
    f.enemyCount = ne;
    f.flareCount = this.flares.fill(f.flares);
    f.citadelFrac = this.citadelFrac;
    f.hold = this.hold;
    f.nextHold = this.nextHoldOn ? this.nextHold : null;
    f.citadelHit = this.citadelOnNow && markerActive(this.citadelHitAt, this.clock);
    f.timeSec = this.clock;
    // Stage P1b (point 13): the crates and the ping of a new one.
    const ct = this.crateTracker;
    ct.update(this.room.state.crates, this.clock, !this.cratesPrimed);
    this.cratesPrimed = true;
    const crates = (f.crates ??= []);
    for (let i = 0; i < ct.count; i++) {
      const o = (crates[i] ??= { x: 0, z: 0 });
      o.x = ct.xs[i]!;
      o.z = ct.zs[i]!;
    }
    f.crateCount = ct.count;
    const pings = (f.pings ??= []);
    for (let i = 0; i < ct.pingCount; i++) {
      const o = (pings[i] ??= { x: 0, z: 0, age: 0 });
      o.x = ct.pingX[i]!;
      o.z = ct.pingZ[i]!;
      o.age = ct.pingAge[i]!;
    }
    f.pingCount = ct.pingCount;
    const da = debugView().alerts;
    da.crateIcons = ct.count;
    da.pings = ct.pingCount;
    this.minimap.draw(this.mmStatic, this.mmUnits, f);
    const dv = debugView().minimap;
    dv.builds = this.minimap.builds;
    dv.rocks = this.minimap.rocks;
  }

  /** Stage H4b: risen pillars block prediction and aim assist (a new list only when they change). */
  private updatePillars(s: RoomState): void {
    let key = '';
    s.ults.forEach((u, id) => {
      if (u.kind === 'pillar' && u.solid) key += key ? `,${id}` : id;
    });
    if (key === this.pillarKey) return;
    this.pillarKey = key;
    const list: Solid[] = [...obstaclesFor(this.citadelOnNow, TUNING, this.layout, this.hold)];
    s.ults.forEach((u) => {
      if (u.kind === 'pillar' && u.solid)
        list.push({ x: u.x, z: u.z, r: TUNING.ultimates.rampart.pillarRadius, kind: 'pillar' });
    });
    this.solids = key ? list : obstaclesFor(this.citadelOnNow, TUNING, this.layout, this.hold);
    this.predictor.setObstacles(this.solids);
  }

  /** Stage 3c: the map for this view: the props, the wall, and prediction's obstacles. */
  private setMap(id: MapId): void {
    if (id === this.layout.id) return;
    this.applyLayout(mapLayout(id, TUNING, this.citadelOnNow));
  }

  /** Stage 3c/3j: a new layout: the props, the ground, the wall, the roads and prediction. */
  private applyLayout(m: MapLayout): void {
    if (m === this.layout) return;
    this.layout = m;
    this.stage.setMap(m);
    this.stage.removeShadowCasters(this.wallsView.shadowCasters());
    this.wallsView.setLayout(m);
    this.stage.addShadowCasters(this.wallsView.shadowCasters());
    setGroundMap(m);
    this.stage.setHoldHeight(groundY(0, 0));
    this.citadelView.setHeight(groundY(0, 0));
    this.roads.setLayout(m);
    this.stage.removeShadowCasters(this.rowsView.shadowCasters());
    this.rowsView.setLayout(m);
    this.stage.addShadowCasters(this.rowsView.shadowCasters());
    this.stage.removeShadowCasters(this.plateauView.shadowCasters());
    this.plateauView.setLayout(m);
    this.stage.addShadowCasters(this.plateauView.shadowCasters());
    this.stage.removeShadowCasters(this.spiralView.shadowCasters());
    this.spiralView.setLayout(m);
    this.stage.addShadowCasters(this.spiralView.shadowCasters());
    this.minimap.setLayout(m);
    this.solids = obstaclesFor(this.citadelOnNow, TUNING, m, this.hold);
    this.pillarKey = '';
    this.predictor.setLayout(m.ring, this.solids);
    debugView().env = { props: this.stage.env.propCount, flames: this.stage.env.flameCount };
    debugView().arena = {
      map: m.id,
      wallPieces: this.wallsView.pieces,
      roads: m.network !== null,
      spiralWalls: this.spiralView.count,
    };
  }

  /**
   * Stage 3j: the repair at a wave's end shows as the citadel's health rising in the snapshot
   * where the wave turns to its break (no new wire state).
   */
  /**
   * Stage 9: follows the synced hold point: the platform, the citadel, the camera's Overview, the
   * brazier, prediction and its obstacles move there; the announced next site gets its marker,
   * and the toasts say it (announced; moved).
   */
  private applyHold(s: RoomState): void {
    const x = s.holdMoves ? s.holdX : 0;
    const z = s.holdMoves ? s.holdZ : 0;
    if (x !== this.hold.x || z !== this.hold.z) {
      const moved = s.phase === 'running' && this.holdSeen;
      this.hold.x = x;
      this.hold.z = z;
      this.stage.setHoldPos(x, z);
      this.stage.setHoldHeight(groundY(x, z));
      this.citadelView.setCenter(x, z);
      this.citadelView.setHeight(groundY(x, z));
      this.predictor.setHold(x, z);
      this.pillarKey = '';
      this.solids = obstaclesFor(this.citadelOnNow, TUNING, this.layout, this.hold);
      this.predictor.setObstacles(this.solids);
      if (moved) this.holdToast('The hold point has moved');
    }
    this.holdSeen = true;
    const on = s.holdMoves && s.nextHoldOn;
    const dh = debugView().hold;
    dh.x = x;
    dh.z = z;
    dh.moves = s.holdMoves;
    dh.marker = on;
    if (on && !this.nextHoldOn && s.phase === 'running')
      this.holdToast('The hold point moves after this wave');
    this.nextHoldOn = on;
    this.nextHold.x = s.nextHoldX;
    this.nextHold.z = s.nextHoldZ;
  }

  private holdSeen = false;

  private holdToast(msg: string): void {
    setText(this.repairEl, msg);
    this.repairEl.hidden = false;
    this.repairUntil = performance.now() + TUNING.client.citadel.holdMarker.toastSec * 1000;
  }

  private repairToast(s: RoomState, cit: boolean): void {
    const wave = s.phase === 'running' ? `${s.wave}:${s.waveState}` : '';
    const hp = s.citadelHp;
    if (cit && wave !== this.repairWave && s.waveState === 'break' && this.repairHp >= 0) {
      const msg = citadelRepairToast(hp - this.repairHp, s.citadelMaxHp);
      if (msg) {
        setText(this.repairEl, msg);
        this.repairEl.hidden = false;
        this.repairUntil = performance.now() + TUNING.client.citadel.repairToastSec * 1000;
        debugView().repairToasts++;
      }
    }
    this.repairWave = wave;
    this.repairHp = cit ? hp : -1;
  }

  private updateAim(): void {
    this.ndc.set(this.controls.ndc.x, this.controls.ndc.y);
    this.ray.setFromCamera(this.ndc, this.stage.camera);
    const o = this.ray.ray.origin;
    const d = this.ray.ray.direction;
    if (rayToHeight(o.x, o.y, o.z, d.x, d.y, d.z, this.aim, groundY))
      clampToMap(this.aim, this.layout.ring.mapRadius);
  }
}
