import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TUNING } from '@crossfire/shared/tuning';
import { AURA_BITS } from '@crossfire/shared/types';
import { BoltSprite } from '../../../client/src/render/effects';
import { emitBoltTrail } from '../../../client/src/render/boltTrails';
import { HealPluses, healSeen, inHealArea } from '../../../client/src/render/healPluses';
import { SpikeLines, spikeStation, spikeY } from '../../../client/src/render/spikeLine';
import type { Emitter } from '../../../client/src/render/zoneFx';
import { seededRng } from '../../../client/src/render/env';

const B = TUNING.client.bolts;
const H = TUNING.client.healPlus;
const S = TUNING.client.spikeLine;
const ELEMENTS = ['fire', 'earth', 'water', 'air'] as const;
const arrowSrc = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1));

function recorder(): Emitter & { shots: number } {
  return {
    shots: 0,
    emit() {
      this.shots++;
    },
  };
}

describe('stage V1a: bold basic bolts', () => {
  it('are about 1.45 times the old size, with a white core, an element glow and a wide halo', () => {
    const b = new BoltSprite(new THREE.Texture());
    for (const el of ELEMENTS) {
      b.setElement(el);
      const k = B[el];
      expect(b.bold).toBe(true);
      expect(b.parts.glow.scale.x).toBeCloseTo(k.size);
      expect(b.parts.glow.material.color.getHex()).toBe(k.color);
      expect(b.parts.core.scale.x).toBeCloseTo(k.size * B.coreScale);
      expect(b.parts.core.material.color.getHex()).toBe(0xffffff);
      expect(b.parts.halo.visible).toBe(true);
      expect(b.parts.halo.scale.x).toBeCloseTo(k.size * B.haloScale);
      expect(k.size).toBeGreaterThanOrEqual(0.75);
    }
  });

  it("only Quarry's (earth) carries a stone", () => {
    const b = new BoltSprite(new THREE.Texture());
    for (const el of ELEMENTS) {
      b.setElement(el);
      expect(b.stoneShown).toBe(el === 'earth');
    }
  });

  it('the halo pulses round its opacity and the stone tumbles', () => {
    const b = new BoltSprite(new THREE.Texture());
    b.setElement('earth');
    const seen: number[] = [];
    for (let i = 0; i < 30; i++) {
      b.animate(i / 60);
      seen.push(b.parts.halo.material.opacity);
    }
    expect(Math.max(...seen)).toBeLessThanOrEqual(B.haloOpacity + B.haloPulse + 1e-9);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(B.haloOpacity - B.haloPulse - 1e-9);
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(B.haloPulse);
  });

  it('a pooled sprite reused for any other shot keeps no halo, stone or bold flag', () => {
    const b = new BoltSprite(new THREE.Texture());
    const others = [
      () => b.setPlain('fire'),
      () => b.setGun(),
      () => b.setRocket(),
      () => b.setTurret(),
      () => b.setEnemy(),
      () => b.setArrow(arrowSrc),
    ];
    for (const other of others) {
      b.setElement('earth');
      other();
      expect(b.bold).toBe(false);
      expect(b.parts.halo.visible).toBe(false);
      expect(b.stoneShown).toBe(false);
    }
  });

  it("the citadel's Firebolt keeps the old size and colours", () => {
    const b = new BoltSprite(new THREE.Texture());
    b.setElement('fire');
    b.setPlain('fire');
    expect(b.parts.core.scale.x).toBeCloseTo(0.55);
    expect(b.parts.glow.scale.x).toBeCloseTo(0.9);
    expect(b.parts.core.material.color.getHex()).not.toBe(0xffffff);
  });

  it('the trail is emitted by time, scales with the tier and stops while paused', () => {
    const count = (scale: number, dt: number) => {
      const p = recorder();
      const rng = seededRng(3);
      for (let i = 0; i < 600; i++) emitBoltTrail(p, 'fire', 0, 0, i / 60, dt, scale, rng);
      return p.shots;
    };
    const high = count(1, 1 / 60);
    const perSec = B.trailGlowPerSec + B.trailPerSec;
    expect(high).toBeGreaterThan(perSec * 10 * 0.9);
    expect(high).toBeLessThan(perSec * 10 * 1.1);
    expect(count(0.25, 1 / 60)).toBeLessThan(high / 2);
    expect(count(1, 0)).toBe(0);
  });
});

describe('stage V1a: green heal pluses', () => {
  const was = { hp: 100, maxHp: 400, status: 'standing' };

  it('a heal is a rise in a standing hero with the same max health', () => {
    expect(healSeen(was, { ...was, hp: 100.4 })).toBe(true);
    expect(healSeen(was, was)).toBe(false);
    expect(healSeen(was, { ...was, hp: 90 })).toBe(false);
  });

  it('a revive and a level-up are not heals', () => {
    expect(healSeen({ ...was, hp: 0, status: 'downed' }, { ...was, hp: 200 })).toBe(false);
    expect(healSeen(was, { ...was, hp: 140, maxHp: 440 })).toBe(false);
    expect(healSeen(was, { ...was, hp: 140, status: 'downed' })).toBe(false);
  });

  it('counts inside Healing rain, Deluge or Wellspring, and nowhere else', () => {
    const hero = { x: 0, z: 0, auras: 0 };
    const near = { x: 1, z: 0 };
    const far = { x: 30, z: 0 };
    expect(inHealArea(hero, [], [])).toBe(false);
    expect(inHealArea(hero, [near], [])).toBe(true);
    expect(inHealArea(hero, [far], [])).toBe(false);
    expect(inHealArea(hero, [], [near])).toBe(true);
    expect(inHealArea(hero, [], [far])).toBe(false);
    expect(inHealArea({ ...hero, auras: AURA_BITS.wellspring }, [], [])).toBe(true);
    expect(inHealArea({ ...hero, auras: AURA_BITS.bulwark }, [], [])).toBe(false);
  });

  it('are the stronger green and larger, rise and go', () => {
    expect(H.color).toBe(0x4dff6e);
    expect(H.size).toBeGreaterThan(0.5);
    const p = new HealPluses(null);
    p.hero('a', 2, 3);
    const s = p.group.children.find((c) => c.visible) as THREE.Sprite;
    expect(s.scale.x).toBeCloseTo(H.size);
    expect(s.material.color.getHex()).toBe(H.color);
    const y = s.position.y;
    p.update(H.lifeSec / 2);
    expect(s.position.y).toBeGreaterThan(y);
    p.update(H.lifeSec);
    expect(p.showing()).toBe(0);
  });

  it('one hero gets at most one every gap; heroes are counted apart', () => {
    const p = new HealPluses(null);
    p.hero('a', 0, 0);
    p.hero('a', 0, 0);
    p.hero('b', 0, 0);
    expect(p.spawned).toBe(2);
    p.update(H.heroGapSec + 0.01);
    p.hero('a', 0, 0);
    expect(p.spawned).toBe(3);
  });

  it('Mending wave gives its burst at once, gap or not', () => {
    const p = new HealPluses(null);
    p.hero('a', 0, 0);
    p.burst(0, 0);
    expect(p.spawned).toBe(1 + H.burst);
  });

  it('two areas at once each get their own pluses', () => {
    const p = new HealPluses(null);
    const rng = seededRng(4);
    for (let i = 1; i <= 60; i++) {
      p.area(0, 0, 3, i / 60, 1 / 60, rng);
      p.area(40, 0, 3, i / 60, 1 / 60, rng);
    }
    const xs = p.group.children.filter((o) => o.visible).map((o) => o.position.x);
    expect(xs.filter((x) => x < 20).length).toBeGreaterThanOrEqual(4);
    expect(xs.filter((x) => x > 20).length).toBeGreaterThanOrEqual(4);
  });

  it('an area scatters inside its radius by time, not while paused, and the pool is capped', () => {
    const p = new HealPluses(null);
    const rng = seededRng(9);
    p.area(5, 5, 3, 1, 0, rng);
    expect(p.spawned).toBe(0);
    for (let i = 1; i <= 60; i++) p.area(5, 5, 3, i / 60, 1 / 60, rng);
    expect(p.spawned).toBeGreaterThanOrEqual(Math.floor(H.areaPerSec) - 1);
    expect(p.spawned).toBeLessThanOrEqual(Math.ceil(H.areaPerSec) + 1);
    for (const c of p.group.children.filter((o) => o.visible))
      expect(Math.hypot(c.position.x - 5, c.position.z - 5)).toBeLessThanOrEqual(3 + 1e-9);
    for (let i = 0; i < 500; i++) p.burst(0, 0);
    expect(p.group.children).toHaveLength(H.cap);
    expect(p.showing()).toBeLessThanOrEqual(H.cap);
    p.clear();
    expect(p.showing()).toBe(0);
  });
});

describe('stage V1a: Spike line', () => {
  const u = TUNING.heroes.quarry.utility;

  it('stations run out along the facing, inside the 9 m', () => {
    let last = 0;
    for (let i = 0; i < S.stations; i++) {
      // Facing +X.
      const p = spikeStation(2, 3, Math.PI / 2, i);
      expect(p.z).toBeCloseTo(3);
      expect(p.x - 2).toBeGreaterThan(last);
      expect(p.x - 2).toBeLessThan(u.length);
      last = p.x - 2;
    }
    expect(last).toBeGreaterThan(u.length * 0.9);
  });

  it('erupt one after another from the cast with no warning, stand, then sink', () => {
    expect(spikeY(0, 0)).toBeCloseTo(-S.depth);
    expect(spikeY(S.riseSec, 0)).toBeCloseTo(0);
    expect(spikeY(S.riseSec, S.stations - 1)).toBeCloseTo(-S.depth);
    const lastUp = (S.stations - 1) * S.stepSec + S.riseSec;
    expect(lastUp).toBeLessThan(0.6);
    for (let i = 0; i < S.stations; i++) expect(spikeY(S.sinkAt - 0.01, i)).toBeCloseTo(0);
    expect(spikeY(S.sinkAt + S.sinkSec, 0)).toBeLessThanOrEqual(-S.depth);
  });

  it('tells each station once, shows until it has sunk, and reuses its pool', () => {
    const erupted: number[] = [];
    const l = new SpikeLines((x) => erupted.push(x));
    l.fire(0, 0, Math.PI / 2);
    expect(l.live).toBe(1);
    for (let i = 0; i < 60; i++) l.update(1 / 60);
    expect(erupted).toHaveLength(S.stations);
    for (let i = 0; i < 90; i++) l.update(1 / 60);
    expect(l.live).toBe(0);
    expect(l.mesh.visible).toBe(false);
    for (let i = 0; i < S.pool + 3; i++) l.fire(0, 0, 0);
    expect(l.live).toBe(S.pool);
    expect(l.fired).toBe(S.pool + 4);
    expect(l.mesh.count).toBe(S.pool * S.stations * S.cones.length);
    l.clear();
    expect(l.live).toBe(0);
  });
});
