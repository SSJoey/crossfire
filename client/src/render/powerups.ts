import * as THREE from 'three';
import { groundY } from './ground';
import { isPickupId } from '@crossfire/shared/heroes';
import { crateCap } from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';
import { el, setText } from '../dom';
import { crateTagText } from '../hud/crate';
import type { RoomState } from '../net/state';
import type { Particles } from './particles';
import {
  CrateArt,
  CrateMesh,
  emitPickup,
  emitShellBlast,
  emitShellTrail,
  Flashes,
  ShellMarker,
} from './pickups';
import type { Stage } from './scene';
import { ViewRegistry } from './views';

interface CrateEntry {
  mesh: CrateMesh;
  tag: HTMLElement;
  x: number;
  z: number;
}

interface ShellEntry {
  marker: ShellMarker;
  x: number;
  z: number;
  /** Seconds left at the last patch, and when that patch arrived (ms). */
  remaining: number;
  at: number;
}

const TAG_HEIGHT = 1.5;
const tmp = new THREE.Vector3();

/**
 * Crates on the ground (with their tags) and mortar shells on their way down (stage 1d.2).
 * Fed by each patch, drawn every frame; everything is pooled.
 */
export class PowerUps {
  /** Crate tags, above the canvas. */
  readonly tags = el('div', { className: 'tags' });
  /** Shells seen landing this run (for the Playwright tests). */
  landed = 0;
  private readonly crates: ViewRegistry<CrateEntry>;
  private readonly shells: ViewRegistry<ShellEntry>;
  private readonly flashes: Flashes;
  private readonly seenCrates = new Set<string>();
  private readonly seenShells = new Set<string>();
  private readonly gone: string[] = [];

  constructor(
    private readonly stage: Stage,
    private readonly particles: Particles,
    private readonly canvas: HTMLCanvasElement,
  ) {
    const art = new CrateArt();
    this.crates = new ViewRegistry<CrateEntry>(
      () => {
        const mesh = new CrateMesh(art, stage.glow);
        stage.scene.add(mesh.group);
        const tag = el('div', { className: 'crate-tag' });
        tag.hidden = true;
        this.tags.append(tag);
        return { mesh, tag, x: 0, z: 0 };
      },
      {
        // The biggest team's cap (stage 3d) plus room for debug crates (DEBUG_CRATES_EXTRA on the server).
        max: crateCap(TUNING.lobby.maxPlayers) + 2,
        onShow: () => {},
        onHide: (v) => {
          v.mesh.hide();
          v.tag.hidden = true;
        },
      },
    );
    this.shells = new ViewRegistry<ShellEntry>(
      () => {
        const marker = new ShellMarker(stage.glow);
        stage.scene.add(marker.group);
        return { marker, x: 0, z: 0, remaining: 0, at: 0 };
      },
      { max: TUNING.pickups.shellCap, onShow: () => {}, onHide: (v) => v.marker.hide() },
    );
    this.flashes = new Flashes(stage.glow);
    stage.scene.add(this.flashes.group);
  }

  get crateCount(): number {
    return this.crates.activeCount;
  }

  get shellCount(): number {
    return this.shells.activeCount;
  }

  setShadows(on: boolean): void {
    this.crates.forEachActive((v) => v.mesh.setShadows(on));
  }

  onPatch(s: RoomState, now: number): void {
    const running = s.phase === 'running';
    // Crates: a crate that vanishes during a run was taken (gold sparks where it stood).
    this.gone.length = 0;
    for (const id of this.seenCrates) if (!s.crates.get(id)) this.gone.push(id);
    for (const id of this.gone) {
      const v = this.crates.get(id);
      if (v && running) emitPickup(this.particles, v.x, v.z, Math.random);
      this.crates.release(id);
      this.seenCrates.delete(id);
    }
    s.crates.forEach((c, id) => {
      if (!isPickupId(c.kind)) return;
      const known = this.crates.get(id);
      const v = known ?? this.crates.acquire(id);
      if (!v) return;
      if (!known) {
        v.mesh.show(c.kind, c.x, c.z);
        setText(v.tag, crateTagText(c.kind));
      } else if (c.x !== v.x || c.z !== v.z) v.mesh.moveTo(c.x, c.z);
      // Stage 3d: a crate moves only while a magnet pulls it in.
      v.x = c.x;
      v.z = c.z;
      this.seenCrates.add(id);
    });

    // Shells: one that vanishes while the run runs has landed (a run end or reset changes the phase
    // in the same patch). Not "under 2 ticks to go": a slow client can miss the last patches before
    // a shell goes, and then drew no blast (NOTES.md 2026-11-20; the Meteor rule from 2g.2).
    this.gone.length = 0;
    for (const id of this.seenShells) if (!s.shells.get(id)) this.gone.push(id);
    for (const id of this.gone) {
      const v = this.shells.get(id);
      if (v && running) this.explode(v.x, v.z);
      this.shells.release(id);
      this.seenShells.delete(id);
    }
    s.shells.forEach((sh, id) => {
      const known = this.shells.get(id);
      const v = known ?? this.shells.acquire(id);
      if (!v) return;
      if (!known) v.marker.show(sh.x, sh.z);
      v.x = sh.x;
      v.z = sh.z;
      v.remaining = sh.remaining;
      v.at = now;
      this.seenShells.add(id);
    });
  }

  /** `dt` is 0 while paused (nothing moves); `clock` drives the pulses. */
  update(dt: number, now: number, paused: boolean, clock: number): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.crates.forEachActive((v) => {
      v.mesh.update(dt);
      tmp.set(v.x, groundY(v.x, v.z) + TAG_HEIGHT, v.z).project(this.stage.camera);
      const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
      v.tag.hidden = !vis;
      if (vis) {
        const x = ((tmp.x + 1) / 2) * w;
        const y = ((1 - tmp.y) / 2) * h;
        v.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    });
    this.shells.forEachActive((v) => {
      if (paused) v.at = now;
      const left = v.remaining - (now - v.at) / 1000;
      const y = v.marker.update(left, clock);
      if (y >= 0 && dt > 0) emitShellTrail(this.particles, v.x, y, v.z);
    });
    this.flashes.update(dt);
  }

  clear(): void {
    this.crates.releaseAll();
    this.shells.releaseAll();
    this.seenCrates.clear();
    this.seenShells.clear();
    this.flashes.clear();
    this.landed = 0;
  }

  /** Stage 3d: a rocket burst: a smaller blast and flash than a shell's, a light shake. */
  rocketBurst(x: number, z: number): void {
    const k = TUNING.client.pickups;
    emitShellBlast(this.particles, x, z, Math.random, k.rocketBurst);
    this.flashes.fire(x, z);
    this.stage.shake(k.rocketShake);
  }

  private explode(x: number, z: number): void {
    this.landed++;
    emitShellBlast(this.particles, x, z, Math.random);
    this.flashes.fire(x, z);
    this.stage.shake(TUNING.client.pickups.shellShake);
  }
}
