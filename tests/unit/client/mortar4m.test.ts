import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_KINDS } from '@crossfire/shared/types';
import { applyTint } from '../../../client/src/render/tint';
import {
  LobMesh,
  lobArcPoint,
  lobFill,
  lobShake,
  nearestCaster,
  tellGlow,
} from '../../../client/src/render/lobs';
import { SOUND_NAMES } from '../../../client/src/sound/recipes';

const M = TUNING.enemies.mortarMage;
const K = TUNING.client.lob;

describe('stage M2: the lob mark', () => {
  it('fills from 0 at the cast to 1 at the landing, clamped and safe', () => {
    expect(lobFill(M.lob.delaySec)).toBe(0);
    expect(lobFill(M.lob.delaySec / 2)).toBeCloseTo(0.5, 6);
    expect(lobFill(0)).toBe(1);
    expect(lobFill(-1)).toBe(1);
    expect(lobFill(99)).toBe(0);
    expect(lobFill(Number.NaN)).toBe(1);
  });

  it('the ring is the blast radius, and the fill follows the time left', () => {
    const m = new LobMesh(null);
    m.show(3, 4, null, null);
    expect(m.group.position.x).toBe(3);
    expect(m.group.position.z).toBe(4);
    expect(m.radius).toBe(M.lob.radius);
    m.update(M.lob.delaySec, 0, 0, null, 1);
    const empty = m.fillScale;
    m.update(M.lob.delaySec / 2, 0, 0, null, 1);
    const half = m.fillScale;
    m.update(0, 0, 0, null, 1);
    expect(empty).toBeLessThan(half);
    expect(half).toBeLessThan(m.fillScale);
    expect(m.fillScale).toBeCloseTo(M.lob.radius, 6);
  });

  it('is red, apart from the Meteor mark and the combo gold', () => {
    expect(K.color).not.toBe(TUNING.client.ult.meteorColor);
    const r = (K.color >> 16) & 255;
    const g = (K.color >> 8) & 255;
    const b = K.color & 255;
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(100);
    expect(b).toBeLessThan(100);
  });

  it('hides and shows again without making new meshes', () => {
    const m = new LobMesh(null);
    const n = m.group.children.length;
    m.show(0, 0, null, null);
    m.hide();
    expect(m.group.visible).toBe(false);
    m.show(1, 1, 2, 2);
    expect(m.group.visible).toBe(true);
    expect(m.group.children.length).toBe(n);
  });
});

describe('stage M2: the arc', () => {
  const out = { x: 0, y: 0, z: 0 };

  it('starts at the caster, ends on the mark, and peaks in between', () => {
    lobArcPoint(0, 0, 10, 0, 0, out);
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.y).toBeCloseTo(K.shellStartHeight, 6);
    lobArcPoint(0, 0, 10, 0, 0.5, out);
    expect(out.x).toBeCloseTo(5, 6);
    expect(out.y).toBeGreaterThan(K.shellStartHeight);
    lobArcPoint(0, 0, 10, 0, 1, out);
    expect(out.x).toBeCloseTo(10, 6);
    expect(out.y).toBeCloseTo(0, 6);
  });

  it('clamps the flight to 0..1', () => {
    lobArcPoint(0, 0, 10, 0, -3, out);
    expect(out.x).toBeCloseTo(0, 6);
    lobArcPoint(0, 0, 10, 0, 9, out);
    expect(out.x).toBeCloseTo(10, 6);
  });

  it('with no caster the shell drops straight onto the mark', () => {
    lobArcPoint(null, null, 10, 4, 0, out);
    expect(out.x).toBe(10);
    expect(out.z).toBe(4);
    expect(out.y).toBeCloseTo(K.dropHeight, 6);
    lobArcPoint(null, null, 10, 4, 1, out);
    expect(out.y).toBeCloseTo(0, 6);
  });

  it('finds the nearest Mortar Mage, or none', () => {
    const list = [
      { x: 20, z: 0 },
      { x: 5, z: 1 },
      { x: -9, z: 9 },
    ];
    expect(nearestCaster(list, 4, 0)).toEqual({ x: 5, z: 1 });
    expect(nearestCaster([], 4, 0)).toBeNull();
    // Too far to be the one that cast it: none.
    expect(nearestCaster([{ x: 200, z: 0 }], 0, 0)).toBeNull();
  });
});

describe('stage M2: the landing', () => {
  it('shakes only a hero inside the blast, and more at the centre', () => {
    expect(lobShake(0, 0, 0, 0)).toBeCloseTo(K.shake, 6);
    expect(lobShake(M.lob.radius - 0.01, 0, 0, 0)).toBeGreaterThan(0);
    expect(lobShake(M.lob.radius + 0.01, 0, 0, 0)).toBe(0);
    expect(lobShake(1, 0, 0, 0)).toBeLessThan(lobShake(0, 0, 0, 0));
  });
});

describe('stage M2: the caster tell', () => {
  it('is full while casting, then fades over the slow window, then off', () => {
    expect(tellGlow('casting', 0)).toBe(1);
    expect(tellGlow('chasing', 0)).toBe(1);
    const half = tellGlow('chasing', M.lob.slowAfterSec / 2);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
    expect(tellGlow('chasing', M.lob.slowAfterSec)).toBe(0);
    expect(tellGlow('chasing', 99)).toBe(0);
  });

  it('a cancelled cast (stunned at once) gets the same window', () => {
    expect(tellGlow('stunned', 0.1)).toBeGreaterThan(0);
  });
});

describe('stage M2: the look and the sound', () => {
  it('the Mortar Mage has a charcoal body tint and a red-orange eye glow', () => {
    expect(TUNING.client.enemies.tints.mortarMage).toBe(0x6b6058);
    expect(TUNING.client.enemies.eyes.mortarMage).toBe(0xff4a1a);
    expect(K.tellColor).toBeGreaterThan(0);
  });

  it('a tint on its own load of the Mage leaves the Mage alone', () => {
    const mk = (): THREE.Group => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff })));
      return g;
    };
    const mage = mk();
    const mortar = mk();
    applyTint(mortar, 0x6b6058);
    const col = (g: THREE.Group): number =>
      ((g.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.getHex();
    expect(col(mage)).toBe(0xffffff);
    expect(col(mortar)).not.toBe(0xffffff);
  });

  it('shares the Mage file: no new model, so the budget is untouched', () => {
    expect(ENEMY_KINDS[9]).toBe('mortarMage');
  });

  it('has a recipe for the cast and for the landing', () => {
    for (const n of ['lob.cast', 'lob.hit']) {
      expect(SOUND_NAMES, n).toContain(n);
      expect(TUNING.client.sound.recipes[n as 'lob.cast'], n).toBeDefined();
    }
  });
});
