/** Stage 6b1 (NOTES.md "Stage 6b planning"): the Plateau's drawn height and the mouse ray meeting it. */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { isUp, plateauRamps } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';
import { groundY, setGroundMap } from '../../../client/src/render/ground';
import { rayToGround, rayToHeight } from '../../../client/src/input/aim';
import { CameraRig } from '../../../client/src/render/camera';
import { BoltSprite, Pulses, ZonePreview } from '../../../client/src/render/effects';
import { Flares } from '../../../client/src/render/flares';
import { EnemyDots } from '../../../client/src/render/overview';
import { Particles } from '../../../client/src/render/particles';

const P = TUNING.maps.plateau;
const H = TUNING.client.plateau.height;

afterEach(() => setGroundMap(mapLayout('field')));

describe('groundY', () => {
  it('is 0 everywhere until the Plateau is the map, and on the other maps', () => {
    setGroundMap(mapLayout('field'));
    expect(groundY(0, 0)).toBe(0);
    expect(groundY(5, 5)).toBe(0);
    setGroundMap(mapLayout('gates'));
    expect(groundY(0, 0)).toBe(0);
    setGroundMap(mapLayout('coil'));
    expect(groundY(3, -2)).toBe(0);
  });

  it('is the full height on the disc and 0 well below it', () => {
    setGroundMap(mapLayout('plateau'));
    expect(groundY(0, 0)).toBe(H);
    expect(groundY(P.radius - 0.1, 0)).toBe(H);
    expect(groundY(0, P.radius + 3)).toBe(0);
    expect(groundY(40, 40)).toBe(0);
  });

  it('agrees with isUp: raised exactly where a body is up, and 0 elsewhere', () => {
    setGroundMap(mapLayout('plateau'));
    for (let x = -30; x <= 30; x += 0.7) {
      for (let z = -30; z <= 30; z += 0.7) {
        const y = groundY(x, z);
        if (!isUp(x, z)) expect(y).toBe(0);
        else expect(y).toBeGreaterThanOrEqual(0);
        if (y > 0) expect(isUp(x, z)).toBe(true);
      }
    }
  });

  it('climbs each ramp evenly: 0 at the foot, a flat landing at the turn, the full height at the disc', () => {
    setGroundMap(mapLayout('plateau'));
    for (const r of plateauRamps()) {
      const { along, climb } = r;
      const at = (l: typeof along, u: number) => groundY(l.x + l.dx * u, l.z + l.dz * u);
      expect(at(along, 0)).toBeCloseTo(0, 5);
      expect(at(along, along.len)).toBeGreaterThan(0.5);
      expect(at(along, along.len)).toBeLessThan(H);
      // the turn's landing is flat
      const half = TUNING.client.plateau.landingHalf;
      expect(at(along, along.len - half)).toBeCloseTo(at(climb, half), 5);
      expect(at(along, along.len - half)).toBeCloseTo(at(along, along.len), 5);
      // the climb reaches the disc's edge at the full height
      const edgeU = Math.hypot(climb.x, climb.z) - P.radius;
      expect(at(climb, edgeU + 0.01)).toBeCloseTo(H, 2);
      // monotone, and no step over the slope limit, all the way up
      let prev = 0;
      let maxStep = 0;
      const step = 0.1;
      for (let s = 0; s <= along.len + edgeU; s += step) {
        const y = s <= along.len ? at(along, s) : at(climb, s - along.len);
        expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
        maxStep = Math.max(maxStep, y - prev);
        prev = y;
      }
      expect(maxStep / step).toBeLessThanOrEqual(TUNING.client.plateau.maxSlope);
    }
  });

  it('is the same across a ramp (no side slope)', () => {
    setGroundMap(mapLayout('plateau'));
    const r = plateauRamps()[0]!;
    const l = r.along;
    const u = l.len / 2;
    const cx = l.x + l.dx * u;
    const cz = l.z + l.dz * u;
    const side = P.rampWidth / 2 - 0.1;
    expect(groundY(cx - l.dz * side, cz + l.dx * side)).toBeCloseTo(groundY(cx, cz), 6);
  });
});

describe('rayToHeight', () => {
  const out = { x: 0, z: 0 };
  const flat = { x: 0, z: 0 };

  it('is rayToGround on flat ground', () => {
    setGroundMap(mapLayout('field'));
    expect(rayToHeight(2, 17, 12, -0.1, -0.8, -0.5, out, groundY)).toBe(true);
    expect(rayToGround(2, 17, 12, -0.1, -0.8, -0.5, flat)).toBe(true);
    expect(out.x).toBeCloseTo(flat.x, 6);
    expect(out.z).toBeCloseTo(flat.z, 6);
  });

  it('meets the top at its height, nearer the camera than the flat ground', () => {
    setGroundMap(mapLayout('plateau'));
    // looking straight down at the middle of the disc from 17 m up and 12.5 m back
    const d = { x: 0, y: -17, z: -12.5 };
    const n = Math.hypot(d.x, d.y, d.z);
    expect(rayToHeight(0, 17, 12.5, d.x / n, d.y / n, d.z / n, out, groundY)).toBe(true);
    expect(Math.hypot(out.x, out.z)).toBeLessThan(P.radius);
    expect(out.z).toBeGreaterThan(0);
    rayToGround(0, 17, 12.5, d.x / n, d.y / n, d.z / n, flat);
    // the flat plane is farther along the ray than the top's plane
    expect(out.z).toBeGreaterThan(flat.z);
  });

  it('lands on the low ground past the edge', () => {
    setGroundMap(mapLayout('plateau'));
    // from a camera over the low ground, a steep ray well outside the disc
    expect(rayToHeight(30, 17, 0, 0, -1, 0, out, groundY)).toBe(true);
    expect(out.x).toBeCloseTo(30, 3);
    expect(groundY(out.x, out.z)).toBe(0);
  });

  it('refuses a ray that points up', () => {
    expect(rayToHeight(0, 5, 0, 0, 1, 0, out, groundY)).toBe(false);
  });
});

describe('the camera follows the drawn ground', () => {
  const cam = () => new THREE.PerspectiveCamera(TUNING.client.camera.close.fov, 16 / 9);

  it('looks at the top in Close, and at the hold point in Overview', () => {
    setGroundMap(mapLayout('plateau'));
    const c = cam();
    const rig = new CameraRig(TUNING);
    rig.snap(0, 0, c);
    expect(rig.lookY).toBeCloseTo(H, 6);
    expect(c.position.y).toBeCloseTo(H + TUNING.client.camera.close.offset.y, 6);
    rig.setMode('overview', true);
    rig.snap(20, 20, c);
    expect(rig.lookY).toBeCloseTo(H, 6);
  });

  it('eases down when the hero drops off the edge, and stays level on other maps', () => {
    setGroundMap(mapLayout('plateau'));
    const c = cam();
    const rig = new CameraRig(TUNING);
    rig.snap(0, 0, c);
    rig.follow(0, 22, 0.05, c);
    expect(rig.lookY).toBeLessThan(H);
    expect(rig.lookY).toBeGreaterThan(0);
    setGroundMap(mapLayout('field'));
    rig.snap(0, 0, c);
    expect(rig.lookY).toBe(0);
    expect(c.position.y).toBeCloseTo(TUNING.client.camera.close.offset.y, 6);
  });
});

describe('effects ride the drawn ground', () => {
  it('particles are emitted and kept above it', () => {
    setGroundMap(mapLayout('plateau'));
    const p = new Particles(8, null);
    p.emit(0, 0.5, 0, 0, 0, 0, 2, 0xffffff, 1, 0, 0);
    p.emit(0, 0.5, P.radius + 6, 0, 0, 0, 2, 0xffffff, 1, 0, 0);
    expect(p.yAt(0)).toBeCloseTo(H + 0.5, 6);
    expect(p.yAt(1)).toBeCloseTo(0.5, 6);
    // falling with gravity, a particle on the top lands on it, not under it
    p.emit(1, 3, 1, 0, 0, 0, 5, 0xffffff, 1, 30, 0);
    for (let i = 0; i < 60; i++) p.update(0.05);
    expect(p.yAt(2)).toBeGreaterThanOrEqual(H);
  });

  it('bolts, pulses and the Q preview sit at the height under them', () => {
    setGroundMap(mapLayout('plateau'));
    const bolt = new BoltSprite(new THREE.Texture());
    bolt.place(2, 2, 1, 0);
    expect(bolt.group.position.y).toBeCloseTo(H + 1.1, 6);
    bolt.place(0, P.radius + 6, 1, 0);
    expect(bolt.group.position.y).toBeCloseTo(1.1, 6);
    const pulses = new Pulses(2);
    pulses.fire(0, 0, 0xffffff, 1, 2, 1);
    expect((pulses.group.children[0] as THREE.Mesh).position.y).toBeCloseTo(H + 0.07, 6);
    const zp = new ZonePreview(new THREE.Texture());
    zp.show(0, 0, 'fire', true);
    expect(zp.mesh.position.y).toBeCloseTo(H + 0.06, 6);
    zp.show(0, P.radius + 6, 'fire', true);
    expect(zp.mesh.position.y).toBeCloseTo(0.06, 6);
  });

  it('a flare and its tag stand on the top; Overview outlines dots up there only', () => {
    setGroundMap(mapLayout('plateau'));
    const scene = new THREE.Scene();
    const f = new Flares(scene);
    const flares = new Map([['a', { x: 0, z: 0, name: 'Mo', color: 0, remaining: 5 }]]);
    f.onPatch({ flares } as never, 0);
    const seen: number[] = [];
    f.update(0, false, 0, { place: (_x, y) => seen.push(y) });
    expect(scene.children.find((c) => c.visible)!.position.y).toBeCloseTo(H, 6);
    expect(seen[0]).toBeGreaterThan(H);
    const d = new EnemyDots();
    d.begin();
    d.add(0, 0);
    d.add(0, P.radius + 6);
    d.end(true);
    expect(d.mesh.count).toBe(2);
    expect(d.outline.count).toBe(1);
  });
});
