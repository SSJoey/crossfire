/** Stage 6a on the client: the map's name, prediction over a drop, and the flat placeholder look. */
import { describe, expect, it } from 'vitest';
import { obstaclesFor } from '@crossfire/shared/rules/citadel';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { isUp } from '@crossfire/shared/rules/plateau';
import { TUNING } from '@crossfire/shared/tuning';
import { lobbyMapLine, mapName } from '../../../client/src/hud/mode';
import { minimapExtent } from '../../../client/src/hud/minimap';
import { Predictor } from '../../../client/src/net/prediction';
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

  it('the minimap covers the whole ring', () => {
    expect(minimapExtent(m)).toBeGreaterThan(TUNING.maps.plateau.ringRadius);
  });
});
