/**
 * Stage 6b2 (NOTES.md "Stage 6b2 planning", JCCJ 2026-12-11 answer 4): the Plateau on the minimap.
 * The disc in the sand top's colour, the ramps in the ramp's, a laterite outline along the cliff
 * between the ramps, and one chevron up each ramp. The other maps draw none of it.
 */
import { describe, expect, it } from 'vitest';
import { mapLayout } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import { Minimap, type MinimapCtx, type MinimapFrame } from '../../../client/src/hud/minimap';

const MM = TUNING.client.minimap;

/** A context that records the style of each fill and stroke. */
function fakeCtx(): MinimapCtx & { fills: string[]; strokes: string[]; arcs: number } {
  const noop = () => {};
  const c = {
    fills: [] as string[],
    strokes: [] as string[],
    arcs: 0,
    fillStyle: '' as string | object,
    strokeStyle: '' as string | object,
    lineWidth: 1,
    globalAlpha: 1,
    clearRect: noop,
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc() {
      c.arcs++;
    },
    fill() {
      c.fills.push(String(c.fillStyle));
    },
    stroke() {
      c.strokes.push(String(c.strokeStyle));
    },
  };
  return c;
}

const frame: MinimapFrame = { heroes: [], enemies: [], flares: [], citadelFrac: 1 };

function drawStatic(id: 'plateau' | 'field', citadel: boolean): ReturnType<typeof fakeCtx> {
  const mm = new Minimap(180);
  const s = fakeCtx();
  mm.setLayout(mapLayout(id, TUNING, citadel));
  mm.draw(s, fakeCtx(), frame);
  return s;
}

describe('the Plateau on the minimap', () => {
  for (const citadel of [false, true]) {
    it(`citadel ${citadel ? 'on' : 'off'}: sand disc, ramps, a cliff outline in three arcs, three chevrons`, () => {
      const s = drawStatic('plateau', citadel);
      expect(s.fills).toContain(MM.plateauTop);
      expect(s.strokes.filter((x) => x === MM.plateauRamp)).toHaveLength(1);
      expect(s.strokes.filter((x) => x === MM.plateauCliff)).toHaveLength(3);
      expect(s.strokes.filter((x) => x === MM.plateauChevron)).toHaveLength(3);
    });
  }

  it('the chevrons are drawn over the roads (after them)', () => {
    const s = drawStatic('plateau', true);
    const lastRoad = s.strokes.lastIndexOf(MM.road);
    const firstChevron = s.strokes.indexOf(MM.plateauChevron);
    expect(firstChevron).toBeGreaterThan(lastRoad);
  });

  it('the open field draws none of it', () => {
    const s = drawStatic('field', false);
    expect(s.fills).not.toContain(MM.plateauTop);
    expect(s.strokes).not.toContain(MM.plateauCliff);
    expect(s.strokes).not.toContain(MM.plateauChevron);
  });
});
