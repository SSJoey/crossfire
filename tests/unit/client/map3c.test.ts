/**
 * Stage 3c, client: the map names, the gate map's props and wall pieces, and own-hero prediction
 * against the wall (NOTES.md 2026-11-21, "Stage 3c planning").
 */
import { describe, expect, it } from 'vitest';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { mapLayout, outsideWall } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import { asMap, lobbyMapLine, mapName } from '../../../client/src/hud/mode';
import { Predictor } from '../../../client/src/net/prediction';
import { envLayout, envLayoutFor } from '../../../client/src/render/env';
import { wallPieces } from '../../../client/src/render/mapWalls';

const G = TUNING.maps.gates;
const gates = mapLayout('gates');

describe('map names', () => {
  it('Open field and Three gates; anything else reads as Open field', () => {
    expect(mapName('field')).toBe('Open field');
    expect(mapName('gates')).toBe('Three gates');
    expect(asMap('gates')).toBe('gates');
    expect(asMap('nope')).toBe('field');
    expect(asMap('')).toBe('field');
    expect(lobbyMapLine('gates')).toBe('Map: Three gates');
    expect(lobbyMapLine('junk')).toBe('Map: Open field');
  });
});

describe('the props per map', () => {
  it("Open field is today's layout, prop for prop", () => {
    expect(envLayoutFor(mapLayout('field'))).toEqual(envLayout());
  });

  it('Three gates: its interior obstacles; no prop in the wall band or in front of a gate', () => {
    const env = envLayoutFor(gates);
    expect(env.obstacles.map((o) => [o.x, o.z, o.r])).toEqual(gates.props.map((o) => [o.x, o.z, o.r]));
    const band = (x: number, z: number, s: number) => {
      const d = Math.hypot(x, z);
      return d + s > G.apothem - 1.5 && d - s < gates.wall!.circumradius + 1.5;
    };
    const inFront = (x: number, z: number) =>
      gates.gates.some((g) => {
        const rad = x * g.nx + z * g.nz;
        const lat = Math.abs(x * g.tx + z * g.tz);
        return rad > G.apothem - 6 && lat < G.gateWidth / 2 + 3;
      });
    for (const r of env.rocks) {
      expect(band(r.x, r.z, r.s), `rock ${r.x},${r.z}`).toBe(false);
      expect(inFront(r.x, r.z), `rock ${r.x},${r.z}`).toBe(false);
    }
    for (const t of env.trees) {
      expect(band(t.x, t.z, t.s), `tree ${t.x},${t.z}`).toBe(false);
      expect(inFront(t.x, t.z), `tree ${t.x},${t.z}`).toBe(false);
      // Outside the wall, past the spawn band.
      expect(Math.hypot(t.x, t.z)).toBeGreaterThan(G.spawnRadiusMax + 1);
    }
  });

  it('Three gates: a torch beside each gate tower, inside the wall', () => {
    const env = envLayoutFor(gates);
    expect(env.torches).toHaveLength(6);
    for (const t of env.torches) expect(outsideWall(gates, t.x, t.z)).toBe(false);
  });

  it('the same layout on every call (seeded)', () => {
    expect(envLayoutFor(gates)).toEqual(envLayoutFor(gates));
  });
});

describe('the wall pieces', () => {
  const pieces = wallPieces(gates);

  it('none on Open field', () => {
    expect(wallPieces(mapLayout('field'))).toEqual([]);
  });

  it('a tower each side of each gate, and straight pieces along every other edge', () => {
    expect(pieces.filter((p) => p.kind === 'tower')).toHaveLength(6);
    const walls = pieces.filter((p) => p.kind === 'wall');
    expect(walls.length).toBeGreaterThanOrEqual(G.sides - 3);
    // The pieces cover the wall's length outside the gates (within 5%).
    const len = walls.reduce((s, p) => s + p.len, 0);
    const edge = 2 * G.apothem * Math.tan(Math.PI / G.sides);
    expect(len).toBeGreaterThan((G.sides - 3) * edge * 0.95);
  });

  it('no straight piece reaches into a gate gap', () => {
    for (const p of pieces.filter((q) => q.kind === 'wall'))
      for (const g of gates.gates) {
        const rad = p.x * g.nx + p.z * g.nz;
        if (rad < G.apothem - 1) continue;
        const lat = Math.abs(p.x * g.tx + p.z * g.tz);
        expect(lat - p.len / 2).toBeGreaterThanOrEqual(G.gateWidth / 2 - 0.01);
      }
  });
});

describe('own-hero prediction on Three gates', () => {
  it('stops at the wall', () => {
    const p = new Predictor();
    p.setHero('bastion');
    p.setObstacles(obstaclesFor(false, TUNING, gates));
    p.reset(22, 0);
    for (let i = 1; i <= 80; i++) p.applyInput(i, 1, 0);
    expect(outsideWall(gates, p.x, p.z)).toBe(false);
    expect(p.x).toBeGreaterThan(23);
  });

  it('walks out through a gate', () => {
    const g = gates.gates[0]!;
    const p = new Predictor();
    p.setHero('bastion');
    p.setObstacles(obstaclesFor(false, TUNING, gates));
    p.reset(g.inX, g.inZ);
    for (let i = 1; i <= 60; i++) p.applyInput(i, g.nx, g.nz);
    expect(outsideWall(gates, p.x, p.z)).toBe(true);
  });
});
