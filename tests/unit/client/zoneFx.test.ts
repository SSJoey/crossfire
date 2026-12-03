import { describe, expect, it } from 'vitest';
import type { ZoneId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { emitZone, type Emitter } from '../../../client/src/render/zoneFx';
import { seededRng } from '../../../client/src/render/env';

interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grav: number;
  color: number;
}

function recorder(): Emitter & { shots: Shot[] } {
  const shots: Shot[] = [];
  return {
    shots,
    emit: (x, y, z, vx, vy, vz, _life, color, _size, grav) => {
      shots.push({ x, y, z, vx, vy, vz, grav, color });
    },
  };
}

function run(el: ZoneId, scale = 1, secs = 20): Shot[] {
  const p = recorder();
  const rng = seededRng(3);
  for (let t = 0; t < secs; t += 1 / 60) emitZone(p, el, 4, -2, 1 / 60, scale, rng);
  return p.shots;
}

describe('zone particles (1g.1, look test)', () => {
  const rate = (z: ZoneId) => TUNING.client.qLooks.perSec[z];

  it('about its own rate a second, for all eight zones', () => {
    for (const z of Object.keys(TUNING.client.qLooks.perSec) as ZoneId[]) {
      expect(run(z).length / 20, z).toBeGreaterThan(rate(z) * 0.85);
      expect(run(z).length / 20, z).toBeLessThan(rate(z) * 1.15);
    }
  });

  it('scaled down per tier (the spec: Medium 0.6, Low 0.25)', () => {
    expect(TUNING.client.qLooks.particles).toEqual({ high: 1, medium: 0.6, low: 0.25 });
    const low = run('water', TUNING.client.qLooks.particles.low).length / 20;
    expect(low).toBeGreaterThan(rate('water') * 0.25 * 0.7);
    expect(low).toBeLessThan(rate('water') * 0.25 * 1.3);
  });

  it('inside the zone', () => {
    for (const s of run('earth', 1, 3))
      expect(Math.hypot(s.x - 4, s.z + 2)).toBeLessThanOrEqual(TUNING.zones.radius);
  });

  it('fire embers rise; water drops and earth dust move their own way', () => {
    for (const s of run('fire', 1, 2)) {
      expect(s.vy).toBeGreaterThan(0);
      expect(s.grav).toBeLessThanOrEqual(0);
    }
    for (const s of run('water', 1, 2)) expect(s.grav).toBeGreaterThan(0);
    for (const s of run('earth', 1, 2)) expect(s.y).toBeLessThan(0.5);
  });

  it('cyclone streaks circle and close in on the middle', () => {
    for (const s of run('air', 1, 2)) {
      const dx = s.x - 4;
      const dz = s.z + 2;
      const d = Math.hypot(dx, dz) || 1;
      expect((dx * s.vx + dz * s.vz) / d).toBeLessThan(0);
      expect(Math.abs(dx * s.vz - dz * s.vx) / d).toBeGreaterThan(0.5);
    }
  });

  it('stage 2c.3: each new zone has its own look, set apart from its element partner', () => {
    const cols = (z: ZoneId) => new Set(run(z, 1, 3).map((s) => s.color));
    for (const [a, b] of [
      ['flashpoint', 'fire'],
      ['rockfall', 'earth'],
      ['rain', 'water'],
      ['storm', 'air'],
    ] as const) {
      expect(run(a, 1, 1).length, a).toBeGreaterThan(0);
      expect(
        [...cols(a)].some((c) => !cols(b).has(c)),
        `${a} vs ${b}`,
      ).toBe(true);
    }
  });

  it('flashpoint: embers rise and a dark char lingers low', () => {
    const shots = run('flashpoint', 1, 3);
    expect(shots.some((s) => s.vy > 0 && s.grav < 0)).toBe(true);
    expect(shots.some((s) => s.vy <= 0.6 && s.y < 0.3)).toBe(true);
  });

  it('rain comes down from above; Rockfall keeps dust low (its stones are meshes)', () => {
    expect(run('rain', 1, 2).filter((s) => s.y > 2 && s.vy < 0).length).toBeGreaterThan(100);
    for (const s of run('rockfall', 1, 2)) expect(s.y).toBeLessThan(0.5);
  });

  it('storm: sparks skitter on the ground (the cloud is a sprite, particles cannot be dark)', () => {
    for (const s of run('storm', 1, 2)) expect(s.y).toBeLessThan(0.5);
  });

  it('nothing while paused (dt 0)', () => {
    const p = recorder();
    for (let i = 0; i < 100; i++) expect(emitZone(p, 'fire', 0, 0, 0, 1, Math.random)).toBe(0);
    expect(p.shots).toHaveLength(0);
  });

  it('returns how many it emitted', () => {
    const p = recorder();
    let n = 0;
    for (let i = 0; i < 60; i++) n += emitZone(p, 'air', 0, 0, 1 / 60, 1, seededRng(i));
    expect(n).toBe(p.shots.length);
  });
});

describe('stage 2c.3 E art helpers', () => {
  it('Spike line chips lie along the aim, within its length and width', async () => {
    const { emitSpikeLine } = await import('../../../client/src/render/zoneFx');
    const u = TUNING.heroes.quarry.utility;
    const p = recorder();
    // Facing +X (atan2(1, 0) = π/2).
    const n = emitSpikeLine(p, 2, 3, Math.PI / 2, seededRng(5));
    expect(n).toBe(Math.round(u.length * TUNING.client.heroE.spikePerMetre));
    expect(p.shots).toHaveLength(n);
    for (const s of p.shots) {
      expect(s.x - 2).toBeGreaterThanOrEqual(-1e-9);
      expect(s.x - 2).toBeLessThanOrEqual(u.length + 1e-9);
      expect(Math.abs(s.z - 3)).toBeLessThanOrEqual(u.width / 2 + 1e-9);
      expect(s.vy).toBeGreaterThan(0);
    }
  });

  it('a Wind wall is full until its last wallFadeSec, then fades to 0', async () => {
    const { wallFade } = await import('../../../client/src/render/walls');
    const f = TUNING.client.heroE.wallFadeSec;
    expect(wallFade(4)).toBe(1);
    expect(wallFade(f)).toBe(1);
    expect(wallFade(f / 2)).toBeCloseTo(0.5, 9);
    expect(wallFade(0)).toBe(0);
    expect(wallFade(-1)).toBe(0);
    expect(wallFade(Number.NaN)).toBe(0);
  });
});
