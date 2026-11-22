import { TUNING, type SoundFile } from '@crossfire/shared/tuning';

/** Stage 3e: the sound files by sound name (see `TUNING.client.sound.files`). */
export type SoundFiles = Partial<Record<string, SoundFile>>;

/** The part of `fetch` the bank uses. */
export type FetchLike = (url: string) => Promise<{ ok: boolean; arrayBuffer(): Promise<ArrayBuffer> }>;

/** A decoded sound: a real AudioBuffer fits. */
export interface DecodedLike {
  readonly duration: number;
  getChannelData(channel: number): Float32Array;
}

/** The part of an AudioContext the bank needs. */
export interface DecoderLike {
  decodeAudioData(data: ArrayBuffer): Promise<DecodedLike>;
}

/** One file ready to play: its buffer and loudness. */
export interface BankPick {
  buffer: DecodedLike;
  gain: number;
}

interface Slot {
  url: string;
  bytes: ArrayBuffer | null;
  buffer: DecodedLike | null;
  done: boolean;
}

interface Entry {
  gain: number;
  slots: Slot[];
  next: number;
}

function browserFetch(): FetchLike {
  const f = (globalThis as { fetch?: FetchLike }).fetch;
  return f ? (url) => f(url) : () => Promise.reject(new Error('no fetch'));
}

/**
 * Stage 3e: the sound files. `load()` (called when the lobby shows, never before) fetches every
 * file once; the bytes wait until `attach()` hands over the audio context (the first gesture),
 * then decode. A file that fails to fetch or decode is dropped: its sound keeps its recipe. Files
 * of one sound play in turn.
 */
export class SoundBank {
  /** Files decoded and files that failed (the debug view reads it). */
  readonly stats = { loaded: 0, failed: 0 };
  private readonly entries = new Map<string, Entry>();
  private decoder: DecoderLike | null = null;
  private started = false;

  constructor(
    files: SoundFiles = TUNING.client.sound.files,
    private readonly fetchFn: FetchLike = browserFetch(),
    private readonly base = '/sounds/',
  ) {
    for (const [name, f] of Object.entries(files)) {
      if (!f || f.files.length === 0) continue;
      this.entries.set(name, {
        gain: f.gain,
        next: 0,
        slots: f.files.map((file) => ({ url: base + file, bytes: null, buffer: null, done: false })),
      });
    }
  }

  /** Starts fetching every file (once). */
  load(): void {
    if (this.started) return;
    this.started = true;
    for (const e of this.entries.values()) for (const s of e.slots) void this.fetchSlot(s);
  }

  /** The audio context exists: decode what has arrived, and what arrives later. */
  attach(decoder: DecoderLike): void {
    if (this.decoder || typeof decoder.decodeAudioData !== 'function') return;
    this.decoder = decoder;
    for (const e of this.entries.values()) for (const s of e.slots) if (s.bytes) this.decode(s);
  }

  /** The next file of `name` to play, or null (no decoded file: play the recipe). */
  peek(name: string): BankPick | null {
    const e = this.entries.get(name);
    if (!e) return null;
    const n = e.slots.length;
    for (let i = 0; i < n; i++) {
      const s = e.slots[(e.next + i) % n]!;
      if (s.buffer) return { buffer: s.buffer, gain: e.gain };
    }
    return null;
  }

  /** `name`'s file from `peek` was played: the next call takes the following one. */
  advance(name: string): void {
    const e = this.entries.get(name);
    if (!e) return;
    const n = e.slots.length;
    for (let i = 0; i < n; i++) {
      const k = (e.next + i) % n;
      if (e.slots[k]!.buffer) {
        e.next = (k + 1) % n;
        return;
      }
    }
  }

  private async fetchSlot(s: Slot): Promise<void> {
    try {
      const res = await this.fetchFn(s.url);
      if (!res.ok) throw new Error(`${s.url}: not found`);
      s.bytes = await res.arrayBuffer();
    } catch {
      this.fail(s);
      return;
    }
    if (this.decoder) this.decode(s);
  }

  private decode(s: Slot): void {
    const bytes = s.bytes;
    const d = this.decoder;
    if (!bytes || !d || s.done) return;
    // decodeAudioData detaches the bytes, so they are let go here.
    s.bytes = null;
    let p: Promise<DecodedLike>;
    try {
      p = d.decodeAudioData(bytes);
    } catch {
      this.fail(s);
      return;
    }
    p.then(
      (b) => {
        s.buffer = b;
        s.done = true;
        this.stats.loaded++;
      },
      () => this.fail(s),
    );
  }

  private fail(s: Slot): void {
    if (s.done) return;
    s.done = true;
    s.bytes = null;
    this.stats.failed++;
  }
}
