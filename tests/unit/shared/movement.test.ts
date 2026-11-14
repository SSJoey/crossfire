import { describe, expect, it } from 'vitest';
import { HERO_IDS, HERO_RADIUS } from '@crossfire/shared/heroes';
import { stepHero } from '@crossfire/shared/rules/movement';
import { TUNING } from '@crossfire/shared/tuning';

const speed = TUNING.heroes.ember.speed;

describe('hero movement', () => {
  it('moves at the hero speed', () => {
    const p = { x: 5, z: 0 };
    stepHero(p, 1, 0, speed, 1);
    expect(p.x).toBeCloseTo(5 + speed);
    expect(p.z).toBeCloseTo(0);
  });

  it('never moves faster than speed even with a long vector', () => {
    const p = { x: 5, z: 5 };
    stepHero(p, 3, 4, speed, 1);
    expect(Math.hypot(p.x - 5, p.z - 5)).toBeCloseTo(speed);
  });

  it('is deterministic: same inputs give the same position', () => {
    const a = { x: 4, z: -3 };
    const b = { x: 4, z: -3 };
    for (let i = 0; i < 200; i++) {
      const mx = Math.sin(i * 0.3);
      const mz = Math.cos(i * 0.7);
      stepHero(a, mx, mz, speed, 0.05);
      stepHero(b, mx, mz, speed, 0.05);
    }
    expect(a).toEqual(b);
  });

  it('is clamped to the map radius', () => {
    const p = { x: 39, z: 0 };
    stepHero(p, 1, 0, speed, 5);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(TUNING.ring.mapRadius);
  });

  it('is pushed out of the hold platform', () => {
    const p = { x: 3, z: 0 };
    stepHero(p, -1, 0, speed, 1);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(TUNING.ring.holdRadius);
  });

  it('standing still does not move', () => {
    const p = { x: 6, z: 2 };
    stepHero(p, 0, 0, speed, 1);
    expect(p).toEqual({ x: 6, z: 2 });
  });

  it('is pushed out of a column and slides along it (stage 2b.1)', () => {
    const c = TUNING.arena.obstacles.find((o) => o.kind === 'column')!;
    // Start 3 m out from the column on the side facing the centre, then walk at it, a bit sideways.
    const d = Math.hypot(c.x, c.z);
    const ux = c.x / d;
    const uz = c.z / d;
    const p = { x: c.x - ux * 3, z: c.z - uz * 3 };
    const mx = ux - uz * 0.3;
    const mz = uz + ux * 0.3;
    for (let i = 0; i < 40; i++) {
      stepHero(p, mx, mz, speed, 0.05);
      expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThanOrEqual(c.r + HERO_RADIUS - 1e-9);
    }
    // It went round rather than stopping at the face.
    expect((p.x - c.x) * ux + (p.z - c.z) * uz).toBeGreaterThan(0);
  });

  it('can pass custom obstacles, or none', () => {
    const p = { x: 0, z: 5 };
    stepHero(p, 0, 1, 1, 1, TUNING.ring, HERO_RADIUS, [{ x: 0, z: 6.6, r: 1, kind: 'rock' }]);
    expect(p.z).toBeCloseTo(5.1, 9);
    const q = { x: 0, z: 5 };
    stepHero(q, 0, 1, 1, 1, TUNING.ring, HERO_RADIUS, []);
    expect(q.z).toBeCloseTo(6, 9);
  });

  it('every hero kit has the shared hero radius', () => {
    for (const id of HERO_IDS) expect(TUNING.heroes[id].radius).toBe(HERO_RADIUS);
  });
});
