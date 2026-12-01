import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import {
  CameraRig,
  easeZoom,
  farthestDrawn,
  fitRadiusFor,
  hudReserve,
  isCameraMode,
  otherCameraMode,
  overviewDistance,
} from '../../../client/src/render/camera';
import { rayToGround } from '../../../client/src/input/aim';
import { isCameraToggleKey } from '../../../client/src/input/keys';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_KEY } from '../../../client/src/settings';
import type { Store } from '../../../client/src/render/tiers';

/** Stage 3f (NOTES.md 2026-11-25): the camera option, Close or Overview. */

const C = TUNING.client.camera;
const O = C.overview;
const RING = TUNING.ring.radius;

function memStore(init: Record<string, string> = {}): Store & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

function cam(aspect: number): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(C.close.fov, aspect, 0.1, 400);
}

/** Where a ground point lands in NDC (the camera's matrices must be current). */
function ndcOf(c: THREE.PerspectiveCamera, x: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, 0, z).project(c);
}

/** The ground point under an NDC position, through the game's own aim path. */
function groundAt(c: THREE.PerspectiveCamera, nx: number, ny: number): { x: number; z: number } {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(nx, ny), c);
  const o = ray.ray.origin;
  const d = ray.ray.direction;
  const out = { x: NaN, z: NaN };
  expect(rayToGround(o.x, o.y, o.z, d.x, d.y, d.z, out)).toBe(true);
  return out;
}

/** The HUD band at the bottom of a 768 px tall screen (kit bar and controls list). */
const Q = hudReserve(768, O.hudReservePx, TUNING);

/**
 * A rig posed and settled (snapped) in `mode`, following (x, z), fitting radius `r`, with
 * `reserve` of the screen's height kept free at the bottom for the HUD.
 */
function posed(mode: 'close' | 'overview', x: number, z: number, r: number, aspect = 16 / 9, reserve = Q) {
  const rig = new CameraRig(TUNING);
  const c = cam(aspect);
  rig.setReserve(reserve);
  rig.setMode(mode, true);
  rig.setFit(r, true);
  rig.snap(x, z, c);
  return { rig, c };
}

const ASPECTS: [string, number][] = [
  ['16:9', 16 / 9],
  ['16:10', 16 / 10],
  ['4:3', 4 / 3],
  ['1366×768', 1366 / 768],
];

describe('aim projection in both cameras (3f)', () => {
  const poses: [string, 'close' | 'overview', number, number, number][] = [
    ['Close at the hold point', 'close', 0, 0, 22],
    ['Close at (8, -5)', 'close', 8, -5, 22],
    ['Close at (-15, 12)', 'close', -15, 12, 22],
    ['Overview, r 22', 'overview', 6, 3, 22],
    ['Overview, r 40', 'overview', -30, 10, 40],
  ];
  for (const [name, mode, x, z, r] of poses) {
    it(`${name}: ground → screen → ground round-trips`, () => {
      const { c } = posed(mode, x, z, r);
      for (const [gx, gz] of [
        [0, 0],
        [5, -7],
        [-12, 3],
        [x + 2, z - 1],
      ] as const) {
        const n = ndcOf(c, gx, gz);
        if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1) continue;
        const g = groundAt(c, n.x, n.y);
        expect(g.x).toBeCloseTo(gx, 6);
        expect(g.z).toBeCloseTo(gz, 6);
      }
    });
  }

  it('Close centres my hero on screen; Overview centres the hold point in the band above the HUD', () => {
    const close = posed('close', 8, -5, 22).c;
    const gc = groundAt(close, 0, 0);
    expect(gc.x).toBeCloseTo(8, 6);
    expect(gc.z).toBeCloseTo(-5, 6);
    const over = posed('overview', 8, -5, 22).c;
    const go = groundAt(over, 0, Q);
    expect(go.x).toBeCloseTo(0, 6);
    expect(go.z).toBeCloseTo(0, 6);
  });

  it('the HUD band: the measured px as a fraction of the height, capped', () => {
    expect(hudReserve(768, 280, TUNING)).toBeCloseTo(280 / 768, 9);
    expect(hudReserve(540, 290, TUNING)).toBe(O.maxReserve);
    expect(hudReserve(768, -5, TUNING)).toBe(0);
    expect(hudReserve(0, 290, TUNING)).toBe(0);
  });

  it('Close is today camera: the same offset from the followed hero', () => {
    const { c } = posed('close', 3, 4, 22);
    expect(c.position.x).toBeCloseTo(3 + C.close.offset.x, 9);
    expect(c.position.y).toBeCloseTo(C.close.offset.y, 9);
    expect(c.position.z).toBeCloseTo(4 + C.close.offset.z, 9);
  });

  it('no yaw in either camera: W (−Z) is straight up the screen', () => {
    for (const mode of ['close', 'overview'] as const) {
      // Along the screen's centre column (off it, perspective leans the line).
      const { c, rig } = posed(mode, 2, 2, 22);
      const a = ndcOf(c, rig.lookX, 2);
      const b = ndcOf(c, rig.lookX, -3);
      expect(b.y).toBeGreaterThan(a.y);
      expect(a.x).toBeCloseTo(0, 6);
      expect(b.x).toBeCloseTo(0, 6);
      expect(b.y).toBeGreaterThan(a.y);
    }
  });
});

describe('Overview fits the ring (3f)', () => {
  for (const [name, aspect] of ASPECTS) {
    it(`${name}: every point of the ${RING + O.ringMargin} m circle is on screen above the HUD, and the fit is tight`, () => {
      const r = RING + O.ringMargin;
      for (const q of [0, Q, O.maxReserve]) {
        const { c } = posed('overview', 0, 0, r, aspect, q);
        let worst = 0;
        for (let i = 0; i < 64; i++) {
          const t = (i / 64) * Math.PI * 2;
          const n = ndcOf(c, r * Math.cos(t), r * Math.sin(t));
          expect(Math.abs(n.x)).toBeLessThanOrEqual(1 + 1e-9);
          expect(n.y).toBeLessThanOrEqual(1 + 1e-9);
          expect(n.y).toBeGreaterThanOrEqual(-1 + 2 * q - 1e-9);
          // How close to the band's edge, as a fraction of its half-height.
          worst = Math.max(worst, Math.abs(n.x), Math.abs(n.y - q) / (1 - q));
        }
        // Tight: some point sits on the edge, so a nearer camera would cut it.
        expect(worst).toBeGreaterThan(0.995);
      }
    });
  }

  it('a slightly nearer camera cuts the circle', () => {
    const r = 22;
    const d = overviewDistance(r, C.close.fov, 16 / 9, O.pitchDeg, 0);
    const c = cam(16 / 9);
    const p = (O.pitchDeg * Math.PI) / 180;
    const dn = d * 0.97;
    c.position.set(0, dn * Math.sin(p), dn * Math.cos(p));
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld();
    let out = false;
    for (let i = 0; i < 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      const n = ndcOf(c, r * Math.cos(t), r * Math.sin(t));
      if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1) out = true;
    }
    expect(out).toBe(true);
  });

  it('the distance grows with the radius, and a narrower screen needs no nearer camera', () => {
    const a = overviewDistance(22, 42, 16 / 9, O.pitchDeg, Q);
    expect(overviewDistance(40, 42, 16 / 9, O.pitchDeg, Q)).toBeCloseTo((a * 40) / 22, 9);
    expect(overviewDistance(22, 42, 4 / 3, O.pitchDeg, Q)).toBeGreaterThanOrEqual(a);
    // A taller HUD band leaves less room: farther back.
    expect(overviewDistance(22, 42, 16 / 9, O.pitchDeg, 0.4)).toBeGreaterThan(a);
  });

  it('is higher and wider than Close', () => {
    const close = posed('close', 0, 0, 22).c;
    const over = posed('overview', 0, 0, 22).c;
    expect(over.position.y).toBeGreaterThan(close.position.y);
  });
});

describe('the fit radius: every hero in view (3f)', () => {
  it('no hero out past the ring: the ring plus its margin (3l round 2: 75% of it)', () => {
    expect(fitRadiusFor(0, TUNING)).toBeCloseTo((RING + O.ringMargin) * O.ringFitShare, 9);
    expect(fitRadiusFor(12, TUNING)).toBeCloseTo((RING + O.ringMargin) * O.ringFitShare, 9);
  });

  it('a hero at 30 m: 30 + the hero margin', () => {
    expect(fitRadiusFor(30, TUNING)).toBe(30 + O.heroMargin);
  });

  it('capped at the most it ever needs', () => {
    expect(fitRadiusFor(60, TUNING)).toBe(O.maxFitRadius);
  });

  it('the farthest drawn hero counts whatever its status (downed, dead bodies too)', () => {
    const heroes = [
      { drawn: true, drawX: 3, drawZ: 4, status: 'standing' },
      { drawn: true, drawX: 0, drawZ: -28, status: 'downed' },
      { drawn: true, drawX: 30, drawZ: 0, status: 'dead' },
      { drawn: false, drawX: 39, drawZ: 0, status: 'standing' },
    ];
    expect(farthestDrawn(heroes.values())).toBe(30);
    expect(farthestDrawn([].values())).toBe(0);
  });

  it('the camera zooms out to keep a hero at 35 m on screen, above the HUD', () => {
    const r = fitRadiusFor(35, TUNING);
    const { c } = posed('overview', 35, 0, r);
    for (const [x, z] of [
      [35, 0],
      [0, 35],
      [-35, 0],
      [0, -35],
    ] as const) {
      const n = ndcOf(c, x, z);
      expect(Math.abs(n.x)).toBeLessThan(1);
      expect(n.y).toBeLessThan(1);
      expect(n.y).toBeGreaterThan(-1 + 2 * Q);
    }
  });
});

describe('zoom easing (3f)', () => {
  it('zooms out faster than it zooms back in', () => {
    const out = easeZoom(22, 32, 0.1, O.zoomOutSec, O.zoomInSec);
    const back = easeZoom(32, 22, 0.1, O.zoomOutSec, O.zoomInSec);
    expect(out - 22).toBeGreaterThan(32 - back);
    expect(out).toBeLessThan(32);
    expect(back).toBeGreaterThan(22);
  });

  it('a frame of dt 0 holds still', () => {
    expect(easeZoom(22, 40, 0, O.zoomOutSec, O.zoomInSec)).toBe(22);
  });

  it('the rig eases its fit radius and settles on it', () => {
    const rig = new CameraRig(TUNING);
    const c = cam(16 / 9);
    rig.setMode('overview', true);
    rig.setFit(22, true);
    rig.snap(0, 0, c);
    rig.setFit(32, false);
    rig.follow(0, 0, 0.05, c);
    expect(rig.fitRadius).toBeGreaterThan(22);
    expect(rig.fitRadius).toBeLessThan(32);
    for (let i = 0; i < 200; i++) rig.follow(0, 0, 0.05, c);
    expect(rig.fitRadius).toBeCloseTo(32, 3);
  });

  it('a switch eases from one camera to the other; a snap goes at once', () => {
    const rig = new CameraRig(TUNING);
    const c = cam(16 / 9);
    rig.setReserve(Q);
    rig.setFit(22, true);
    rig.snap(0, 0, c);
    const closeY = c.position.y;
    // Close keeps today's projection: no shift for the HUD band.
    expect(c.view?.enabled ?? false).toBe(false);
    rig.setMode('overview', false);
    rig.follow(0, 0, 0.05, c);
    const midY = c.position.y;
    expect(midY).toBeGreaterThan(closeY);
    for (let i = 0; i < 200; i++) rig.follow(0, 0, 0.05, c);
    expect(c.position.y).toBeGreaterThan(midY);
    const settled = c.position.y;
    expect(c.view?.enabled).toBe(true);
    rig.setMode('close', true);
    rig.snap(0, 0, c);
    expect(c.position.y).toBeCloseTo(closeY, 9);
    expect(c.view?.enabled ?? false).toBe(false);
    expect(settled).toBeGreaterThan(closeY);
  });
});

describe('the listener follows my hero in both cameras (3f)', () => {
  it('Overview looks at the hold point but the focus (sound, spectate) stays on the followed hero', () => {
    const { rig } = posed('overview', 12, -7, 22);
    expect(rig.focusX).toBeCloseTo(12, 9);
    expect(rig.focusZ).toBeCloseTo(-7, 9);
    expect(rig.lookX).toBeCloseTo(0, 9);
    expect(rig.lookZ).toBeCloseTo(0, 9);
  });

  it('Close: the focus and the look point are the same', () => {
    const { rig } = posed('close', 12, -7, 22);
    expect(rig.lookX).toBeCloseTo(rig.focusX, 9);
    expect(rig.lookZ).toBeCloseTo(rig.focusZ, 9);
  });
});

describe('the camera mode and V (3f)', () => {
  it('modes', () => {
    expect(isCameraMode('close')).toBe(true);
    expect(isCameraMode('overview')).toBe(true);
    expect(isCameraMode('follow')).toBe(false);
    expect(isCameraMode(1)).toBe(false);
    expect(otherCameraMode('close')).toBe('overview');
    expect(otherCameraMode('overview')).toBe('close');
  });

  it('V toggles once per press, never on a repeat', () => {
    expect(isCameraToggleKey('KeyV', false)).toBe(true);
    expect(isCameraToggleKey('KeyV', true)).toBe(false);
    expect(isCameraToggleKey('KeyB', false)).toBe(false);
  });
});

describe('the camera setting is remembered (3f)', () => {
  it('defaults to Close', () => {
    expect(DEFAULT_SETTINGS.camera).toBe('close');
    expect(loadSettings('', memStore()).camera).toBe('close');
  });

  it('Overview survives a save and a load', () => {
    const store = memStore();
    saveSettings(store, { ...DEFAULT_SETTINGS, camera: 'overview' });
    expect(JSON.parse(store.data[SETTINGS_KEY]!)).toMatchObject({ camera: 'overview' });
    expect(loadSettings('', store).camera).toBe('overview');
  });

  it('an unknown or corrupt value falls back to Close', () => {
    expect(loadSettings('', memStore({ [SETTINGS_KEY]: '{"camera":"orbit"}' })).camera).toBe('close');
    expect(loadSettings('', memStore({ [SETTINGS_KEY]: '{"camera":7}' })).camera).toBe('close');
    expect(loadSettings('', memStore({ [SETTINGS_KEY]: '{not json' })).camera).toBe('close');
  });
});
