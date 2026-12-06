import { describe, expect, it } from 'vitest';
import { parseTraceGc, verdict, type GcSample, type LogRecord } from '../../../tools/load/verdict';

interface RunShape {
  minutes?: number;
  cap?: number;
  heap?: (sec: number) => number;
  rss?: (sec: number) => number;
  enemies?: (sec: number) => number;
  tickP95?: number;
  /** The perf line's own tick p95 at this second (default 2). */
  windowTick?: (sec: number) => number;
  windowPatch?: (sec: number) => number;
  patchP95?: number;
  end?: boolean;
}

/** A synthetic load-test log: start, a perf line every 10 s, end. */
function run(shape: RunShape = {}): LogRecord[] {
  const minutes = shape.minutes ?? 15;
  const cap = shape.cap ?? 120;
  const lines: LogRecord[] = [{ t: 0, ev: 'start', at: START_AT, players: ['Bot 1', 'Bot 2'] }];
  for (let sec = 10; sec <= minutes * 60; sec += 10) {
    lines.push({
      t: sec * 1000,
      ev: 'perf',
      tickP95Ms: shape.windowTick ? shape.windowTick(sec) : 2,
      patchP95Ms: shape.windowPatch ? shape.windowPatch(sec) : 0.5,
      tickMaxMs: 4,
      heapMB: shape.heap ? shape.heap(sec) : 60,
      rssMB: shape.rss ? shape.rss(sec) : 180,
      enemies: shape.enemies ? shape.enemies(sec) : cap,
      bolts: 20,
      players: 2,
      kBpsAvg: 12,
      kBpsMax: 14,
      kBps: { 'Bot 1': 12, 'Bot 2': 14 },
    });
  }
  if (shape.end !== false)
    lines.push({
      t: minutes * 60_000,
      ev: 'end',
      reason: 'aborted',
      wave: 1,
      durationSec: minutes * 60,
      kills: 900,
      tickP95Ms: shape.tickP95 ?? 2.5,
      tickMaxMs: 6,
      patchP95Ms: shape.patchP95 ?? 1,
    });
  return lines;
}

const START_AT = '2026-11-11T10:00:00.000Z';

/** Full-GC samples from the server's --trace-gc output, one every 30 s (wall clock). */
function gcs(live: (sec: number) => number = () => 70, minutes = 15): GcSample[] {
  const out: GcSample[] = [];
  for (let sec = 15; sec <= minutes * 60; sec += 30)
    out.push({ atMs: Date.parse(START_AT) + sec * 1000, liveMB: live(sec) });
  return out;
}

const OPTS = { cap: 120, bots: 2, botsConnected: 2, gc: gcs() };

function check(r: ReturnType<typeof verdict>, name: string) {
  const c = r.checks.find((x) => x.name === name);
  if (!c) throw new Error(`no check ${name}`);
  return c;
}

describe('load-test verdict', () => {
  it('judges every 10 s window: one over the budget fails the run (JCCJ 2026-12-06)', () => {
    const r = verdict(run({ windowTick: (sec) => (sec === 400 ? 11 : 2) }), OPTS);
    expect(check(r, 'windows').pass).toBe(false);
    expect(check(r, 'windows').detail).toContain('1 of');
    expect(check(r, 'windows').detail).toContain('11.5');
    expect(r.pass).toBe(false);
  });

  it('passes the windows check when tick + patch stays at or under the budget everywhere', () => {
    const r = verdict(run({ windowTick: () => 9.5, windowPatch: () => 0.5 }), OPTS);
    expect(check(r, 'windows').pass).toBe(true);
  });

  it('leaves the warm-up windows out of the windows check', () => {
    const r = verdict(run({ windowTick: (sec) => (sec <= 20 ? 30 : 2) }), OPTS);
    expect(check(r, 'windows').pass).toBe(true);
  });

  it('passes a healthy 15-minute run and reports bandwidth', () => {
    const r = verdict(run(), OPTS);
    expect(r.pass).toBe(true);
    for (const c of r.checks) expect(c.pass).toBe(true);
    expect(r.bandwidth).toEqual({ avgKBps: 12, maxKBps: 14 });
  });

  it('fails when the whole-run tick p95 is above 10 ms', () => {
    const r = verdict(run({ tickP95: 10.5, patchP95: 0 }), OPTS);
    expect(r.pass).toBe(false);
    expect(check(r, 'tick').pass).toBe(false);
    expect(verdict(run({ tickP95: 10, patchP95: 0 }), OPTS).pass).toBe(true);
  });

  it('the budget covers the sim tick and the state patch together', () => {
    expect(verdict(run({ tickP95: 6, patchP95: 4 }), OPTS).pass).toBe(true);
    const r = verdict(run({ tickP95: 6, patchP95: 4.5 }), OPTS);
    expect(check(r, 'tick').pass).toBe(false);
  });

  it('judges the live heap after GC: one-time heap and RSS steps pass (NOTES.md 2026-11-11)', () => {
    const r = verdict(run({ heap: (s) => (s < 340 ? 60 : 90), rss: (s) => (s < 340 ? 190 : 206) }), OPTS);
    expect(check(r, 'memory').pass).toBe(true);
    expect(check(r, 'memory').detail).toContain('live heap 70 → 70');
  });

  it('fails on steady live-heap growth', () => {
    const r = verdict(run(), { ...OPTS, gc: gcs((s) => 60 + s * 0.05) });
    expect(check(r, 'memory').pass).toBe(false);
    expect(r.pass).toBe(false);
  });

  it('heap-used and RSS growth alone no longer fail the run (info only)', () => {
    const r = verdict(run({ heap: (s) => 60 + s * 0.05, rss: (s) => 180 + s * 0.1 }), OPTS);
    expect(check(r, 'memory').pass).toBe(true);
    expect(check(r, 'memory').detail).toMatch(/heapMB .* rssMB/);
  });

  it('allows 10% + 5 MB above the early median of the live heap', () => {
    // Early median 60 MB: limit 60 * 1.1 + 5 = 71.
    expect(check(verdict(run(), { ...OPTS, gc: gcs((s) => (s < 600 ? 60 : 70)) }), 'memory').pass).toBe(true);
    expect(check(verdict(run(), { ...OPTS, gc: gcs((s) => (s < 600 ? 60 : 72)) }), 'memory').pass).toBe(
      false,
    );
  });

  it('without GC samples (a server started with --url) memory is not measured, not failed', () => {
    for (const gc of [undefined, []]) {
      const r = verdict(run(), { ...OPTS, gc });
      expect(check(r, 'memory').pass).toBeNull();
      expect(check(r, 'memory').detail).toContain('no GC samples');
      expect(r.pass).toBe(true);
    }
  });

  it('ignores the first two minutes (warm-up) for memory and load', () => {
    const r = verdict(run({ enemies: (s) => (s < 120 ? 10 : 120) }), {
      ...OPTS,
      gc: gcs((s) => (s < 120 ? 400 : 70)),
    });
    expect(r.pass).toBe(true);
  });

  it('fails when the field was not kept near the cap', () => {
    const r = verdict(run({ enemies: (s) => (s % 20 === 0 ? 120 : 80) }), OPTS);
    expect(check(r, 'load').pass).toBe(false);
  });

  it('fails when a bot dropped out', () => {
    const r = verdict(run(), { ...OPTS, botsConnected: 1 });
    expect(check(r, 'bots').pass).toBe(false);
    expect(r.pass).toBe(false);
  });

  it('fails when the log has no end line', () => {
    expect(verdict(run({ end: false }), OPTS).pass).toBe(false);
  });

  it('a run too short for the memory windows marks memory as not measured, not failed', () => {
    const r = verdict(run({ minutes: 1 }), { ...OPTS, warmupSec: 15 });
    expect(check(r, 'memory').pass).toBeNull();
    expect(r.pass).toBe(true);
  });
});

describe('parseTraceGc', () => {
  it('takes the live heap after a full GC from a Node 22 --trace-gc line', () => {
    const line =
      '[2414584:0xce85000]      219 ms: Mark-Compact 141.2 (176.0) -> 23.1 (57.5) MB, pooled: 92 MB, 3.62 / 0.00 ms  (+ 0.1 ms in 0 steps since start of marking, biggest step 0.0 ms, walltime since start of marking 12 ms) (average mu = 0.966, current mu = 0.956) finalize incremental marking via task; GC in old space requested';
    expect(parseTraceGc(line)).toBe(23.1);
  });

  it('ignores scavenges and every other line', () => {
    expect(
      parseTraceGc(
        '[2414584:0xce85000]       40 ms: Scavenge 9.8 (12.0) -> 9.1 (17.0) MB, pooled: 0 MB, 1.20 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure;',
      ),
    ).toBeNull();
    expect(parseTraceGc('Crossfire server listening on 127.0.0.1:2599')).toBeNull();
    expect(parseTraceGc('')).toBeNull();
  });
});
