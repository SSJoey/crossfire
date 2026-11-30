/**
 * Stage 3j (NOTES.md 2026-11-30, "Citadel fixes planned" and "For the 3j session"): the enemy
 * roads in Citadel mode, stored as a network (points and the roads between them) so that 3k's
 * junctions plug in. 3j's roads are chains: one per side on Open field, one inside each gate on
 * Three gates.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout, type MapLayout } from '@crossfire/shared/rules/maps';
import {
  buildNetwork,
  forEachRoad,
  nearestOnNetwork,
  nextNode,
  routeFrom,
  type PathNetwork,
} from '@crossfire/shared/rules/paths';
import { TUNING } from '@crossfire/shared/tuning';
import type { MapId } from '@crossfire/shared/types';

const P = TUNING.citadel.paths;
const HOLD = TUNING.ring.holdRadius;
const RAD = Math.PI / 180;
const never = (): number => {
  throw new Error('no choice to make: the generator must not be called');
};

/** The distance from (px, pz) to the segment a–b. */
function segDist(ax: number, az: number, bx: number, bz: number, px: number, pz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(ax + dx * u - px, az + dz * u - pz);
}

function routeLength(net: PathNetwork, route: readonly number[]): number {
  let len = 0;
  for (let i = 1; i < route.length; i++)
    len += Math.hypot(net.x[route[i]!]! - net.x[route[i - 1]!]!, net.z[route[i]!]! - net.z[route[i - 1]!]!);
  return len;
}

for (const id of ['field', 'gates'] as MapId[]) {
  describe(`${id}, Citadel mode: the roads`, () => {
    const m: MapLayout = mapLayout(id, TUNING, true);
    const net = m.network!;

    it('one road per side, each ending at the citadel’s surface (a node with no road out)', () => {
      expect(net.entries).toHaveLength(3);
      for (const e of net.entries) {
        const r = routeFrom(net, e);
        const end = r.at(-1)!;
        expect(net.next[end]).toHaveLength(0);
        expect(Math.hypot(net.x[end]!, net.z[end]!)).toBeCloseTo(HOLD, 6);
        // Every node on the way has exactly one road out (3j's roads are chains).
        for (const n of r.slice(0, -1)) expect(net.next[n]).toHaveLength(1);
      }
    });

    it('each road starts at its side: the road mouth on Open field, the inner gate mouth on Three gates', () => {
      net.entries.forEach((e, i) => {
        if (id === 'field') {
          const a = m.sides[i]!;
          expect(net.x[e]).toBeCloseTo(Math.cos(a) * P.template[0]!.r, 6);
          expect(net.z[e]).toBeCloseTo(Math.sin(a) * P.template[0]!.r, 6);
        } else {
          const g = m.gates[i]!;
          expect(net.x[e]).toBeCloseTo(g.inX, 6);
          expect(net.z[e]).toBeCloseTo(g.inZ, 6);
        }
      });
    });

    it(`every road keeps ${P.clearance} m clear of every solid (the road rocks included)`, () => {
      let n = 0;
      forEachRoad(net, (ax, az, bx, bz) => {
        n++;
        for (const o of m.obstacles) {
          const gap = segDist(ax, az, bx, bz, o.x, o.z) - o.r;
          expect(gap, `${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`).toBeGreaterThanOrEqual(
            P.clearance,
          );
        }
      });
      expect(n).toBeGreaterThan(0);
    });

    it('a road winds: 1.35–1.9× the straight distance from its start to the surface', () => {
      for (const e of net.entries) {
        const straight = Math.hypot(net.x[e]!, net.z[e]!) - HOLD;
        const ratio = routeLength(net, routeFrom(net, e)) / straight;
        expect(ratio).toBeGreaterThanOrEqual(1.35);
        expect(ratio).toBeLessThanOrEqual(1.9);
      }
    });

    it('the road rocks stand by the outer bends, outside the ring', () => {
      const rocks = m.props.slice(-P.rocks.length * 3);
      for (const r of rocks) {
        expect(r.kind).toBe('rock');
        expect(Math.hypot(r.x, r.z)).toBeGreaterThan(m.ring.radius - 4);
      }
    });
  });
}

describe('Open field: the road template at each side', () => {
  it('the bends are the template’s polar points, turned to the side', () => {
    const m = mapLayout('field', TUNING, true);
    const net = m.network!;
    m.sides.forEach((side, i) => {
      const r = routeFrom(net, net.entries[i]!);
      P.template.forEach((p, k) => {
        const a = side + p.deg * RAD;
        expect(net.x[r[k]!]).toBeCloseTo(Math.cos(a) * p.r, 6);
        expect(net.z[r[k]!]).toBeCloseTo(Math.sin(a) * p.r, 6);
      });
      expect(r).toHaveLength(P.template.length + 1);
    });
  });
});

describe('following the network', () => {
  const m = mapLayout('field', TUNING, true);
  const net = m.network!;
  const route = routeFrom(net, net.entries[0]!);

  it('nextNode: the one road out, without drawing a random number', () => {
    expect(nextNode(net, route[0]!, never)).toBe(route[1]);
    expect(nextNode(net, route[1]!, never)).toBe(route[2]);
  });

  it('nextNode: the last bend before the surface gives −1 (walk straight in)', () => {
    expect(nextNode(net, route.at(-2)!, never)).toBe(-1);
  });

  it('nearestOnNetwork: a point beside a road heads for that road’s far end', () => {
    for (let k = 0; k < route.length - 2; k++) {
      const a = route[k]!;
      const b = route[k + 1]!;
      // Halfway along, 1.5 m to the side.
      const mx = (net.x[a]! + net.x[b]!) / 2;
      const mz = (net.z[a]! + net.z[b]!) / 2;
      const dx = net.x[b]! - net.x[a]!;
      const dz = net.z[b]! - net.z[a]!;
      const l = Math.hypot(dx, dz);
      expect(nearestOnNetwork(net, mx - (dz / l) * 1.5, mz + (dx / l) * 1.5)).toBe(b);
    }
  });

  it('nearestOnNetwork: on the last stretch to the surface gives −1 (walk straight in)', () => {
    const a = route.at(-2)!;
    expect(nearestOnNetwork(net, net.x[a]! * 0.6, net.z[a]! * 0.6)).toBe(-1);
  });

  it('nearestOnNetwork: picks the nearest of the three roads', () => {
    m.sides.forEach((side, i) => {
      const r = routeFrom(net, net.entries[i]!);
      // Just outside the mouth of side i.
      const n = nearestOnNetwork(net, Math.cos(side) * 47, Math.sin(side) * 47);
      expect(n).toBe(r[1]);
    });
  });
});

describe('a network with a junction (what 3k adds)', () => {
  // 0 → 1, then 1 → 2 or 1 → 3; both end at 4 (an end node).
  const net = buildNetwork(
    [
      { x: 30, z: 0 },
      { x: 20, z: 0 },
      { x: 10, z: 5 },
      { x: 10, z: -5 },
      { x: 3, z: 0 },
    ],
    [
      [0, 1],
      [1, 2],
      [1, 3],
      [2, 4],
      [3, 4],
    ],
    [0],
  );

  it('nextNode picks a road out with the generator', () => {
    expect(nextNode(net, 1, () => 0)).toBe(2);
    expect(nextNode(net, 1, () => 0.99)).toBe(3);
  });

  it('routeFrom follows the first road out', () => {
    expect(routeFrom(net, 0)).toEqual([0, 1, 2, 4]);
  });

  it('forEachRoad visits every road once', () => {
    let n = 0;
    forEachRoad(net, () => n++);
    expect(n).toBe(5);
  });
});
