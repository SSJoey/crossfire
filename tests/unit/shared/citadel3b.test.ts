/**
 * Stage 3b: the citadel powers' pure rules (NOTES.md 2026-11-21, "Stage 3b planning").
 */
import { describe, expect, it } from 'vitest';
import { CITADEL_POWERS, ELEMENT_IDS, type HeroId } from '@crossfire/shared/heroes';
import { strongestSlow } from '@crossfire/shared/rules/abilities';
import {
  CITADEL_ID,
  canOvercharge,
  elementTiers,
  firePick,
  powerInterval,
  stepPowerTimer,
  surfaceDist,
  tierOf,
  wardMul,
  type FireCandidate,
} from '@crossfire/shared/rules/citadel';
import { sanitizeInput } from '@crossfire/shared/rules/validation';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';

const R = TUNING.ring.holdRadius;
const P = TUNING.citadel.powers;
const O = TUNING.citadel.overcharge;

function team(...hs: [HeroId, HeroStatus?][]) {
  return hs.map(([heroId, status]) => ({ heroId, status: status ?? 'standing' }));
}

describe('the starting values (JCCJ, 2026-11-21)', () => {
  it('match the approved table', () => {
    expect(P.fire).toMatchObject({
      range: 10,
      intervalSec: 1,
      targets: [1, 2],
      damage: 20,
      burnDps: 4,
      burnSec: 2,
    });
    expect(P.earth).toMatchObject({ damageTakenMul: [0.8, 0.65], slowFrac: 0.3, slowSec: 1.5 });
    expect(P.water).toMatchObject({ repairPerSec: [4, 8], healPerSec: [4, 8], radius: 4 });
    expect(P.air).toMatchObject({ intervalSec: [20, 12], radius: 4, knockback: 4 });
    expect(O).toMatchObject({ range: 3, cooldownSec: 45 });
    expect(O.fire).toMatchObject({ width: 3, durationSec: 5, dps: 15 });
    expect(O.earth).toMatchObject({ radius: 6, rootSec: 2 });
    expect(O.water).toMatchObject({ repairFrac: 0.15, healFrac: 0.25, radius: 4 });
    expect(O.air).toMatchObject({ radius: 8, knockback: 6 });
  });

  it('every element has a power name', () => {
    for (const el of ELEMENT_IDS) expect(CITADEL_POWERS[el].name.length).toBeGreaterThan(0);
    expect(CITADEL_POWERS.fire.name).toBe('Firebolts');
    expect(CITADEL_POWERS.earth.name).toBe('Stone ward');
    expect(CITADEL_POWERS.water.name).toBe('Spring');
    expect(CITADEL_POWERS.air.name).toBe('Gale pulse');
  });
});

describe('tiers', () => {
  it('none standing = 0, one = 1, two or more = 2', () => {
    expect(tierOf(elementTiers(team()), 'fire')).toBe(0);
    expect(tierOf(elementTiers(team(['ember'])), 'fire')).toBe(1);
    expect(tierOf(elementTiers(team(['ember'], ['brand'])), 'fire')).toBe(2);
    expect(tierOf(elementTiers(team(['ember'], ['ember'], ['brand'])), 'fire')).toBe(2);
  });

  it('duplicates of one hero count', () => {
    expect(tierOf(elementTiers(team(['tide'], ['tide'])), 'water')).toBe(2);
  });

  it('downed and dead heroes do not count', () => {
    const tiers = elementTiers(
      team(['ember', 'downed'], ['brand', 'dead'], ['bastion'], ['quarry', 'downed']),
    );
    expect(tierOf(tiers, 'fire')).toBe(0);
    expect(tierOf(tiers, 'earth')).toBe(1);
  });

  it('each element is kept apart', () => {
    const tiers = elementTiers(team(['ember'], ['bastion'], ['quarry'], ['gale'], ['zephyr'], ['gale']));
    expect(tierOf(tiers, 'fire')).toBe(1);
    expect(tierOf(tiers, 'earth')).toBe(2);
    expect(tierOf(tiers, 'water')).toBe(0);
    expect(tierOf(tiers, 'air')).toBe(2);
  });

  it('fits in one byte', () => {
    const all = elementTiers(
      team(
        ...(['ember', 'brand', 'bastion', 'quarry', 'tide', 'surge', 'gale', 'zephyr'] as HeroId[]).map(
          (h) => [h] as [HeroId],
        ),
      ),
    );
    expect(all).toBeGreaterThanOrEqual(0);
    expect(all).toBeLessThanOrEqual(255);
    for (const el of ELEMENT_IDS) expect(tierOf(all, el)).toBe(2);
  });
});

describe('the overcharge check', () => {
  const near = R + 1;
  it('a standing hero within 3 m of the wall, cooldown run out, citadel up', () => {
    expect(canOvercharge('standing', near, 0, 0, true)).toBe(true);
    expect(canOvercharge('standing', 0, R + O.range, 0, true)).toBe(true);
  });

  it('refused out of range', () => {
    expect(canOvercharge('standing', R + O.range + 0.01, 0, 0, true)).toBe(false);
  });

  it('refused on cooldown', () => {
    expect(canOvercharge('standing', near, 0, 0.05, true)).toBe(false);
  });

  it('refused downed or dead', () => {
    expect(canOvercharge('downed', near, 0, 0, true)).toBe(false);
    expect(canOvercharge('dead', near, 0, 0, true)).toBe(false);
  });

  it('refused with the citadel off or fallen', () => {
    expect(canOvercharge('standing', near, 0, 0, false)).toBe(false);
  });
});

describe('Stone ward', () => {
  it('×1 off, ×0.80 at tier 1, ×0.65 at tier 2', () => {
    expect(wardMul(0)).toBe(1);
    expect(wardMul(1)).toBe(0.8);
    expect(wardMul(2)).toBe(0.65);
  });

  it('its slow is a second slot (stage H2: the zone slow and this): the strongest wins', () => {
    expect(strongestSlow(0.2, 1, 0.3)).toBe(0.3);
    expect(strongestSlow(0.5, 1, 0.3)).toBe(0.5);
    expect(strongestSlow(0, 0)).toBe(0);
  });
});

describe('surface distance', () => {
  it('is the distance to the wall', () => {
    expect(surfaceDist(R + 2, 0)).toBeCloseTo(2);
    expect(surfaceDist(0, -(R + 5))).toBeCloseTo(5);
  });
});

describe('Firebolts pick their targets', () => {
  const out = new Int32Array(4);
  function foe(x: number, z: number, onCitadel = true, alive = true): FireCandidate {
    return { x, z, targetId: onCitadel ? CITADEL_ID : 'hero', targetable: alive, hp: alive ? 10 : 0 };
  }

  it('only enemies attacking the citadel, within 10 m of the wall, nearest first', () => {
    const list = [foe(R + 8, 0), foe(R + 1, 0, false), foe(R + 3, 0), foe(R + 11, 0)];
    expect(firePick(list, list.length, 1, out)).toBe(1);
    expect(out[0]).toBe(2);
  });

  it('two targets at tier 2', () => {
    const list = [foe(R + 8, 0), foe(R + 3, 0), foe(R + 5, 0)];
    expect(firePick(list, list.length, 2, out)).toBe(2);
    expect([out[0], out[1]]).toEqual([1, 2]);
  });

  it('one at tier 2 if only one is attacking', () => {
    const list = [foe(R + 8, 0), foe(R + 3, 0, false)];
    expect(firePick(list, list.length, 2, out)).toBe(1);
    expect(out[0]).toBe(0);
  });

  it('none: no shot (and none at tier 0)', () => {
    expect(firePick([foe(R + 3, 0, false)], 1, 1, out)).toBe(0);
    expect(firePick([foe(R + 3, 0)], 1, 0, out)).toBe(0);
    expect(firePick([foe(R + 3, 0, true, false)], 1, 1, out)).toBe(0);
  });

  it('reads only the first `count` entries', () => {
    const list = [foe(R + 8, 0), foe(R + 3, 0)];
    expect(firePick(list, 1, 1, out)).toBe(1);
    expect(out[0]).toBe(0);
  });
});

describe('power timers', () => {
  const dt = 1 / TUNING.tickHz;
  it('intervals: Firebolts 1 s at both tiers, Gale 20 s and 12 s, 0 when off', () => {
    expect(powerInterval('fire', 1)).toBe(1);
    expect(powerInterval('fire', 2)).toBe(1);
    expect(powerInterval('air', 1)).toBe(20);
    expect(powerInterval('air', 2)).toBe(12);
    expect(powerInterval('air', 0)).toBe(0);
  });

  it('arming starts a fresh interval: ready after exactly that time', () => {
    let left = stepPowerTimer(Infinity, dt, 20);
    let ticks = 1;
    while (left > 1e-9) {
      left = stepPowerTimer(left, dt, 20);
      ticks++;
    }
    expect(ticks).toBe(Math.round(20 / dt));
  });

  it('going off resets it', () => {
    expect(stepPowerTimer(3, dt, 0)).toBe(Infinity);
    expect(stepPowerTimer(Infinity, dt, 12)).toBeCloseTo(12 - dt);
  });

  it('a tier change keeps the time left, capped at the new interval', () => {
    expect(stepPowerTimer(5, dt, 12)).toBeCloseTo(5 - dt);
    expect(stepPowerTimer(18, dt, 12)).toBeCloseTo(12 - dt);
  });

  it('never goes below 0 while it waits', () => {
    expect(stepPowerTimer(0, dt, 1)).toBe(0);
  });
});

describe("the cast id 'g'", () => {
  const base = { seq: 1, moveX: 0, moveZ: 0, aimX: 0, aimZ: 5, attack: false, revive: false, qHeld: false };
  it('is accepted', () => {
    expect(sanitizeInput({ ...base, cast: 'g' })?.cast).toBe('g');
  });
  it('look-alikes are refused', () => {
    for (const cast of ['G', ' g', 'g ', 'gg', 'overcharge'])
      expect(sanitizeInput({ ...base, cast })).toBeNull();
  });
});
