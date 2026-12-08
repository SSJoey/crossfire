import { describe, expect, it } from 'vitest';
import { BOLT_LOOKS } from '@crossfire/shared/types';
import { boltLookOf, ProjectilePool } from '../../../server/src/sim/projectiles';

describe('stage V1a: the synced bolt look', () => {
  const spawn = (pool: ProjectilePool) => pool.spawn('', 'ember', 0, 0, 1, 0, 10, 10, 1, 0.1)!;

  it("tells the citadel's Firebolt, a rocket and a turret's bolt from a hero's", () => {
    const pool = new ProjectilePool(4);
    const p = spawn(pool);
    expect(boltLookOf(p)).toBe(BOLT_LOOKS.bolt);
    p.citadel = true;
    expect(boltLookOf(p)).toBe(BOLT_LOOKS.citadel);
    p.citadel = false;
    p.rocket = true;
    expect(boltLookOf(p)).toBe(BOLT_LOOKS.rocket);
    p.rocket = false;
    p.turret = true;
    expect(boltLookOf(p)).toBe(BOLT_LOOKS.turret);
  });

  it("a recycled slot doesn't stay the citadel's", () => {
    const pool = new ProjectilePool(1);
    spawn(pool).citadel = true;
    pool.release(0);
    expect(boltLookOf(spawn(pool))).toBe(BOLT_LOOKS.bolt);
  });
});
