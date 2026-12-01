/**
 * Stage 3j on the client (NOTES.md 2026-11-30, "Citadel fixes planned"): the roads drawn on the
 * ground, the ×1.5 field's props, the Overview fit and the prediction clamp in Citadel mode.
 */
import { describe, expect, it } from 'vitest';
import { HERO_RADIUS } from '@crossfire/shared/heroes';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { forEachRoad } from '@crossfire/shared/rules/paths';
import { TUNING } from '@crossfire/shared/tuning';
import { fitRadiusFor } from '../../../client/src/render/camera';
import { envLayout, envLayoutFor } from '../../../client/src/render/env';
import { RoadView, roadQuads } from '../../../client/src/render/road';
import { Predictor } from '../../../client/src/net/prediction';
import { citadelRepairToast } from '../../../client/src/hud/citadel';

const E = TUNING.client.env;
const O = TUNING.client.camera.overview;
const S = TUNING.citadel.scale;
const W = TUNING.client.citadel.road.width;
const r = (p: { x: number; z: number }) => Math.hypot(p.x, p.z);

/** The distance from (px, pz) to the segment a–b. */
function segDist(ax: number, az: number, bx: number, bz: number, px: number, pz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(ax + dx * u - px, az + dz * u - pz);
}

describe('the roads on the ground', () => {
  const m = mapLayout('field', TUNING, true);
  const net = m.network!;

  it('one quad (6 vertices) per road, each within half the width of its road', () => {
    const q = roadQuads(net, W);
    const roads: [number, number, number, number][] = [];
    forEachRoad(net, (ax, az, bx, bz) => roads.push([ax, az, bx, bz]));
    expect(q.length).toBe(roads.length * 6 * 3);
    roads.forEach(([ax, az, bx, bz], k) => {
      for (let v = 0; v < 6; v++) {
        const i = (k * 6 + v) * 3;
        // Each quad runs half a width past its ends, so the bends join up.
        expect(segDist(ax, az, bx, bz, q[i]!, q[i + 2]!)).toBeLessThanOrEqual(Math.SQRT2 * (W / 2) + 1e-4);
      }
    });
  });

  it('the view builds its mesh once per layout; none in normal mode', () => {
    const v = new RoadView();
    v.setLayout(m);
    expect(v.builds).toBe(1);
    expect(v.group.children).toHaveLength(1);
    v.setLayout(m);
    expect(v.builds).toBe(1);
    v.setLayout(mapLayout('field'));
    expect(v.group.children).toHaveLength(0);
    v.setLayout(mapLayout('gates', TUNING, true));
    expect(v.builds).toBe(2);
    expect(v.group.children).toHaveLength(1);
  });
});

describe('the field’s props in Citadel mode', () => {
  it('Open field normal is envLayout() exactly', () => {
    expect(envLayoutFor(mapLayout('field'))).toEqual(envLayout());
  });

  it('×1.5: the torches just outside the 30 m ring; the trees and outer rocks further out', () => {
    const big = envLayoutFor(mapLayout('field', TUNING, true));
    const base = envLayout();
    for (const t of big.torches) expect(r(t)).toBeCloseTo(30 + E.torches.offset, 6);
    const maxTree = Math.max(...base.trees.map(r));
    expect(Math.max(...big.trees.map(r))).toBeCloseTo(maxTree * S, 6);
  });

  it('the solid props drawn are the layout’s, road rocks included', () => {
    const m = mapLayout('field', TUNING, true);
    expect(envLayoutFor(m).obstacles).toHaveLength(m.props.length);
  });
});

describe('the Overview fit in Citadel mode', () => {
  const ring = mapLayout('field', TUNING, true).ring;
  it('the 30 m ring plus its margin (3l round 2: 75% of it)', () => {
    expect(fitRadiusFor(0, TUNING, ring)).toBeCloseTo((30 + O.ringMargin) * O.ringFitShare, 9);
  });
  it('the cap ×1.5, so a hero at the 60 m edge stays in view', () => {
    expect(fitRadiusFor(60, TUNING, ring)).toBe(60 + O.heroMargin);
    expect(fitRadiusFor(80, TUNING, ring)).toBeCloseTo(O.maxFitRadius * S, 9);
  });
  it('normal mode unchanged', () => {
    expect(fitRadiusFor(60, TUNING)).toBe(O.maxFitRadius);
  });
});

describe('prediction in Citadel mode', () => {
  it('the clamp is the layout’s 60 m map edge', () => {
    const p = new Predictor();
    const m = mapLayout('field', TUNING, true);
    p.setLayout(m.ring, m.obstacles);
    expect(p.ring.mapRadius).toBeCloseTo(60, 9);
    p.setLayout(TUNING.ring, mapLayout('field').obstacles);
    expect(p.ring.mapRadius).toBe(TUNING.ring.mapRadius);
    expect(HERO_RADIUS).toBeGreaterThan(0);
  });
});

describe('the repair toast', () => {
  it('names the share of max health repaired', () => {
    expect(citadelRepairToast(200, 2000)).toBe('Citadel repaired +10%');
    // 3l round 2: the repair is 5%.
    expect(citadelRepairToast(100, 2000)).toBe('Citadel repaired +5%');
    expect(citadelRepairToast(50, 2000)).toBe('Citadel repaired +3%');
  });
  it('nothing repaired: no toast', () => {
    expect(citadelRepairToast(0, 2000)).toBeNull();
    expect(citadelRepairToast(undefined, 2000)).toBeNull();
  });
});
