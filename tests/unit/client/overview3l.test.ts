/**
 * Stage 3l on the client (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" 5 and "Stage 3l
 * planning"). In Overview only: the flare ×3, a red dot under each enemy, hero colour rings ×2
 * and glowing. In both modes: a 180 px minimap in the bottom right (wall, rows, roads, citadel,
 * heroes, enemies, flares), turned the same way as the screen, with a Settings switch (on by
 * default). The Coil's roads are drawn 1.6 m wide, one shade per lane.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import { EnemyDots, overviewLook } from '../../../client/src/render/overview';
import { Flares, type TagSink } from '../../../client/src/render/flares';
import { RoadView } from '../../../client/src/render/road';
import {
  Minimap,
  minimapExtent,
  toMinimap,
  type MinimapCtx,
  type MinimapFrame,
} from '../../../client/src/hud/minimap';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_KEY } from '../../../client/src/settings';
import type { Store } from '../../../client/src/render/tiers';
import type { RoomState } from '../../../client/src/net/state';

const O = TUNING.client.overview;
const MM = TUNING.client.minimap;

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

/** A canvas context that counts its calls (the client tests have no DOM). */
function fakeCtx(): MinimapCtx & { calls: Record<string, number>; fills: string[] } {
  const calls: Record<string, number> = {};
  const fills: string[] = [];
  const count = (k: string) => () => {
    calls[k] = (calls[k] ?? 0) + 1;
  };
  return {
    calls,
    fills,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    clearRect: count('clearRect'),
    beginPath: count('beginPath'),
    arc: count('arc'),
    moveTo: count('moveTo'),
    lineTo: count('lineTo'),
    stroke: count('stroke'),
    fill() {
      calls.fill = (calls.fill ?? 0) + 1;
      fills.push(String(this.fillStyle));
    },
    fillRect: count('fillRect'),
  };
}

describe('the Overview look', () => {
  it('Overview: flare ×3, hero rings ×2 and glowing, enemy dots on', () => {
    expect(O.flareScale).toBe(3);
    expect(O.ringScale).toBe(2);
    expect(overviewLook('overview')).toEqual({
      flareScale: 3,
      ringScale: 2,
      ringGlow: true,
      enemyDots: true,
    });
  });

  it('Close stays as it is', () => {
    expect(overviewLook('close')).toEqual({ flareScale: 1, ringScale: 1, ringGlow: false, enemyDots: false });
  });
});

describe('the enemy dots (one instanced mesh)', () => {
  it('one red dot per enemy added this frame, drawn under it; nothing allocated per dot', () => {
    const d = new EnemyDots();
    expect(d.mesh).toBeInstanceOf(THREE.InstancedMesh);
    expect((d.mesh.material as THREE.MeshBasicMaterial).color.getHex()).toBe(O.enemyDot.color);
    d.begin();
    d.add(1, 2);
    d.add(-3, 4);
    d.end(true);
    expect(d.mesh.count).toBe(2);
    expect(d.mesh.visible).toBe(true);
    const m = new THREE.Matrix4();
    d.mesh.getMatrixAt(1, m);
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    expect([p.x, p.z]).toEqual([-3, 4]);
    expect(p.y).toBeGreaterThan(0);
    expect(p.y).toBeLessThan(0.2);
    d.begin();
    d.end(true);
    expect(d.mesh.count).toBe(0);
  });

  it('hidden in Close', () => {
    const d = new EnemyDots();
    d.begin();
    d.add(1, 2);
    d.end(false);
    expect(d.mesh.visible).toBe(false);
  });

  it('holds the enemy cap', () => {
    const d = new EnemyDots();
    d.begin();
    for (let i = 0; i < TUNING.waves.enemyCap + 10; i++) d.add(i, 0);
    d.end(true);
    expect(d.mesh.count).toBe(TUNING.waves.enemyCap);
  });
});

describe('the flare in Overview', () => {
  it('drawn ×3 in Overview, ×1 in Close', () => {
    const scene = new THREE.Scene();
    const f = new Flares(scene);
    const flares = new Map([['a', { x: 1, z: 2, name: 'Mo', color: 0, remaining: 5 }]]);
    f.onPatch({ flares } as unknown as RoomState, 0);
    const tags: TagSink = { place: () => {} };
    f.setOverview(true);
    f.update(0, false, 0, tags);
    const g = scene.children.find((c) => c.visible)!;
    expect(g.scale.x).toBe(3);
    expect(g.scale.y).toBe(3);
    f.setOverview(false);
    f.update(0, false, 0, tags);
    expect(g.scale.x).toBe(1);
  });
});

describe('The Coil’s roads (3l look)', () => {
  it('1.6 m wide on The Coil; one mesh per shade: plain, dark (lane 34), light (lane 24)', () => {
    expect(TUNING.client.coil.road.width).toBe(1.6);
    expect(TUNING.client.citadel.road.width).toBe(2.6);
    const v = new RoadView();
    v.setLayout(mapLayout('coil', TUNING, true));
    expect(v.width).toBe(1.6);
    const meshes = v.group.children as THREE.Mesh[];
    expect(meshes).toHaveLength(3);
    v.setLayout(mapLayout('gates', TUNING, true));
    expect(v.width).toBe(2.6);
    v.dispose();
  });
});

describe('the minimap', () => {
  it('180 px, about 10 updates a second', () => {
    expect(MM.sizePx).toBe(180);
    expect(MM.hz).toBe(10);
  });

  it('fits the wall on walled maps, the ring on Open field', () => {
    const coil = mapLayout('coil', TUNING, true);
    expect(minimapExtent(coil)).toBeCloseTo(coil.wall!.circumradius + MM.marginM, 6);
    const field = mapLayout('field');
    expect(minimapExtent(field)).toBeCloseTo(field.ring.radius + MM.marginM, 6);
  });

  it('turned like the screen: +x to the right, +z down (the camera looks toward −z)', () => {
    const out = { px: 0, py: 0 };
    toMinimap(0, 0, 50, 180, out);
    expect(out).toEqual({ px: 90, py: 90 });
    toMinimap(50, 0, 50, 180, out);
    expect(out).toEqual({ px: 180, py: 90 });
    toMinimap(0, -50, 50, 180, out);
    expect(out).toEqual({ px: 90, py: 0 });
  });

  it('draws the static layer once per layout, then only the units at each update', () => {
    const mm = new Minimap(180);
    const coil = mapLayout('coil', TUNING, true);
    const ctx = fakeCtx();
    const frame: MinimapFrame = {
      heroes: [
        { x: 0, z: 10, color: 0x3399ff, me: true, standing: true },
        { x: 5, z: 5, color: 0xff9933, me: false, standing: true },
      ],
      enemies: [
        { x: 40, z: 0 },
        { x: 0, z: -30 },
      ],
      flares: [{ x: 1, z: 1, color: 0x33ff33 }],
      citadelFrac: 1,
    };
    mm.setLayout(coil);
    mm.draw(ctx, ctx, frame);
    expect(mm.builds).toBe(1);
    // The rows' rocks are part of the static layer: at least one arc per barrier circle.
    expect(ctx.calls.arc).toBeGreaterThan(coil.barriers.length);
    const after1 = ctx.calls.arc!;
    mm.draw(ctx, ctx, frame);
    expect(mm.builds).toBe(1);
    // The second draw reuses the cached layer: only units, the citadel and flares.
    expect(ctx.calls.arc! - after1).toBeLessThan(20);
    mm.setLayout(mapLayout('gates', TUNING, true));
    mm.draw(ctx, ctx, frame);
    expect(mm.builds).toBe(2);
  });

  it('enemies red, my hero larger', () => {
    const mm = new Minimap(180);
    mm.setLayout(mapLayout('field'));
    expect(mm.dotRadius(true)).toBeGreaterThan(mm.dotRadius(false));
    expect(MM.enemyColor).toBe('#ff3b30');
  });

  it('a Settings switch, on by default, saved per browser', () => {
    expect(DEFAULT_SETTINGS.minimap).toBe(true);
    const s = memStore();
    expect(loadSettings('', s).minimap).toBe(true);
    saveSettings(s, { ...DEFAULT_SETTINGS, minimap: false });
    expect(JSON.parse(s.data[SETTINGS_KEY]!).minimap).toBe(false);
    expect(loadSettings('', s).minimap).toBe(false);
    const bad = memStore({ [SETTINGS_KEY]: JSON.stringify({ minimap: 'no' }) });
    expect(loadSettings('', bad).minimap).toBe(true);
  });
});
