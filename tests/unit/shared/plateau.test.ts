/** Stage 6a (NOTES.md 2026-12-08, "Plateau planning"): the map, its one-way cliffs and its ramps. */
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { blinkTarget, dashStep } from '@crossfire/shared/rules/abilities';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { mapLayout, shotList } from '@crossfire/shared/rules/maps';
import { stepHero } from '@crossfire/shared/rules/movement';
import { bandSolids, pushOutOfObstacles, solidsAround, solidsNear } from '@crossfire/shared/rules/obstacles';
import { routeFrom } from '@crossfire/shared/rules/paths';
import { atFoot, cliffBetween, isUp, keepUp, rampRoute } from '@crossfire/shared/rules/plateau';
import { isMapId } from '@crossfire/shared/types';

const P = TUNING.maps.plateau;
const RAD = Math.PI / 180;
const pol = (r: number, deg: number) => ({ x: Math.cos(deg * RAD) * r, z: Math.sin(deg * RAD) * r });
const m = mapLayout('plateau');
const solids = obstaclesFor(false, TUNING, m);
const HERO = 0.5;

/** Walks a point toward (tx, tz) by `rampRoute`, with the one-way cliffs. */
function walk(from: { x: number; z: number }, tx: number, tz: number, steps = 1200) {
  const p = { ...from };
  const way = { x: 0, z: 0 };
  for (let i = 0; i < steps; i++) {
    const routed = rampRoute(p.x, p.z, tx, tz, way);
    const gx = routed ? way.x : tx;
    const gz = routed ? way.z : tz;
    const dx = gx - p.x;
    const dz = gz - p.z;
    const d = Math.hypot(dx, dz);
    if (Math.hypot(tx - p.x, tz - p.z) < 3.2) return { reached: true, p };
    if (d > 1e-6) stepHero(p, dx / d, dz / d, 5, 0.05, m.ring, HERO, solids);
  }
  return { reached: false, p };
}

describe('the map', () => {
  it('is a map id', () => {
    expect(isMapId('plateau')).toBe(true);
  });

  it('is one layout with the citadel on or off', () => {
    expect(mapLayout('plateau', TUNING, true)).toBe(m);
    expect(m.id).toBe('plateau');
    expect(m.ring.radius).toBe(P.ringRadius);
    expect(m.ring.mapRadius).toBe(P.mapRadius);
    expect(m.wall).toBeNull();
    expect(m.sides).toHaveLength(3);
  });

  it('has a road per ramp that climbs to the citadel', () => {
    const net = m.network!;
    expect(net.entries).toHaveLength(3);
    for (const e of net.entries) {
      const pts = routeFrom(net, e).map((i) => ({ x: net.x[i]!, z: net.z[i]! }));
      expect(Math.hypot(pts[0]!.x, pts[0]!.z)).toBeGreaterThan(40);
      const last = pts.at(-1)!;
      expect(Math.hypot(last.x, last.z)).toBeCloseTo(TUNING.ring.holdRadius, 6);
      // No stretch of road crosses a cliff.
      for (let i = 1; i < pts.length; i++)
        expect(cliffBetween(pts[i - 1]!.x, pts[i - 1]!.z, pts[i]!.x, pts[i]!.z)).toBe(false);
    }
  });
});

describe('up and down', () => {
  it('the disc, both legs of each ramp are up; the ground and the pocket are down', () => {
    expect(isUp(0, 0)).toBe(true);
    expect(isUp(P.radius - 0.1, 0)).toBe(true);
    expect(isUp(pol(P.radius + 1, 90).x, pol(P.radius + 1, 90).z)).toBe(false);
    for (const a of P.rampAnglesDeg) {
      const turn = pol(P.legR, a);
      const mid = pol(P.legR * Math.cos((P.footSpanDeg / 2) * RAD), a - P.footSpanDeg / 2);
      const climb = pol(18, a);
      const pocket = pol(17, a - P.footSpanDeg / 2);
      expect(isUp(turn.x, turn.z)).toBe(true);
      expect(isUp(mid.x, mid.z)).toBe(true);
      expect(isUp(climb.x, climb.z)).toBe(true);
      expect(isUp(pocket.x, pocket.z)).toBe(false);
    }
  });

  it('only a ramp foot joins the two without a cliff', () => {
    const edge = { in: pol(15.5, 90), out: pol(17.5, 90) };
    expect(cliffBetween(edge.in.x, edge.in.z, edge.out.x, edge.out.z)).toBe(true);
    expect(cliffBetween(0, 0, 5, 5)).toBe(false);
    expect(cliffBetween(30, 0, 31, 1)).toBe(false);
    const net = m.network!;
    // Road points 1 (before the mouth) and 2 (just inside it).
    const [, a, b] = routeFrom(net, net.entries[0]!);
    expect(isUp(net.x[a!]!, net.z[a!]!)).toBe(false);
    expect(isUp(net.x[b!]!, net.z[b!]!)).toBe(true);
    expect(atFoot(net.x[b!]!, net.z[b!]!)).toBe(true);
    expect(cliffBetween(net.x[a!]!, net.z[a!]!, net.x[b!]!, net.z[b!]!)).toBe(false);
  });

  it('keepUp puts a point back on the raised ground', () => {
    const p = pol(P.radius + 0.3, 90);
    keepUp(p);
    expect(isUp(p.x, p.z)).toBe(true);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(P.radius, 2);
  });
});

describe('one-way cliffs', () => {
  it('a hero walks off the edge and lands clear of it', () => {
    const p = pol(15.8, 90);
    for (let i = 0; i < 20; i++) stepHero(p, 0, 1, 5, 0.05, m.ring, HERO, solids);
    expect(isUp(p.x, p.z)).toBe(false);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(P.radius + HERO - 0.1);
  });

  it('and cannot walk back up', () => {
    const p = pol(19, 90);
    for (let i = 0; i < 80; i++) stepHero(p, 0, -1, 5, 0.05, m.ring, HERO, solids);
    expect(isUp(p.x, p.z)).toBe(false);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(P.radius);
  });

  it('a dash carries over the edge downward and stops at it from below', () => {
    const down = pol(15, 90);
    for (let i = 0; i < 4; i++) dashStep(down, 0, 1, 20, 0.05, m.ring, HERO, solids);
    expect(isUp(down.x, down.z)).toBe(false);
    const up = pol(18, 90);
    let stopped = false;
    for (let i = 0; i < 4 && !stopped; i++) stopped = dashStep(up, 0, -1, 20, 0.05, m.ring, HERO, solids);
    expect(stopped).toBe(true);
    expect(isUp(up.x, up.z)).toBe(false);
  });

  it('a blink goes down but never up', () => {
    const out = { x: 0, z: 0 };
    blinkTarget(0, 14, 0, 20, 8, out, m.ring, HERO, solids);
    expect(isUp(out.x, out.z)).toBe(false);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(20, 1);
    blinkTarget(0, 20, 0, 12, 8, out, m.ring, HERO, solids);
    expect(isUp(out.x, out.z)).toBe(false);
  });

  it('shots ignore cliffs', () => {
    expect(solids.some((o) => o.kind === 'cliff')).toBe(true);
    expect(shotList(solids).some((o) => o.kind === 'cliff')).toBe(false);
  });
});

describe('rampRoute', () => {
  it('goes straight when no cliff is between', () => {
    expect(rampRoute(0, 5, 5, 0, { x: 0, z: 0 })).toBe(false);
  });

  it('reaches the citadel from all round the ground, the pockets too', () => {
    const starts = [];
    for (let deg = 0; deg < 360; deg += 15) for (const r of [17.2, 26, 40]) starts.push(pol(r, deg));
    const stuck = starts.filter((s) => !isUp(s.x, s.z)).filter((s) => !walk(s, 0, 0).reached);
    expect(stuck).toEqual([]);
  });

  it('reaches the ground from the top', () => {
    for (let deg = 0; deg < 360; deg += 45) {
      const goal = pol(28, deg);
      expect(walk({ x: 3, z: 3 }, goal.x, goal.z).reached).toBe(true);
    }
  });
});

describe('the short solid lists', () => {
  it('give the same push-outs as the full list', () => {
    const b = bandSolids(m.obstacles);
    for (let x = -26; x <= 26; x += 1.3)
      for (let z = -26; z <= 26; z += 1.3) {
        const full = { x, z };
        const near = { x, z };
        const cell = { x, z };
        pushOutOfObstacles(full, 0.6, m.obstacles);
        pushOutOfObstacles(near, 0.6, solidsNear(b, x, z, 1.6));
        pushOutOfObstacles(cell, 0.6, solidsAround(b, x, z, 1.6));
        expect(near).toEqual(full);
        expect(cell).toEqual(full);
      }
  });
});

describe('beside a ramp foot (found in the first sims: units jammed on the cliff end)', () => {
  it('a wide body just outside the side of a foot still gets onto the ramp', () => {
    // Positions the 6a sim left stuck.
    for (const s of [
      { x: -9.01, z: 16.26 },
      { x: -9.17, z: 16.17 },
      { x: 22.16, z: 0.8 },
      { x: -10.32, z: -19.52 },
    ]) {
      const p = { ...s };
      const way = { x: 0, z: 0 };
      let up = false;
      for (let i = 0; i < 400 && !up; i++) {
        const routed = rampRoute(p.x, p.z, 0, 0, way, TUNING, 0.6);
        const gx = routed ? way.x : 0;
        const gz = routed ? way.z : 0;
        const d = Math.hypot(gx - p.x, gz - p.z);
        stepHero(p, (gx - p.x) / d, (gz - p.z) / d, 4, 0.05, m.ring, 0.6, solids);
        up = isUp(p.x, p.z);
      }
      expect(up, JSON.stringify(s)).toBe(true);
    }
  });
});
