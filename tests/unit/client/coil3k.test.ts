/**
 * Stage 3k on the client (NOTES.md 2026-11-30, "Stage 3k planning"): The Coil's name, the host
 * page's map pick with the citadel rule, the roads in shades (3l: lanes 34 and 24), and the props.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import { asMap, hostMapPick, lobbyMapLine, mapName } from '../../../client/src/hud/mode';
import { envLayoutFor } from '../../../client/src/render/env';
import { RoadView, roadQuads } from '../../../client/src/render/road';

const coil = mapLayout('coil', TUNING, true);
const RC = TUNING.client.coil.road;

describe('The Coil: the name', () => {
  it('reads "The Coil"', () => {
    expect(asMap('coil')).toBe('coil');
    expect(mapName('coil')).toBe('The Coil');
    expect(lobbyMapLine('coil')).toBe('Map: The Coil');
  });
});

describe('the host page’s map pick (2026-12-02: The Coil with the citadel on or off)', () => {
  it('The Coil is offered either way', () => {
    expect(hostMapPick(true, 'coil').coilEnabled).toBe(true);
    expect(hostMapPick(false, 'field').coilEnabled).toBe(true);
  });

  it('turning the citadel off on The Coil keeps The Coil', () => {
    expect(hostMapPick(false, 'coil').map).toBe('coil');
    expect(hostMapPick(true, 'coil').map).toBe('coil');
    expect(hostMapPick(false, 'field').map).toBe('field');
    expect(hostMapPick(false, 'gates').map).toBe('gates');
  });
});

describe('the roads on The Coil', () => {
  const net = coil.network!;

  it('roadQuads can draw one class: the dark and light roads apart from the rest; a two-way road once', () => {
    const count = (c: number) => {
      let n = 0;
      for (let r = 0; r < net.cls.length; r++) if (net.cls[r] === c) n++;
      return n;
    };
    // Stage 3l: the dark and light roads are lanes 34 and 24, two-way: one quad per pair.
    expect(roadQuads(net, 2, 1).length).toBe((count(1) / 2) * 18);
    expect(roadQuads(net, 2, 2).length).toBe((count(2) / 2) * 18);
    // The two-way roads: one quad per pair.
    let pairs = 0;
    for (let r = 0; r < net.from.length; r++) if (net.next[net.to[r]!]!.includes(net.from[r]!)) pairs++;
    expect(pairs).toBeGreaterThan(0);
    expect(roadQuads(net, 2).length).toBe((net.cls.length - pairs / 2) * 18);
  });

  it('the view builds one mesh per shade: the plain roads, the dark, the light', () => {
    const v = new RoadView();
    v.setLayout(coil);
    expect(v.builds).toBe(1);
    const meshes = v.group.children as THREE.Mesh[];
    expect(meshes).toHaveLength(3);
    const colors = meshes.map((m) => (m.material as THREE.MeshBasicMaterial).color.getHex());
    expect(colors).toEqual([TUNING.client.citadel.road.color, RC.colorA, RC.colorB]);
    expect(new Set(colors).size).toBe(3);
    // 3j's maps keep one mesh.
    v.setLayout(mapLayout('gates', TUNING, true));
    expect(v.group.children).toHaveLength(1);
    v.dispose();
  });
});

describe('The Coil: the scene props', () => {
  it('its cover props are drawn; no loose rock in the wall band', () => {
    const env = envLayoutFor(coil);
    expect(env.obstacles.map((o) => [o.x, o.z, o.r])).toEqual(coil.props.map((o) => [o.x, o.z, o.r]));
    const w = coil.wall!;
    for (const r of env.rocks) {
      const d = Math.hypot(r.x, r.z);
      expect(d + r.s > w.apothem - 1.5 && d - r.s < w.circumradius + 1.5).toBe(false);
    }
    expect(env.torches).toHaveLength(6);
  });
});
