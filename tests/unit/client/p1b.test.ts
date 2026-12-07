/**
 * Stage P1b (NOTES.md 2026-12-07, "Stage P1b planning"): the citadel's and downed heroes' alerts
 * (horn, heartbeat, minimap, markers) and crates on the minimap. Pure logic and the minimap's
 * drawing; the DOM and the sounds' playing are covered in tests/e2e/p1b.spec.ts.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import {
  beatDue,
  citadelHorn,
  CrateTracker,
  heartbeatInterval,
  hornTier,
  pulse,
} from '../../../client/src/hud/alerts';
import { Minimap, type MinimapCtx, type MinimapFrame } from '../../../client/src/hud/minimap';
import { markerActive } from '../../../client/src/hud/citadel';
import { reviveIndicator } from '../../../client/src/hud/reviveIndicator';
import { newTeamRows, teamRows } from '../../../client/src/hud/team';
import { SOUND_NAMES } from '../../../client/src/sound/recipes';
import type { HeroView, PlayerView } from '../../../client/src/net/state';

const A = TUNING.client.alerts;
const MM = TUNING.client.minimap;

describe('citadel horn (point 10)', () => {
  it('has three tiers: normal, below 50%, below 25%', () => {
    expect(A.hornGapSec).toBe(4);
    expect(hornTier(1)).toBe(1);
    expect(hornTier(0.5)).toBe(1);
    expect(hornTier(0.49)).toBe(2);
    expect(hornTier(0.25)).toBe(2);
    expect(hornTier(0.24)).toBe(3);
    expect(hornTier(0)).toBe(3);
  });

  it('sounds at the first hit, then at most once every 4 s', () => {
    expect(citadelHorn(0.9, -1, 0, 10)).toBe(1);
    expect(citadelHorn(0.9, 10, 1, 11)).toBe(0);
    expect(citadelHorn(0.9, 10, 1, 13.99)).toBe(0);
    expect(citadelHorn(0.9, 10, 1, 14)).toBe(1);
  });

  it('crossing 50% or 25% sounds the stronger horn at once, inside the 4 s', () => {
    expect(citadelHorn(0.49, 10, 1, 10.5)).toBe(2);
    expect(citadelHorn(0.24, 10.5, 2, 11)).toBe(3);
    // The same tier again waits.
    expect(citadelHorn(0.4, 10.5, 2, 11)).toBe(0);
    expect(citadelHorn(0.1, 11, 3, 12)).toBe(0);
  });

  it('is silent with bad numbers', () => {
    expect(citadelHorn(Number.NaN, -1, 0, 5)).toBe(0);
  });

  it('ranks the three horns by urgency (all have recipes)', () => {
    for (const n of ['citadel.horn', 'citadel.hornUrgent', 'citadel.hornCritical'] as const) {
      expect(SOUND_NAMES).toContain(n);
      expect(TUNING.client.sound.recipes[n]).toBeDefined();
    }
  });
});

describe('heartbeat and toll (point 12)', () => {
  it('starts 5 s before the bleed-out and speeds up', () => {
    expect(A.heartbeatSec).toBe(5);
    expect(heartbeatInterval(5.01)).toBeNull();
    expect(heartbeatInterval(12)).toBeNull();
    const slow = heartbeatInterval(5)!;
    const mid = heartbeatInterval(2.5)!;
    const fast = heartbeatInterval(0.1)!;
    expect(slow).toBeCloseTo(A.beatSlowSec, 6);
    expect(slow).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(fast);
    expect(fast).toBeGreaterThanOrEqual(A.beatFastSec - 1e-9);
  });

  it('is silent at 0 s (the toll takes over), and with bad numbers', () => {
    expect(heartbeatInterval(0)).toBeNull();
    expect(heartbeatInterval(-1)).toBeNull();
    expect(heartbeatInterval(Number.NaN)).toBeNull();
  });

  it('beats when the interval has passed since the last beat', () => {
    expect(beatDue(4, -1, 10)).toBe(true);
    const gap = heartbeatInterval(4)!;
    expect(beatDue(4, 10, 10 + gap * 0.5)).toBe(false);
    expect(beatDue(4, 10, 10 + gap)).toBe(true);
    expect(beatDue(8, -1, 10)).toBe(false);
  });

  it('has a loud and a quiet heartbeat, a toll, and the self sting', () => {
    for (const n of ['heartbeat', 'heartbeat.mate', 'bleedout.toll', 'downed.self'] as const) {
      expect(SOUND_NAMES).toContain(n);
      expect(TUNING.client.sound.recipes[n]).toBeDefined();
    }
    const R = TUNING.client.sound.recipes;
    expect(R['heartbeat.mate']!.gain).toBeLessThan(R.heartbeat!.gain);
    expect(R['downed.self']!.gain).toBeGreaterThan(R.downed!.gain);
  });
});

describe('the same seconds everywhere (point 12)', () => {
  it('the indicator, the team list and the edge marker agree', () => {
    const players = new Map<string, PlayerView>([
      ['a', { name: 'Ann', hero: 'ember', color: 0, connected: true, bot: false } as PlayerView],
    ]);
    for (const left of [14.2, 9.01, 5, 0.3]) {
      const heroes = new Map<string, HeroView>([
        ['a', { status: 'downed', bleedOut: left, hp: 0, maxHp: 100, level: 1 } as HeroView],
      ]);
      const rows = newTeamRows();
      teamRows(players, heroes, 'a', rows);
      const secs = reviveIndicator('downed', left, 0).seconds;
      expect(rows[0]!.statusText).toBe(`Downed ${secs} s`);
    }
  });
});

describe('pulse', () => {
  it('goes 0..1 and back, a cycle per period', () => {
    expect(pulse(0, 1)).toBeCloseTo(0, 6);
    expect(pulse(0.25, 1)).toBeCloseTo(0.5, 6);
    expect(pulse(0.5, 1)).toBeCloseTo(1, 6);
    expect(pulse(1, 1)).toBeCloseTo(0, 6);
  });
});

describe('crates on the minimap (point 13)', () => {
  const crate = (x: number, z: number) => ({ kind: 'flak', x, z });

  it('lists a crate with its synced place, and drops it on pick-up', () => {
    const t = new CrateTracker();
    const map = new Map([['c1', crate(3, 4)]]);
    t.update(map, 1);
    expect(t.count).toBe(1);
    expect(t.xs[0]).toBe(3);
    expect(t.zs[0]).toBe(4);
    map.delete('c1');
    t.update(map, 1.1);
    expect(t.count).toBe(0);
  });

  it('pings once when a crate appears, not again while it stays', () => {
    const t = new CrateTracker();
    const map = new Map([['c1', crate(3, 4)]]);
    t.update(map, 1);
    expect(t.pingCount).toBe(1);
    expect(t.pingAge[0]).toBeCloseTo(0, 6);
    t.update(map, 1.5);
    expect(t.pingCount).toBe(1);
    expect(t.pingAge[0]).toBeCloseTo(0.5 / MM.pingSec, 6);
    t.update(map, 1 + MM.pingSec + 0.01);
    expect(t.pingCount).toBe(0);
    t.update(map, 20);
    expect(t.pingCount).toBe(0);
  });

  it('shows no ping for the crates already there when the view starts (first sight)', () => {
    const t = new CrateTracker();
    const map = new Map([
      ['a', crate(1, 1)],
      ['b', crate(2, 2)],
    ]);
    t.update(map, 5, true);
    expect(t.count).toBe(2);
    expect(t.pingCount).toBe(0);
  });

  it('a crate pulled by the magnet moves its icon and does not ping again', () => {
    const t = new CrateTracker();
    const map = new Map([['c1', crate(10, 0)]]);
    t.update(map, 1);
    map.set('c1', crate(6, 0));
    t.update(map, 1.2);
    expect(t.count).toBe(1);
    expect(t.xs[0]).toBe(6);
    expect(t.pingCount).toBe(1);
    map.set('c1', crate(2, 0));
    t.update(map, 1.4);
    expect(t.xs[0]).toBe(2);
  });

  it('forgets everything on a reset (a new run)', () => {
    const t = new CrateTracker();
    t.update(new Map([['c1', crate(1, 1)]]), 1);
    t.reset();
    expect(t.count).toBe(0);
    expect(t.pingCount).toBe(0);
  });
});

/** A context that records the fill and stroke colours of what it draws. */
function recCtx(): MinimapCtx & { fills: string[]; strokes: string[]; rects: number; arcs: number } {
  const fills: string[] = [];
  const strokes: string[] = [];
  const c = {
    fills,
    strokes,
    rects: 0,
    arcs: 0,
    fillStyle: '' as string | object,
    strokeStyle: '' as string | object,
    lineWidth: 1,
    globalAlpha: 1,
    clearRect() {},
    fillRect() {
      c.rects++;
      fills.push(String(c.fillStyle));
    },
    strokeRect() {
      c.rects++;
      strokes.push(String(c.strokeStyle));
    },
    beginPath() {},
    arc() {
      c.arcs++;
    },
    moveTo() {},
    lineTo() {},
    stroke() {
      strokes.push(String(c.strokeStyle));
    },
    fill() {
      fills.push(String(c.fillStyle));
    },
  };
  return c as unknown as MinimapCtx & { fills: string[]; strokes: string[]; rects: number; arcs: number };
}

function frame(extra: Partial<MinimapFrame> = {}): MinimapFrame {
  return { heroes: [], enemies: [], flares: [], citadelFrac: 1, ...extra };
}

describe('minimap drawing', () => {
  function drawUnits(f: MinimapFrame) {
    const mm = new Minimap();
    mm.setLayout(mapLayout('field'));
    const s = recCtx();
    const u = recCtx();
    mm.draw(s, u, f);
    return u;
  }

  it('draws one gold square with a dark outline per crate, in no other colour', () => {
    const none = drawUnits(frame());
    const two = drawUnits(
      frame({
        crates: [
          { x: 5, z: 5 },
          { x: -8, z: 3 },
        ],
        crateCount: 2,
      }),
    );
    expect(two.fills.filter((c) => c === MM.crateColor)).toHaveLength(2);
    expect(none.fills.filter((c) => c === MM.crateColor)).toHaveLength(0);
    expect(two.strokes.filter((c) => c === MM.crateEdge)).toHaveLength(2);
  });

  it('draws only the first crateCount crates (the arrays are reused)', () => {
    const u = drawUnits(
      frame({
        crates: [
          { x: 1, z: 1 },
          { x: 2, z: 2 },
          { x: 3, z: 3 },
        ],
        crateCount: 1,
      }),
    );
    expect(u.fills.filter((c) => c === MM.crateColor)).toHaveLength(1);
  });

  it('pings with one expanding ring in the crate colour', () => {
    const u = drawUnits(frame({ pings: [{ x: 4, z: 4, age: 0.5 }], pingCount: 1 }));
    expect(u.strokes.filter((c) => c === MM.crateColor)).toHaveLength(1);
  });

  it('pulses the citadel red only while hits continue', () => {
    const calm = drawUnits(frame({ citadelHit: false, timeSec: 1 }));
    const hit = drawUnits(frame({ citadelHit: true, timeSec: 1 }));
    expect(calm.fills).not.toContain(MM.hitColor);
    expect(hit.fills).toContain(MM.hitColor);
    // markerActive is what the game feeds it: on for the marker's 1.5 s, then off.
    expect(markerActive(10, 11)).toBe(true);
    expect(markerActive(10, 12)).toBe(false);
  });

  it('draws a downed hero as a red cross, a standing one as a plain dot', () => {
    const standing = drawUnits(
      frame({ heroes: [{ x: 3, z: 3, color: 0x3366ff, me: false, standing: true }] }),
    );
    const downed = drawUnits(
      frame({ heroes: [{ x: 3, z: 3, color: 0x3366ff, me: false, standing: false }], timeSec: 1 }),
    );
    expect(standing.strokes).not.toContain(MM.crossColor);
    expect(downed.strokes).toContain(MM.crossColor);
  });
});

describe('P1b tuning', () => {
  it('names the new numbers', () => {
    expect(A.hornUrgentFrac).toBe(0.5);
    expect(A.hornCriticalFrac).toBe(0.25);
    expect(MM.crateColor).toMatch(/^#/);
    expect(MM.pingSec).toBeGreaterThan(0);
  });
});
