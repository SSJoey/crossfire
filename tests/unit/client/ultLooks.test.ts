/** Stage H4v: the ultimate looks' timing and what they draw (no canvas: untextured). */
import { TUNING } from '@crossfire/shared/tuning';
import { describe, expect, it } from 'vitest';
import {
  arrivalSec,
  domeScale,
  flashAlpha,
  frostRadius,
  infernoRise,
  pillarRise,
  sinkFrac,
} from '../../../client/src/render/ultLooks/timeline';
import { UltMesh } from '../../../client/src/render/ults';
import { UltLooks } from '../../../client/src/render/ultLooks/ultLooks';

const U = TUNING.ultimates;
const K = TUNING.client.ultLooks;

describe('ultimate look timing', () => {
  it('the screen flashes are JCCJ 2026-12-04: Meteor 0.5, Freeze 0.4 and 0.35, Jet stream 0.3', () => {
    expect(K.meteor.flashPeak).toBe(0.5);
    expect(K.freeze.flashPeak).toBe(0.4);
    expect(K.freeze.shatterPeak).toBe(0.35);
    expect(K.jet.flashPeak).toBe(0.3);
  });
  it('a flash starts at its peak and is gone at its end', () => {
    expect(flashAlpha(0, 0.5, 0.5)).toBe(0.5);
    expect(flashAlpha(0.25, 0.5, 0.5)).toBeCloseTo(0.25, 9);
    expect(flashAlpha(0.5, 0.5, 0.5)).toBe(0);
    expect(flashAlpha(-1, 0.5, 0.5)).toBe(0);
  });
  it('the Meteor falls in its last 0.35 s, inside the 1.5 s warning', () => {
    expect(TUNING.client.ult.meteorFallSec).toBe(0.35);
    expect(TUNING.client.ult.meteorFallSec).toBeLessThan(U.meteor.delaySec);
  });
  it('frost reaches the real 7 m in 0.45 s', () => {
    expect(frostRadius(0)).toBe(0);
    expect(frostRadius(K.freeze.spreadSec)).toBeCloseTo(U.freeze.radius, 9);
    expect(frostRadius(9)).toBeCloseTo(U.freeze.radius, 9);
  });
  it('the dome rises in 0.35 s with a small overshoot', () => {
    expect(domeScale(0)).toBeLessThan(0.2);
    expect(Math.max(...[0.2, 0.25, 0.3].map(domeScale))).toBeGreaterThan(1);
    expect(domeScale(K.dome.riseSec)).toBeCloseTo(1, 9);
  });
  it('Inferno rises in 0.4 s', () => {
    expect(infernoRise(0)).toBe(0);
    expect(infernoRise(0.4)).toBe(1);
  });
  it('pillar i has fully risen exactly when the server makes it solid', () => {
    const r = U.rampart;
    for (let i = 0; i < r.pillars; i++) {
      const solidAt = r.riseSec + i * r.riseEverySec;
      expect(pillarRise(i * r.riseEverySec, i)).toBe(0);
      expect(pillarRise(solidAt - 0.05, i)).toBeLessThan(1);
      expect(pillarRise(solidAt, i)).toBeCloseTo(1, 9);
    }
  });
  it('a pillar sinks over 0.8 s', () => {
    expect(sinkFrac(0)).toBe(1);
    expect(sinkFrac(0.4)).toBeCloseTo(0.5, 9);
    expect(sinkFrac(0.8)).toBe(0);
  });
  it('a wave reaches farther allies later, never later than its own length', () => {
    expect(arrivalSec(0, 8, 0.9)).toBe(0);
    expect(arrivalSec(4, 8, 0.9)).toBeCloseTo(0.45, 9);
    expect(arrivalSec(20, 8, 0.9)).toBeCloseTo(0.9, 9);
  });
});

const make = () => {
  const p = { n: 0, emit: () => void p.n++ };
  const shakes: number[] = [];
  const rings: number[] = [];
  const looks = new UltLooks(null, {
    particles: p,
    pulses: { fire: (_x, _z, _c, _r0, r1) => void rings.push(r1) },
    lights: { flash: () => {} },
    shake: (a) => void shakes.push(a),
  });
  const run = (sec: number) => {
    for (let t = 0; t < sec; t += 0.05) {
      looks.begin();
      looks.end(0.05, t);
    }
  };
  return { looks, p, shakes, rings, run };
};

describe('ultimate looks', () => {
  it('a Meteor impact flashes, shakes, rings to 5 m and leaves a crater that goes', () => {
    const { looks, shakes, rings, run } = make();
    looks.meteorImpact(0, 0);
    expect(looks.screen).toBe(0.5);
    expect(shakes).toContain(K.meteor.shake);
    expect(rings).toContain(U.meteor.radius);
    expect(looks.counts().craters).toBe(1);
    run(K.meteor.craterSec + 0.2);
    expect(looks.counts().craters).toBe(0);
    expect(looks.screen).toBe(0);
  });
  it('particles follow the tier factor', () => {
    const high = make();
    high.looks.meteorImpact(0, 0);
    const low = make();
    low.looks.setScale(0.25);
    low.looks.meteorImpact(0, 0);
    expect(low.p.n).toBeLessThan(high.p.n / 2);
    expect(low.p.n).toBeGreaterThan(0);
  });
  it('Freeze: frost, a flash, and a second flash only if something was iced', () => {
    const empty = make();
    empty.looks.freeze(0, 0);
    expect(empty.looks.screen).toBe(0.4);
    empty.run(U.freeze.freezeSec - 0.1);
    expect(empty.looks.screen).toBe(0);
    empty.run(0.15);
    expect(empty.looks.screen).toBe(0);

    const one = make();
    one.looks.freeze(0, 0);
    one.looks.begin();
    one.looks.ice(1, 0, 1);
    one.looks.end(0.05, 0);
    expect(one.looks.counts().ice).toBe(1);
    one.looks.shatter(1, 0);
    expect(one.looks.counts().shatters).toBe(1);
    // The second flash, as the freeze ends.
    one.run(U.freeze.freezeSec - 0.15);
    expect(one.looks.screen).toBe(0);
    one.run(0.15);
    expect(one.looks.screen).toBeGreaterThan(0);
    expect(one.looks.screen).toBeLessThanOrEqual(0.35);
  });
  it('High tide: a column on the revived once the wave gets there, plus signs on the healed', () => {
    const { looks, run } = make();
    looks.highTide(0, 0);
    looks.revived(4, 0, 0, 0);
    looks.healed(0, 4, 0, 0);
    expect(looks.counts().columns).toBe(0);
    run(0.6);
    expect(looks.counts().columns).toBe(1);
    expect(looks.counts().plus).toBeGreaterThan(0);
    run(3);
    expect(looks.counts()).toMatchObject({ columns: 0, plus: 0 });
  });
  it('Jet stream: a beam at the caster, a swirl per reset ally', () => {
    const { looks, run } = make();
    looks.jetStream(0, 0);
    looks.reset(3, 0, 0, 0);
    looks.reset(0, 5, 0, 0);
    expect(looks.screen).toBe(0.3);
    run(0.8);
    expect(looks.counts().swirls).toBe(2);
    run(3);
    expect(looks.counts()).toMatchObject({ columns: 0, swirls: 0 });
  });
  it('a dome hit lands on the dome, on the side it came from', () => {
    const { looks } = make();
    looks.domeHit(0, 0, 20, 0);
    expect(looks.lastDomeHit.x).toBeCloseTo(U.fortress.radius, 9);
    expect(looks.lastDomeHit.z).toBeCloseTo(0, 9);
    expect(looks.counts().sparks).toBe(1);
  });
  it('knows who stands in a ring of fire this frame', () => {
    const { looks } = make();
    looks.begin();
    looks.inferno(0, 0, 1);
    expect(looks.inInferno(U.inferno.radius - 0.1, 0)).toBe(true);
    expect(looks.inInferno(U.inferno.radius + 0.1, 0)).toBe(false);
    looks.begin();
    expect(looks.inInferno(0, 0)).toBe(false);
  });
  it('Inferno and Flurry are drawn only in frames that ask for them', () => {
    const { looks } = make();
    looks.begin();
    looks.inferno(0, 0, 1);
    looks.flurry(1, 0, 5, 0);
    looks.end(0.05, 0);
    expect(looks.counts()).toMatchObject({ inferno: 1, flurry: 1 });
    looks.begin();
    looks.end(0.05, 0.05);
    expect(looks.counts()).toMatchObject({ inferno: 0, flurry: 0 });
  });
  it('a pillar sinks after it goes; a paused frame holds everything; clear ends it all', () => {
    const { looks, run } = make();
    looks.pillarSink(0, 0);
    looks.meteorImpact(0, 0);
    looks.begin();
    looks.end(0, 0);
    expect(looks.counts().sinking).toBe(1);
    expect(looks.screen).toBe(0.5);
    run(0.85);
    expect(looks.counts().sinking).toBe(0);
    looks.meteorImpact(0, 0);
    looks.clear();
    expect(looks.counts()).toMatchObject({ craters: 0, sinking: 0, columns: 0, ice: 0 });
    expect(looks.screen).toBe(0);
  });
});

describe('placed ultimates', () => {
  const p = { n: 0, emit: () => void p.n++ };
  it('a Meteor mark warns on its real radius; the rock falls only at the end', () => {
    const m = new UltMesh(null);
    m.show('meteor', 1, 2);
    m.update(U.meteor.delaySec, 0, 0.05, p, 1);
    expect(m.parts()).toEqual(['ring', 'fill', 'ticks', 'tele', 'cross']);
    expect(m.radius).toBe(U.meteor.radius);
    m.update(0.2, 1.3, 0.05, p, 1);
    expect(m.parts()).toContain('rock');
    expect(p.n).toBeGreaterThan(0);
  });
  it('a Fortress dome: dome, shell and ground ring on its real radius', () => {
    const m = new UltMesh(null);
    m.show('fortress', 0, 0);
    m.update(U.fortress.durationSec - 1, 1, 0.05, p, 1);
    expect(m.parts()).toEqual(['ring', 'dome', 'shell']);
    expect(m.radius).toBe(U.fortress.radius);
  });
  it('a pillar: the marker, then the stone rising in its turn, whole once solid', () => {
    const m = new UltMesh(null);
    m.show('pillar', 0, 0);
    m.index = 5;
    const left = (age: number) => U.rampart.durationSec - age;
    m.update(left(0.1), 0, 0.05, p, 1);
    expect(m.parts()).toEqual(['ring']);
    expect(m.update(left(0.65), 0, 0.05, p, 1)).toBe(true);
    expect(m.parts()).toEqual(['ring', 'pillar', 'rune']);
    expect(m.risen).toBeLessThan(1);
    expect(m.update(left(0.7), 0, 0.05, p, 1)).toBe(false);
    m.setSolid(true);
    m.update(left(1.2), 0, 0.05, p, 1);
    expect(m.risen).toBe(1);
  });
});
