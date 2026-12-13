import { randomInt } from 'node:crypto';
import {
  type AuthContext,
  type Client,
  ClientState,
  CloseCode,
  Protocol,
  Room,
  ServerError,
} from '@colyseus/core';
import { elementIndex, type HeroId, HEROES, isHeroId } from '@crossfire/shared/heroes';
import { loadTuning } from '@crossfire/shared/rules/loadtest';
import { canPause, canResume } from '@crossfire/shared/rules/pause';
import {
  isLoopbackAddress,
  KickCooldown,
  RateLimiter,
  seatsHeldBy,
  sanitizeAddBot,
  sanitizeBotHero,
  sanitizeDebugCrate,
  isEmptyPayload,
  sanitizeFlare,
  sanitizeInput,
  resolveMapChoice,
  sanitizeMode,
  sanitizeName,
  sanitizePerfReport,
  sanitizePick,
  sanitizeSettings,
  uniqueName,
} from '@crossfire/shared/rules/validation';
import { nextColor } from '@crossfire/shared/rules/players';
import { TUNING } from '@crossfire/shared/tuning';
import {
  CLOSE,
  ENEMY_KINDS,
  isGameMode,
  isMapId,
  JOIN_ERRORS,
  MSG,
  ROOM_CODE_LETTERS,
  SERVER_MSG,
  type PerfReport,
  type Phase,
  type RunEndedMessage,
} from '@crossfire/shared/types';
import { BotSupervisor } from '../bots/supervisor';
import { BotTickets, nextBotName, pickBotHero } from '../bots/tickets';
import type { EndReason, LeaveReason } from '../log/format';
import { round1, round2 } from '../log/format';
import { logDir, MatchLog } from '../log/MatchLog';
import { kBps, memoryMB, socketBytesWritten, TickStats } from '../log/perf';
import { enemyFx } from '../sim/enemies';
import { boltLookOf } from '../sim/projectiles';
import { FixedTicker } from '../sim/tick';
import { numbersMessage } from '../sim/numbers';
import { type SimHero } from '../sim/heroes';
import { World, type WorldOptions } from '../sim/world';
import { newRunSeed, seedHex, type Seed128 } from '../sim/rng';
import {
  BoltState,
  EnemyBoltState,
  ComboState,
  CrateState,
  EnemyState,
  FlareState,
  HeroState,
  HoldState,
  PlayerState,
  ShellState,
  TurretState,
  UltState,
  WallState,
  ZoneState,
} from './state';

type Role = 'host' | 'player';
interface AuthResult {
  role: Role;
  name?: string;
  /** Joined with a valid bot ticket from this room. */
  bot?: boolean;
  /** A bot's hero, from its ticket (stage 1e.3). */
  hero?: HeroId;
  /** The socket's address (forged IP headers are stripped by the HTTP guard). */
  ip?: string;
}

/** Colyseus internals we wrap (see the HoldRoom constructor). */
interface FrameHook {
  _onMessage(client: Client, buffer: Uint8Array): void;
  checkReconnectionToken(token: string): string | undefined;
  clients: { find(f: (c: Client) => boolean): Client | undefined };
}

/** Low bits of a frame's first byte: the protocol code (Colyseus PROTOCOL_CODE_MASK). */
const PROTOCOL_CODE_MASK = 31;
/** The only frames our clients send, before and after they acknowledge JOIN (audit 1, R1). */
const FRAMES_WHILE_JOINING = new Set<number>([Protocol.JOIN_ROOM, Protocol.LEAVE_ROOM]);
const FRAMES_WHEN_JOINED = new Set<number>([Protocol.ROOM_DATA, Protocol.LEAVE_ROOM]);

export interface NetStats {
  /** Every message received, of any type. */
  received: number;
  /** Passed the rate limit and validation. */
  accepted: number;
  /** Failed validation. */
  rejected: number;
  /** Dropped by the rate limit. */
  dropped: number;
  /** Unknown message types. */
  unknown: number;
}

interface NetState extends NetStats {
  limiter: RateLimiter;
  /** Frames in the current one-second window, for the hard frame cap. */
  frames: number;
  framesSince: number;
}

const CODES_CHANNEL = '$holdcodes';

/** Colyseus closes a client with this when it breaks the protocol or the frame cap. */
const FORCED_CLOSE = CloseCode.WITH_ERROR;

function now(): number {
  return performance.now();
}

/**
 * One game: a lobby, then a run. The server is authoritative. Clients only send inputs and
 * lobby choices; every message passes a per-client rate limit and validation first.
 */
export class HoldRoom extends Room<{ state: HoldState }> {
  /**
   * Where host-added bots connect (this server, over loopback). Set by createApp from the
   * server's own listen address, never from anything a client sends. Unset: no bots.
   */
  static botUrl: string | undefined;

  /**
   * Colyseus' limit, which counts unused seat reservations too: far above the real caps (players,
   * host pages), which onJoin checks, so reservations can't lock the lobby (audit 3, A4).
   */
  override maxClients = TUNING.lobby.roomClientLimit;
  /**
   * Colyseus counts every frame here, PING and pre-join frames included, and cuts a client off
   * over the cap (close 4002). Our own token bucket below handles the range under it (audit 1, F3/F4).
   */
  override maxMessagesPerSecond = TUNING.net.maxFramesPerSec;
  override seatReservationTimeout = TUNING.lobby.seatReservationSec;
  override state = new HoldState();
  /** Created in onCreate, from worldOptions(). */
  world!: World;
  private seed: Seed128 = [0, 0, 0, 0];
  private readonly hosts = new Set<string>();
  private readonly net = new Map<string, NetState>();

  // ---- seats per LAN address, kicks, join acks (audit 1, R1 / R2) ----
  /**
   * Tests only: treat loopback like a LAN laptop for the seat and kick rules. Set by
   * createApp({ lanClients }). Never in production.
   */
  static treatLoopbackAsLan = false;
  /** Accept the debug hero switch (createApp from CROSSFIRE_DEBUG=1). Never in production. */
  static debugHeroSwitch = false;
  /** sessionId → socket address, for players. */
  private readonly seatIps = new Map<string, string>();
  private readonly kicks = new KickCooldown();
  /** Open rooms by code, so the HTTP gate can ask a room before a seat is reserved (audit 3, A4). */
  private static readonly live = new Map<string, HoldRoom>();

  /**
   * Asked by the HTTP gate before a LAN address reserves a seat (joinById, reconnect): a kicked
   * address is refused here, before any reservation (audit 3, A4; it was only refused at the
   * socket). Null: go on (an unknown room is left to Colyseus).
   */
  static seatRefusal(roomId: string, ip: string): { status: number; error: string } | null {
    const room = HoldRoom.live.get(roomId);
    if (!room || !room.isLanAddress(ip) || !room.kicks.blocked(ip, now())) return null;
    return { status: 403, error: JOIN_ERRORS.kickedWait };
  }
  /** How long a kicked LAN address waits (tests shorten it). */
  get kickCooldownMs(): number {
    return this.kicks.ms;
  }
  set kickCooldownMs(ms: number) {
    this.kicks.ms = ms;
  }
  private readonly ackTimers = new Map<string, { clear(): void }>();

  // ---- reconnect (stage 1f) ----
  /** sessionId → when that player's connection dropped (their seat and hero wait). */
  private readonly droppedAt = new Map<string, number>();
  /** sessionId → the pending reconnection, so a kick can end the wait. */
  private readonly waiting = new Map<string, { reject: () => void }>();
  /**
   * Players whose live socket Colyseus is closing because their own reconnection token was used
   * (a reload before the server noticed the old socket died). onDrop lets them back (audit 3, A3).
   */
  private readonly replaced = new Set<string>();
  /** Players who turned aim assist off (the settings panel); kept until they leave. */
  private readonly assistOff = new Set<string>();

  /** How long a dropped player's seat waits (s). A test room shortens it. */
  protected get reconnectSec(): number {
    return TUNING.lobby.reconnectSec;
  }

  /** Host pages connected (for tests). */
  get hostCount(): number {
    return this.hosts.size;
  }

  constructor() {
    super();
    // Every frame a client sends passes our gate before Colyseus sees it (audit 1, R1).
    // `_onMessage` is a Colyseus internal: it is bound per client right after onJoin
    // (Room.mjs, `client.ref.on("message", this._onMessage.bind(this, client))`).
    // tests/regression/half-join.test.ts fails if an upgrade changes that.
    const hook = this as unknown as FrameHook;
    const original = hook._onMessage;
    hook._onMessage = (client, buffer) => {
      if (this.gateFrame(client, buffer)) original.call(this, client, buffer);
    };
    // Colyseus closes a live socket whose token is used again with 4002, the same code as a
    // protocol cut-off, then expects onDrop to allow the reconnection. Mark it first, so onDrop
    // can tell the two apart (audit 3, A3). tests/regression/reconnect-replay.test.ts.
    const check = hook.checkReconnectionToken;
    hook.checkReconnectionToken = (token) => {
      const live = hook.clients.find((c) => c.reconnectionToken === token);
      if (live) this.replaced.add(live.sessionId);
      return check.call(this, token);
    };
  }
  private hostSeen = false;
  private readonly ticker = new FixedTicker(TUNING.tickHz, TUNING.maxCatchUpSteps, () => this.tick());
  private readonly enemyStates = new Map<number, EnemyState>();
  private readonly boltStates = new Map<number, BoltState>();
  private readonly enemyBoltStates = new Map<number, EnemyBoltState>();
  private readonly zoneStates = new Map<number, ZoneState>();
  private readonly comboStates = new Map<number, ComboState>();
  private readonly crateStates = new Map<number, CrateState>();
  private readonly shellStates = new Map<number, ShellState>();
  private readonly flareStates = new Map<number, FlareState>();
  private readonly wallStates = new Map<number, WallState>();
  private readonly ultStates = new Map<number, UltState>();
  private readonly turretStates = new Map<number, TurretState>();
  private readonly seen = new Set<number>();

  // ---- match log and perf ----
  private log: MatchLog | null = null;
  private runStartMs = 0;
  /** A perf line is written this often during a run (tests shorten it). */
  perfIntervalMs = TUNING.log.perfIntervalSec * 1000;
  private lastPerfMs = 0;
  private readonly runTicks = new TickStats();
  private readonly windowTicks = new TickStats();
  private readonly runPatches = new TickStats();
  private readonly windowPatches = new TickStats();
  private readonly bytesAtPerf = new Map<string, number>();
  private readonly leaveReasons = new Map<string, LeaveReason>();
  /** At most one client report per player in this time (tests shorten it). */
  clientReportMinGapMs = TUNING.log.clientReportMinGapSec * 1000;
  /** Reports older than this are left out of the perf line (tests shorten it). */
  clientReportMaxAgeMs = TUNING.log.clientReportMaxAgeSec * 1000;
  private readonly reports = new Map<string, { report: PerfReport; atMs: number }>();

  // ---- pause (stage 1b.3) ----
  /** A player can pause again this long after the resume of their own last pause (tests shorten it). */
  pauseCooldownMs = TUNING.pause.cooldownSec * 1000;
  private pauseStartMs = 0;
  /** Paused time of this run, the open pause not included. */
  private pausedTotalMs = 0;
  /** Session id of the player whose pause is open (null: the host paused, or that player left). */
  private pauserId: string | null = null;
  /** sessionId → when that player may pause again. */
  private readonly pauseBlockedUntil = new Map<string, number>();

  // ---- host-added bots ----
  private bots: BotSupervisor | null = null;
  private botSeed = 0;
  private readonly botTickets = new BotTickets(TUNING.lobby.botTicketSec * 1000, TUNING.lobby.maxPlayers);

  /** The bot process id while this room has one (for tests). */
  get botProcessPid(): number | undefined {
    return this.bots?.pid;
  }

  /** Which addresses count as the host laptop. Overridden in tests to simulate a LAN client. */
  isHostAddress(ip: string | undefined): boolean {
    return isLoopbackAddress(ip);
  }

  /** A LAN laptop for the seat and kick rules (the host laptop is exempt). */
  private isLanAddress(ip: string | undefined): ip is string {
    if (typeof ip !== 'string' || ip === '') return false;
    return HoldRoom.treatLoopbackAsLan || !isLoopbackAddress(ip);
  }

  netStats(sessionId: string): NetStats | undefined {
    return this.net.get(sessionId);
  }

  /** Simulation settings for this room. The load-test room overrides it. */
  protected worldOptions(_options: unknown): WorldOptions {
    return {};
  }

  override async onCreate(options: unknown): Promise<void> {
    this.seed = newRunSeed();
    this.world = new World({ ...this.worldOptions(options), seed: this.seed });
    this.roomId = await this.generateRoomCode();
    HoldRoom.live.set(this.roomId, this);

    this.onMessage(MSG.input, (client, payload: unknown) => {
      // Inputs while paused are ignored (valid, so not counted as rejected).
      if (this.state.phase !== 'running' || this.state.paused) return;
      // Stage 3j: aim points are clamped to this run's map (×1.5 in Citadel mode).
      const input = sanitizeInput(payload, TUNING.net, this.world.layout.ring);
      if (!input) return this.reject(client);
      this.accept(client);
      this.world.setInput(client.sessionId, input, now());
    });

    this.onMessage(MSG.ready, (client, payload: unknown) => {
      const ready =
        typeof payload === 'object' && payload !== null && !Array.isArray(payload)
          ? (payload as Record<string, unknown>).ready
          : undefined;
      if (typeof ready !== 'boolean') return this.reject(client);
      this.accept(client);
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      if (this.state.phase === 'lobby') p.ready = ready;
      // A mid-run joiner's "Join the fight" (2026-12-05).
      else if (ready && this.choosing(client.sessionId)) this.joinRun(client.sessionId, p);
    });

    this.onMessage(MSG.pick, (client, payload: unknown) => {
      const p = this.state.players.get(client.sessionId);
      const hero = sanitizePick(payload);
      if (!p || !hero || (this.state.phase !== 'lobby' && !this.choosing(client.sessionId)))
        return this.reject(client);
      this.accept(client);
      p.hero = hero;
    });

    this.onMessage(MSG.debugHero, (client, payload: unknown) => {
      const p = this.state.players.get(client.sessionId);
      const hero = sanitizePick(payload);
      if (!this.debugAllowed(client) || !p || !hero) return this.reject(client);
      if (!this.world.switchHero(client.sessionId, hero)) return this.reject(client);
      this.accept(client);
      p.hero = hero;
      this.syncState();
    });

    // Debug crate (stage 1d.2): same gate as the hero switch.
    this.onMessage(MSG.debugCrate, (client, payload: unknown) => {
      const kind = sanitizeDebugCrate(payload);
      if (!this.debugAllowed(client) || !kind) return this.reject(client);
      if (!this.world.debugCrate(client.sessionId, kind)) return this.reject(client);
      this.accept(client);
      this.handleEvents(now());
      this.syncState();
    });

    // Debug level-up (stage 2d, key L): same gate, no payload.
    this.onMessage(MSG.debugLevel, (client, payload: unknown) => {
      if (!this.debugAllowed(client) || !isEmptyPayload(payload)) return this.reject(client);
      if (!this.world.debugLevel(client.sessionId)) return this.reject(client);
      this.accept(client);
      this.handleEvents(now());
      this.syncState();
    });

    this.onMessage(MSG.start, (client) => {
      if (!this.isHost(client)) return;
      this.accept(client);
      this.startRun();
    });

    this.onMessage(MSG.restart, (client) => {
      if (!this.isHost(client)) return;
      this.accept(client);
      this.backToLobby('aborted');
    });

    this.onMessage(MSG.kick, (client, payload: unknown) => {
      if (!this.isHost(client)) return;
      const id =
        typeof payload === 'object' && payload !== null && !Array.isArray(payload)
          ? (payload as Record<string, unknown>).sessionId
          : undefined;
      if (typeof id !== 'string') return this.reject(client);
      this.accept(client);
      const target = this.clients.find((c) => c.sessionId === id);
      const wait = this.waiting.get(id);
      if ((target || wait) && !this.hosts.has(id)) {
        // A kicked LAN laptop cannot come straight back (audit 1, R2).
        const ip = this.seatIps.get(id);
        if (this.isLanAddress(ip)) this.kicks.block(ip, now());
        this.leaveReasons.set(id, 'kicked');
        // A dropped player (stage 1f): end the wait, which removes them at once.
        if (wait) wait.reject();
        else target!.leave(CLOSE.kicked);
      }
    });

    this.onMessage(MSG.addBot, (client, payload: unknown) => {
      if (!this.isHost(client)) return;
      const choice = sanitizeAddBot(payload);
      if (!choice || !this.addBot(pickBotHero(choice, randomInt))) return this.reject(client);
      this.accept(client);
    });

    this.onMessage(MSG.botHero, (client, payload: unknown) => {
      if (!this.isHost(client)) return;
      const msg = sanitizeBotHero(payload);
      const p = msg ? this.state.players.get(msg.sessionId) : undefined;
      if (!msg || !p?.bot || this.state.phase !== 'lobby') return this.reject(client);
      this.accept(client);
      p.hero = msg.hero;
    });

    // Stage 2g: the mode picker. Host only, lobby only; kept across Back to lobby.
    this.onMessage(MSG.setMode, (client, payload: unknown) => {
      if (!this.isHost(client)) return;
      const choice = sanitizeMode(payload);
      if (!choice || this.state.phase !== 'lobby') return this.reject(client);
      // Stage 3a: without the flag the setting stays; stage 3c: likewise the map. Stage 3k: The
      // Coil needs the citadel (refused without it; the citadel off on The Coil moves to Three gates).
      const next = resolveMapChoice(
        { citadel: this.state.citadel, map: isMapId(this.state.map) ? this.state.map : 'field' },
        choice,
      );
      if (!next) return this.reject(client);
      this.accept(client);
      this.state.mode = choice.mode;
      this.state.citadel = next.citadel;
      this.state.map = next.map;
    });

    this.onMessage(MSG.removeBots, (client) => {
      if (!this.isHost(client)) return;
      if (this.state.phase !== 'lobby') return this.reject(client);
      this.accept(client);
      this.removeBots();
    });

    this.onMessage(MSG.perf, (client, payload: unknown) => {
      const id = client.sessionId;
      if (this.state.phase !== 'running' || this.state.paused || !this.state.players.has(id))
        return this.reject(client);
      const report = sanitizePerfReport(payload);
      if (!report) return this.reject(client);
      const t = now();
      const prev = this.reports.get(id);
      if (prev && t - prev.atMs < this.clientReportMinGapMs) return this.reject(client);
      this.accept(client);
      this.reports.set(id, { report, atMs: t });
    });

    // Stage 1f: a player's settings the server needs (any phase).
    this.onMessage(MSG.settings, (client, payload: unknown) => {
      const id = client.sessionId;
      const set = sanitizeSettings(payload);
      if (!set || !this.state.players.has(id)) return this.reject(client);
      this.accept(client);
      if (set.assist) this.assistOff.delete(id);
      else this.assistOff.add(id);
      this.world.setAssist(id, set.assist);
    });

    // Stage 1f: a dead player's support flare, once per wave.
    this.onMessage(MSG.flare, (client, payload: unknown) => {
      const id = client.sessionId;
      const p = this.state.players.get(id);
      const f = sanitizeFlare(payload);
      if (!f || !p || this.state.phase !== 'running') return this.reject(client);
      if (!this.world.flare(id, f.x, f.z, this.state.paused)) return this.reject(client);
      this.accept(client);
      this.log?.write(now(), { ev: 'flare', name: p.name });
      this.syncState();
    });

    this.onMessage(MSG.pause, (client) => {
      if (!this.pause(client)) this.reject(client);
    });

    this.onMessage(MSG.resume, (client) => {
      if (!this.resume(client)) this.reject(client);
    });

    this.onMessage('*', (client) => {
      const s = this.net.get(client.sessionId);
      if (s) s.unknown++;
    });

    this.setTimestep((deltaMs) => {
      this.dropStalledReaders();
      this.ticker.advance(deltaMs);
    });
  }

  override onAuth(_client: Client, options: unknown, context: AuthContext): AuthResult {
    const opts = (typeof options === 'object' && options !== null ? options : {}) as Record<string, unknown>;
    if (opts.role === 'host') {
      if (!this.isHostAddress(context.ip)) throw new ServerError(403, JOIN_ERRORS.notHost);
      return { role: 'host' };
    }
    if (!this.hostSeen) throw new ServerError(403, JOIN_ERRORS.notHost);
    if (this.state.phase === 'ended') throw new ServerError(409, JOIN_ERRORS.inProgress);
    const ip = typeof context.ip === 'string' ? context.ip : undefined;
    if (this.isLanAddress(ip) && this.kicks.blocked(ip, now()))
      throw new ServerError(403, JOIN_ERRORS.kickedWait);
    if (opts.botTicket !== undefined) {
      const bot = this.botTickets.consume(opts.botTicket, now());
      if (bot !== null) return { role: 'player', name: bot.name, bot: true, hero: bot.hero, ip };
    }
    const n = sanitizeName(opts.name);
    if (!n.ok) throw new ServerError(400, JOIN_ERRORS.emptyName);
    return { role: 'player', name: n.name, ip };
  }

  override onJoin(client: Client, _options: unknown, auth: AuthResult): void {
    if (auth.role === 'host') {
      // Colyseus' own limit is far above the caps now (audit 3, A4), so host pages are capped here.
      if (this.hosts.size >= TUNING.lobby.maxHostConnections)
        throw new ServerError(409, JOIN_ERRORS.tooManyHosts);
      this.trackClient(client);
      this.hosts.add(client.sessionId);
      this.hostSeen = true;
      return;
    }
    // Checked again here, synchronously, so simultaneous joins cannot overshoot the cap.
    // A running game takes people (2026-12-05); bots only in the lobby.
    if (this.state.phase === 'ended' || (auth.bot && this.state.phase !== 'lobby'))
      throw new ServerError(409, JOIN_ERRORS.inProgress);
    // Seats promised to bots that are still on their way count as taken for humans.
    const reserved = auth.bot ? 0 : this.botTickets.pending(now());
    if (this.state.players.size + reserved >= TUNING.lobby.maxPlayers)
      throw new ServerError(409, JOIN_ERRORS.full);
    // One LAN laptop holds at most maxSeatsPerAddress seats (audit 1, R2).
    if (this.isLanAddress(auth.ip)) {
      if (seatsHeldBy(auth.ip, this.seatIps) >= TUNING.lobby.maxSeatsPerAddress)
        throw new ServerError(409, JOIN_ERRORS.oneSeat);
      this.seatIps.set(client.sessionId, auth.ip);
    }
    // Only now, once the join is accepted: a refused join leaves nothing behind.
    this.trackClient(client);
    const names = [...this.state.players.values()].map((p) => p.name);
    const player = new PlayerState();
    player.name = uniqueName(auth.name ?? '', names);
    player.bot = auth.bot === true;
    if (auth.hero) player.hero = auth.hero;
    player.color = nextColor([...this.state.players.values()].map((p) => p.color));
    this.state.players.set(client.sessionId, player);
    this.state.playerCount = this.state.players.size;
  }

  /**
   * Stage 1f: a connection dropped without a goodbye. A human player in a run keeps their seat and
   * hero for `reconnectSec` (the hero stands still: the stale-input rule). Everyone else, and a
   * client the server itself closed (kick, flood, protocol), leaves as before: Colyseus calls
   * onLeave next when no reconnection is allowed here.
   */
  override onDrop(client: Client, code?: number): void {
    const id = client.sessionId;
    const p = this.state.players.get(id);
    const replaced = this.replaced.delete(id);
    const wait =
      p !== undefined &&
      !p.bot &&
      !this.hosts.has(id) &&
      this.state.phase !== 'lobby' &&
      !this.leaveReasons.has(id) &&
      (code !== FORCED_CLOSE || replaced);
    if (!wait) return;
    const t = now();
    p.connected = false;
    this.droppedAt.set(id, t);
    this.ackTimers.get(id)?.clear();
    this.ackTimers.delete(id);
    this.log?.write(t, { ev: 'dropped', name: p.name });
    const pending = this.allowReconnection(client, this.reconnectSec);
    this.waiting.set(id, { reject: () => void pending.reject(false) });
    // A timeout or a kick rejects it; Colyseus then calls onLeave.
    pending.catch(() => undefined);
  }

  /** Stage 1f: the same player is back within the window, in the same seat with the same hero. */
  override onReconnect(client: Client): void {
    const id = client.sessionId;
    const p = this.state.players.get(id);
    const at = this.droppedAt.get(id);
    this.droppedAt.delete(id);
    this.waiting.delete(id);
    if (p) p.connected = true;
    this.armAckTimer(client);
    this.bytesAtPerf.set(id, socketBytesWritten(client.ref));
    if (p && at !== undefined)
      this.log?.write(now(), { ev: 'reconnected', name: p.name, afterSec: round1((now() - at) / 1000) });
  }

  override onLeave(client: Client, code?: number): void {
    const id = client.sessionId;
    this.replaced.delete(id);
    const timedOut = this.droppedAt.has(id);
    // A consented close is "Leave game" (stage 2a): Colyseus sends it to onLeave without onDrop,
    // so the seat is freed at once. Server kicks also use it, but set their reason first.
    const reason =
      this.leaveReasons.get(id) ??
      (timedOut
        ? 'timeout'
        : code === CloseCode.CONSENTED
          ? 'quit'
          : code === FORCED_CLOSE
            ? 'protocol'
            : 'left');
    this.leaveReasons.delete(id);
    this.droppedAt.delete(id);
    this.waiting.delete(id);
    this.assistOff.delete(id);
    this.net.delete(id);
    this.seatIps.delete(id);
    this.ackTimers.get(id)?.clear();
    this.ackTimers.delete(id);
    this.bytesAtPerf.delete(id);
    this.reports.delete(id);
    this.pauseBlockedUntil.delete(id);
    // The run stays paused when its pauser leaves; only the host resumes.
    if (this.pauserId === id) this.pauserId = null;
    if (this.hosts.delete(id)) {
      // No host page left: nobody can remove the bots any more, so they go now.
      if (this.hosts.size === 0) this.removeBots();
      return;
    }
    const player = this.state.players.get(id);
    if (!player) return;
    this.state.players.delete(id);
    this.state.playerCount = this.state.players.size;
    if (player.bot) this.stopBotsIfIdle();
    if (this.world.heroes.has(id)) {
      this.log?.write(now(), { ev: 'left', name: player.name, reason });
      this.world.removeHero(id);
      this.state.heroes.delete(id);
    }
    // No players left, or a run with only people still choosing a hero.
    const noHero = this.state.phase === 'running' && this.world.heroes.size === 0;
    if (this.state.phase !== 'lobby' && (this.state.players.size === 0 || noHero)) this.backToLobby('empty');
  }

  override async onDispose(): Promise<void> {
    if (HoldRoom.live.get(this.roomId) === this) HoldRoom.live.delete(this.roomId);
    this.botTickets.clear();
    this.kicks.clear();
    for (const t of this.ackTimers.values()) t.clear();
    this.ackTimers.clear();
    this.bots?.stop();
    this.bots = null;
    if (this.log) await this.endLog('aborted');
    await this.presence.srem(CODES_CHANNEL, this.roomId);
  }

  /** Times the state encoding and send, for the perf lines. */
  override broadcastPatch(): boolean {
    if (this.state.phase !== 'running' || this.state.paused) return super.broadcastPatch();
    const t0 = now();
    const sent = super.broadcastPatch();
    const ms = now() - t0;
    this.runPatches.add(ms);
    this.windowPatches.add(ms);
    return sent;
  }

  // ---- message guards ----

  /** Starts the per-client stats and the JOIN ack timer, for an accepted join. */
  private trackClient(client: Client): void {
    const id = client.sessionId;
    this.net.set(id, {
      received: 0,
      accepted: 0,
      rejected: 0,
      dropped: 0,
      unknown: 0,
      limiter: new RateLimiter(),
      frames: 0,
      framesSince: now(),
    });
    this.armAckTimer(client);
  }

  /**
   * A client that never acknowledges JOIN holds a seat and makes Colyseus queue its replies; it
   * gets joinAckSec to do so (audit 1, R1). Armed again on a reconnect (stage 1f).
   */
  private armAckTimer(client: Client): void {
    const id = client.sessionId;
    this.ackTimers.get(id)?.clear();
    const timer = this.clock.setTimeout(() => {
      this.ackTimers.delete(id);
      if (client.state === ClientState.JOINING) this.forceClose(client);
    }, TUNING.lobby.joinAckSec * 1000);
    this.ackTimers.set(id, timer);
  }

  /**
   * Every frame from every client, before Colyseus sees it. Returns false to drop it.
   * Order: the hard frame cap, the frame types our clients send, then the token bucket.
   */
  private gateFrame(client: Client, buffer: Uint8Array): boolean {
    if (client.state === ClientState.LEAVING || client.state === ClientState.CLOSED) return false;
    const s = this.net.get(client.sessionId);
    if (!s || !buffer || buffer.length === 0) return this.forceClose(client);
    const t = now();
    if (t - s.framesSince >= 1000) {
      s.frames = 0;
      s.framesSince = t;
    }
    if (++s.frames > TUNING.net.maxFramesPerSec) return this.forceClose(client);
    const code = buffer[0]! & PROTOCOL_CODE_MASK;
    const allowed = client.state === ClientState.JOINED ? FRAMES_WHEN_JOINED : FRAMES_WHILE_JOINING;
    if (!allowed.has(code)) return this.forceClose(client);
    if (code !== Protocol.ROOM_DATA) return true;
    return this.guard(client, s, t);
  }

  /** Counts a game message and applies the rate limit. Returns false if it must be dropped. */
  private guard(client: Client, s: NetState, t: number): boolean {
    s.received++;
    if (s.limiter.allow(t)) return true;
    s.dropped++;
    if (s.limiter.shouldKick(t)) {
      this.leaveReasons.set(client.sessionId, 'flooded');
      client.leave(CLOSE.flood);
    }
    return false;
  }

  /** Cuts a client off for breaking the protocol (close 4002, logged as `protocol`). Returns false. */
  private forceClose(client: Client): false {
    if (client.state === ClientState.LEAVING || client.state === ClientState.CLOSED) return false;
    if (!this.leaveReasons.has(client.sessionId)) this.leaveReasons.set(client.sessionId, 'protocol');
    client.leave(FORCED_CLOSE);
    return false;
  }

  /** Drops a client whose unsent backlog passed the limit: it stopped reading (audit 1, O1). */
  private dropStalledReaders(): void {
    for (const c of this.clients) {
      const backlog = (c.ref as { bufferedAmount?: unknown } | undefined)?.bufferedAmount;
      if (typeof backlog === 'number' && backlog > TUNING.net.maxSendBacklogBytes) this.forceClose(c);
    }
  }

  private accept(client: Client): void {
    const s = this.net.get(client.sessionId);
    if (s) s.accepted++;
  }

  private reject(client: Client): void {
    const s = this.net.get(client.sessionId);
    if (s) s.rejected++;
  }

  private isHost(client: Client): boolean {
    return this.hosts.has(client.sessionId);
  }

  // ---- host-added bots ----

  /** Adds one bot playing `hero` (lobby only, while a seat is free). Returns false if refused. */
  private addBot(hero: HeroId): boolean {
    const url = HoldRoom.botUrl;
    if (!url || this.state.phase !== 'lobby') return false;
    const t = now();
    if (this.state.players.size + this.botTickets.pending(t) >= TUNING.lobby.maxPlayers) return false;
    const taken = [...this.state.players.values()].map((p) => p.name).concat(this.botTickets.names(t));
    const name = nextBotName(taken);
    const ticket = this.botTickets.issue(name, t, hero);
    if (!ticket) return false;
    this.bots ??= new BotSupervisor((botName, error) => {
      console.warn(`Bot "${botName}" could not join room ${this.roomId}: ${error}`);
      this.stopBotsIfIdle();
    });
    this.bots.add({ url, code: this.roomId, name, seed: ++this.botSeed, ticket });
    return true;
  }

  /** Every bot leaves; the bot process stops. */
  private removeBots(): void {
    this.botTickets.clear();
    for (const c of this.clients) {
      if (!this.state.players.get(c.sessionId)?.bot) continue;
      this.leaveReasons.set(c.sessionId, 'kicked');
      c.leave(CLOSE.kicked);
    }
    this.stopBotsIfIdle();
  }

  /** Stops the bot process once no bot is in the room or on its way. */
  private stopBotsIfIdle(): void {
    if (!this.bots) return;
    if (this.botTickets.pending(now()) > 0) return;
    for (const p of this.state.players.values()) if (p.bot) return;
    this.bots.stop();
    this.bots = null;
  }

  // ---- pause (stage 1b.3) ----

  /** A player in the run (Esc) or the host page pauses. Returns false if refused. */
  private pause(client: Client): boolean {
    const id = client.sessionId;
    const host = this.isHost(client);
    const t = now();
    const ok = canPause({
      phase: this.state.phase as Phase,
      paused: this.state.paused,
      role: host ? 'host' : 'player',
      inRun: this.world.heroes.has(id),
      nowMs: t,
      blockedUntilMs: this.pauseBlockedUntil.get(id) ?? 0,
    });
    if (!ok) return false;
    this.accept(client);
    const name = host ? '' : (this.world.heroes.get(id)?.name ?? '');
    this.state.paused = true;
    this.state.pausedBy = name;
    this.pauserId = host ? null : id;
    this.pauseStartMs = t;
    this.log?.write(t, host ? { ev: 'paused', host: true } : { ev: 'paused', name });
    return true;
  }

  /** The host page resumes. Returns false if refused. */
  private resume(client: Client): boolean {
    const role = this.isHost(client) ? 'host' : 'player';
    if (!canResume({ phase: this.state.phase as Phase, paused: this.state.paused, role })) return false;
    this.accept(client);
    const t = now();
    const ms = t - this.pauseStartMs;
    this.pausedTotalMs += ms;
    this.world.addPausedTime(ms);
    if (this.pauserId !== null) this.pauseBlockedUntil.set(this.pauserId, t + this.pauseCooldownMs);
    this.clearPause();
    this.log?.write(t, { ev: 'resumed', pausedSec: round1(ms / 1000) });
    // The perf window restarts: no paused time in tick, patch or bandwidth numbers.
    this.lastPerfMs = t;
    this.windowTicks.reset();
    this.windowPatches.reset();
    for (const c of this.clients)
      if (this.bytesAtPerf.has(c.sessionId)) this.bytesAtPerf.set(c.sessionId, socketBytesWritten(c.ref));
    return true;
  }

  private clearPause(): void {
    this.state.paused = false;
    this.state.pausedBy = '';
    this.pauserId = null;
  }

  // ---- lobby flow ----

  private setPhase(phase: Phase): void {
    this.state.phase = phase;
  }

  private startRun(): void {
    if (this.state.phase !== 'lobby') return;
    const players = [...this.state.players.entries()];
    if (players.length === 0 || !players.every(([, p]) => p.ready)) return;
    for (const id of [...this.world.heroes.keys()]) this.world.removeHero(id);
    this.state.heroes.clear();
    for (const [id, p] of players) {
      const heroId = isHeroId(p.hero) ? p.hero : 'ember';
      this.seatHero(id, p, this.world.addHero(id, p.name, heroId));
    }
    const t = now();
    this.world.start(
      t,
      isGameMode(this.state.mode) ? this.state.mode : 'waves',
      this.state.citadel,
      isMapId(this.state.map) ? this.state.map : 'field',
    );
    this.setPhase('running');
    this.syncState();
    // Null-prototype map keyed by player name (a player called __proto__ gets a real key).
    const heroes = Object.create(null) as Record<string, string>;
    for (const [, p] of players) heroes[p.name] = p.hero;
    this.openLog(
      t,
      players.map(([, p]) => p.name),
      players.filter(([, p]) => p.bot).map(([, p]) => p.name),
      heroes,
    );
  }

  /** A player in a running game who has no hero yet. */
  private choosing(id: string): boolean {
    return this.state.phase === 'running' && this.state.players.has(id) && !this.world.heroes.has(id);
  }

  /** The player's side of a new hero: colour, aim assist and the synced entry. */
  private seatHero(id: string, p: PlayerState, h: SimHero): void {
    h.color = p.color;
    h.assist = !this.assistOff.has(id);
    const hs = new HeroState();
    hs.name = p.name;
    hs.hero = h.heroId;
    this.state.heroes.set(id, hs);
  }

  private joinRun(id: string, p: PlayerState): void {
    const h = this.world.joinRun(id, p.name, isHeroId(p.hero) ? p.hero : 'ember');
    if (!h) return;
    p.ready = true;
    this.seatHero(id, p, h);
    this.syncState();
    this.log?.write(now(), {
      ev: 'joined',
      name: p.name,
      hero: h.heroId,
      level: h.level,
      wave: this.state.wave,
    });
  }

  private backToLobby(reason: EndReason = 'aborted'): void {
    if (this.state.phase === 'lobby') return;
    if (this.log) void this.endLog(reason);
    this.world.stop();
    for (const id of [...this.world.heroes.keys()]) this.world.removeHero(id);
    this.state.heroes.clear();
    this.state.enemies.clear();
    this.state.bolts.clear();
    this.state.enemyBolts.clear();
    this.state.result = '';
    this.state.zones.clear();
    this.state.combos.clear();
    this.state.crates.clear();
    this.state.shells.clear();
    this.state.flares.clear();
    this.flareStates.clear();
    this.state.walls.clear();
    this.wallStates.clear();
    this.state.ults.clear();
    this.ultStates.clear();
    this.state.turrets.clear();
    this.turretStates.clear();
    this.crateStates.clear();
    this.shellStates.clear();
    this.enemyStates.clear();
    this.boltStates.clear();
    this.enemyBoltStates.clear();
    this.zoneStates.clear();
    this.comboStates.clear();
    for (const p of this.state.players.values()) p.ready = false;
    this.clearPause();
    this.pauseBlockedUntil.clear();
    this.state.wave = 0;
    this.state.runSec = 0;
    this.setPhase('lobby');
  }

  // ---- simulation ----

  private tick(): void {
    // Paused: nothing steps, so every timer freezes (stage 1b.3).
    if (this.state.phase !== 'running' || this.state.paused) return;
    const t0 = now();
    this.world.step(t0);
    const ended = this.handleEvents(t0);
    this.sendNumbers();
    // Stage H3: server to clients only; the room handles no `fx` from a client.
    if (this.world.fx.length > 0) this.broadcast(SERVER_MSG.fx, this.world.fx);
    this.syncState();
    const ms = now() - t0;
    this.runTicks.add(ms);
    this.windowTicks.add(ms);
    if (ended) {
      const r = this.world.result;
      void this.endLog(r === 'won' || r === 'fell' ? r : 'wiped');
    } else if (t0 - this.lastPerfMs >= this.perfIntervalMs) this.writePerf(t0);
  }

  /**
   * Stage 2h: each player's own damage numbers from this step, as a private message (none when
   * empty). Server to client only; the host page has no hero, so it gets none.
   */
  private sendNumbers(): void {
    const out = this.world.numbers.out;
    if (out.size === 0) return;
    for (const c of this.clients) {
      const o = out.get(c.sessionId);
      if (o) c.send(SERVER_MSG.numbers, numbersMessage(o));
    }
  }

  /** Logs the World's events from the last step (or debug command); true if the run ended. */
  private handleEvents(t0: number): boolean {
    let ended = false;
    for (const ev of this.world.events) {
      switch (ev.type) {
        case 'runEnded': {
          this.state.result = ev.result;
          this.setPhase('ended');
          const msg: RunEndedMessage = {
            wave: ev.wave,
            durationSec: ev.durationSec,
            result: ev.result,
            mode: this.world.mode,
            citadel: this.world.citadelOn,
            map: this.world.map,
            players: this.world.playerStats(),
          };
          this.broadcast(SERVER_MSG.ended, msg);
          ended = true;
          break;
        }
        case 'waveStarted':
          this.log?.write(t0, { ev: ev.type, wave: ev.wave });
          break;
        case 'holdAnnounced':
        case 'holdMoved':
          this.log?.write(t0, { ev: ev.type, wave: ev.wave, x: ev.x, z: ev.z });
          break;
        case 'waveCleared':
          this.log?.write(
            t0,
            ev.citadelDamage === undefined
              ? { ev: ev.type, wave: ev.wave }
              : {
                  ev: ev.type,
                  wave: ev.wave,
                  citadelDamage: ev.citadelDamage,
                  citadelRepair: ev.citadelRepair ?? 0,
                },
          );
          break;
        case 'citadelFell':
          this.log?.write(t0, { ev: 'citadelFell', wave: ev.wave });
          break;
        case 'overcharge': {
          const name = this.world.heroes.get(ev.id)?.name;
          if (name !== undefined) this.log?.write(t0, { ev: 'overcharge', element: ev.element, name });
          break;
        }
        case 'bossSpawned':
        case 'bossKilled':
          this.log?.write(t0, { ev: 'boss', what: ev.type === 'bossSpawned' ? 'spawned' : 'killed' });
          break;
        case 'comboFired':
          this.log?.write(t0, { ev: 'combo', combo: ev.combo, shape: ev.shape, names: ev.names });
          break;
        case 'crateSpawned':
          this.log?.write(t0, { ev: 'crate', kind: ev.kind });
          break;
        case 'pickedUp':
        case 'used': {
          const name = this.world.heroes.get(ev.id)?.name;
          const kind = ev.type === 'pickedUp' ? 'pickup' : 'used';
          if (name !== undefined) this.log?.write(t0, { ev: kind, name, kind: ev.kind });
          break;
        }
        case 'levelUp': {
          const name = this.world.heroes.get(ev.id)?.name;
          if (name !== undefined)
            this.log?.write(t0, {
              ev: 'level',
              name,
              level: ev.level,
              cause: ev.cause,
              wave: this.world.wave,
            });
          break;
        }
        case 'ultCast': {
          const name = this.world.heroes.get(ev.id)?.name;
          if (name !== undefined)
            this.log?.write(t0, { ev: 'ult', name, ult: HEROES[ev.hero].ultimate, wave: this.world.wave });
          break;
        }
        case 'heroDowned':
        case 'heroDied':
        case 'heroRevived': {
          const name = this.world.heroes.get(ev.id)?.name;
          const kind = ev.type === 'heroDowned' ? 'downed' : ev.type === 'heroDied' ? 'died' : 'revived';
          if (name !== undefined) this.log?.write(t0, { ev: kind, name });
          break;
        }
      }
    }
    return ended;
  }

  // ---- match log ----

  private openLog(t: number, names: string[], bots: string[], heroes: Record<string, string>): void {
    if (this.log) void this.endLog('aborted');
    this.runStartMs = t;
    this.lastPerfMs = t;
    this.pausedTotalMs = 0;
    this.runTicks.reset();
    this.windowTicks.reset();
    this.runPatches.reset();
    this.windowPatches.reset();
    this.bytesAtPerf.clear();
    this.reports.clear();
    for (const c of this.clients)
      if (this.state.players.has(c.sessionId)) this.bytesAtPerf.set(c.sessionId, socketBytesWritten(c.ref));
    this.log = new MatchLog(logDir(), this.roomId, new Date(), t);
    this.log.write(t, {
      ev: 'start',
      at: new Date().toISOString(),
      code: this.roomId,
      seed: seedHex(this.seed),
      mode: this.world.mode,
      citadel: this.world.citadelOn,
      map: this.world.map,
      players: names,
      bots,
      heroes,
    });
    this.log.write(t, { ev: 'waveStarted', wave: this.world.wave });
  }

  private writePerf(t: number): void {
    const log = this.log;
    if (!log) return;
    const elapsed = t - this.lastPerfMs;
    // Null-prototype maps keyed by player name: a player called __proto__ gets a real key.
    const perClient: Record<string, number> = Object.create(null) as Record<string, number>;
    let sum = 0;
    let max = 0;
    let n = 0;
    for (const c of this.clients) {
      const p = this.state.players.get(c.sessionId);
      if (!p) continue;
      const bytes = socketBytesWritten(c.ref);
      const rate = kBps(bytes, this.bytesAtPerf.get(c.sessionId) ?? bytes, elapsed);
      this.bytesAtPerf.set(c.sessionId, bytes);
      perClient[p.name] = round2(rate);
      sum += rate;
      if (rate > max) max = rate;
      n++;
    }
    const clients: Record<string, PerfReport> = Object.create(null) as Record<string, PerfReport>;
    for (const [id, r] of this.reports) {
      const p = this.state.players.get(id);
      if (p && t - r.atMs <= this.clientReportMaxAgeMs) clients[p.name] = r.report;
    }
    const mem = memoryMB();
    log.write(t, {
      ev: 'perf',
      tickP95Ms: round2(this.windowTicks.percentile(0.95)),
      tickMaxMs: round2(this.windowTicks.max),
      patchP95Ms: round2(this.windowPatches.percentile(0.95)),
      ticks: this.windowTicks.count,
      heapMB: round2(mem.heapMB),
      rssMB: round2(mem.rssMB),
      enemies: this.world.enemies.count,
      bolts: this.world.projectiles.count,
      players: n,
      kBpsAvg: round2(n > 0 ? sum / n : 0),
      kBpsMax: round2(max),
      kBps: perClient,
      clients,
    });
    this.windowTicks.reset();
    this.windowPatches.reset();
    this.lastPerfMs = t;
  }

  private endLog(reason: EndReason): Promise<void> {
    const log = this.log;
    if (!log) return Promise.resolve();
    this.log = null;
    const t = now();
    const pausedMs = this.pausedTotalMs + (this.state.paused ? t - this.pauseStartMs : 0);
    log.write(t, {
      ev: 'end',
      reason,
      wave: this.world.wave,
      durationSec: Math.round((t - this.runStartMs - pausedMs) / 1000),
      pausedSec: round1(pausedMs / 1000),
      kills: this.world.kills,
      tickP95Ms: round2(this.runTicks.percentile(0.95)),
      tickMaxMs: round2(this.runTicks.max),
      patchP95Ms: round2(this.runPatches.percentile(0.95)),
      players: this.world.playerStats(),
      citadelDamage: this.world.citadelOn ? Math.round(this.world.citadelDmgTotal) : undefined,
    });
    return log.close();
  }

  /** Mirrors the simulation into the synced state. Schema only sends fields that changed. */
  /** Debug commands: only with CROSSFIRE_DEBUG=1, from a player (not a host page), in a running, unpaused run. */
  private debugAllowed(client: Client): boolean {
    return (
      HoldRoom.debugHeroSwitch &&
      this.state.players.has(client.sessionId) &&
      this.state.phase === 'running' &&
      !this.state.paused
    );
  }

  private syncState(): void {
    const w = this.world;
    this.state.wave = w.wave;
    this.state.runSec = Math.floor(w.simTimeSec);
    this.state.waveState = w.waveState;
    // Stage 9: the hold point, and the next site once announced.
    this.state.holdMoves = w.holdMovesNow;
    this.state.holdX = w.hold.x;
    this.state.holdZ = w.hold.z;
    this.state.nextHoldOn = w.nextHold !== null;
    this.state.nextHoldX = w.nextHold?.x ?? 0;
    this.state.nextHoldZ = w.nextHold?.z ?? 0;
    // Stage 3a: the citadel (all 0 with it off).
    this.state.citadelHp = w.citadelHp;
    this.state.citadelMaxHp = w.citadelMaxHp;
    this.state.citadelHitAngle = w.citadelHitAngle;
    this.state.citadelHits = w.citadelHits;
    // Stage 3b: the powers (all 0 with the citadel off), by `elementIndex` (fire, earth, water, air).
    this.state.citadelTiers = w.citadelTiers;
    this.state.ocCdFire = w.ocCd[0]!;
    this.state.ocCdEarth = w.ocCd[1]!;
    this.state.ocCdWater = w.ocCd[2]!;
    this.state.ocCdAir = w.ocCd[3]!;
    this.state.ocCountFire = w.ocCounts[0]!;
    this.state.ocCountEarth = w.ocCounts[1]!;
    this.state.ocCountWater = w.ocCounts[2]!;
    this.state.ocCountAir = w.ocCounts[3]!;
    this.state.fireRingT = w.fireRingT;
    this.state.galePulses = w.galePulses;

    for (const h of w.heroes.values()) {
      const s = this.state.heroes.get(h.id);
      if (!s) continue;
      s.x = h.x;
      s.z = h.z;
      s.facing = h.facing;
      s.hp = h.hp;
      s.maxHp = h.maxHp;
      s.status = h.status;
      s.bleedOut = h.bleedOut;
      s.reviveProgress = h.reviveProgress;
      s.lastSeq = Math.max(0, h.input.seq);
      s.hero = h.heroId;
      s.qCd = h.qCd;
      s.eCd = h.eCd;
      s.stoneSkin = h.stoneSkinT > 0;
      s.dashing = h.dashT > 0;
      s.act = h.act;
      s.actSeq = h.actSeq;
      s.crate = h.crate;
      s.armed = h.armed;
      s.ammo = h.ammo;
      s.flakT = h.flakT;
      s.auras = h.auras;
      s.shield = h.shield;
      s.level = h.level;
      s.xp = h.xp;
      s.uCd = h.uCd;
      s.ultT = h.ultT;
      s.flurryX = h.flurryX;
      s.flurryZ = h.flurryZ;
      s.ampT = h.ampT;
      s.pullKind = h.pullKind;
      s.pullX = h.pullX;
      s.pullZ = h.pullZ;
    }

    this.seen.clear();
    for (let i = 0; i < w.enemies.count; i++) {
      const e = w.enemies.items[i]!;
      this.seen.add(e.uid);
      let s = this.enemyStates.get(e.uid);
      if (!s) {
        s = new EnemyState();
        this.enemyStates.set(e.uid, s);
        this.state.enemies.set(String(e.uid), s);
      }
      s.x = e.x;
      s.z = e.z;
      s.facing = e.facing;
      s.hp = e.hp;
      s.maxHp = e.maxHp;
      s.level = e.level;
      s.scale = e.scale;
      s.state = e.state;
      s.kind = ENEMY_KINDS.indexOf(e.kind);
      s.fx = enemyFx(e);
    }
    for (const uid of this.enemyStates.keys()) {
      if (!this.seen.has(uid)) {
        this.enemyStates.delete(uid);
        this.state.enemies.delete(String(uid));
      }
    }

    this.seen.clear();
    for (let i = 0; i < w.projectiles.count; i++) {
      const p = w.projectiles.items[i]!;
      this.seen.add(p.uid);
      let s = this.boltStates.get(p.uid);
      if (!s) {
        s = new BoltState();
        s.dirX = p.dirX;
        s.dirZ = p.dirZ;
        s.element = elementIndex(HEROES[p.kit].element);
        s.gun = p.gun;
        s.look = boltLookOf(p);
        this.boltStates.set(p.uid, s);
        this.state.bolts.set(String(p.uid), s);
      }
      s.x = p.x;
      s.z = p.z;
    }
    for (const uid of this.boltStates.keys()) {
      if (!this.seen.has(uid)) {
        this.boltStates.delete(uid);
        this.state.bolts.delete(String(uid));
      }
    }

    this.seen.clear();
    for (let i = 0; i < w.enemyBolts.count; i++) {
      const b = w.enemyBolts.items[i]!;
      this.seen.add(b.uid);
      let s = this.enemyBoltStates.get(b.uid);
      if (!s) {
        s = new EnemyBoltState();
        s.dirX = b.dirX;
        s.dirZ = b.dirZ;
        s.look = b.look;
        this.enemyBoltStates.set(b.uid, s);
        this.state.enemyBolts.set(String(b.uid), s);
      }
      s.x = b.x;
      s.z = b.z;
    }
    for (const uid of this.enemyBoltStates.keys()) {
      if (!this.seen.has(uid)) {
        this.enemyBoltStates.delete(uid);
        this.state.enemyBolts.delete(String(uid));
      }
    }

    this.seen.clear();
    for (let i = 0; i < w.zones.count; i++) {
      const zn = w.zones.items[i]!;
      this.seen.add(zn.uid);
      let s = this.zoneStates.get(zn.uid);
      if (!s) {
        s = new ZoneState();
        s.x = zn.x;
        s.z = zn.z;
        s.element = zn.element;
        s.zone = zn.zone;
        s.owner = zn.ownerId;
        this.zoneStates.set(zn.uid, s);
        this.state.zones.set(String(zn.uid), s);
      }
      s.remaining = zn.remaining;
      s.fused = zn.fused;
    }
    for (const uid of this.zoneStates.keys()) {
      if (!this.seen.has(uid)) {
        this.zoneStates.delete(uid);
        this.state.zones.delete(String(uid));
      }
    }

    this.seen.clear();
    for (let i = 0; i < w.combos.count; i++) {
      const c = w.combos.items[i]!;
      this.seen.add(c.uid);
      let s = this.comboStates.get(c.uid);
      if (!s) {
        s = new ComboState();
        s.kind = c.kind;
        s.shape = c.shape;
        s.dirX = c.dirX;
        s.dirZ = c.dirZ;
        s.nameA = c.nameA;
        s.nameB = c.nameB;
        this.comboStates.set(c.uid, s);
        this.state.combos.set(String(c.uid), s);
      }
      // Firestorm's zone drifts, so the centre is synced every tick.
      s.x = c.x;
      s.z = c.z;
      s.remaining = Math.max(0, c.life - c.age);
    }
    for (const uid of this.comboStates.keys()) {
      if (!this.seen.has(uid)) {
        this.comboStates.delete(uid);
        this.state.combos.delete(String(uid));
      }
    }

    this.seen.clear();
    for (let i = 0; i < w.crates.count; i++) {
      const c = w.crates.items[i]!;
      this.seen.add(c.uid);
      let s = this.crateStates.get(c.uid);
      if (!s) {
        s = new CrateState();
        s.kind = c.kind;
        this.crateStates.set(c.uid, s);
        this.state.crates.set(String(c.uid), s);
      }
      // Stage 3d: a crate moves only while a magnet pulls it (unchanged values send nothing).
      s.x = c.x;
      s.z = c.z;
    }
    for (const uid of this.crateStates.keys()) {
      if (!this.seen.has(uid)) {
        this.crateStates.delete(uid);
        this.state.crates.delete(String(uid));
      }
    }

    // Stage 3d: sentry turrets.
    this.seen.clear();
    for (let i = 0; i < w.turrets.count; i++) {
      const tu = w.turrets.items[i]!;
      this.seen.add(tu.uid);
      let s = this.turretStates.get(tu.uid);
      if (!s) {
        s = new TurretState();
        s.owner = tu.ownerId;
        s.x = tu.x;
        s.z = tu.z;
        this.turretStates.set(tu.uid, s);
        this.state.turrets.set(String(tu.uid), s);
      }
      s.facing = tu.facing;
      s.remaining = tu.t;
    }
    for (const uid of this.turretStates.keys()) {
      if (!this.seen.has(uid)) {
        this.turretStates.delete(uid);
        this.state.turrets.delete(String(uid));
      }
    }

    this.seen.clear();
    for (let i = 0; i < w.shells.count; i++) {
      const sh = w.shells.items[i]!;
      this.seen.add(sh.uid);
      let s = this.shellStates.get(sh.uid);
      if (!s) {
        s = new ShellState();
        s.x = sh.x;
        s.z = sh.z;
        this.shellStates.set(sh.uid, s);
        this.state.shells.set(String(sh.uid), s);
      }
      s.remaining = Math.max(0, sh.t);
    }
    for (const uid of this.shellStates.keys()) {
      if (!this.seen.has(uid)) {
        this.shellStates.delete(uid);
        this.state.shells.delete(String(uid));
      }
    }

    this.seen.clear();
    for (let i = 0; i < w.flares.count; i++) {
      const f = w.flares.items[i]!;
      this.seen.add(f.uid);
      let s = this.flareStates.get(f.uid);
      if (!s) {
        s = new FlareState();
        s.x = f.x;
        s.z = f.z;
        s.name = f.name;
        s.color = f.color;
        this.flareStates.set(f.uid, s);
        this.state.flares.set(String(f.uid), s);
      }
      s.remaining = Math.max(0, f.remaining);
    }
    for (const uid of this.flareStates.keys()) {
      if (!this.seen.has(uid)) {
        this.flareStates.delete(uid);
        this.state.flares.delete(String(uid));
      }
    }

    // Stage 2c: Wind walls (fixed in place; only the time left changes).
    this.seen.clear();
    for (let i = 0; i < w.walls.count; i++) {
      const wl = w.walls.items[i]!;
      this.seen.add(wl.uid);
      let s = this.wallStates.get(wl.uid);
      if (!s) {
        s = new WallState();
        s.x1 = wl.x1;
        s.z1 = wl.z1;
        s.x2 = wl.x2;
        s.z2 = wl.z2;
        this.wallStates.set(wl.uid, s);
        this.state.walls.set(String(wl.uid), s);
      }
      s.remaining = Math.max(0, wl.remaining);
    }
    for (const uid of this.wallStates.keys()) {
      if (!this.seen.has(uid)) {
        this.wallStates.delete(uid);
        this.state.walls.delete(String(uid));
      }
    }

    // Stage 2e: Meteor marks and Fortress domes (fixed in place; only the time left changes).
    this.seen.clear();
    // Stage M1: the Mortar Mages' lob marks ride the same list (`kind: 'lob'`, their own id range).
    for (let i = 0; i < w.ults.count + w.lobs.count; i++) {
      const u = i < w.ults.count ? w.ults.items[i]! : w.lobs.items[i - w.ults.count]!;
      this.seen.add(u.uid);
      let s = this.ultStates.get(u.uid);
      if (!s) {
        s = new UltState();
        s.kind = u.kind;
        s.x = u.x;
        s.z = u.z;
        this.ultStates.set(u.uid, s);
        this.state.ults.set(String(u.uid), s);
      }
      s.remaining = Math.max(0, u.remaining);
      s.solid = u.kind === 'pillar' && u.riseT <= 1e-9;
      s.group = u.group & 0xffff;
    }
    for (const uid of this.ultStates.keys()) {
      if (!this.seen.has(uid)) {
        this.ultStates.delete(uid);
        this.state.ults.delete(String(uid));
      }
    }
  }

  // ---- room code ----

  private async generateRoomCode(): Promise<string> {
    const taken = await this.presence.smembers(CODES_CHANNEL);
    let code: string;
    do {
      code = '';
      for (let i = 0; i < 4; i++)
        code += ROOM_CODE_LETTERS[Math.floor(Math.random() * ROOM_CODE_LETTERS.length)];
    } while (taken.includes(code));
    await this.presence.sadd(CODES_CHANNEL, code);
    return code;
  }
}

/** Test-only variant: every client looks like it comes from another laptop on the LAN. */
export class RemoteOnlyHoldRoom extends HoldRoom {
  override isHostAddress(): boolean {
    return false;
  }
}

/**
 * Test-only load room (`hold_load`), registered only when the server runs with
 * CROSSFIRE_LOAD_ROOM=1. Heroes take no damage and the field stays at the enemy cap the host
 * asks for (`enemyCap` create option, at most the game cap). With `turrets: true` (stage 3d) every
 * standing bot always has a sentry turret. Everything else is a normal room.
 */
export class LoadHoldRoom extends HoldRoom {
  protected override worldOptions(options: unknown): WorldOptions {
    const o = typeof options === 'object' && options !== null ? (options as Record<string, unknown>) : {};
    // Stage 3d: `turrets: true` keeps a sentry turret by every standing bot (the 8-turret load test).
    return { tuning: loadTuning(TUNING, o.enemyCap), loadTurrets: o.turrets === true };
  }
}

/** Test-only room name (createApp({ testRooms })): see QuickHoldRoom. */
export const QUICK_ROOM = 'hold_quick';

/**
 * Test-only quick room (stage 1d integration tests): ten empty waves with 1 s breaks; crates from
 * 0.2 s, every 0.5 s; harmless minions. Registered only with createApp({ testRooms: true }),
 * never in production.
 */
export class QuickHoldRoom extends HoldRoom {
  protected override worldOptions(): WorldOptions {
    const t = structuredClone(TUNING);
    // Ten empty waves, the length of a real run (stage 1e).
    t.waves.table = Array.from({ length: 10 }, () => ({}));
    t.waves.breakSec = 1;
    t.pickups.firstCrateSec = 0.2;
    t.pickups.crateIntervalMinSec = 0.5;
    t.pickups.crateIntervalMaxSec = 0.5;
    t.enemies.rusher.damage = 0;
    return { tuning: t };
  }
}

/** Test-only room name (createApp({ testRooms })): see BossHoldRoom. */
export const BOSS_ROOM = 'hold_boss';

/**
 * Test-only boss room (stage 1e.1 integration tests): one wave of a weak, fast boss and a ranged
 * skeleton, with a short telegraph and no crates. Registered only with createApp({ testRooms }).
 */
export class BossHoldRoom extends HoldRoom {
  protected override worldOptions(): WorldOptions {
    const t = structuredClone(TUNING);
    t.waves.table = [{ boss: 1, ranged: 1 }];
    t.enemies.telegraphSec = 0.5;
    t.enemies.boss.baseHp = 1;
    t.enemies.boss.speed = 6;
    t.enemies.ranged.speed = 6;
    t.pickups.firstCrateSec = 1e9;
    return { tuning: t };
  }
}

/** Test-only room name (createApp({ testRooms })): see ReconnectHoldRoom. */
export const RECONNECT_ROOM = 'hold_reconnect';

/** Test-only (stage 1f): the quick room with a short reconnect window. */
export class ReconnectHoldRoom extends QuickHoldRoom {
  static windowSec = 2;
  protected override get reconnectSec(): number {
    return ReconnectHoldRoom.windowSec;
  }
}
