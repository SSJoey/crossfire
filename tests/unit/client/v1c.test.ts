import { COMBOS, COMBO_IDS, type ComboId } from '@crossfire/shared/heroes';
import { burstRadius } from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_FX } from '@crossfire/shared/types';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ComboLook } from '../../../client/src/render/comboLooks/comboLook';
import { emitComboLook } from '../../../client/src/render/comboLooks/emit';
import { comboMark, hurricaneThrew, isSignature, MARK } from '../../../client/src/render/comboLooks/rules';
import { seededRng } from '../../../client/src/render/env';
import { Marks } from '../../../client/src/render/qLooks/marks';
import type { Emitter } from '../../../client/src/render/zoneFx';

const C = TUNING.combos;
const K = TUNING.client.comboLooks;
const DT = 1 / 60;
const SIGNATURES: ComboId[] = ['conflagration', 'landslide', 'deluge', 'hurricaneCombo'];
const ZONES = COMBO_IDS.filter((id) => COMBOS[id].shape === 'zone');

const life = (id: ComboId): number => {
  const s = COMBOS[id].shape;
  return s === 'line' ? C.line.lifeSec : s === 'burst' ? C.burst.lifeSec : C.zone.lifeSec;
};

function shown(id: ComboId, age = 0.6, dirX = 0, dirZ = 1): ComboLook {
  const l = new ComboLook(null);
  l.show(id);
  l.update(3, -2, dirX, dirZ, life(id) - age, DT, age);
  return l;
}

const PARTS: Record<ComboId, string> = {
  steam: 'band+cloud',
  magma: 'scorch+pool+cracks+bubbles',
  firestorm: 'pool+spiral+funnel',
  mud: 'mud+bubbles',
  squall: 'lane+chevrons',
  dustDevil: 'spiral+funnel',
  conflagration: 'scorch+pool+cracks+column',
  landslide: 'cracks+pulse+rocks',
  deluge: 'pool+ripple',
  hurricaneCombo: 'spiral+funnel+tower',
};

describe('combo looks', () => {
  it('each of the ten shows its own set of parts, and only those', () => {
    const l = new ComboLook(null);
    for (const id of COMBO_IDS) {
      l.show(id);
      expect(l.parts().join('+'), id).toBe(PARTS[id]);
      expect(l.group.visible).toBe(true);
    }
    l.hide();
    expect(l.group.visible).toBe(false);
  });

  it('the eight zones’ edge sits on the real 5.2 m', () => {
    for (const id of ZONES) {
      const l = shown(id);
      expect(l.edgeRadius, id).toBeCloseTo(C.zone.radius, 6);
      expect([l.group.position.x, l.group.position.z]).toEqual([3, -2]);
    }
  });

  it('Steam burst’s edge grows with the real ring', () => {
    for (const age of [0.1, 0.3, C.burst.growSec, 0.8])
      expect(shown('steam', age).edgeRadius, String(age)).toBeCloseTo(burstRadius(age), 6);
  });

  it('Squall’s edge covers the real lane, turned to its direction', () => {
    const l = shown('squall', 1, 1, 0);
    l.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(l.group.getObjectByName('edge')!);
    // From `backOffset` behind the centre to the line's length ahead, along +x here.
    expect(box.min.x).toBeCloseTo(3 - C.line.backOffset, 1);
    expect(box.max.x).toBeCloseTo(3 - C.line.backOffset + C.line.length, 1);
    expect(box.max.z - box.min.z).toBeCloseTo(C.line.width, 1);
  });

  it('only the four signatures carry the outer halo', () => {
    for (const id of COMBO_IDS) {
      expect(isSignature(id), id).toBe(SIGNATURES.includes(id));
      expect(shown(id).group.getObjectByName('halo')!.visible, id).toBe(SIGNATURES.includes(id));
    }
  });

  it('Conflagration’s column and Hurricane’s tower stand taller than the cross funnels', () => {
    const top = (id: ComboId, name: string) => {
      const l = shown(id);
      l.group.updateMatrixWorld(true);
      return new THREE.Box3().setFromObject(l.group.getObjectByName(name)!).max.y;
    };
    const cross = Math.max(top('firestorm', 'funnel'), top('dustDevil', 'funnel'));
    expect(top('conflagration', 'column')).toBeGreaterThan(cross * 1.5);
    expect(top('hurricaneCombo', 'tower')).toBeGreaterThan(cross * 1.5);
  });

  it('the edge fades out over the last moments and is gone at the end', () => {
    const l = new ComboLook(null);
    l.show('magma');
    const op = (left: number) => {
      l.update(0, 0, 0, 1, left, DT, 1);
      return l.edgeOpacity;
    };
    expect(op(2)).toBeGreaterThan(0.8);
    expect(op(TUNING.client.combo.meshFadeOut / 2)).toBeLessThan(op(2));
    expect(op(0)).toBe(0);
  });

  it('a look reused for another combo starts clean', () => {
    const l = shown('squall', 1, 1, 0);
    l.show('mud');
    l.update(0, 0, 1, 0, 4, DT, 1);
    expect(l.edgeRadius).toBeCloseTo(C.zone.radius, 6);
    expect(l.parts().join('+')).toBe(PARTS.mud);
  });
});

function recorder(): Emitter & { n: number; at: { x: number; y: number; z: number }[] } {
  const r = {
    n: 0,
    at: [] as { x: number; y: number; z: number }[],
    emit(x: number, y: number, z: number) {
      r.n++;
      r.at.push({ x, y, z });
    },
  };
  return r;
}

function emitted(id: ComboId, scale: number, secs: number): ReturnType<typeof recorder> {
  const p = recorder();
  const rng = seededRng(7);
  const total = life(id);
  const end = Math.min(secs, total);
  for (let age = 0; age < end; age += DT) emitComboLook(p, id, 0, 0, 0, 1, total - age, DT, scale, rng);
  return p;
}

describe('combo particles', () => {
  it('every combo gives some off; Low gives far fewer than High, Medium between', () => {
    expect(K.perSec).toBeDefined();
    for (const id of COMBO_IDS) {
      const [hi, mid, lo] = [1, 0.6, 0.25].map((s) => emitted(id, s, 3).n);
      expect(lo, id).toBeGreaterThan(0);
      expect(mid!, id).toBeLessThan(hi!);
      expect(lo!, id).toBeLessThan(mid!);
      expect(lo! / hi!, id).toBeLessThan(0.4);
    }
  });

  it('a paused frame or a finished combo emits nothing', () => {
    const p = recorder();
    for (const id of COMBO_IDS) {
      expect(emitComboLook(p, id, 0, 0, 0, 1, 2, 0, 1, Math.random)).toBe(0);
      expect(emitComboLook(p, id, 0, 0, 0, 1, 0, DT, 1, Math.random)).toBe(0);
    }
    expect(p.n).toBe(0);
  });

  it('a zone’s particles stay on its ground, a line’s in its lane', () => {
    for (const id of ZONES)
      for (const at of emitted(id, 1, 2).at)
        expect(Math.hypot(at.x, at.z), id).toBeLessThanOrEqual(C.zone.radius + 1e-6);
    for (const at of emitted('squall', 1, 2).at) {
      expect(Math.abs(at.x)).toBeLessThanOrEqual(C.line.width / 2 + 1e-6);
      expect(at.z).toBeGreaterThanOrEqual(-C.line.backOffset - 1e-6);
      expect(at.z).toBeLessThanOrEqual(C.line.length - C.line.backOffset + 1e-6);
    }
  });
});

describe('marks on units inside a combo', () => {
  const at = (kind: ComboId, x = 0, z = 0) => [{ kind, x, z }];
  const mark = (fx: number, spots: { kind: ComboId; x: number; z: number }[], x = 1) =>
    comboMark(fx, x, 0, spots, spots.length, false);

  it('blind glows white and root rings brown, from the server’s bits', () => {
    expect(mark(ENEMY_FX.blinded, [])).toBe(MARK.white);
    expect(mark(ENEMY_FX.rooted, [])).toBe(MARK.mud);
    expect(mark(0, at('mud'))).toBe(0);
  });

  it('the amber weak point needs the vulnerable bit and a Landslide underfoot', () => {
    expect(mark(ENEMY_FX.vulnerable, at('landslide'))).toBe(MARK.weak);
    expect(mark(0, at('landslide'))).toBe(0);
    expect(mark(ENEMY_FX.vulnerable, [])).toBe(0);
    expect(mark(ENEMY_FX.vulnerable, at('landslide'), C.zone.radius + 0.1)).toBe(0);
  });

  it('Deluge drags what it slows; the fires tint; Hurricane turns all but the boss', () => {
    expect(mark(ENEMY_FX.slowed, at('deluge'))).toBe(MARK.drag);
    expect(mark(0, at('deluge'))).toBe(0);
    expect(mark(0, at('magma'))).toBe(MARK.orange);
    expect(mark(0, at('firestorm'))).toBe(MARK.orange);
    expect(mark(0, at('conflagration'))).toBe(MARK.red);
    expect(mark(0, at('hurricaneCombo'))).toBe(MARK.turn);
    expect(comboMark(0, 1, 0, at('hurricaneCombo'), 1, true)).toBe(0);
  });

  it('only the first `n` spots count (a reused pool)', () => {
    expect(comboMark(0, 1, 0, at('magma'), 0, false)).toBe(0);
  });

  it('the pools draw what was set this frame and nothing more', () => {
    const m = new Marks(null);
    m.begin();
    m.glow(0, 0, 0xffffff);
    m.mud(1, 1);
    m.mud(2, 2);
    m.weak(0, 0, 1);
    m.drag(0, 0);
    m.healRing(0, 0);
    m.end();
    expect(m.comboCounts()).toEqual({ white: 1, mud: 2, weak: 1, drag: 1, heal: 1 });
    m.begin();
    m.end();
    expect(m.comboCounts()).toEqual({ white: 0, mud: 0, weak: 0, drag: 0, heal: 0 });
  });
});

describe('Hurricane’s throw', () => {
  it('plays as it ends in a running game, never when it is cleared early', () => {
    expect(hurricaneThrew('hurricaneCombo', 0.05, 'running')).toBe(true);
    expect(hurricaneThrew('hurricaneCombo', 2, 'running')).toBe(false);
    expect(hurricaneThrew('hurricaneCombo', 0.05, 'ended')).toBe(false);
    expect(hurricaneThrew('hurricaneCombo', 0.05, 'lobby')).toBe(false);
    expect(hurricaneThrew('dustDevil', 0.05, 'running')).toBe(false);
  });
});
