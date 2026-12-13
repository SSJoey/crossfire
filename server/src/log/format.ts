import { ROOM_CODE_LETTERS, type PerfReport, type PlayerStats } from '@crossfire/shared/types';

/**
 * Match log events. One JSON object per line, `t` (ms since the run started) and `ev` first.
 * Names only: never an IP address or a session id.
 */
/** Stage 3a: 'fell', the citadel fell. */
export type EndReason = 'won' | 'wiped' | 'fell' | 'aborted' | 'empty';
/**
 * `protocol`: Colyseus cut the client off (over the frame cap or a protocol error).
 * `timeout`: dropped mid-run and not back within the reconnect window (stage 1f).
 */
/** `quit`: the player chose "Leave game" (a consented leave, stage 2a). */
export type LeaveReason = 'left' | 'quit' | 'kicked' | 'flooded' | 'protocol' | 'timeout';

export type LogEvent =
  | {
      ev: 'start';
      at: string;
      code: string;
      /** 128 bits as 32 hex characters (audit 2, F1). */
      seed: string;
      /** Stage 2g: 'waves' or 'endless'. */
      mode: string;
      /** Stage 3a: Citadel mode (the room always writes it). */
      citadel?: boolean;
      /** Stage 3c: the map id (the room always writes it). */
      map?: string;
      players: string[];
      bots: string[];
      /** Hero per player name (stage 1b). */
      heroes: Record<string, string>;
    }
  | { ev: 'waveStarted'; wave: number }
  /** Stage 1e: the wave-10 boss rose, or died. */
  | { ev: 'boss'; what: 'spawned' | 'killed' }
  /** Stage 3a: `citadelDamage`, HP the citadel lost this wave; stage 3j: `citadelRepair`, HP given back at its end (citadel on only). */
  | { ev: 'waveCleared'; wave: number; citadelDamage?: number; citadelRepair?: number }
  /** Stage 9: the next hold site announced, and the hold point's move (map coordinates, m). */
  | { ev: 'holdAnnounced'; wave: number; x: number; z: number }
  | { ev: 'holdMoved'; wave: number; x: number; z: number }
  /** Stage 3a: the citadel fell. */
  | { ev: 'citadelFell'; wave: number }
  /** Stage 3b: a hero (by name) overcharged its element's citadel power. */
  | { ev: 'overcharge'; element: string; name: string }
  /** Stage 1c: two zones fused. `names`: the older zone's owner, then the newer one's. */
  | { ev: 'combo'; combo: string; shape: string; names: [string, string] }
  | { ev: 'downed'; name: string }
  | { ev: 'died'; name: string }
  | { ev: 'revived'; name: string }
  | { ev: 'left'; name: string; reason: LeaveReason }
  /** A player joined a run in progress (2026-12-05). */
  | { ev: 'joined'; name: string; hero: string; level: number; wave: number }
  /** Stage 1f: a player's connection dropped mid-run (the seat waits), and came back. */
  | { ev: 'dropped'; name: string }
  | { ev: 'reconnected'; name: string; afterSec: number }
  /** Stage 1f: a dead player's support flare. */
  | { ev: 'flare'; name: string }
  /** Stage 1b.3: a player (by name) or the host page paused the run. */
  | { ev: 'paused'; name: string }
  | { ev: 'paused'; host: true }
  /** The host resumed; how long this pause lasted. */
  | { ev: 'resumed'; pausedSec: number }
  /** Stage 1d: crates and the Crate slot. */
  | { ev: 'crate'; kind: string }
  | { ev: 'pickup'; name: string; kind: string }
  | { ev: 'used'; name: string; kind: string }
  /** Stage 2d: a hero levelled up (its own XP, the catch-up rule or the debug key). */
  | { ev: 'level'; name: string; level: number; cause: 'xp' | 'catchUp' | 'debug'; wave: number }
  /** Stage 2e: a hero cast its ultimate (its display name, e.g. 'Meteor'). */
  | { ev: 'ult'; name: string; ult: string; wave: number }
  | {
      ev: 'perf';
      tickP95Ms: number;
      tickMaxMs: number;
      /** State encoding + send (Colyseus broadcastPatch), timed separately from the tick. */
      patchP95Ms: number;
      ticks: number;
      heapMB: number;
      rssMB: number;
      enemies: number;
      bolts: number;
      players: number;
      kBpsAvg: number;
      kBpsMax: number;
      kBps: Record<string, number>;
      /** Each player's latest client report (tier, fps, 1% low, canvas), by name. Bots send none. */
      clients: Record<string, PerfReport>;
    }
  | {
      ev: 'end';
      reason: EndReason;
      wave: number;
      /** Run time, paused time excluded. */
      durationSec: number;
      /** Total paused time, an open pause included (stage 1b.3). */
      pausedSec: number;
      kills: number;
      tickP95Ms: number;
      tickMaxMs: number;
      patchP95Ms: number;
      /** Stage 1f: a row per player (name, hero, colour, kills, combos, revives, downs). */
      players: PlayerStats[];
      /** Stage 3a: HP the citadel lost this run (citadel on only). */
      citadelDamage?: number;
    };

/** One log line, newline included. JSON escaping keeps any name on a single line. */
export function logLine(t: number, event: LogEvent): string {
  return JSON.stringify({ t: Math.round(t), ...event }) + '\n';
}

const CODE_RE = new RegExp(`^[${ROOM_CODE_LETTERS}]{4}$`);

/** `2026-11-02T20-15-03.123Z_ABCD.jsonl`: sortable, no colons (safe on every filesystem). */
export function logFileName(start: Date, code: string): string {
  if (!CODE_RE.test(code)) throw new Error(`Invalid room code for a log file: ${JSON.stringify(code)}`);
  return `${start.toISOString().replace(/:/g, '-')}_${code}.jsonl`;
}

/** Rounds to 1 decimal (paused seconds). */
export function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Rounds to 2 decimals for compact perf lines. */
export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
