import { describe, expect, it } from 'vitest';
import { HERO_IDS, type HeroId } from '@crossfire/shared/heroes';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';
import type { InputMessage } from '@crossfire/shared/types';
import { Predictor } from '../../client/src/net/prediction';
import { World } from '../../server/src/sim/world';

/**
 * Stage 9 (NOTES.md 2026-12-13, "Stage 9 planning"): with the hold point moved, own-hero prediction
 * must still move exactly like the server: the hold platform blocks at its new place, not at the
 * map centre.
 */
const TICK_MS = 1000 / TUNING.tickHz;
const HOLD = { x: 12, z: 0 };

function quietTuning(): Tuning {
  const t = structuredClone(TUNING);
  t.waves.table = [];
  t.ring.drainPerSec = 0;
  t.ring.regenPerSec = 0;
  return t;
}

describe('prediction with the hold point moved', () => {
  it.each(HERO_IDS)(
    '%s: walking into the moved platform, and over the old spot, matches every tick',
    (id: HeroId) => {
      const w = new World({ seed: 1, tuning: quietTuning() });
      w.addHero('a', 'A', id);
      w.start(0, 'waves', true, 'field');
      (w as unknown as { moveHold(p: { x: number; z: number }): void }).moveHold(HOLD);
      const h = w.heroes.get('a')!;
      h.x = 20;
      h.z = 0.3;
      const p = new Predictor();
      p.setHero(id);
      p.setHold(HOLD.x, HOLD.z);
      p.setObstacles(w.obstacles);
      p.reset(h.x, h.z);
      let now = 0;
      // West into the platform, then on across the map centre (open ground now), then back.
      const moves = [...Array(50).fill(-1), ...Array(40).fill(1)];
      moves.forEach((mx, i) => {
        const seq = i + 1;
        const inp: InputMessage = {
          seq,
          attack: false,
          qHeld: false,
          moveX: mx,
          moveZ: 0,
          aimX: 0,
          aimZ: 20,
          cast: 'none',
        };
        now += TICK_MS;
        w.setInput('a', inp, now);
        w.step(now);
        p.applyInput(seq, mx, 0, 'none', 0, 20);
        expect(p.x, `x after input ${seq}`).toBeCloseTo(h.x, 6);
        expect(p.z, `z after input ${seq}`).toBeCloseTo(h.z, 6);
      });
      // It was stopped by the platform (not walking through to the centre) at least once.
      expect(Math.hypot(h.x - HOLD.x, h.z - HOLD.z)).toBeGreaterThanOrEqual(TUNING.ring.holdRadius - 1e-6);
    },
  );
});
