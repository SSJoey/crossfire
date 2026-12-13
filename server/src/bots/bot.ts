import type { Client, Room } from '@colyseus/sdk';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroId } from '@crossfire/shared/heroes';
import {
  isMapId,
  MSG,
  SERVER_MSG,
  type HeroStatus,
  type InputMessage,
  type Phase,
} from '@crossfire/shared/types';
import type { Pillar } from '@crossfire/shared/rules/rampart';
import { decide, syncedKind, type BotEnemy, type BotUnit, type BotView } from './brain';

const INPUT_MS = 1000 / TUNING.tickHz;
/** A bot sets itself ready again this long after the room returns to the lobby. */
const READY_DELAY_MS = 1000;

/** The part of the synced room state a bot reads (decoded by the SDK, see rooms/state.ts). */
interface SyncMap<T> {
  get(key: string): T | undefined;
  forEach(cb: (value: T, key: string) => void): void;
}
interface BotRoomState {
  phase: Phase;
  players: SyncMap<{ ready: boolean }>;
  ults?: SyncMap<{ kind: string; x: number; z: number; solid: boolean; group: number }>;
  heroes: SyncMap<{
    x: number;
    z: number;
    status: HeroStatus;
    hero: HeroId;
    hp: number;
    maxHp: number;
    qCd: number;
    eCd: number;
    level: number;
    uCd: number;
  }>;
  /** `kind` is the synced index into ENEMY_KINDS (`syncedKind` turns it into a kind). */
  enemies: SyncMap<{ x: number; z: number; state: string; kind: number; facing: number }>;
  /** Stage 3b: the citadel and its overcharge cooldowns (by element). */
  citadel: boolean;
  citadelHp: number;
  /** Stage 9: the hold point (the map centre until it moves). */
  holdX: number;
  holdZ: number;
  /** Stage 3c: the map id. */
  map: string;
  ocCdFire: number;
  ocCdEarth: number;
  ocCdWater: number;
  ocCdAir: number;
}

/**
 * A headless player: joins by room code through the normal protocol, gets ready by itself,
 * and sends one input per server tick decided by the bot brain. Used for the load test and to
 * fill a game (1 player + 7 bots).
 */
export class Bot {
  room: Room | null = null;
  connected = false;
  closeCode: number | undefined;
  private seq = 1;
  private inputTimer: ReturnType<typeof setInterval> | null = null;
  private readyTimer: ReturnType<typeof setTimeout> | null = null;
  private startedMs = 0;
  private state: BotRoomState | null = null;
  private readonly view: BotView;
  /** Stage 3b: reused citadel view (no per-input allocation). */
  private readonly ocCd = [0, 0, 0, 0];
  private readonly holdView = { x: 0, z: 0 };
  private readonly citadelView = { up: false, ocCd: this.ocCd as readonly number[] };
  private readonly heroPool: BotUnit[] = [];
  private readonly enemyPool: BotEnemy[] = [];

  constructor(
    private readonly sdk: Client,
    readonly code: string,
    readonly name: string,
    readonly seed: number,
    /** One-time ticket from the room, so the server marks this player as a bot (host-added bots). */
    private readonly botTicket?: string,
    /** A hero to pick in the lobby, like a player (bots without a ticket, stage 1e.3). */
    private readonly pick?: HeroId,
  ) {
    this.view = { meId: '', heroes: [], enemies: [], timeSec: 0, seed, chasing: false };
  }

  /** Joins the room. Rejects with the server's message if the join is refused. */
  async start(): Promise<void> {
    const room = await this.sdk.joinById(
      this.code,
      this.botTicket ? { name: this.name, botTicket: this.botTicket } : { name: this.name },
    );
    this.room = room;
    this.connected = true;
    this.startedMs = performance.now();
    this.view.meId = room.sessionId;
    room.onLeave((code: number) => {
      this.connected = false;
      this.closeCode = code;
      this.clearTimers();
    });
    room.onStateChange((s: unknown) => this.onState(s as BotRoomState));
    // Stage 2h: a bot's own damage numbers come too; it has no use for them.
    room.onMessage(SERVER_MSG.numbers, () => {});
    if (this.pick) room.send(MSG.pick, { hero: this.pick });
    room.send(MSG.ready, { ready: true });
    this.inputTimer = setInterval(() => this.sendInput(), INPUT_MS);
  }

  async stop(): Promise<void> {
    this.clearTimers();
    const room = this.room;
    if (room && this.connected) {
      this.connected = false;
      await room.leave().catch(() => undefined);
    }
  }

  private clearTimers(): void {
    if (this.inputTimer) clearInterval(this.inputTimer);
    if (this.readyTimer) clearTimeout(this.readyTimer);
    this.inputTimer = null;
    this.readyTimer = null;
  }

  private onState(s: BotRoomState): void {
    this.state = s;
    if (s.phase !== 'lobby' || this.readyTimer || !this.room) return;
    const me = s.players.get(this.room.sessionId);
    if (!me || me.ready) return;
    this.readyTimer = setTimeout(() => {
      this.readyTimer = null;
      if (this.connected && this.state?.phase === 'lobby') this.room?.send(MSG.ready, { ready: true });
    }, READY_DELAY_MS);
  }

  private sendInput(): void {
    const s = this.state;
    const room = this.room;
    if (!s || !room || !this.connected || s.phase !== 'running') return;
    const v = this.view;
    v.timeSec = (performance.now() - this.startedMs) / 1000;
    v.heroes.length = 0;
    v.enemies.length = 0;
    let i = 0;
    s.heroes.forEach((h, id) => {
      const u = (this.heroPool[i++] ??= {
        id: '',
        x: 0,
        z: 0,
        status: 'standing',
        hero: 'ember',
        hp: 0,
        maxHp: 0,
        qCd: 0,
        eCd: 0,
        level: 1,
        uCd: 0,
      });
      u.id = id;
      u.x = h.x;
      u.z = h.z;
      u.status = h.status;
      u.hero = h.hero;
      u.hp = h.hp;
      u.maxHp = h.maxHp;
      u.qCd = h.qCd;
      u.eCd = h.eCd;
      u.level = h.level;
      u.uCd = h.uCd;
      v.heroes.push(u);
    });
    let j = 0;
    s.enemies.forEach((e) => {
      const u = (this.enemyPool[j++] ??= { x: 0, z: 0, state: '', kind: 'rusher' });
      u.x = e.x;
      u.z = e.z;
      u.state = e.state;
      u.kind = syncedKind(e.kind);
      u.facing = e.facing;
      v.enemies.push(u);
    });
    // Stage 3b: the citadel's state for the overcharge (absent with it off).
    if (s.citadel) {
      const cd = this.ocCd;
      cd[0] = s.ocCdFire;
      cd[1] = s.ocCdEarth;
      cd[2] = s.ocCdWater;
      cd[3] = s.ocCdAir;
      v.citadel = this.citadelView;
      this.citadelView.up = s.citadelHp > 0;
    } else v.citadel = undefined;
    v.map = isMapId(s.map) ? s.map : 'field';
    // Stage 9: where the hold point stands.
    this.holdView.x = s.holdX;
    this.holdView.z = s.holdZ;
    v.hold = this.holdView;
    // Stage H4b: risen pillars, in arc order within a cast (one cast per caster at a time).
    const pillars: Pillar[] = [];
    let seq = 0;
    const lobs: { x: number; z: number }[] = [];
    s.ults?.forEach((u) => {
      if (u.kind === 'lob') lobs.push({ x: u.x, z: u.z });
      if (u.kind !== 'pillar' || !u.solid) return;
      const r = TUNING.ultimates.rampart.pillarRadius;
      pillars.push({ x: u.x, z: u.z, r, kind: 'pillar', group: u.group, seq: seq++ });
    });
    v.pillars = pillars;
    v.lobs = lobs;
    const { chasing, ...c } = decide(v, TUNING);
    v.chasing = chasing;
    // Q is cast in one input (no preview), like a quick tap-and-release (stage 1e.3).
    const msg: InputMessage = { seq: this.seq++, ...c, qHeld: false };
    room.send(MSG.input, msg);
  }
}
