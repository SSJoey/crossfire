/**
 * Audit 4, B1 (NOTES.md 2026-11-19): a hero resting against a column or rock (left there by the
 * push-out, a rounding error either side of the edge) could blink or dash straight through it.
 * Gust dash, Flame step and Charge all use `blinkTarget` / `dashStep`. A touching start that
 * heads in must be blocked at once; one that heads away must still move freely.
 * Audit 5, C2 (2026-12-03): the same on every map (Open field, Three gates, The Coil), citadel on
 * and off, with that map's solids and ring (the test used to cover Open field only).
 * Stage H3: Flame step now passes columns, rocks and the citadel by design (JCCJ 2026-12-02).
 * Stage H4b: and with a Rampart up (touching pillars: in a gate, and beside a column).
 */
import { describe, expect, it } from 'vitest';
import { HERO_RADIUS } from '@crossfire/shared/heroes';
import { blinkTarget, dashStep } from '@crossfire/shared/rules/abilities';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { rampartSpots } from '@crossfire/shared/rules/rampart';
import { inGateSpan, mapLayout, outsideWall } from '@crossfire/shared/rules/maps';
import { stepHero } from '@crossfire/shared/rules/movement';
import type { Pos } from '@crossfire/shared/rules/movement';
import type { Solid } from '@crossfire/shared/rules/obstacles';
import { TUNING } from '@crossfire/shared/tuning';
import type { MapId } from '@crossfire/shared/types';

const DT = 1 / 20;
const SPEED = 5;
const BLINK = 8;

const MAPS: readonly MapId[] = ['field', 'gates', 'coil'];

interface World {
  name: string;
  solids: readonly Solid[];
  ring: typeof TUNING.ring;
  /** Degrees between the tried directions: fewer on the maps with hundreds of solids. */
  step: number;
}

const WORLDS: World[] = MAPS.flatMap((id) =>
  [false, true].map((citadel) => {
    const layout = mapLayout(id, TUNING, citadel);
    const solids = obstaclesFor(citadel, TUNING, layout);
    return {
      name: `${id}, citadel ${citadel ? 'on' : 'off'}`,
      solids,
      ring: layout.ring,
      step: solids.length > 20 ? 6 : 1,
    };
  }),
);

/** Stage H4b: each map with a wall of pillars across a gate (or in the open) and by a column. */
function withRampart(id: MapId, ax: number, az: number, name: string): World {
  const layout = mapLayout(id, TUNING, false);
  const r = TUNING.ultimates.rampart.pillarRadius;
  const pillars: Solid[] = rampartSpots(0, 0, ax, az, 0).map((p) => ({ ...p, r, kind: 'pillar' }));
  const solids = [...layout.obstacles, ...pillars];
  return { name: `${id}, Rampart ${name}`, solids, ring: layout.ring, step: solids.length > 20 ? 6 : 2 };
}
const column = TUNING.arena.obstacles[0]!;
const gate = mapLayout('gates', TUNING, false).gates[0]!.angle;
const gateAt = mapLayout('gates', TUNING, false).wall!.apothem;
WORLDS.push(
  withRampart('field', column.x * 1.15, column.z * 1.15, 'beside a column'),
  withRampart('gates', Math.cos(gate) * gateAt, Math.sin(gate) * gateAt, 'in a gate'),
  withRampart('coil', 0, 20, 'across a lane'),
);

interface Rest {
  p: Pos;
  /** Unit vector from the obstacle's centre to the hero. */
  ux: number;
  uz: number;
}

/** Walks a hero head-on into obstacle `i` from angle `a`; null if it doesn't end up touching. */
function restAgainst(w: World, i: number, a: number): Rest | null {
  const o = w.solids[i]!;
  const R = o.r + HERO_RADIUS;
  const ux = Math.cos(a);
  const uz = Math.sin(a);
  const p: Pos = { x: o.x + ux * (R + 2), z: o.z + uz * (R + 2) };
  for (let k = 0; k < 40; k++) stepHero(p, -ux, -uz, SPEED, DT, w.ring, HERO_RADIUS, w.solids);
  const d = Math.hypot(p.x - o.x, p.z - o.z);
  if (Math.abs(d - R) > 1e-3) return null; // the ring or another obstacle got in the way
  // Stage H4b: pillars overlap the map's solids, leaving wedges no hero can stand in.
  if (
    w.name.includes('Rampart') &&
    w.solids.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < s.r + HERO_RADIUS - 1e-3)
  )
    return null;
  return { p, ux: (p.x - o.x) / d, uz: (p.z - o.z) / d };
}

/** The hero is still on the near side of obstacle `i` (it didn't come out beyond it). */
function nearSide(w: World, i: number, r: Rest, q: Pos): boolean {
  const o = w.solids[i]!;
  return (q.x - o.x) * r.ux + (q.z - o.z) * r.uz > 0;
}

/** No other obstacle (grown by the hero) lies near the 2 m path away from obstacle `i`. */
function pathClear(w: World, i: number, from: Pos, ax: number, az: number): boolean {
  for (let j = 0; j < w.solids.length; j++) {
    if (j === i) continue;
    const o = w.solids[j]!;
    for (let k = 0; k <= 8; k++) {
      const x = from.x + ((ax - from.x) * k) / 8;
      const z = from.z + ((az - from.z) * k) / 8;
      if (Math.hypot(x - o.x, z - o.z) < o.r + HERO_RADIUS + 0.6) return false;
    }
  }
  return true;
}

describe.each(WORLDS.filter((w) => w.name.includes('Rampart')))('stage H4b: $name', (w) => {
  it('a hero walked at it from anywhere is never left inside a solid', () => {
    for (const o of w.solids.filter((s) => s.kind === 'pillar')) {
      for (let deg = 0; deg < 360; deg += 5) {
        const a = (deg * Math.PI) / 180;
        const p: Pos = { x: o.x + Math.cos(a) * 3, z: o.z + Math.sin(a) * 3 };
        // A start a hero could really stand on.
        if (w.solids.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < s.r + HERO_RADIUS)) continue;
        const wall = w.name.startsWith('gates') ? mapLayout('gates', TUNING, false) : null;
        const side = wall ? outsideWall(wall, p.x, p.z) : false;
        for (let k = 0; k < 30; k++)
          stepHero(p, -Math.cos(a), -Math.sin(a), SPEED, DT, w.ring, HERO_RADIUS, w.solids);
        // Never through the outer wall by being squeezed.
        if (wall && !inGateSpan(wall, p.x, p.z, 0, TUNING)) expect(outsideWall(wall, p.x, p.z)).toBe(side);
        for (const s of w.solids)
          expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeGreaterThan(s.r + HERO_RADIUS - 0.03);
      }
    }
  });
});

describe.each(WORLDS)('audit 4, B1 / audit 5, C2: $name', (w) => {
  it('a dash into any obstacle stops on the near side; a blink never ends inside or beyond a wall', () => {
    let tried = 0;
    let through = 0;
    const out: Pos = { x: 0, z: 0 };
    for (let i = 0; i < w.solids.length; i++) {
      for (let deg = 0; deg < 360; deg += w.step) {
        const r = restAgainst(w, i, (deg * Math.PI) / 180);
        if (!r) continue;
        tried++;
        // Sideways offsets of the aim, all still through the obstacle's grown circle.
        for (const off of [0, 0.3, 0.6, 1.0]) {
          const ax = r.p.x - r.ux * BLINK - r.uz * off;
          const az = r.p.z - r.uz * BLINK + r.ux * off;
          // Stage H3: Flame step passes solids on purpose, but never an outer wall, and never
          // lands inside anything. Dashes keep B1's rule.
          blinkTarget(r.p.x, r.p.z, ax, az, BLINK, out, w.ring, HERO_RADIUS, w.solids);
          const kind = w.solids[i]!.kind;
          if ((kind === 'wall' || kind === 'tower') && !nearSide(w, i, r, out)) through++;
          if (w.solids.some((o) => Math.hypot(out.x - o.x, out.z - o.z) < o.r + HERO_RADIUS - 1e-3))
            through++;
          const q: Pos = { x: r.p.x, z: r.p.z };
          const len = Math.hypot(ax - q.x, az - q.z);
          for (let k = 0; k < 10; k++) {
            const dx = (ax - r.p.x) / len;
            const dz = (az - r.p.z) / len;
            if (dashStep(q, dx, dz, 16, DT, w.ring, HERO_RADIUS, w.solids)) break;
          }
          if (!nearSide(w, i, r, q)) through++;
        }
      }
    }
    expect(tried).toBeGreaterThan((w.solids.length * 360) / w.step / 8);
    expect(through).toBe(0);
  });

  it('a hero touching an obstacle still blinks and dashes away the full distance', () => {
    const out: Pos = { x: 0, z: 0 };
    let tried = 0;
    for (let i = 0; i < w.solids.length; i++) {
      for (let deg = 0; deg < 360; deg += 15) {
        const r = restAgainst(w, i, (deg * Math.PI) / 180);
        if (!r) continue;
        // Away from the obstacle, 2 m (short, so the ring and other obstacles stay out of it).
        const ax = r.p.x + r.ux * 2;
        const az = r.p.z + r.uz * 2;
        if (Math.hypot(ax, az) > w.ring.mapRadius - 1) continue;
        if (!pathClear(w, i, r.p, ax, az)) continue;
        tried++;
        blinkTarget(r.p.x, r.p.z, ax, az, BLINK, out, w.ring, HERO_RADIUS, w.solids);
        expect(Math.hypot(out.x - r.p.x, out.z - r.p.z)).toBeCloseTo(2, 3);
        const q: Pos = { x: r.p.x, z: r.p.z };
        expect(dashStep(q, r.ux, r.uz, 10, DT, w.ring, HERO_RADIUS, w.solids)).toBe(false);
        expect(Math.hypot(q.x - r.p.x, q.z - r.p.z)).toBeCloseTo(0.5, 6);
      }
    }
    expect(tried).toBeGreaterThan(w.solids.length * 0.3);
  });
});
