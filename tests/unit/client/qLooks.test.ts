import { ZONE_IDS } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LookLights } from '../../../client/src/render/qLooks/lights';
import { Marks } from '../../../client/src/render/qLooks/marks';
import {
  crackSpread,
  isFreshCast,
  lookOpacity,
  particleCount,
  rockHeight,
  rockLandsAt,
  telegraphRadius,
} from '../../../client/src/render/qLooks/timeline';
import { castBeat, ZoneLook } from '../../../client/src/render/qLooks/zoneLook';

const L = TUNING.client.qLooks;
const D = TUNING.zones.durationSec;
const R = TUNING.zones.radius;

describe('Q look timeline', () => {
  it('the telegraph ring shrinks to the real radius, then is gone', () => {
    expect(telegraphRadius(0)).toBeCloseTo(R * L.telegraphFrom, 9);
    expect(telegraphRadius(L.telegraphSec / 2)).toBeLessThan(R * L.telegraphFrom);
    expect(telegraphRadius(L.telegraphSec * 0.999)).toBeCloseTo(R, 1);
    expect(telegraphRadius(L.telegraphSec)).toBe(0);
  });
  it('full from the cast on, fading over the last 0.7 s, gone at the end', () => {
    expect(lookOpacity(D, false)).toBe(1);
    expect(lookOpacity(L.fadeOutSec, false)).toBeCloseTo(1, 9);
    expect(lookOpacity(L.fadeOutSec / 2, false)).toBeCloseTo(0.5, 9);
    expect(lookOpacity(0, false)).toBe(0);
    expect(lookOpacity(Number.NaN, false)).toBe(0);
  });
  it('a fused zone fades within the combo fade', () => {
    expect(lookOpacity(TUNING.combos.fusedFadeSec, true)).toBeCloseTo(1, 9);
    expect(lookOpacity(TUNING.combos.fusedFadeSec / 2, true)).toBeCloseTo(0.5, 9);
  });
  it('the cast beat plays only for a zone just cast, not one met halfway (a reconnect)', () => {
    expect(isFreshCast(D)).toBe(true);
    expect(isFreshCast(D - 0.2)).toBe(true);
    expect(isFreshCast(D - 1)).toBe(false);
  });
  it('Quake cracks reach the edge in 0.25 s', () => {
    expect(crackSpread(0)).toBeGreaterThan(0);
    expect(crackSpread(0)).toBeLessThan(0.5);
    expect(crackSpread(L.crackSec)).toBe(1);
  });
  it('eight rocks land one after another within about 0.9 s and stay down', () => {
    for (let i = 1; i < L.rocks; i++) expect(rockLandsAt(i)).toBeGreaterThan(rockLandsAt(i - 1));
    expect(L.rocks).toBe(8);
    expect(rockLandsAt(7)).toBeLessThanOrEqual(1);
    expect(rockHeight(7, 0)).toBeNull();
    expect(rockHeight(0, rockLandsAt(0) - 0.01)).toBeGreaterThan(0.3);
    expect(rockHeight(0, rockLandsAt(0) + 1)).toBeCloseTo(L.rockRestY, 9);
  });
  it('particle counts follow the tier, never under 1', () => {
    expect(particleCount(40, L.particles.high)).toBe(40);
    expect(particleCount(40, L.particles.medium)).toBe(24);
    expect(particleCount(40, L.particles.low)).toBe(10);
    expect(particleCount(1, L.particles.low)).toBe(1);
  });
});

describe('zone looks', () => {
  const look = () => new ZoneLook(null);

  it('the edge ring sits on the real radius, for all eight', () => {
    for (const id of ZONE_IDS) {
      const l = look();
      l.show(id);
      l.update(1, 2, 1, D - 1, false, 1 / 60, 1);
      expect(l.edgeRadius, id).toBeCloseTo(R, 9);
      expect(l.group.visible).toBe(true);
      expect([l.group.position.x, l.group.position.z]).toEqual([1, 2]);
    }
  });
  it('each of the eight shows its own set of parts', () => {
    const l = look();
    const sets = ZONE_IDS.map((id) => {
      l.show(id);
      l.update(0, 0, 1, D - 1, false, 1 / 60, 1);
      return l.parts().join();
    });
    expect(new Set(sets).size).toBe(8);
  });
  it('showing and updating never adds objects (pooled)', () => {
    const l = look();
    const count = () => {
      let n = 0;
      l.group.traverse(() => n++);
      return n;
    };
    const before = count();
    for (const id of ZONE_IDS) {
      l.show(id);
      for (let a = 0; a < D; a += 0.1) l.update(0, 0, a, D - a, false, 0.1, a);
      l.hide();
    }
    expect(count()).toBe(before);
    expect(l.group.visible).toBe(false);
  });
  it('a cast beat bursts, flashes a light, and Quake shakes', () => {
    for (const id of ZONE_IDS) {
      let shots = 0;
      let flashes = 0;
      const shake = castBeat(id, { emit: () => void shots++ }, { flash: () => void flashes++ }, 0, 0, 1);
      expect(flashes, id).toBeLessThanOrEqual(1);
      if (id === 'earth') expect(shake).toBe(L.quakeShake);
      else expect(shake, id).toBe(0);
      if (id === 'fire' || id === 'earth') expect(shots).toBeGreaterThan(10);
    }
  });
});

describe('effect lights', () => {
  const lights = (l: LookLights) => l.group.children as THREE.PointLight[];

  it('always four, whatever is asked of them', () => {
    const l = new LookLights();
    for (let f = 0; f < 3; f++) {
      l.begin();
      for (let i = 0; i < 8; i++) l.long(i, 1, 0, 0xff0000, 10, i);
      l.flash(0, 1, 0, 0xffffff, 50, 0.3);
      l.end(1 / 60);
    }
    expect(lights(l)).toHaveLength(4);
  });
  it('the two held lights go to the two youngest zones', () => {
    const l = new LookLights();
    l.begin();
    l.long(1, 1, 0, 0xff0000, 10, 3);
    l.long(2, 1, 0, 0xff0000, 10, 1);
    l.long(3, 1, 0, 0xff0000, 10, 2);
    l.end(1 / 60);
    expect(
      lights(l)
        .slice(0, 2)
        .map((p) => p.position.x)
        .sort(),
    ).toEqual([2, 3]);
  });
  it('a flash fades out, and unused lights are dark', () => {
    const l = new LookLights();
    l.flash(0, 1, 0, 0xffffff, 50, 0.2);
    l.begin();
    l.end(0.1);
    expect(lights(l)[2]!.intensity).toBeCloseTo(25, 6);
    l.begin();
    l.end(0.2);
    expect(lights(l).every((p) => p.intensity === 0)).toBe(true);
  });
  it('off on Low', () => {
    const l = new LookLights();
    l.setEnabled(false);
    expect(l.group.visible).toBe(false);
    l.setEnabled(true);
    expect(l.group.visible).toBe(true);
  });
});

describe('enemy marks', () => {
  it('three stars on a stunned head, one chevron, one glow; hidden again next frame', () => {
    const m = new Marks(null);
    m.begin();
    m.stars(0, 0, 1);
    m.chevron(1, 0);
    m.glow(2, 0, 0xff0000);
    m.end();
    expect(m.counts()).toEqual({ stars: 3, chevrons: 1, glows: 1 });
    m.begin();
    m.end();
    expect(m.counts()).toEqual({ stars: 0, chevrons: 0, glows: 0 });
  });
  it('capped: no new sprites however many enemies', () => {
    const m = new Marks(null);
    const n = m.group.children.length;
    m.begin();
    for (let i = 0; i < 500; i++) {
      m.stars(i, 0, 0);
      m.chevron(i, 0);
      m.glow(i, 0, 1);
    }
    m.end();
    expect(m.group.children.length).toBe(n);
  });
});
