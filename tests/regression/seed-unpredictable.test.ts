/**
 * Audit 2, F1 (low). The room seed was `Date.now() >>> 0` feeding a 32-bit mulberry32, so a
 * client recovered it from the first crate's synced position by searching the last 30 minutes of
 * milliseconds, then predicted every crate and enemy spawn. Runs now take 128 random bits from
 * crypto.getRandomValues into a 128-bit generator (sfc32), and the log writes them as 32 hex
 * characters (NOTES.md 2026-11-11).
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ColyseusTestServer } from '@colyseus/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crateDistance } from '@crossfire/shared/rules/pickups';
import { lootSeed, newRunSeed, Rng, seedHex, type Seed128 } from '../../server/src/sim/rng';
import { World } from '../../server/src/sim/world';
import { bootServer, startRun, until } from '../integration/helpers';
import { quietTuning } from '../unit/server/sim1d';

/** The old generator (mulberry32), kept here only to replay the audit's attack. */
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f32 = Math.fround;

function draws(r: { next(): number }, n: number): number[] {
  return Array.from({ length: n }, () => r.next());
}

describe('the run generator (audit 2, F1)', () => {
  it('128-bit seeds: the same seed repeats, one word changed gives another stream', () => {
    const s: Seed128 = [1, 2, 3, 4];
    expect(draws(new Rng(s), 8)).toEqual(draws(new Rng(s), 8));
    expect(draws(new Rng([1, 2, 3, 5]), 8)).not.toEqual(draws(new Rng(s), 8));
    expect(draws(new Rng(9), 8)).toEqual(draws(new Rng(9), 8));
    for (const v of draws(new Rng(s), 1000)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('newRunSeed: four uint32 words from crypto, never repeating', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const s = newRunSeed();
      expect(s).toHaveLength(4);
      for (const w of s) expect(Number.isInteger(w) && w >= 0 && w <= 0xffffffff).toBe(true);
      const hex = seedHex(s);
      expect(hex).toMatch(/^[0-9a-f]{32}$/);
      seen.add(hex);
    }
    expect(seen.size).toBe(1000);
  });

  it("the audit's attack finds nothing: no clock seed in the last 30 minutes gives the first crate", () => {
    const t = quietTuning();
    t.pickups.firstCrateSec = 0.05;
    const w = new World({ seed: newRunSeed(), tuning: t });
    w.addHero('a', 'a', 'bastion');
    w.start(0);
    w.step(50);
    expect(w.crates.count).toBe(1);
    const c = w.crates.items[0]!;
    const ox = f32(c.x);
    const oz = f32(c.z);

    const hit = (r: () => number) => {
      const a = r() * Math.PI * 2;
      const d = crateDistance(r(), t);
      return f32(Math.cos(a) * d) === ox && f32(Math.sin(a) * d) === oz;
    };
    const base = Date.now();
    let found = 0;
    for (let ms = base + 60_000; ms > base - 30 * 60_000; ms--) {
      const n = ms >>> 0;
      // The old derivation (seed ^ 0x9e3779b9 into mulberry32).
      if (hit(mulberry32((n ^ 0x9e3779b9) >>> 0))) found++;
      // The numeric test path of the new generator.
      const r = new Rng(lootSeed(n));
      if (hit(() => r.next())) found++;
    }
    expect(found).toBe(0);
  }, 60_000);
});

describe('a real room (audit 2, F1)', () => {
  let colyseus: ColyseusTestServer;
  let dir: string;
  let prevDir: string | undefined;

  beforeAll(async () => {
    prevDir = process.env.LOG_DIR;
    dir = mkdtempSync(join(tmpdir(), 'crossfire-seed-'));
    process.env.LOG_DIR = dir;
    colyseus = await bootServer();
  });
  afterAll(async () => {
    await colyseus.shutdown();
    if (prevDir === undefined) delete process.env.LOG_DIR;
    else process.env.LOG_DIR = prevDir;
  });
  beforeEach(async () => {
    await colyseus.cleanup();
  });

  function startSeed(code: string): unknown {
    if (!existsSync(dir)) return undefined;
    const f = readdirSync(dir).find((n) => n.endsWith(`_${code}.jsonl`));
    if (!f) return undefined;
    const line = readFileSync(join(dir, f), 'utf8')
      .split('\n')
      .filter((l) => l.length > 0)
      .map((l) => JSON.parse(l) as { ev: string; seed?: unknown })
      .find((l) => l.ev === 'start');
    return line?.seed;
  }

  it('logs a 128-bit hex seed, different for every room', async () => {
    const one = await startRun(colyseus, ['Ann']);
    await until(() => startSeed(one.code) !== undefined, 5000, 'first start line');
    const two = await startRun(colyseus, ['Bo']);
    await until(() => startSeed(two.code) !== undefined, 5000, 'second start line');
    const a = startSeed(one.code);
    const b = startSeed(two.code);
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(b).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
  });
});
