import { describe, expect, it } from 'vitest';
import { stepHero } from '@crossfire/shared/rules/movement';
import { TUNING } from '@crossfire/shared/tuning';
import { PULL_KINDS } from '@crossfire/shared/types';
import {
  ampText,
  boxLabel,
  canSendR,
  crateSlotView,
  crateTagText,
  pickupBanner,
  pullLineOn,
  turretRingFrac,
} from '../../../client/src/hud/crate';
import { debugCrateKey } from '../../../client/src/input/cast';
import { Predictor } from '../../../client/src/net/prediction';

const DT = 1 / TUNING.tickHz;
const SPEED = TUNING.heroes.ember.speed;

describe('stage 3d: the Crate slot', () => {
  it('names the four new crates in the slot', () => {
    expect(crateSlotView('magnet', '', 0).label).toBe('Magnet');
    expect(crateSlotView('turret', '', 0).label).toBe('Sentry turret');
    expect(crateSlotView('rockets', '', 0).label).toBe('Rocket launcher');
    expect(crateSlotView('amphetamines', '', 0).label).toBe('Amphetamines');
  });

  it('an armed magnet waits for a click on a target', () => {
    expect(crateSlotView('', 'magnet', 0)).toEqual({
      label: 'Magnet: click a target',
      armed: true,
      attack: 'Magnet',
    });
  });

  it('armed rockets show the shots left', () => {
    expect(crateSlotView('', 'rockets', 3)).toEqual({
      label: 'Rockets, 3 left',
      armed: true,
      attack: 'Rocket',
    });
  });

  it('amphetamines text rounds up and is empty when off', () => {
    expect(ampText(8)).toBe('Amphetamines 8 s');
    expect(ampText(0.1)).toBe('Amphetamines 1 s');
    expect(ampText(0)).toBe('');
  });

  it('tags, box labels and banners', () => {
    expect(crateTagText('rockets')).toBe(`Rocket launcher, ${TUNING.pickups.rockets.shots} shots`);
    expect(crateTagText('magnet')).toBe('Magnet');
    expect(boxLabel('magnet')).toBe('MAGNET');
    expect(boxLabel('turret')).toBe('TURRET');
    expect(boxLabel('rockets')).toBe('ROCKETS');
    expect(boxLabel('amphetamines')).toBe('AMPS');
    expect(pickupBanner('amphetamines')).toBe('Amphetamines: run 30% faster for 8 s. Press R.');
  });

  it('R is sent for the new crates, never with a magnet or rockets armed', () => {
    for (const c of ['magnet', 'turret', 'rockets', 'amphetamines'])
      expect(canSendR('standing', c, '')).toBe(true);
    expect(canSendR('standing', 'gun', 'magnet')).toBe(false);
    expect(canSendR('standing', 'gun', 'rockets')).toBe(false);
    expect(canSendR('standing', 'gun', 'rocket')).toBe(false);
  });
});

describe('stage 3d: looks', () => {
  it('the magnet line shows only while pulling a known kind', () => {
    expect(pullLineOn(PULL_KINDS.none)).toBe(false);
    expect(pullLineOn(PULL_KINDS.hero)).toBe(true);
    expect(pullLineOn(PULL_KINDS.crate)).toBe(true);
    expect(pullLineOn(PULL_KINDS.enemy)).toBe(true);
    expect(pullLineOn(7)).toBe(false);
  });

  it("the turret's ring runs down from full to empty over its 15 s", () => {
    expect(turretRingFrac(15)).toBe(1);
    expect(turretRingFrac(7.5)).toBeCloseTo(0.5, 9);
    expect(turretRingFrac(0)).toBe(0);
    expect(turretRingFrac(99)).toBe(1);
    expect(turretRingFrac(-1)).toBe(0);
  });
});

describe('stage 3d: debug crate keys', () => {
  it('Shift+5 to 8 drop the four new crates, only in debug mode', () => {
    expect(debugCrateKey('Digit5', true, true)).toBe('magnet');
    expect(debugCrateKey('Digit6', true, true)).toBe('turret');
    expect(debugCrateKey('Digit7', true, true)).toBe('rockets');
    expect(debugCrateKey('Digit8', true, true)).toBe('amphetamines');
    expect(debugCrateKey('Digit5', true)).toBe('gun');
    expect(debugCrateKey('Digit5', false, true)).toBeNull();
  });
});

describe('stage 3d: prediction reads amphetamines', () => {
  it('walks x1.3 while ampT runs, like the server', () => {
    const p = new Predictor();
    p.reset(5, 0);
    p.setAmp(4);
    p.applyInput(1, 1, 0);
    const pos = { x: 5, z: 0 };
    stepHero(pos, 1, 0, SPEED * 1.3, DT);
    expect(p.x).toBeCloseTo(pos.x, 6);
    p.setAmp(0);
    p.applyInput(2, 1, 0);
    stepHero(pos, 1, 0, SPEED, DT);
    expect(p.x).toBeCloseTo(pos.x, 6);
  });
});
