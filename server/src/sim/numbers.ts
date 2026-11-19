import { roundAmount, shownAmount, windowDue } from '@crossfire/shared/rules/numbers';
import type { Tuning } from '@crossfire/shared/tuning';
import type { NumbersMessage } from '@crossfire/shared/types';

/** One player's numbers from one tick, rounded: `d` = [enemyUid, amount, …], `h` = [heroId, amount, …]. */
export interface NumbersOut {
  d: number[];
  t: number;
  h: (string | number)[];
}

/** A per-tick amount being summed for one target. */
interface Sum {
  amount: number;
  /** When its window opened (sim seconds). */
  start: number;
  /** Already carried once (audit 4, B2): still under 0.5 at its next window, it goes. */
  carried: boolean;
}

/** What a due window does: shows, carries into one more window, or goes (audit 4, B2). */
type Due = 'show' | 'carry' | 'drop';

interface Viewer {
  readonly dealt: Map<number, Sum>;
  taken: Sum | null;
  readonly healed: Map<string, Sum>;
  readonly o: NumbersOut;
  /** `o` went out with the last flush; cleared before anything new goes in. */
  sent: boolean;
}

/**
 * Stage 2h: each player's own damage numbers (NOTES.md 2026-11-18, "Stage 2h planning"). Single
 * hits go out on the next flush; per-tick amounts are summed per target over a window, and a sum
 * under 0.5 carries into the next one, once at most (audit 4, B2: so a dead enemy's leftover goes
 * instead of staying for the whole run). Viewers and sums are reused across ticks and runs.
 */
export class NumberLedger {
  /** The players with numbers from the last flush, and their numbers (valid until the next tick). */
  readonly out = new Map<string, NumbersOut>();
  private readonly viewers = new Map<string, Viewer>();
  private readonly free: Sum[] = [];
  /** The last flush: the window of an amount added after it opens here. */
  private lastFlush = 0;

  constructor(private readonly t: Tuning) {}

  dealt(viewer: string, enemyUid: number, amount: number, instant: boolean): void {
    if (!(amount > 0) || !Number.isFinite(amount)) return;
    const v = this.viewer(viewer);
    if (instant && shownAmount(amount)) v.o.d.push(enemyUid, roundAmount(amount));
    else this.sum(v.dealt, enemyUid, amount);
  }

  taken(viewer: string, amount: number, instant: boolean): void {
    if (!(amount > 0) || !Number.isFinite(amount)) return;
    const v = this.viewer(viewer);
    if (instant && shownAmount(amount)) v.o.t += roundAmount(amount);
    else {
      if (!v.taken) v.taken = this.take();
      v.taken.amount += amount;
    }
  }

  /** `heroId` is the hero healed (the viewer for a self-heal). */
  healed(viewer: string, heroId: string, amount: number, instant: boolean): void {
    if (!(amount > 0) || !Number.isFinite(amount)) return;
    const v = this.viewer(viewer);
    if (instant && shownAmount(amount)) v.o.h.push(heroId, roundAmount(amount));
    else this.sum(v.healed, heroId, amount);
  }

  /** Emits the due sums and this tick's single hits into `out`. */
  flush(nowSec: number): void {
    this.out.clear();
    const w = this.t.numbers.windowSec;
    for (const [id, v] of this.viewers) {
      if (v.sent) reset(v);
      for (const uid of v.dealt.keys()) {
        const s = v.dealt.get(uid)!;
        if (!windowDue(s.start, nowSec, w)) continue;
        const d = this.due(s, nowSec);
        if (d === 'carry') continue;
        if (d === 'show') v.o.d.push(uid, roundAmount(s.amount));
        v.dealt.delete(uid);
        this.free.push(s);
      }
      if (v.taken && windowDue(v.taken.start, nowSec, w)) {
        const d = this.due(v.taken, nowSec);
        if (d !== 'carry') {
          if (d === 'show') v.o.t += roundAmount(v.taken.amount);
          this.free.push(v.taken);
          v.taken = null;
        }
      }
      for (const hero of v.healed.keys()) {
        const s = v.healed.get(hero)!;
        if (!windowDue(s.start, nowSec, w)) continue;
        const d = this.due(s, nowSec);
        if (d === 'carry') continue;
        if (d === 'show') v.o.h.push(hero, roundAmount(s.amount));
        v.healed.delete(hero);
        this.free.push(s);
      }
      if (v.o.d.length > 0 || v.o.t > 0 || v.o.h.length > 0) {
        this.out.set(id, v.o);
        v.sent = true;
      }
    }
    this.lastFlush = nowSec;
  }

  /** A player left: their numbers go. */
  drop(viewer: string): void {
    const v = this.viewers.get(viewer);
    if (!v) return;
    this.release(v);
    this.viewers.delete(viewer);
    this.out.delete(viewer);
  }

  /** A run starts or stops: everything pending goes; the clock restarts at 0. */
  clear(): void {
    for (const v of this.viewers.values()) this.release(v);
    this.out.clear();
    this.lastFlush = 0;
  }

  /** Sums waiting for their window, over every player (the regression test for audit 4, B2). */
  get pending(): number {
    let n = 0;
    for (const v of this.viewers.values()) n += v.dealt.size + v.healed.size + (v.taken ? 1 : 0);
    return n;
  }

  /** A due window: it shows; or, under 0.5, carries into a new window from now once, then goes. */
  private due(s: Sum, nowSec: number): Due {
    if (shownAmount(s.amount)) return 'show';
    if (s.carried) return 'drop';
    s.carried = true;
    s.start = nowSec;
    return 'carry';
  }

  private sum<K>(m: Map<K, Sum>, key: K, amount: number): void {
    let s = m.get(key);
    if (!s) {
      s = this.take();
      m.set(key, s);
    }
    s.amount += amount;
  }

  private take(): Sum {
    const s = this.free.pop() ?? { amount: 0, start: 0, carried: false };
    s.amount = 0;
    s.start = this.lastFlush;
    s.carried = false;
    return s;
  }

  private viewer(id: string): Viewer {
    let v = this.viewers.get(id);
    if (!v) {
      v = { dealt: new Map(), taken: null, healed: new Map(), o: { d: [], t: 0, h: [] }, sent: false };
      this.viewers.set(id, v);
    }
    if (v.sent) reset(v);
    return v;
  }

  private release(v: Viewer): void {
    for (const s of v.dealt.values()) this.free.push(s);
    for (const s of v.healed.values()) this.free.push(s);
    if (v.taken) this.free.push(v.taken);
    v.dealt.clear();
    v.healed.clear();
    v.taken = null;
    reset(v);
  }
}

/** The wire form: empty fields left out. Sent at once (Colyseus encodes on send), so the arrays can be shared. */
export function numbersMessage(o: NumbersOut): NumbersMessage {
  const m: NumbersMessage = {};
  if (o.d.length > 0) m.d = o.d;
  if (o.t > 0) m.t = o.t;
  if (o.h.length > 0) m.h = o.h;
  return m;
}

function reset(v: Viewer): void {
  v.o.d.length = 0;
  v.o.t = 0;
  v.o.h.length = 0;
  v.sent = false;
}
