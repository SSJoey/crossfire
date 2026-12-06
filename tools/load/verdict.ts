import { TUNING } from '@crossfire/shared/tuning';

/** One parsed line of a match log. */
export type LogRecord = Record<string, unknown> & { t: number; ev: string };

export interface VerdictOptions {
  /** Enemy cap the load room was asked to hold. */
  cap: number;
  bots: number;
  /** Bots still connected when the run ended. */
  botsConnected: number;
  /** Override the warm-up for short runs (s). */
  warmupSec?: number;
  /**
   * Live heap after each full GC, from the server's `--trace-gc` output (NOTES.md 2026-11-11:
   * memory is judged on these). Absent when the load test did not start the server (`--url`).
   */
  gc?: GcSample[];
}

/** One full GC: when its trace line arrived (epoch ms) and the live heap it left (MB). */
export interface GcSample {
  atMs: number;
  liveMB: number;
}

const MARK_COMPACT = /Mark-Compact [\d.]+ \([\d.]+\) -> ([\d.]+) \([\d.]+\) MB/;

/** The live heap (MB) a `--trace-gc` full-GC line reports, or null for any other line. */
export function parseTraceGc(line: string): number | null {
  const m = MARK_COMPACT.exec(line);
  return m ? Number(m[1]) : null;
}

export interface Check {
  name: 'log' | 'tick' | 'windows' | 'memory' | 'load' | 'bots';
  /** null = not measured (the run was too short). */
  pass: boolean | null;
  detail: string;
}

export interface Verdict {
  pass: boolean;
  checks: Check[];
  bandwidth: { avgKBps: number; maxKBps: number };
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Judges a load-test match log against the performance budget in BRIEF.md. */
export function verdict(lines: LogRecord[], opts: VerdictOptions): Verdict {
  const b = TUNING.loadTest;
  const warmupMs = (opts.warmupSec ?? b.warmupSec) * 1000;
  const checks: Check[] = [];
  const end = lines.find((l) => l.ev === 'end');
  const perf = lines.filter((l) => l.ev === 'perf');
  const steady = perf.filter((l) => l.t >= warmupMs);

  checks.push({
    name: 'log',
    pass: !!end && perf.length > 0,
    detail: end ? `${perf.length} perf samples, end reason ${String(end.reason)}` : 'no end line in the log',
  });

  // Tick: sim tick + state patch, whole-run 95th percentile.
  const tick = num(end?.tickP95Ms) + num(end?.patchP95Ms);
  checks.push({
    name: 'tick',
    pass: !!end && tick <= b.tickBudgetMs,
    detail: `p95 tick ${num(end?.tickP95Ms)} ms + patch ${num(end?.patchP95Ms)} ms = ${r1(tick)} ms (budget ${b.tickBudgetMs})`,
  });

  // Every 10 s window after the warm-up, tick + patch p95 (JCCJ 2026-12-06: no window over budget).
  const sums = steady.map((l) => num(l.tickP95Ms) + num(l.patchP95Ms));
  const over = sums.filter((v) => v > b.tickBudgetMs).length;
  checks.push({
    name: 'windows',
    pass: steady.length > 0 && over === 0,
    detail: `${over} of ${sums.length} windows over ${b.tickBudgetMs} ms, worst ${r1(Math.max(0, ...sums))} ms`,
  });

  // Memory: late median vs early median of the live heap after GC (NOTES.md 2026-11-11).
  // Heap-used and RSS are reported as info only: V8 growing its reservation once is not a leak.
  const startAt = Date.parse(String(lines.find((l) => l.ev === 'start')?.at ?? ''));
  const lastT = perf.at(-1)?.t ?? 0;
  const lateFrom = lastT - b.lateSec * 1000;
  const inEarly = (t: number) => t >= warmupMs && t <= b.earlyEndSec * 1000;
  const gc = Number.isFinite(startAt)
    ? (opts.gc ?? []).map((g) => ({ t: g.atMs - startAt, mb: g.liveMB }))
    : [];
  const early = gc.filter((g) => inEarly(g.t));
  const late = gc.filter((g) => g.t > lateFrom && g.t <= lastT);
  const info = (['heapMB', 'rssMB'] as const).map((key) => {
    const e = median(perf.filter((l) => inEarly(l.t)).map((l) => num(l[key])));
    const lt = median(perf.filter((l) => l.t > lateFrom).map((l) => num(l[key])));
    return `${key} ${r1(e)} → ${r1(lt)}`;
  });
  if (lateFrom < b.earlyEndSec * 1000) {
    checks.push({ name: 'memory', pass: null, detail: 'run too short to judge memory growth' });
  } else if (early.length === 0 || late.length === 0) {
    checks.push({
      name: 'memory',
      pass: null,
      detail: `no GC samples in the early or late window (needs the server started by the load test); info: ${info.join(', ')}`,
    });
  } else {
    const e = median(early.map((g) => g.mb));
    const lt = median(late.map((g) => g.mb));
    const limit = e * b.memoryGrowthFactor + b.memorySlackMB;
    checks.push({
      name: 'memory',
      pass: lt <= limit,
      detail: `live heap ${r1(e)} → ${r1(lt)} MB (limit ${r1(limit)}); info: ${info.join(', ')}`,
    });
  }

  // Load held: the field stayed near the cap.
  const full = steady.filter((l) => num(l.enemies) >= opts.cap * b.loadShare).length;
  const share = steady.length > 0 ? full / steady.length : 0;
  checks.push({
    name: 'load',
    pass: steady.length > 0 && share >= b.loadSampleShare,
    detail: `${Math.round(share * 100)}% of samples had ≥ ${Math.ceil(opts.cap * b.loadShare)} enemies`,
  });

  checks.push({
    name: 'bots',
    pass: opts.botsConnected === opts.bots,
    detail: `${opts.botsConnected} of ${opts.bots} bots connected at the end`,
  });

  const bw = steady.length > 0 ? steady : perf;
  const bandwidth = {
    avgKBps: r1(bw.reduce((s, l) => s + num(l.kBpsAvg), 0) / Math.max(1, bw.length)),
    maxKBps: r1(bw.reduce((m, l) => Math.max(m, num(l.kBpsMax)), 0)),
  };

  return { pass: checks.every((c) => c.pass !== false), checks, bandwidth };
}
