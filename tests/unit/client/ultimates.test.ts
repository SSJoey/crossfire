import { describe, expect, it } from 'vitest';
import { HERO_IDS, HEROES } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { inFlurry, ultBurst, ultSlotView, ultSound, ultToast } from '../../../client/src/hud/ultimates';
import { CastLatch } from '../../../client/src/input/cast';
import { isGameKey } from '../../../client/src/input/keys';
import { domeFade, markFill } from '../../../client/src/render/ults';
import { HERO_ANIM, HERO_CLIPS } from '../../../client/src/render/clips';
import { isHeroAct } from '../../../client/src/render/units';
import { SOUND_NAMES } from '../../../client/src/sound/recipes';

const U = TUNING.ultimates;
const K = TUNING.client.ult;

describe('Space casts the ultimate (2e.2)', () => {
  it('Space is a game key (no page scroll)', () => {
    expect(isGameKey('Space')).toBe(true);
  });

  it('a press is latched once and goes out as u when ready', () => {
    const c = new CastLatch();
    c.keyDown('Space', false);
    c.keyDown('Space', true);
    expect(c.take(true, true, false, true)).toBe('u');
    expect(c.take(true, true, false, true)).toBe('none');
    // Held: no second cast until it is released and pressed again.
    c.keyDown('Space', false);
    expect(c.take(true, true, false, true)).toBe('none');
    c.keyUp('Space');
    c.keyDown('Space', false);
    expect(c.take(true, true, false, true)).toBe('u');
  });

  it('a press while not ready is dropped, not kept for later', () => {
    const c = new CastLatch();
    c.keyDown('Space', false);
    expect(c.take(true, true, false, false)).toBe('none');
    expect(c.take(true, true, false, true)).toBe('none');
  });

  it('not standing drops it', () => {
    const c = new CastLatch();
    c.keyDown('Space', false);
    expect(c.take(false, true, false, true)).toBe('none');
    expect(c.take(true, true, false, true)).toBe('none');
  });

  it('order in one tick: Q, then E, then U, then R', () => {
    const c = new CastLatch();
    c.keyDown('KeyQ', false);
    c.keyUp('KeyQ');
    c.keyDown('KeyE', false);
    c.keyDown('Space', false);
    c.keyDown('KeyR', false);
    expect(c.take(true, true, true, true)).toBe('q');
    expect(c.take(true, true, true, true)).toBe('e');
    expect(c.take(true, true, true, true)).toBe('u');
    expect(c.take(true, true, true, true)).toBe('r');
    expect(c.take(true, true, true, true)).toBe('none');
  });

  it('cancel (blur) drops a latched Space', () => {
    const c = new CastLatch();
    c.keyDown('Space', false);
    c.cancel();
    expect(c.take(true, true, false, true)).toBe('none');
  });

  it('the old three-argument take never sends u (uReady defaults to false)', () => {
    const c = new CastLatch();
    c.keyDown('Space', false);
    expect(c.take(true, true, true)).toBe('none');
  });
});

describe('the ultimate slot (2e.2, JCCJ 2026-11-17: shown, locked below level 3)', () => {
  it('locked below the unlock level, with the "Lv 3" tag', () => {
    const v = ultSlotView(1, 0);
    expect(v.locked).toBe(true);
    expect(v.ready).toBe(false);
    expect(v.tag).toBe(`Lv ${U.unlockLevel}`);
    expect(ultSlotView(2, 0).locked).toBe(true);
  });

  it('ready at level 3 with no cooldown', () => {
    const v = ultSlotView(3, 0);
    expect(v.locked).toBe(false);
    expect(v.ready).toBe(true);
    expect(v.frac).toBe(0);
    expect(v.tag).toBe('');
  });

  it('cooling: the shade shrinks over the whole cooldown', () => {
    expect(ultSlotView(3, U.cooldownSec).frac).toBe(1);
    expect(ultSlotView(3, U.cooldownSec / 2).frac).toBeCloseTo(0.5, 6);
    expect(ultSlotView(3, 10).ready).toBe(false);
  });

  it('one shared result object (no allocation per frame)', () => {
    expect(ultSlotView(3, 0)).toBe(ultSlotView(1, 5));
  });
});

describe('the ultimate toast and sounds (2e.2)', () => {
  it('"Ana: Meteor" with the display name for every hero', () => {
    expect(ultToast('Ana', 'ember')).toBe('Ana: Meteor');
    for (const id of HERO_IDS) expect(ultToast('Bo', id)).toBe(`Bo: ${HEROES[id].ultimate}`);
  });

  it('every hero has its own ultimate sound, and each has a recipe name', () => {
    const seen = new Set<string>();
    for (const id of HERO_IDS) {
      const s = ultSound(id);
      expect(SOUND_NAMES, id).toContain(s);
      seen.add(s);
    }
    expect(seen.size).toBe(8);
    expect(SOUND_NAMES).toContain('ult.meteorHit');
  });

  it('the toast lasts as long as the level toast', () => {
    expect(K.toastSec).toBe(TUNING.client.levelUp.toastSec);
  });
});

describe('ultimate art (2e.2)', () => {
  it('every hero has a cast burst: a ring, sparks and a colour', () => {
    for (const id of HERO_IDS) {
      const b = ultBurst(id);
      expect(b.life, id).toBeGreaterThan(0);
      expect(b.r1, id).toBeGreaterThan(0);
      expect(b.sparks, id).toBeGreaterThanOrEqual(0);
      expect(b.color, id).toBeGreaterThan(0);
    }
  });

  it('the rings match the reach of each ultimate', () => {
    expect(ultBurst('quarry').r1).toBe(U.rampart.arcRadius);
    expect(ultBurst('tide').r1).toBe(U.highTide.radius);
    expect(ultBurst('zephyr').r1).toBe(U.jetStream.radius);
    expect(ultBurst('gale').r1).toBe(U.flurry.radius);
    expect(ultBurst('surge').r1).toBe(U.freeze.radius);
    expect(ultBurst('brand').r1).toBe(U.inferno.radius);
  });

  it('Rampart shakes the camera; Meteor shakes on impact, not on cast', () => {
    expect(ultBurst('quarry').shake).toBeGreaterThan(0);
    expect(ultBurst('ember').shake).toBe(0);
    expect(K.meteorShake).toBeGreaterThan(0);
  });

  it('the Meteor mark fills from 0 to 1 as it comes down', () => {
    expect(markFill(U.meteor.delaySec)).toBe(0);
    expect(markFill(U.meteor.delaySec / 2)).toBeCloseTo(0.5, 6);
    expect(markFill(0)).toBe(1);
    expect(markFill(-1)).toBe(1);
    expect(markFill(99)).toBe(0);
  });

  it('the Fortress dome is full, then fades over its last moment', () => {
    expect(domeFade(U.fortress.durationSec)).toBe(1);
    expect(domeFade(K.domeFadeSec / 2)).toBeCloseTo(0.5, 6);
    expect(domeFade(0)).toBe(0);
    expect(domeFade(Number.NaN)).toBe(0);
  });
});

describe('ultimate animation (2e.2: kept clips only)', () => {
  it("'u' is a hero act", () => {
    expect(isHeroAct('u')).toBe(true);
  });

  it('every hero has a kept clip for its ultimate', () => {
    for (const id of HERO_IDS) {
      expect(HERO_ANIM[id].u, id).toBeTruthy();
      expect(HERO_CLIPS, id).toContain(HERO_ANIM[id].u);
    }
  });
});

describe('Flurry on my own screen (stage H4b)', () => {
  it('only a standing Gale with the ultimate running holds the camera', () => {
    expect(inFlurry('gale', 'standing', 3)).toBe(true);
    expect(inFlurry('gale', 'standing', 0)).toBe(false);
    expect(inFlurry('gale', 'downed', 3)).toBe(false);
    expect(inFlurry('brand', 'standing', 3)).toBe(false);
  });
});
