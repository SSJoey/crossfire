import { numberText, shownAmount, type NumberKind } from '@crossfire/shared/rules/numbers';
import { TUNING } from '@crossfire/shared/tuning';
import type { NumbersMessage } from '@crossfire/shared/types';
import type { Tier } from '../render/tiers';

/**
 * Stage 2h.2: floating damage numbers, the parts without a DOM (NOTES.md 2026-11-18 and
 * 2026-11-19). The server sends only my own numbers (`SERVER_MSG.numbers`); the settings switch
 * hides them on this client only.
 */

const N = TUNING.client.numbers;

/** P1a: the size setting (Medium by default). */
export type NumberSize = 'small' | 'medium' | 'large';
export function isNumberSize(v: unknown): v is NumberSize {
  return v === 'small' || v === 'medium' || v === 'large';
}

/**
 * Font size: log10 of the amount, `minPx` at 1–9 up to `maxPx` at 1000 and over, times the size
 * setting's scale.
 */
export function numberPx(amount: number, size: NumberSize = 'medium'): number {
  const k = N.sizeScale[size];
  if (!(amount >= 10)) return Math.round(N.minPx * k);
  const t = Math.min(1, (Math.log10(amount) - 1) / 2);
  return Math.round((N.minPx + (N.maxPx - N.minPx) * t) * k);
}

export function numberClass(kind: NumberKind): string {
  return `dmg-num ${kind}`;
}

/** Numbers on screen at once: fewer on Low. */
export function numberCap(tier: Tier): number {
  return tier === 'low' ? N.capLow : N.cap;
}

export interface NumberFrame {
  /** Height above the start point (m). */
  rise: number;
  opacity: number;
}

/** Rise (eased out) and fade at this age; false once the number is done. Writes into `out`. */
export function numberFrame(ageSec: number, out: NumberFrame): boolean {
  const t = ageSec / N.lifeSec;
  if (!(t < 1)) return false;
  const u = Math.max(0, t);
  out.rise = N.riseM * (1 - (1 - u) * (1 - u));
  out.opacity = u <= N.fadeFrom ? 1 : 1 - (u - N.fadeFrom) / (1 - N.fadeFrom);
  return true;
}

export interface NumberSink {
  dealt(enemyUid: string, amount: number): void;
  taken(amount: number): void;
  healed(heroId: string, amount: number): void;
}

/** Walks one `numbers` message; bad pairs and amounts that don't show are skipped. */
export function unpackNumbers(msg: NumbersMessage | null | undefined, sink: NumberSink): void {
  if (typeof msg !== 'object' || msg === null) return;
  const d: unknown = msg.d;
  if (Array.isArray(d)) {
    for (let i = 0; i + 1 < d.length; i += 2) {
      const uid: unknown = d[i];
      const a: unknown = d[i + 1];
      if (typeof uid === 'number' && Number.isFinite(uid) && typeof a === 'number' && shownAmount(a))
        sink.dealt(String(uid), a);
    }
  }
  const t: unknown = msg.t;
  if (typeof t === 'number' && shownAmount(t)) sink.taken(t);
  const h: unknown = msg.h;
  if (Array.isArray(h)) {
    for (let i = 0; i + 1 < h.length; i += 2) {
      const id: unknown = h[i];
      const a: unknown = h[i + 1];
      if (typeof id === 'string' && typeof a === 'number' && shownAmount(a)) sink.healed(id, a);
    }
  }
}

export interface NumberSlot {
  kind: NumberKind;
  text: string;
  px: number;
  /** Start point in the world (m), jitter included. */
  x: number;
  y: number;
  z: number;
  /** Spawn time (s). */
  born: number;
  live: boolean;
}

/**
 * A fixed set of number slots (no allocation after the constructor). `cap` limits the slots in
 * use; when all are taken, the oldest is reused.
 */
export class NumberPool {
  readonly slots: NumberSlot[] = [];
  cap: number;
  /** The settings switch: off spawns nothing. */
  enabled = true;
  /** Numbers spawned since the page loaded (debug view). */
  spawned = 0;
  /** P1a: the size setting. */
  numberSize: NumberSize = 'medium';

  constructor(
    private readonly size: number,
    private readonly rng: () => number = Math.random,
  ) {
    this.cap = size;
    for (let i = 0; i < size; i++)
      this.slots.push({ kind: 'dealt', text: '', px: N.minPx, x: 0, y: 0, z: 0, born: 0, live: false });
  }

  get liveCount(): number {
    let n = 0;
    for (const s of this.slots) if (s.live) n++;
    return n;
  }

  setCap(n: number): void {
    this.cap = Math.max(0, Math.min(this.size, Math.floor(n)));
    for (let i = this.cap; i < this.size; i++) this.slots[i]!.live = false;
  }

  /** Starts a number; returns its slot, or -1 if it doesn't show. */
  spawn(kind: NumberKind, amount: number, x: number, y: number, z: number, now: number): number {
    if (!this.enabled || this.cap === 0 || !shownAmount(amount)) return -1;
    let at = -1;
    let oldest = -1;
    for (let i = 0; i < this.cap; i++) {
      const s = this.slots[i]!;
      if (!s.live) {
        at = i;
        break;
      }
      if (oldest < 0 || s.born < this.slots[oldest]!.born) oldest = i;
    }
    if (at < 0) at = oldest;
    const s = this.slots[at]!;
    s.kind = kind;
    s.text = numberText(kind, amount);
    s.px = numberPx(amount, this.numberSize);
    s.x = x + (this.rng() * 2 - 1) * N.jitterM;
    s.y = y;
    s.z = z;
    s.born = now;
    s.live = true;
    this.spawned++;
    return at;
  }

  expire(i: number): void {
    const s = this.slots[i];
    if (s) s.live = false;
  }

  clear(): void {
    for (const s of this.slots) s.live = false;
  }
}
