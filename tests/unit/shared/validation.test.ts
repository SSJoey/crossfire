import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '@crossfire/shared/heroes';
import {
  acceptSeq,
  graphemeLength,
  isLoopbackAddress,
  isStale,
  RateLimiter,
  sanitizeAddBot,
  sanitizeBotHero,
  sanitizeDebugCrate,
  sanitizeFlare,
  sanitizeInput,
  sanitizeName,
  sanitizePerfReport,
  sanitizePick,
  sanitizeSettings,
  uniqueName,
} from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';

const good = {
  seq: 1,
  moveX: 0.5,
  moveZ: -0.5,
  aimX: 3,
  aimZ: 4,
  attack: true,
  cast: 'none',
  qHeld: false,
};

describe('sanitizeInput', () => {
  it('accepts a valid input', () => {
    expect(sanitizeInput(good)).toEqual(good);
  });

  it('the old revive field is an unknown key now (P1a): an un-reloaded client is rejected', () => {
    expect(sanitizeInput({ ...good, revive: true })).toBeNull();
    expect(sanitizeInput(good)).not.toBeNull();
  });

  it('clamps the move vector to length 1', () => {
    const r = sanitizeInput({ ...good, moveX: 3, moveZ: 4 });
    expect(r).not.toBeNull();
    expect(r!.moveX).toBeCloseTo(0.6);
    expect(r!.moveZ).toBeCloseTo(0.8);
  });

  it('clamps the aim point to the map', () => {
    const r = sanitizeInput({ ...good, aimX: 9000, aimZ: 0 });
    expect(r!.aimX).toBeCloseTo(TUNING.ring.mapRadius);
  });

  it.each([
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    1e308,
    -1e5,
    '1',
    null,
    undefined,
    {},
  ])('rejects %s in any numeric field', (bad) => {
    for (const k of ['moveX', 'moveZ', 'aimX', 'aimZ'] as const) {
      expect(sanitizeInput({ ...good, [k]: bad })).toBeNull();
    }
  });

  it('rejects non-boolean buttons', () => {
    expect(sanitizeInput({ ...good, attack: 1 })).toBeNull();
    expect(sanitizeInput({ ...good, revive: 'yes' })).toBeNull();
  });

  it('rejects bad sequence numbers', () => {
    for (const seq of [-1, 1.5, Number.NaN, 2 ** 31, '3']) expect(sanitizeInput({ ...good, seq })).toBeNull();
    expect(sanitizeInput({ ...good, seq: 2 ** 31 - 1 })).not.toBeNull();
  });

  it.each([null, undefined, 42, 'input', [], [1, 2], true])('rejects non-object payload %s', (bad) => {
    expect(sanitizeInput(bad)).toBeNull();
  });

  it('rejects missing and unknown keys', () => {
    const { attack: _a, ...missing } = good;
    expect(sanitizeInput(missing)).toBeNull();
    expect(sanitizeInput({ ...good, extra: 1 })).toBeNull();
    expect(sanitizeInput({ ...good, __proto__: { attack: true } })).not.toBeNull();
  });

  it('does not throw on nested junk', () => {
    expect(sanitizeInput({ ...good, moveX: { valueOf: () => 1 } })).toBeNull();
    expect(sanitizeInput({ ...good, aimX: [1] })).toBeNull();
  });

  it('accepts the five cast ids (stage 1b; r = use the Crate slot, stage 1d; u = the ultimate, stage 2e)', () => {
    for (const cast of ['none', 'q', 'e', 'r', 'u'])
      expect(sanitizeInput({ ...good, cast })!.cast).toBe(cast);
    expect(sanitizeInput({ ...good, qHeld: true })!.qHeld).toBe(true);
  });

  it.each([
    'Q',
    'E',
    'R',
    'U',
    'ult',
    ' u',
    'use',
    '',
    'zone',
    '__proto__',
    'none ',
    0,
    1,
    true,
    null,
    ['q'],
    { q: 1 },
  ])('rejects cast %s', (cast) => {
    expect(sanitizeInput({ ...good, cast })).toBeNull();
  });

  it('rejects a non-boolean qHeld and inputs without the new keys', () => {
    expect(sanitizeInput({ ...good, qHeld: 1 })).toBeNull();
    expect(sanitizeInput({ ...good, qHeld: 'true' })).toBeNull();
    const { cast: _c, ...noCast } = good;
    expect(sanitizeInput(noCast)).toBeNull();
    const { qHeld: _q, ...noQ } = good;
    expect(sanitizeInput(noQ)).toBeNull();
  });
});

describe('sanitizePick (stage 1b)', () => {
  it('accepts each hero id', () => {
    for (const hero of HERO_IDS) expect(sanitizePick({ hero })).toBe(hero);
  });

  it.each([
    { hero: '__proto__' },
    { hero: 'constructor' },
    { hero: 'toString' },
    { hero: 'Ember' },
    { hero: 'mage' },
    { hero: 'x'.repeat(10_000) },
    { hero: 1 },
    { hero: ['ember'] },
    { hero: null },
    { hero: 'ember', extra: 1 },
    {},
    null,
    'ember',
    ['ember'],
    42,
  ])('rejects %j', (bad) => {
    expect(sanitizePick(bad)).toBeNull();
  });
});

describe('acceptSeq and isStale', () => {
  it('only accepts newer sequence numbers', () => {
    expect(acceptSeq(-1, 0)).toBe(true);
    expect(acceptSeq(5, 6)).toBe(true);
    expect(acceptSeq(5, 5)).toBe(false);
    expect(acceptSeq(5, 3)).toBe(false);
  });

  it('input older than 250 ms is stale', () => {
    expect(TUNING.net.staleInputMs).toBe(250);
    expect(isStale(1000, 1250)).toBe(false);
    expect(isStale(1000, 1251)).toBe(true);
  });
});

describe('names', () => {
  it('trims and keeps a normal name', () => {
    expect(sanitizeName('  Joey ')).toEqual({ ok: true, name: 'Joey' });
  });

  it('refuses empty and whitespace-only names', () => {
    for (const n of ['', '   ', '\t\n', '​', '‮']) expect(sanitizeName(n).ok).toBe(false);
  });

  it('refuses non-strings', () => {
    for (const n of [undefined, null, 5, {}, ['a']]) expect(sanitizeName(n).ok).toBe(false);
  });

  it('caps names at 16 characters', () => {
    const r = sanitizeName('abcdefghijklmnopqrstuvwxyz');
    expect(r).toEqual({ ok: true, name: 'abcdefghijklmnop' });
  });

  it('keeps HTML as plain text, capped', () => {
    const r = sanitizeName('<img src=x onerror=alert(1)>');
    expect(r).toEqual({ ok: true, name: '<img src=x onerr' });
  });

  it('counts an emoji as one character and never splits one', () => {
    const family = '👨‍👩‍👧‍👦';
    const r = sanitizeName(family.repeat(20));
    expect(r.ok).toBe(true);
    // Changed 2026-11-08 (audit 1, R3): names are also capped at TUNING.lobby.maxNameUnits
    // UTF-16 units, so 16 family emoji (11 units each) stop at 5, still never split.
    if (r.ok) {
      const fit = Math.floor(TUNING.lobby.maxNameUnits / family.length);
      expect(graphemeLength(r.name)).toBe(fit);
      expect(r.name).toBe(family.repeat(fit));
    }
    const faces = sanitizeName('😀'.repeat(20));
    expect(faces.ok && graphemeLength(faces.name)).toBe(16);
    expect(sanitizeName('🔥Ember🔥')).toEqual({ ok: true, name: '🔥Ember🔥' });
  });

  it('keeps right-to-left letters but strips bidi overrides and control characters', () => {
    expect(sanitizeName('مرحبا')).toEqual({ ok: true, name: 'مرحبا' });
    expect(sanitizeName('ab‮cd⁦e\u0000f\u0007')).toEqual({ ok: true, name: 'abcdef' });
  });

  it('suffixes duplicates and stays within 16 characters', () => {
    expect(uniqueName('Joey', [])).toBe('Joey');
    expect(uniqueName('Joey', ['Joey'])).toBe('Joey 2');
    expect(uniqueName('Joey', ['Joey', 'Joey 2'])).toBe('Joey 3');
    const long = 'abcdefghijklmnop';
    const u = uniqueName(long, [long]);
    expect(u).toBe('abcdefghijklmn 2');
    expect(graphemeLength(u)).toBe(16);
  });

  it('treats duplicates case-insensitively', () => {
    expect(uniqueName('joey', ['Joey'])).toBe('joey 2');
  });
});

describe('RateLimiter', () => {
  it('allows the burst, then refills at the rate', () => {
    const rl = new RateLimiter(60, 120, 3000);
    let allowed = 0;
    for (let i = 0; i < 1000; i++) if (rl.allow(0)) allowed++;
    expect(allowed).toBe(120);
    expect(rl.allow(0)).toBe(false);
    let later = 0;
    for (let i = 0; i < 1000; i++) if (rl.allow(1000)) later++;
    expect(later).toBe(60);
  });

  it('1,000 messages in one second: at most burst + rate applied', () => {
    const rl = new RateLimiter(60, 120, 3000);
    let allowed = 0;
    for (let i = 0; i < 1000; i++) if (rl.allow(i)) allowed++;
    expect(allowed).toBeLessThanOrEqual(180);
    expect(allowed).toBeGreaterThanOrEqual(120);
  });

  it('flags a client that keeps flooding for 3 s, not a short burst', () => {
    const rl = new RateLimiter(60, 120, 3000);
    for (let t = 0; t < 1000; t++) rl.allow(t);
    expect(rl.shouldKick(1000)).toBe(false);
    // Drops start once the 120-message burst is spent (~130 ms in), so 3 s of flooding ends near 3.13 s.
    for (let t = 1000; t <= 3300; t++) rl.allow(t);
    expect(rl.shouldKick(3300)).toBe(true);
  });

  it('forgets a flood after a quiet second', () => {
    const rl = new RateLimiter(60, 120, 3000);
    for (let t = 0; t < 2000; t++) rl.allow(t);
    for (let t = 3500; t < 5000; t += 50) rl.allow(t);
    expect(rl.shouldKick(5000)).toBe(false);
  });
});

describe('isLoopbackAddress', () => {
  it.each(['127.0.0.1', '127.1.2.3', '::1', '::ffff:127.0.0.1'])('%s is loopback', (ip) => {
    expect(isLoopbackAddress(ip)).toBe(true);
  });
  it.each(['192.168.1.10', '10.0.0.5', '::ffff:192.168.1.2', '', undefined, '128.0.0.1', 'fe80::1'])(
    '%s is not loopback',
    (ip) => {
      expect(isLoopbackAddress(ip)).toBe(false);
    },
  );
});

describe('sanitizePerfReport', () => {
  const report = { tier: 'medium', fps: 58.37, low1: 41.04, w: 1920, h: 1080, dpr: 1 };

  it('accepts a valid report and rounds fps to 1 decimal', () => {
    expect(sanitizePerfReport(report)).toEqual({
      tier: 'medium',
      fps: 58.4,
      low1: 41,
      w: 1920,
      h: 1080,
      dpr: 1,
    });
    expect(sanitizePerfReport({ ...report, tier: 'high', fps: 0, low1: 0, dpr: 1.25 })).not.toBeNull();
    expect(
      sanitizePerfReport({ ...report, tier: 'low', fps: 1000, w: 1, h: 16384, dpr: 0.25 }),
    ).not.toBeNull();
  });

  it('rejects an unknown tier', () => {
    for (const tier of ['ultra', 'HIGH', '', 1, null])
      expect(sanitizePerfReport({ ...report, tier })).toBeNull();
  });

  it('rejects NaN, Infinity, negative and huge numbers', () => {
    for (const k of ['fps', 'low1', 'w', 'h', 'dpr'] as const)
      for (const v of [Number.NaN, Infinity, -Infinity, -1, 1e9, '60'])
        expect(sanitizePerfReport({ ...report, [k]: v }), `${k}=${String(v)}`).toBeNull();
    expect(sanitizePerfReport({ ...report, fps: 1000.1 })).toBeNull();
    expect(sanitizePerfReport({ ...report, dpr: 0.2 })).toBeNull();
    expect(sanitizePerfReport({ ...report, dpr: 8.5 })).toBeNull();
  });

  it('rejects canvas sizes that are not whole pixels from 1 to 16384', () => {
    for (const v of [0, 1.5, 16385]) {
      expect(sanitizePerfReport({ ...report, w: v })).toBeNull();
      expect(sanitizePerfReport({ ...report, h: v })).toBeNull();
    }
  });

  it('rejects missing and extra keys, and non-objects', () => {
    const { dpr: _dpr, ...missing } = report;
    expect(sanitizePerfReport(missing)).toBeNull();
    expect(sanitizePerfReport({ ...report, name: 'x' })).toBeNull();
    for (const v of [null, undefined, 'perf', 42, [], [report]]) expect(sanitizePerfReport(v)).toBeNull();
    expect(sanitizePerfReport(JSON.parse('{"__proto__":{"x":1},"tier":"low"}'))).toBeNull();
  });
});

describe('sanitizeDebugCrate (stage 1d.2)', () => {
  it('accepts each pickup id', () => {
    for (const kind of ['gun', 'mortar', 'steroids', 'flak']) expect(sanitizeDebugCrate({ kind })).toBe(kind);
  });

  it('rejects unknown kinds, inherited names, extra keys and non-objects', () => {
    for (const kind of ['Gun', 'rocket', '', 'toString', '__proto__', 1, null, ['gun']])
      expect(sanitizeDebugCrate({ kind })).toBeNull();
    expect(sanitizeDebugCrate({ kind: 'gun', x: 1 })).toBeNull();
    expect(sanitizeDebugCrate({})).toBeNull();
    for (const v of [null, undefined, 'gun', 3, [], ['gun']]) expect(sanitizeDebugCrate(v)).toBeNull();
    expect(sanitizeDebugCrate(Object.create({ kind: 'gun' }))).toBeNull();
  });
});

describe('sanitizeAddBot and sanitizeBotHero (stage 1e.3)', () => {
  it('Add bot takes a hero id or random', () => {
    for (const hero of ['ember', 'bastion', 'tide', 'gale', 'random'])
      expect(sanitizeAddBot({ hero })).toBe(hero);
  });

  it.each([
    {},
    { hero: 'Ember' },
    { hero: '__proto__' },
    { hero: 'constructor' },
    { hero: 3 },
    { hero: null },
    { hero: 'gale', extra: 1 },
    null,
    'gale',
    [['gale']],
    JSON.parse('{"__proto__":{"hero":"gale"}}'),
  ])('Add bot refuses %j', (raw) => {
    expect(sanitizeAddBot(raw)).toBeNull();
  });

  it('a bot hero change takes a session id and a hero id (not random)', () => {
    expect(sanitizeBotHero({ sessionId: 'abc123', hero: 'tide' })).toEqual({
      sessionId: 'abc123',
      hero: 'tide',
    });
  });

  it.each([
    { sessionId: 'abc', hero: 'random' },
    { sessionId: 'abc', hero: 'mage' },
    { sessionId: '', hero: 'tide' },
    { sessionId: 'x'.repeat(65), hero: 'tide' },
    { sessionId: 7, hero: 'tide' },
    { sessionId: 'abc' },
    { hero: 'tide' },
    { sessionId: 'abc', hero: 'tide', more: true },
    null,
    [[]],
  ])('a bot hero change refuses %j', (raw) => {
    expect(sanitizeBotHero(raw)).toBeNull();
  });
});

describe('stage 1f: flare and settings payloads', () => {
  it('a flare is exactly { x, z }, finite numbers within 1e4', () => {
    expect(sanitizeFlare({ x: 3, z: -4.5 })).toEqual({ x: 3, z: -4.5 });
    expect(sanitizeFlare({ x: 1e4, z: -1e4 })).toEqual({ x: 1e4, z: -1e4 });
  });

  it.each([
    { x: NaN, z: 0 },
    { x: 0, z: Infinity },
    { x: 1e4 + 1, z: 0 },
    { x: '3', z: 4 },
    { x: 3 },
    { x: 3, z: 4, extra: 1 },
    null,
    [[3, 4]],
    3,
    JSON.parse('{"__proto__":{"x":1,"z":2}}'),
  ])('a flare refuses %j', (raw) => {
    expect(sanitizeFlare(raw)).toBeNull();
  });

  it('settings are exactly { assist: boolean }', () => {
    expect(sanitizeSettings({ assist: false })).toEqual({ assist: false });
    expect(sanitizeSettings({ assist: true })).toEqual({ assist: true });
  });

  it.each([
    { assist: 'no' },
    { assist: 0 },
    {},
    { assist: true, shake: false },
    null,
    [[true]],
    JSON.parse('{"__proto__":{"assist":false}}'),
  ])('settings refuse %j', (raw) => {
    expect(sanitizeSettings(raw)).toBeNull();
  });
});

describe('all eight heroes are playable (stage 2c.3, NOTES.md 2026-11-15)', () => {
  const NEW = ['brand', 'quarry', 'surge', 'zephyr'] as const;
  it('a pick or debug switch to a new hero passes', () => {
    for (const hero of NEW) expect(sanitizePick({ hero }), hero).toBe(hero);
  });
  it('Add bot and a bot hero change to a new hero pass; random still passes', () => {
    for (const hero of NEW) {
      expect(sanitizeAddBot({ hero }), hero).toBe(hero);
      expect(sanitizeBotHero({ sessionId: 'abc123', hero }), hero).toEqual({ sessionId: 'abc123', hero });
    }
    expect(sanitizeAddBot({ hero: 'random' })).toBe('random');
  });
  it('junk still fails', () => {
    for (const hero of ['', 'Brand', '__proto__', 'constructor', 7, null])
      expect(sanitizePick({ hero }), String(hero)).toBeNull();
  });
});
