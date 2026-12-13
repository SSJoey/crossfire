import type * as THREE from 'three';
import type { Tuning } from '@crossfire/shared/tuning';
import { groundY } from './ground';

/**
 * The camera option (stage 3f, NOTES.md 2026-11-25). Close is today's camera: a fixed offset
 * from the followed hero. Overview looks at the hold point from higher up, far enough to fit
 * the ring, or every drawn hero when one is farther out. Neither camera turns (no yaw), so W
 * stays up the screen and aim still projects onto the ground the same way.
 */
export type CameraMode = 'close' | 'overview';

export function isCameraMode(v: unknown): v is CameraMode {
  return v === 'close' || v === 'overview';
}

export function otherCameraMode(m: CameraMode): CameraMode {
  return m === 'close' ? 'overview' : 'close';
}

/**
 * How far (m, along the view line) a camera `pitchDeg` above the ground must sit from a
 * ground point so that a disc of radius `r` around it fits on screen, above a band of
 * `reserve` of the height kept for the HUD. The projection's centre is lifted by `reserve`
 * (in NDC; see `CameraRig`), so the free band is symmetric around it with half-height
 * 1 − reserve. Exact: in the camera's frame a ground point (x, z) has depth d − z·cos p,
 * height −z·sin p and width x, so the disc needs d ≥ r·(cos p + sin p / (tan h·(1 − reserve)))
 * (its near edge, at the bottom) and d ≥ r·√(cos² p + 1 / (tan h · aspect)²) (its sides), h
 * being half the vertical FOV.
 */
export function overviewDistance(
  r: number,
  fovDeg: number,
  aspect: number,
  pitchDeg: number,
  reserve: number,
): number {
  const p = (pitchDeg * Math.PI) / 180;
  const th = Math.tan((fovDeg * Math.PI) / 360);
  const cp = Math.cos(p);
  const vertical = cp + Math.sin(p) / (th * (1 - reserve));
  const side = Math.hypot(cp, 1 / (th * aspect));
  return r * Math.max(vertical, side);
}

/**
 * The HUD band at the bottom, as a fraction of a canvas `heightPx` tall: `bandPx` (the kit
 * bar's measured height plus a gap), capped at `maxReserve`.
 */
export function hudReserve(heightPx: number, bandPx: number, t: Tuning): number {
  const o = t.client.camera.overview;
  return heightPx > 0 ? Math.min(o.maxReserve, Math.max(0, bandPx) / heightPx) : 0;
}

/**
 * Overview's fit radius: the ring plus its margin, or the farthest hero plus its margin. Stage
 * 3j: `ring` is the layout's; in Citadel mode (×1.5) the cap grows with it.
 */
export function fitRadiusFor(farthest: number, t: Tuning, ring: { radius: number } = t.ring): number {
  const o = t.client.camera.overview;
  const cap = o.maxFitRadius * (ring.radius / t.ring.radius);
  // Stage 3l round 2: 75% of the ring plus its margin (JCCJ: it zoomed out too far).
  return Math.min(cap, Math.max((ring.radius + o.ringMargin) * o.ringFitShare, farthest + o.heroMargin));
}

/** The farthest drawn hero from the hold point (m), whatever its status; 0 with none. */
export function farthestDrawn(heroes: Iterable<{ drawn: boolean; drawX: number; drawZ: number }>): number {
  let best = 0;
  for (const h of heroes) {
    if (!h.drawn) continue;
    const d = Math.hypot(h.drawX, h.drawZ);
    if (d > best) best = d;
  }
  return best;
}

/** Eases the fit radius: out (growing) over `outSec`, back in over `inSec`. dt 0 holds. */
export function easeZoom(cur: number, target: number, dt: number, outSec: number, inSec: number): number {
  if (dt <= 0) return cur;
  const tau = target > cur ? outSec : inSec;
  return cur + (target - cur) * (1 - Math.exp(-dt / tau));
}

/**
 * Places the camera each frame. `focus` is the followed point (my hero, or the teammate I
 * spectate): sounds are heard from it and spectate picks the teammate nearest to it, in both
 * cameras. `look` is where the camera points: the focus in Close, the hold point in Overview.
 * A switch blends the two poses; nothing here allocates.
 */
export class CameraRig {
  mode: CameraMode = 'close';
  /** Stage 9: where the hold point stands; Overview looks at it. */
  holdX = 0;
  holdZ = 0;
  focusX = 0;
  focusZ = 0;
  /** Stage 6b1: the drawn ground's height under the focus (eased like x and z). */
  focusY = 0;
  lookX = 0;
  lookZ = 0;
  lookY = 0;
  /** Distance from the camera to its look point (m). */
  dist: number;
  /** Overview's eased fit radius (m). */
  fitRadius: number;
  /** 0 = Close, 1 = Overview; eases between them on a switch. */
  blend = 0;
  private fitTarget: number;
  private readonly closeDist: number;
  /** The HUD band (`hudReserve`), and the projection lift applied now (reserve × blend). */
  private reserve = 0;
  private lift = 0;

  constructor(private readonly t: Tuning) {
    const o = t.client.camera.close.offset;
    this.closeDist = Math.hypot(o.x, o.y, o.z);
    this.dist = this.closeDist;
    this.fitRadius = this.fitTarget = fitRadiusFor(0, t);
  }

  /** The projection lift in use (the HUD band × the blend; 0 in Close). */
  get reserveNow(): number {
    return this.lift;
  }

  /** How much farther the camera is than Close's (m); the fog moves back by this much. */
  get extraDist(): number {
    return this.dist - this.closeDist;
  }

  setMode(mode: CameraMode, snap: boolean): void {
    this.mode = mode;
    if (snap) this.blend = mode === 'overview' ? 1 : 0;
  }

  /** The HUD band for the current canvas (`hudReserve`); set on each resize. */
  setReserve(q: number): void {
    this.reserve = q;
  }

  setFit(r: number, snap: boolean): void {
    this.fitTarget = r;
    if (snap) this.fitRadius = r;
  }

  /** Follows (x, z) with the usual easing and places `cam`. */
  follow(x: number, z: number, dt: number, cam: THREE.PerspectiveCamera): void {
    const c = this.t.client.camera;
    const k = 1 - Math.exp(-c.followRate * dt);
    this.focusX += (x - this.focusX) * k;
    this.focusZ += (z - this.focusZ) * k;
    this.focusY += (groundY(x, z) - this.focusY) * k;
    const goal = this.mode === 'overview' ? 1 : 0;
    if (dt > 0) this.blend += (goal - this.blend) * (1 - Math.exp(-dt / c.overview.switchSec));
    if (Math.abs(goal - this.blend) < 1e-3) this.blend = goal;
    this.fitRadius = easeZoom(
      this.fitRadius,
      this.fitTarget,
      dt,
      c.overview.zoomOutSec,
      c.overview.zoomInSec,
    );
    this.place(cam);
  }

  /** Jumps straight to (x, z): the run start, a stand-up (and the fit, the switch, at once). */
  snap(x: number, z: number, cam: THREE.PerspectiveCamera): void {
    this.focusX = x;
    this.focusZ = z;
    this.focusY = groundY(x, z);
    this.blend = this.mode === 'overview' ? 1 : 0;
    this.fitRadius = this.fitTarget;
    this.place(cam);
  }

  private place(cam: THREE.PerspectiveCamera): void {
    const c = this.t.client.camera;
    const off = c.close.offset;
    const b = this.blend;
    const p = (c.overview.pitchDeg * Math.PI) / 180;
    const d = overviewDistance(this.fitRadius, cam.fov, cam.aspect, c.overview.pitchDeg, this.reserve);
    // Overview lifts the projection's centre into the band above the HUD (Close: no lift).
    // `setViewOffset` with a full height of 1 moves the frustum's top down by `lift`/2 of it.
    const lift = this.reserve * b;
    if (lift !== this.lift || (lift > 0 && cam.view?.offsetY !== lift / 2)) {
      this.lift = lift;
      if (lift > 0) cam.setViewOffset(cam.aspect, 1, 0, lift / 2, cam.aspect, 1);
      else cam.clearViewOffset();
    }
    // Close: the focus + the offset. Overview: above the hold point, back along +Z.
    const cx = this.focusX + off.x;
    const cz = this.focusZ + off.z;
    const ox = this.holdX;
    const oy = d * Math.sin(p);
    const oz = this.holdZ + d * Math.cos(p);
    const px = cx + (ox - cx) * b;
    const py = off.y + (oy - off.y) * b;
    const pz = cz + (oz - cz) * b;
    this.lookX = this.focusX * (1 - b) + this.holdX * b;
    this.lookZ = this.focusZ * (1 - b) + this.holdZ * b;
    // Stage 6b1: the look point rides the drawn ground (the Plateau's top); Overview looks at the hold point's.
    this.lookY = this.focusY * (1 - b) + groundY(this.holdX, this.holdZ) * b;
    cam.position.set(px, py + this.lookY, pz);
    cam.lookAt(this.lookX, this.lookY, this.lookZ);
    cam.updateMatrixWorld();
    this.dist = Math.hypot(px - this.lookX, py, pz - this.lookZ);
  }
}
