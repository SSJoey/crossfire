import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TUNING } from '@crossfire/shared/tuning';
import { stepRevive, type ReviveHero } from '@crossfire/shared/rules/revive';
import type { HeroStatus } from '@crossfire/shared/types';
import { CitadelView } from '../../../client/src/render/citadel';
import {
  DownedLooks,
  downedLook,
  drawIndicator,
  reviveState,
  type IndicatorCtx,
  type ReviveBody,
} from '../../../client/src/render/downed';
import type { Emitter } from '../../../client/src/render/zoneFx';

/** Stage V1b: the indicator over a downed hero, the circle, the pillar and the citadel's pulse. */

const D = TUNING.client.downed;
const P = TUNING.client.citadel.hitPulse;
const R = TUNING.revive;

const body = (status: HeroStatus, x = 0, z = 0, flurry = false): ReviveBody => ({ status, x, z, flurry });

function fakeCtx(): IndicatorCtx & { arcs: { r: number; style: string }[]; texts: string[] } {
  const arcs: { r: number; style: string }[] = [];
  const texts: string[] = [];
  let r = 0;
  return {
    arcs,
    texts,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    clearRect() {},
    beginPath() {},
    arc(_x: number, _y: number, radius: number) {
      r = radius;
    },
    fill() {
      arcs.push({ r, style: String(this.fillStyle) });
    },
    stroke() {
      arcs.push({ r, style: String(this.strokeStyle) });
    },
    fillText(t: string) {
      texts.push(t);
    },
    strokeText() {},
  };
}

describe('stage V1b: what the indicator shows', () => {
  it('downed: the dots fill with the revive, the red arc drains, with the seconds left', () => {
    const a = downedLook('downed', R.bleedOutSec / 2, 0, false, false);
    expect(a).toMatchObject({ lit: 0, arc: 0.5, seconds: 10, dim: false });
    const b = downedLook('downed', 7.2, 0.5, true, true);
    expect(b.lit).toBe(D.dots / 2);
    expect(b.seconds).toBe(8);
    expect(b.arc).toBeCloseTo(7.2 / R.bleedOutSec);
    expect(b.dim).toBe(false);
  });

  it('dead: no arc and no seconds; the lit dots dim while the revive is paused', () => {
    const a = downedLook('dead', 0, 0.4, false, true);
    expect(a).toMatchObject({ arc: 0, seconds: 0, dim: true });
    expect(a.lit).toBe(Math.floor(0.4 * D.dots));
    expect(downedLook('dead', 0, 0.4, true, true).dim).toBe(false);
    expect(downedLook('dead', 0, 0, false, false).dim).toBe(false);
  });

  it('the circle brightens with a standing hero inside; the pillar is dimmer when dead', () => {
    expect(downedLook('downed', 10, 0, false, false).circle).toBe(D.circle.faint);
    expect(downedLook('downed', 10, 0, false, true).circle).toBe(D.circle.bright);
    expect(D.circle.faint).toBeCloseTo(0.22);
    expect(D.circle.bright).toBeCloseTo(0.55);
    expect(downedLook('dead', 0, 0, false, false).pillar).toBeLessThan(
      downedLook('downed', 10, 0, false, false).pillar,
    );
  });
});

describe('stage V1b: who is helping (as the server rule)', () => {
  it('a downed body: near and helping with one standing hero in the radius', () => {
    const all = [body('downed'), body('standing', R.radius - 0.1), body('standing', 20)];
    expect(reviveState(0, all)).toEqual({ near: true, helping: true });
    all[1]!.x = R.radius + 0.1;
    expect(reviveState(0, all)).toEqual({ near: false, helping: false });
  });

  it('a Flurry hero inside does not help', () => {
    const all = [body('downed'), body('standing', 1, 0, true)];
    expect(reviveState(0, all).helping).toBe(false);
  });

  it('a dead body needs every standing hero on it', () => {
    const all = [body('dead'), body('standing', 1), body('standing', 9)];
    expect(reviveState(0, all)).toEqual({ near: true, helping: false });
    all[2]!.x = -1;
    expect(reviveState(0, all)).toEqual({ near: true, helping: true });
  });

  it('a hero works only on the nearest body, exactly as stepRevive does', () => {
    const spots: [HeroStatus, number][] = [
      ['downed', 0],
      ['downed', 2.5],
      ['standing', 1.6],
    ];
    const all = spots.map(([s, x]) => body(s, x));
    const server: ReviveHero[] = spots.map(([status, x], i) => ({
      id: String(i),
      x,
      z: 0,
      status,
      hp: status === 'standing' ? 100 : 0,
      maxHp: 100,
      bleedOut: 10,
      reviveProgress: 0,
      canRevive: status === 'standing',
    }));
    stepRevive(server, 0.05);
    expect(reviveState(0, all).helping).toBe(server[0]!.reviveProgress > 0);
    expect(reviveState(1, all).helping).toBe(server[1]!.reviveProgress > 0);
    expect(reviveState(1, all).helping).toBe(true);
  });
});

describe('stage V1b: the drawing', () => {
  it('draws every dot, and the arc and seconds only while downed', () => {
    const ctx = fakeCtx();
    drawIndicator(ctx, downedLook('downed', 14, 0.25, true, true));
    const dots = ctx.arcs.filter((a) => a.r < 10);
    expect(dots).toHaveLength(D.dots);
    expect(dots.filter((a) => a.style === D.litColor)).toHaveLength(D.dots / 4);
    expect(ctx.arcs.some((a) => a.style === D.arcColor)).toBe(true);
    expect(ctx.texts).toEqual(['14']);

    const dead = fakeCtx();
    drawIndicator(dead, downedLook('dead', 0, 0, false, false));
    expect(dead.arcs.filter((a) => a.r < 10)).toHaveLength(D.dots);
    expect(dead.arcs.some((a) => a.style === D.arcColor)).toBe(false);
    expect(dead.texts).toEqual([]);
  });
});

describe('stage V1b: the pool', () => {
  const make = () => {
    const ctx = fakeCtx();
    return new DownedLooks(() => ({ canvas: { width: D.px, height: D.px }, ctx }));
  };
  const look = downedLook('downed', 14.5, 0, false, false);

  it('shows one set per body in the player colour and hides the rest', () => {
    const l = make();
    l.begin();
    l.place(3, -4, 0x33aaff, look, false);
    l.end();
    expect(l.showing).toBe(1);
    const s = l.slots[0]!;
    expect(s.group.visible).toBe(true);
    expect(s.group.position.x).toBe(3);
    expect(s.group.position.z).toBe(-4);
    expect(s.pillar.material.color.getHex()).toBe(0x33aaff);
    expect(s.pillar.material.fog).toBe(false);
    expect(s.pillar.material.opacity).toBe(D.pillar.opacity);
    expect(s.circle.material.opacity).toBe(D.circle.faint);
    expect(s.ring.position.y).toBeCloseTo(TUNING.client.tags.downHeight);
    l.begin();
    l.end();
    expect(l.showing).toBe(0);
    expect(s.group.visible).toBe(false);
  });

  it('redraws only when what it shows changes', () => {
    const l = make();
    const frame = (k: typeof look) => {
      l.begin();
      l.place(0, 0, 0xffffff, k, false);
      l.end();
    };
    frame(look);
    frame(look);
    expect(l.redraws).toBe(1);
    // The arc moves in steps; a hair of drain is not a redraw.
    frame(downedLook('downed', 14.499, 0, false, false));
    expect(l.redraws).toBe(1);
    frame(downedLook('downed', 13.5, 0, false, false));
    expect(l.redraws).toBe(2);
  });

  it('the ring keeps one size on screen, clear of the name tag, in both cameras', () => {
    const l = make();
    const s = l.slots[0]!;
    expect(s.ring.material.sizeAttenuation).toBe(false);
    // The sprite's lower edge is lifted above its anchor, the name tag's own anchor.
    expect(s.ring.center.y).toBeLessThan(0);
    for (const overview of [false, true]) {
      l.begin();
      l.place(0, 0, 0xffffff, look, overview);
      l.end();
      expect(s.ring.position.y).toBeCloseTo(TUNING.client.tags.downHeight);
      expect(s.ring.scale.x).toBeCloseTo(D.screenScale);
    }
  });

  it('the pillar is bigger in Overview', () => {
    const l = make();
    const s = l.slots[0]!;
    l.begin();
    l.place(0, 0, 0xffffff, look, true);
    expect(s.pillar.scale.x).toBe(D.pillar.overviewScale);
    expect(s.pillar.scale.z).toBe(D.pillar.overviewScale);
    expect(s.pillar.scale.y).toBe(D.pillar.overviewHeight);
    expect(D.pillar.overviewHeight).toBeGreaterThan(D.pillar.overviewScale);
    l.begin();
    l.place(0, 0, 0xffffff, look, false);
    expect(s.pillar.scale.x).toBe(1);
  });

  it('the pool never grows', () => {
    const l = make();
    l.begin();
    for (let i = 0; i < TUNING.lobby.maxPlayers + 3; i++) l.place(i, 0, 0xffffff, look, true);
    l.end();
    expect(l.showing).toBe(TUNING.lobby.maxPlayers);
    expect(l.slots).toHaveLength(TUNING.lobby.maxPlayers);
  });
});

describe("stage V1b: the citadel's hit pulse", () => {
  const emitter: Emitter = { emit() {} };
  const model = () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    return g;
  };
  const view = () => {
    const v = new CitadelView({ castle: model(), ruin: model() });
    v.update(true, 1, 0, emitter, 1, () => 0.5);
    return v;
  };
  const hit = (v: CitadelView, angle: number) => v.hitFlash(angle, emitter, 1, () => 0.5);
  const step = (v: CitadelView, dt: number) => v.update(true, 1, dt, emitter, 1, () => 0.5);

  /** The world angle (atan2(z, x)) the middle of a pulse faces. */
  const facing = (m: THREE.Mesh) => {
    const p = new THREE.Vector3(0, 0, 1).applyEuler(m.rotation);
    return Math.atan2(p.z, p.x);
  };

  it('glows on the side that was hit, then fades out', () => {
    const v = view();
    hit(v, 2);
    const on = v.pulses.filter((m) => m.visible);
    expect(on).toHaveLength(1);
    expect(facing(on[0]!)).toBeCloseTo(2);
    const first = (on[0]!.material as THREE.MeshBasicMaterial).opacity;
    expect(first).toBeCloseTo(P.opacity);
    step(v, P.sec / 2);
    expect((on[0]!.material as THREE.MeshBasicMaterial).opacity).toBeLessThan(first);
    step(v, P.sec);
    expect(on[0]!.visible).toBe(false);
    expect(v.pulseCount).toBe(1);
  });

  it('hits on one side refresh one glow; other sides get their own, from a small pool', () => {
    const v = view();
    hit(v, 0);
    hit(v, 0.1);
    expect(v.pulses.filter((m) => m.visible)).toHaveLength(1);
    hit(v, Math.PI);
    expect(v.pulses.filter((m) => m.visible)).toHaveLength(2);
    for (let i = 0; i < 12; i++) hit(v, i);
    expect(v.pulses).toHaveLength(P.cap);
  });

  it('the same side across the ±π seam is one glow', () => {
    const v = view();
    hit(v, Math.PI - 0.05);
    hit(v, -Math.PI + 0.05);
    expect(v.pulses.filter((m) => m.visible)).toHaveLength(1);
  });

  it('reset clears it', () => {
    const v = view();
    hit(v, 1);
    v.reset();
    expect(v.pulses.some((m) => m.visible)).toBe(false);
  });
});
