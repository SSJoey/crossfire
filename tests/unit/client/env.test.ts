import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import {
  brazierLight,
  buildEnvironment,
  edgeGlow,
  envLayout,
  flagWave,
  seededRng,
  torchFlicker,
} from '../../../client/src/render/env';

const E = TUNING.client.env;
const r = (p: { x: number; z: number }) => Math.hypot(p.x, p.z);

describe('the arena layout (1g.1)', () => {
  it('is the same for the same seed, and differs for another', () => {
    expect(envLayout(7)).toEqual(envLayout(7));
    expect(envLayout()).toEqual(envLayout(E.seed));
    expect(envLayout(8).rocks[0]).not.toEqual(envLayout(7).rocks[0]);
  });

  it('the seeded generator gives numbers in [0, 1)', () => {
    const g = seededRng(1);
    for (let i = 0; i < 1000; i++) {
      const v = g();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('12 torches just outside the ring edge, evenly spaced', () => {
    const l = envLayout();
    expect(l.torches).toHaveLength(E.torches.count);
    for (const t of l.torches) expect(r(t)).toBeCloseTo(TUNING.ring.radius + E.torches.offset, 6);
  });

  it('7 columns at 9–11.5 m within their height range, a fallen drum by every third', () => {
    const l = envLayout();
    expect(l.columns).toHaveLength(E.columns.count);
    for (const c of l.columns) {
      expect(r(c)).toBeGreaterThanOrEqual(E.columns.rMin);
      expect(r(c)).toBeLessThanOrEqual(E.columns.rMax);
      expect(c.h).toBeGreaterThanOrEqual(E.columns.hMin);
      expect(c.h).toBeLessThanOrEqual(E.columns.hMax);
    }
    expect(l.fallen).toHaveLength(Math.ceil(E.columns.count / E.columns.fallenEvery));
  });

  it('nothing on the hold platform; rocks inside the ring are small', () => {
    const l = envLayout();
    const clear = TUNING.ring.holdRadius + 0.5;
    for (const p of [...l.torches, ...l.columns, ...l.fallen, ...l.rocks, ...l.trees])
      expect(r(p)).toBeGreaterThan(clear);
    const inner = l.rocks.filter((k) => r(k) < TUNING.ring.radius);
    expect(inner.length).toBeGreaterThan(0);
    for (const k of inner) expect(k.s).toBeLessThanOrEqual(E.rocks.inner.sMax);
    expect(l.rocks).toHaveLength(E.rocks.inner.count + E.rocks.outer.count);
  });

  it('trees stand in the far ring, 34–66 m out', () => {
    const l = envLayout();
    expect(l.trees).toHaveLength(E.trees.count);
    for (const t of l.trees) {
      expect(r(t)).toBeGreaterThanOrEqual(E.trees.rMin);
      expect(r(t)).toBeLessThanOrEqual(E.trees.rMax);
    }
  });
});

describe('building the arena (1g.1)', () => {
  it('stays within the draw-call budget: at most 8 meshes and 1 Points for every prop', () => {
    const env = buildEnvironment(envLayout(), null);
    let meshes = 0;
    let points = 0;
    env.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
      if ((o as THREE.Points).isPoints) points++;
    });
    expect(meshes).toBeLessThanOrEqual(8);
    expect(points).toBe(1);
    expect(env.propCount).toBeGreaterThan(100);
    // 12 torch flames and the brazier.
    expect(env.flameCount).toBe(E.torches.count + 1);
    env.dispose();
  });

  it('the trees cast no shadow; columns and rocks do', () => {
    const env = buildEnvironment(envLayout(), null);
    const byName = new Map<string, THREE.Mesh>();
    env.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) byName.set(o.name, o as THREE.Mesh);
    });
    expect(byName.get('env-pine-a')!.castShadow).toBe(false);
    expect(byName.get('env-stone')!.castShadow).toBe(true);
    for (const m of env.shadowCasters) expect(m.name).not.toMatch(/pine|trunk/);
    env.dispose();
  });
});

describe('arena animation (1g.1, look test)', () => {
  it('torch flames flicker within bounds', () => {
    for (let t = 0; t < 10; t += 0.013) {
      const f = torchFlicker(t, 1.7);
      expect(f).toBeGreaterThanOrEqual(0.64 - 1e-9);
      expect(f).toBeLessThanOrEqual(1.06 + 1e-9);
    }
  });

  it('the ring-edge glow breathes between 0.28 and 0.38', () => {
    let lo = 1;
    let hi = 0;
    for (let t = 0; t < 5; t += 0.01) {
      lo = Math.min(lo, edgeGlow(t));
      hi = Math.max(hi, edgeGlow(t));
    }
    expect(lo).toBeCloseTo(0.28, 2);
    expect(hi).toBeCloseTo(0.38, 2);
  });

  it('the brazier light flickers at 20 ± 7', () => {
    for (let t = 0; t < 10; t += 0.011) {
      expect(brazierLight(t)).toBeGreaterThanOrEqual(13 - 1e-9);
      expect(brazierLight(t)).toBeLessThanOrEqual(27 + 1e-9);
    }
  });

  it('the flag is still at the pole and waves most at the free edge', () => {
    let edge = 0;
    for (let t = 0; t < 3; t += 0.01) {
      expect(flagWave(0, t)).toBeCloseTo(0, 12);
      expect(Math.abs(flagWave(0.5, t))).toBeLessThanOrEqual(E.flag.amp * 0.5 + 1e-9);
      edge = Math.max(edge, Math.abs(flagWave(1, t)));
    }
    expect(edge).toBeCloseTo(E.flag.amp, 2);
  });
});
