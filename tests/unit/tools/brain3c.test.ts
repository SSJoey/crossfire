/**
 * Stage 3c: bots on the gate map (NOTES.md 2026-11-21, "Stage 3c planning").
 */
import { describe, expect, it } from 'vitest';
import { mapLayout, outsideWall } from '@crossfire/shared/rules/maps';
import { TUNING } from '@crossfire/shared/tuning';
import { decide, type BotView } from '../../../server/src/bots/brain';
import { World } from '../../../server/src/sim/world';
import { quietTuning } from '../server/sim1d';

const TICK_MS = 1000 / TUNING.tickHz;

describe('bots on Three gates', () => {
  for (const deg of [0, 60, 90, 180, 300])
    it(`a bot left outside the wall at ${deg}° gets back in through a gate`, () => {
      const t = quietTuning();
      const w = new World({ seed: 1, tuning: t });
      w.addHero('b', 'b', 'ember');
      w.start(0, 'waves', false, 'gates');
      const m = mapLayout('gates', t);
      const h = w.heroes.get('b')!;
      const a = (deg * Math.PI) / 180;
      h.x = Math.cos(a) * 31;
      h.z = Math.sin(a) * 31;
      const v: BotView = {
        meId: 'b',
        heroes: [],
        enemies: [],
        timeSec: 0,
        seed: 1,
        chasing: false,
        map: 'gates',
      };
      let now = 0;
      for (let i = 0; i < 25 * 20 && outsideWall(m, h.x, h.z); i++) {
        v.heroes = [
          {
            id: 'b',
            x: h.x,
            z: h.z,
            status: h.status,
            hero: 'ember',
            hp: h.hp,
            maxHp: h.maxHp,
            qCd: 0,
            eCd: 0,
            level: 1,
            uCd: 0,
          },
        ];
        v.timeSec = i / 20;
        const { chasing, ...c } = decide(v, t);
        v.chasing = chasing;
        now += TICK_MS;
        w.setInput('b', { seq: i + 1, ...c, cast: 'none', qHeld: false }, now);
        w.step(now);
      }
      expect(outsideWall(m, h.x, h.z)).toBe(false);
    });

  it('without a map in the view, a bot reads Open field (no wall)', () => {
    const v: BotView = {
      meId: 'b',
      heroes: [
        {
          id: 'b',
          x: 31,
          z: 0,
          status: 'standing',
          hero: 'ember',
          hp: 400,
          maxHp: 400,
          qCd: 0,
          eCd: 0,
          level: 1,
          uCd: 0,
        },
      ],
      enemies: [],
      timeSec: 0,
      seed: 1,
      chasing: false,
    };
    const c = decide(v, TUNING);
    // Straight home, as today.
    expect(c.moveX).toBeCloseTo(-1, 5);
    expect(c.moveZ).toBeCloseTo(0, 5);
  });
});
