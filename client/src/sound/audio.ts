import { TUNING, type SoundRecipe } from '@crossfire/shared/tuning';
import { distanceGain, effectiveVolume, pan, Voices } from './mix';
import { noteFreq, type SoundName } from './recipes';
import type { DecoderLike, SoundBank } from './bank';

const S = TUNING.client.sound;
const R: Record<string, SoundRecipe> = S.recipes;
const SILENT = 0.0001;

/*
 * The parts of Web Audio the player uses, as small structural types (no DOM lib needed, so the unit
 * tests typecheck in Node; a real AudioContext fits them, and a fake one stands in for the tests).
 */
interface ParamLike {
  value: number;
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
  exponentialRampToValueAtTime(v: number, t: number): unknown;
}
interface NodeLike {
  connect(to: never): unknown;
}
interface GainLike extends NodeLike {
  gain: ParamLike;
}
interface SourceLike extends NodeLike {
  start(t: number): void;
  stop(t: number): void;
}
interface OscLike extends SourceLike {
  type: string;
  frequency: ParamLike;
}
interface FilterLike extends NodeLike {
  type: string;
  frequency: ParamLike;
  Q: ParamLike;
}
interface BufferLike {
  getChannelData(channel: number): Float32Array;
}
interface BufferSourceLike extends SourceLike {
  buffer: BufferLike | null;
}
interface PannerLike extends NodeLike {
  pan: ParamLike;
}
export interface AudioCtxLike extends Partial<DecoderLike> {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: string;
  readonly destination: unknown;
  createGain(): GainLike;
  createOscillator(): OscLike;
  createBiquadFilter(): FilterLike;
  createBufferSource(): BufferSourceLike;
  createStereoPanner(): PannerLike;
  createBuffer(channels: number, length: number, sampleRate: number): BufferLike;
  suspend(): Promise<void>;
  resume(): Promise<void>;
}

/** Connects `a` to `b` (the structural types above leave `connect`'s argument open). */
function link(a: NodeLike, b: unknown): void {
  (a.connect as (to: unknown) => unknown).call(a, b);
}

/** The browser's AudioContext, or null where there is none. */
export function browserAudio(): AudioCtxLike | null {
  const C = (globalThis as { AudioContext?: new () => unknown }).AudioContext;
  return C ? (new C() as AudioCtxLike) : null;
}

/**
 * Placeholder sound effects (stage 1g.2), synthesized with Web Audio: no files. `play` builds a
 * few one-shot nodes per sound event (never per frame), within the voice limits. A sound with a
 * place fades with distance from the camera and pans; one without (my own action, a team cue)
 * plays at full volume. Silent until the first gesture `unlock`s it, while the tab is hidden,
 * while paused, and when muted.
 */
export class Sfx {
  /** Sounds actually started, by name (the debug view reads it). */
  readonly played: Record<string, number> = {};
  /** Stage 3e: of those, the ones played from a sound file. */
  readonly fromFile: Record<string, number> = {};
  private ctx: AudioCtxLike | null = null;
  private master: GainLike | null = null;
  private noise: BufferLike | null = null;
  private readonly voices = new Voices(S.voices);
  private volume: number = S.defaultVolume;
  private muted = false;
  private hidden = false;
  private paused = false;
  private lx = 0;
  private lz = 0;
  private tried = false;

  constructor(
    private readonly factory: () => AudioCtxLike | null = browserAudio,
    private readonly bank: SoundBank | null = null,
  ) {}

  /** 'none' before the first gesture (or without Web Audio), else the context's state. */
  get state(): string {
    return this.ctx ? this.ctx.state : 'none';
  }

  /** Call from a click or key press: creates (once) and resumes the audio. */
  unlock(): void {
    if (!this.ctx && !this.tried) {
      this.tried = true;
      try {
        this.ctx = this.factory();
      } catch {
        this.ctx = null;
      }
      const c = this.ctx;
      if (c) {
        this.master = c.createGain();
        this.master.gain.value = effectiveVolume(this.volume, this.muted);
        link(this.master, c.destination);
        const len = Math.max(1, Math.floor(c.sampleRate));
        this.noise = c.createBuffer(1, len, c.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        if (this.bank && typeof c.decodeAudioData === 'function') this.bank.attach(c as DecoderLike);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && !this.hidden) this.ctx.resume().catch(() => undefined);
  }

  setVolume(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    if (this.master) this.master.gain.value = effectiveVolume(volume, muted);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** The tab is hidden: suspend the audio (the host tab in the background stays silent). */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    const c = this.ctx;
    if (!c) return;
    if (hidden && c.state === 'running') c.suspend().catch(() => undefined);
    else if (!hidden && c.state === 'suspended') c.resume().catch(() => undefined);
  }

  /** Where the camera looks (sounds with a place are heard from here). */
  setListener(x: number, z: number): void {
    this.lx = x;
    this.lz = z;
  }

  /** Plays a sound; `x`, `z` place it in the world. Returns whether it started. */
  play(name: SoundName, x?: number, z?: number): boolean {
    const c = this.ctx;
    const master = this.master;
    if (!c || !master || this.hidden || this.paused || c.state !== 'running') return false;
    if (effectiveVolume(this.volume, this.muted) <= 0) return false;
    const r = R[name];
    if (!r) return false;
    let g = 1;
    let p = 0;
    if (x !== undefined && z !== undefined) {
      g = distanceGain(x - this.lx, z - this.lz);
      if (g <= 0) return false;
      p = pan(x - this.lx);
    }
    const t = c.currentTime;
    const file = this.bank ? this.bank.peek(name) : null;
    const dur = file ? file.buffer.duration : r.dur;
    if (!this.voices.tryStart(name, r.cap, r.gap, t * 1000, dur * 1000)) return false;

    let out: NodeLike = master;
    if (p !== 0) {
      const sp = c.createStereoPanner();
      sp.pan.value = p;
      link(sp, master);
      out = sp;
    }
    if (file) {
      // Stage 3e: the sound's file, in turn with its other files.
      this.bank!.advance(name);
      const env = c.createGain();
      env.gain.value = file.gain * g;
      link(env, out);
      const b = c.createBufferSource();
      b.buffer = file.buffer;
      link(b, env);
      b.start(t);
      this.played[name] = (this.played[name] ?? 0) + 1;
      this.fromFile[name] = (this.fromFile[name] ?? 0) + 1;
      return true;
    }
    const notes = r.notes ?? [0];
    const n = notes.length;
    const len = r.chord ? r.dur : r.dur / n;
    const peak = (r.gain * g) / (r.chord ? n : 1);
    for (let i = 0; i < n; i++) {
      const t0 = r.chord ? t : t + i * len;
      const semi = notes[i]!;
      const env = c.createGain();
      env.gain.setValueAtTime(SILENT, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + Math.min(r.attack, len * 0.5));
      env.gain.exponentialRampToValueAtTime(SILENT, t0 + len);
      link(env, out);
      let src: SourceLike;
      if (r.src === 'noise') {
        const b = c.createBufferSource();
        b.buffer = this.noise;
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 1;
        f.frequency.setValueAtTime(noteFreq(r.f0, semi), t0);
        f.frequency.exponentialRampToValueAtTime(noteFreq(r.f1, semi), t0 + len);
        link(b, f);
        link(f, env);
        src = b;
      } else {
        const o = c.createOscillator();
        o.type = r.src;
        o.frequency.setValueAtTime(noteFreq(r.f0, semi), t0);
        o.frequency.exponentialRampToValueAtTime(noteFreq(r.f1, semi), t0 + len);
        if (r.filter !== undefined) {
          const f = c.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.value = r.filter;
          link(o, f);
          link(f, env);
        } else link(o, env);
        src = o;
      }
      src.start(t0);
      src.stop(t0 + len + 0.02);
    }
    this.played[name] = (this.played[name] ?? 0) + 1;
    return true;
  }
}
