import { describe, expect, it } from 'vitest';
import type { Element } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { emitZone, zoneAnim, type Emitter } from '../../../client/src/render/zoneFx';
import { seededRng } from '../../../client/src/render/env';

interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grav: number;
}

function recorder(): Emitter & { shots: Shot[] } {
  const shots: Shot[] = [];
  return {
    shots,
    emit: (x, y, z, vx, vy, vz, _life, _color, _size, grav) => {
      shots.push({ x, y, z, vx, vy, vz, grav });
    },
  };
}

const Z = TUNING.client.zoneFx;

function run(el: Element, scale = 1, secs = 20): Shot[] {
  const p = recorder();
  const rng = seededRng(3);
  for (let t = 0; t < secs; t += 1 / 60) emitZone(p, el, 4, -2, 1 / 60, scale, rng);
  return p.shots;
}

describe('zone particles (1g.1, look test)', () => {
  it('about 30 a second from one zone', () => {
    expect(run('fire').length / 20).toBeGreaterThan(Z.perSec * 0.85);
    expect(run('fire').length / 20).toBeLessThan(Z.perSec * 1.15);
  });

  it('scaled down per tier (Low emits half)', () => {
    const half = run('water', TUNING.client.fxScale.low).length / 20;
    expect(half).toBeGreaterThan(Z.perSec * 0.5 * 0.8);
    expect(half).toBeLessThan(Z.perSec * 0.5 * 1.2);
  });

  it('inside the zone', () => {
    for (const s of run('earth', 1, 3))
      expect(Math.hypot(s.x - 4, s.z + 2)).toBeLessThanOrEqual(TUNING.zones.radius);
  });

  it('fire embers rise; water and earth fall back; air swirls round', () => {
    for (const s of run('fire', 1, 2)) {
      expect(s.vy).toBeGreaterThan(0);
      expect(s.grav).toBeLessThan(0);
    }
    for (const el of ['water', 'earth'] as const)
      for (const s of run(el, 1, 2)) expect(s.grav).toBeGreaterThan(0);
    for (const s of run('air', 1, 2)) {
      // Tangential: the velocity is at right angles to the line from the centre.
      const dx = s.x - 4;
      const dz = s.z + 2;
      const dot = (dx * s.vx + dz * s.vz) / (Math.hypot(dx, dz) * Math.hypot(s.vx, s.vz) || 1);
      expect(Math.abs(dot)).toBeLessThan(1e-6);
    }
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

describe('zone animation (1g.1)', () => {
  const out = { scale: 0, spin: 0, shimmer: 0 };

  it('grows from 0.7 to full size over the fade-in, then stays', () => {
    expect(zoneAnim(0, 0, out).scale).toBeCloseTo(Z.scaleFrom, 9);
    expect(zoneAnim(Z.fadeInSec / 2, 0, out).scale).toBeCloseTo((Z.scaleFrom + 1) / 2, 9);
    expect(zoneAnim(Z.fadeInSec, 0, out).scale).toBeCloseTo(1, 9);
    expect(zoneAnim(3, 0, out).scale).toBeCloseTo(1, 9);
  });

  it('turns at 0.6 rad/s', () => {
    expect(zoneAnim(2, 0, out).spin).toBeCloseTo(2 * Z.spin, 9);
  });

  it('shimmers between 0.7 and 1', () => {
    for (let t = 0; t < 3; t += 0.01) {
      const s = zoneAnim(1, t, out).shimmer;
      expect(s).toBeGreaterThanOrEqual(1 - 2 * Z.shimmer - 1e-9);
      expect(s).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('writes into the object it is given (no allocation)', () => {
    expect(zoneAnim(1, 1, out)).toBe(out);
  });
});
