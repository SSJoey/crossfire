/** Stage 6a on the client: the map's name, prediction over a drop, and the flat placeholder look. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { isUp } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';
import { lobbyMapLine, mapName } from '../../../client/src/hud/mode';
import { minimapExtent } from '../../../client/src/hud/minimap';
import { Predictor } from '../../../client/src/net/prediction';
import { setGroundMap } from '../../../client/src/render/ground';
import { PlateauView } from '../../../client/src/render/plateau';

const m = mapLayout('plateau');

describe('Plateau on the client', () => {
  it('is named', () => {
    expect(mapName('plateau')).toBe('Plateau');
    expect(lobbyMapLine('plateau')).toBe('Map: Plateau');
  });

  it('predicts a walk off the edge, and no way back up', () => {
    const p = new Predictor();
    p.setHero('ember');
    p.setLayout(m.ring, obstaclesFor(true, TUNING, m));
    p.reset(0, 15.5);
    let seq = 0;
    for (let i = 0; i < 20; i++) p.applyInput(++seq, 0, 1);
    const out = { x: 0, z: 0 };
    p.renderPos(out, 0, 0, 0);
    expect(isUp(out.x, out.z)).toBe(false);
    for (let i = 0; i < 60; i++) p.applyInput(++seq, 0, -1);
    p.renderPos(out, 0.05, 0, -1);
    expect(isUp(out.x, out.z)).toBe(false);
  });

  it('draws the raised ground on its own map only', () => {
    const v = new PlateauView();
    v.setLayout(mapLayout('field'));
    expect(v.group.children).toHaveLength(0);
    v.setLayout(m);
    expect(v.group.children.length).toBeGreaterThan(0);
    v.setLayout(mapLayout('gates'));
    expect(v.group.children).toHaveLength(0);
  });

  it('draws the raised terrain: a top and a face of the drawn height, a lip, the ramps and their posts', () => {
    setGroundMap(m);
    const v = new PlateauView();
    v.setLayout(m);
    const H = TUNING.client.plateau.height;
    const get = (name: string) => v.group.getObjectByName(name) as THREE.Mesh;
    const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
    const top = box(get('plateau-top'));
    expect(top.min.y).toBeCloseTo(H, 3);
    expect(top.max.y).toBeCloseTo(H, 3);
    const face = box(get('plateau-face'));
    expect(face.min.y).toBeCloseTo(0, 3);
    expect(face.max.y).toBeCloseTo(H, 3);
    expect(box(get('plateau-lip')).min.y).toBeGreaterThan(H);
    const ramps = v.group.getObjectByName('plateau-ramps')!;
    expect(ramps.children).toHaveLength(3);
    for (const r of ramps.children) {
      const b = box(r.getObjectByName('ramp-surface')!);
      expect(b.min.y).toBeCloseTo(0, 1);
      expect(b.max.y).toBeCloseTo(H, 1);
      expect(r.getObjectByName('ramp-posts')!.children).toHaveLength(2);
      expect(r.getObjectByName('ramp-walls')).toBeTruthy();
    }
    setGroundMap(mapLayout('field'));
  });

  it('leaves the cliff face open where each ramp climbs in', () => {
    const v = new PlateauView();
    v.setLayout(m);
    const pos = (v.group.getObjectByName('plateau-face') as THREE.Mesh).geometry.getAttribute('position');
    for (const deg of TUNING.maps.plateau.rampAnglesDeg) {
      for (let i = 0; i < pos.count; i++) {
        const a = (Math.atan2(pos.getZ(i), pos.getX(i)) * 180) / Math.PI;
        const d = Math.abs(((((a - deg) % 360) + 540) % 360) - 180);
        expect(d).toBeGreaterThan(5);
      }
    }
  });

  it('lists its solids for the shadows, and frees everything on another map', () => {
    const v = new PlateauView();
    v.setLayout(m);
    expect(v.shadowCasters().length).toBeGreaterThan(0);
    v.setLayout(mapLayout('coil'));
    expect(v.group.children).toHaveLength(0);
    expect(v.shadowCasters()).toHaveLength(0);
  });

  it('the minimap covers the whole ring', () => {
    expect(minimapExtent(m)).toBeGreaterThan(TUNING.maps.plateau.ringRadius);
  });
});
