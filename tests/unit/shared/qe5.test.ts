import { describe, expect, it } from 'vitest';
import { HEROES, HERO_IDS, ZONE_IDS, zoneKit } from '@crossfire/shared/heroes';
import { blinkTarget, strongestSlow } from '@crossfire/shared/rules/abilities';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { decodeFx, FX, pushFx } from '@crossfire/shared/rules/fx';
import { mapLayout } from '@crossfire/shared/rules/maps';
import type { Pos } from '@crossfire/shared/rules/movement';
import type { Solid } from '@crossfire/shared/rules/obstacles';
import { zonePower } from '@crossfire/shared/rules/zonePower';
import { TUNING } from '@crossfire/shared/tuning';
import type { MapId } from '@crossfire/shared/types';

/** Stage H3 (NOTES.md 2026-12-02, Hero rework): the new Qs and Es, as pure rules and numbers. */
const R = 0.5;

describe('H3 starting values', () => {
  const Z = TUNING.zones;
  it('Cyclone, Tidal pool, Flashpoint, Storm cell', () => {
    expect(Z.air.dps).toBe(9);
    expect(Z.water).toEqual({ dps: 3, impactDamage: 30, pushDistance: 6 });
    expect(Z.flashpoint).toEqual({
      dps: 6,
      impactDamage: 24,
      burnDps: 6,
      burnSec: 3,
      burstDamage: 15,
      burstRadius: 2,
      maxDepth: 3,
      burstsPerSec: 6,
    });
    expect(Z.storm).toEqual({ intervalSec: 0.7, strikeDamage: 8.5, arcs: 2, arcRadius: 2, arcFrac: 0.5 });
  });
  it('Flame step and its trail, Wind wall', () => {
    expect(TUNING.heroes.ember.utility).toEqual({ cooldownSec: 8, range: 6, trailWidth: 1.2, trailSec: 2 });
    const w = TUNING.heroes.zephyr.utility;
    expect([w.boltBonus, w.slowFrac, w.slowSec]).toEqual([0.25, 0.4, 1.5]);
  });
  it('the zone ids and names', () => {
    expect(ZONE_IDS).toEqual(['fire', 'earth', 'water', 'air', 'flashpoint', 'rockfall', 'rain', 'storm']);
    expect(HEROES.brand.zone).toBe('Flashpoint');
    expect(HEROES.zephyr.zone).toBe('Storm cell');
  });
  it('amounts scale with the caster level, counts and radii do not', () => {
    expect(zoneKit('flashpoint', 2).burstDamage).toBeCloseTo(15 * 1.15, 9);
    expect(zoneKit('storm', 3).strikeDamage).toBeCloseTo(8.5 * 1.3, 9);
    expect(zoneKit('water', 2).impactDamage).toBeCloseTo(34.5, 9);
    expect(zoneKit('water', 3).pushDistance).toBe(6);
    expect(zoneKit('storm', 3).arcs).toBe(2);
  });
});

describe('zone power of the changed Qs', () => {
  it("is the entry's table for all 8", () => {
    const area = HERO_IDS.map((id) => zonePower(HEROES[id].zoneId));
    [58.8, 65.2, 57.6, 52.8, 67.2, 58.8, 50.4, 51].forEach((v, i) =>
      expect(area[i], HERO_IDS[i]).toBeCloseTo(v, 9),
    );
  });
});

describe('the strongest slow, with the Wind wall back as a source', () => {
  it('takes the larger of the wall slow (while it runs) and the ward', () => {
    expect(strongestSlow(0.4, 1, 0.2)).toBe(0.4);
    expect(strongestSlow(0.4, 0, 0.2)).toBe(0.2);
  });
});

describe('Flame step passes solids but not outer walls, and never lands in one', () => {
  const MAPS: readonly MapId[] = ['field', 'gates', 'coil'];
  const WORLDS = MAPS.flatMap((id) =>
    [false, true].map((citadel) => {
      const layout = mapLayout(id, TUNING, citadel);
      return { name: `${id} ${citadel}`, solids: obstaclesFor(citadel, TUNING, layout), ring: layout.ring };
    }),
  );
  const clear = (p: Pos, solids: readonly Solid[]) =>
    solids.every((o) => Math.hypot(p.x - o.x, p.z - o.z) >= o.r + R - 1e-4);
  const isWall = (o: Solid) => o.kind === 'wall' || o.kind === 'tower';

  it.each(WORLDS)('$name: passes every non-wall solid it can clear, never inside, never across', (w) => {
    const out: Pos = { x: 0, z: 0 };
    let passed = 0;
    for (const o of w.solids) {
      if (isWall(o) || o.r + R > 2.4) continue;
      for (let deg = 0; deg < 360; deg += 20) {
        const a = (deg * Math.PI) / 180;
        const h: Pos = { x: o.x + Math.cos(a) * (o.r + R + 0.05), z: o.z + Math.sin(a) * (o.r + R + 0.05) };
        const far: Pos = { x: o.x - Math.cos(a) * (o.r + R + 0.3), z: o.z - Math.sin(a) * (o.r + R + 0.3) };
        if (!clear(h, w.solids) || !clear(far, w.solids)) continue;
        if (Math.hypot(far.x, far.z) < w.ring.holdRadius || Math.hypot(far.x, far.z) > w.ring.mapRadius)
          continue;
        blinkTarget(h.x, h.z, far.x, far.z, 6, out, w.ring, R, w.solids);
        expect(Math.hypot(out.x - far.x, out.z - far.z)).toBeLessThan(1e-6);
        passed++;
      }
    }
    expect(passed).toBeGreaterThan(0);
    // Any aim from a spread of starts: the landing is clear.
    for (let k = 0; k < 4000; k++) {
      const a = k * 2.399963;
      const r = w.ring.holdRadius + 0.1 + ((k * 0.618034) % 1) * (w.ring.mapRadius - w.ring.holdRadius - 0.2);
      const h = { x: Math.cos(a) * r, z: Math.sin(a) * r };
      if (!clear(h, w.solids)) continue;
      blinkTarget(
        h.x,
        h.z,
        h.x + Math.cos(a * 7) * 6,
        h.z + Math.sin(a * 7) * 6,
        6,
        out,
        w.ring,
        R,
        w.solids,
      );
      expect(clear(out, w.solids)).toBe(true);
      expect(Math.hypot(out.x - h.x, out.z - h.z)).toBeLessThan(6 + 1e-6);
      for (const o of w.solids.filter(isWall)) {
        // The path to the landing never goes through a wall circle.
        const dx = out.x - h.x;
        const dz = out.z - h.z;
        const t = Math.max(0, Math.min(1, ((o.x - h.x) * dx + (o.z - h.z) * dz) / (dx * dx + dz * dz || 1)));
        expect(Math.hypot(h.x + dx * t - o.x, h.z + dz * t - o.z)).toBeGreaterThan(o.r + R - 1e-4);
      }
    }
  });

  it('a target inside a column lands short of it, on the nearest clear spot', () => {
    const col = TUNING.arena.obstacles[0]!;
    const out: Pos = { x: 0, z: 0 };
    const h = { x: col.x - 4, z: col.z };
    blinkTarget(h.x, h.z, col.x, col.z, 6, out);
    expect(out.x).toBeLessThanOrEqual(col.x - col.r - R + 1e-3);
    expect(out.x).toBeGreaterThan(col.x - col.r - R - 0.15);
  });
});

describe('the effect list a tick sends', () => {
  it('encodes and decodes, and drops past the cap and on junk', () => {
    const list: number[] = [];
    pushFx(list, FX.burst, 1.24, -2);
    pushFx(list, FX.arc, 0, 0, 1, 1);
    expect(decodeFx(list)).toEqual([
      { kind: FX.burst, p: [1.2, -2] },
      { kind: FX.arc, p: [0, 0, 1, 1] },
    ]);
    for (let i = 0; i < 500; i++) pushFx(list, FX.strike, 0, 0);
    expect(list.length).toBeLessThanOrEqual(400);
    expect(decodeFx([99, 1, 2])).toEqual([]);
    expect(decodeFx([FX.arc, 1])).toEqual([]);
    expect(decodeFx('junk')).toEqual([]);
  });
});
