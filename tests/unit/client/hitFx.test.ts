import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { HitFx, hpDropped } from '../../../client/src/render/hitFx';
import type { Emitter } from '../../../client/src/render/zoneFx';

function counter(): Emitter & { n: number } {
  const c = {
    n: 0,
    emit: () => {
      c.n++;
    },
  };
  return c;
}

const H = TUNING.client.hitFx;

describe('hit effects (1g.1)', () => {
  it('a drop in HP is a hit; a heal, no change or a first sighting is not', () => {
    expect(hpDropped(100, 90)).toBe(true);
    expect(hpDropped(90, 100)).toBe(false);
    expect(hpDropped(90, 90)).toBe(false);
    expect(hpDropped(90, 90 - 1e-6)).toBe(false);
    expect(hpDropped(undefined, 50)).toBe(false);
  });

  it('each burst has its own particle count', () => {
    const p = counter();
    const fx = new HitFx(p, Math.random);
    fx.beginFrame(1, false);
    fx.enemyHit(0, 0);
    expect(p.n).toBe(H.enemyHit);
    fx.death(0, 0);
    expect(p.n).toBe(H.enemyHit + H.death);
    fx.spawn(0, 0);
    expect(p.n).toBe(H.enemyHit + H.death + H.spawn);
    fx.heroHit(0, 0);
    expect(p.n).toBe(H.enemyHit + H.death + H.spawn + H.heroHit);
  });

  it('at most maxPerFrame bursts a frame, so a big combo cannot flood the pool', () => {
    const p = counter();
    const fx = new HitFx(p, Math.random);
    fx.beginFrame(1, false);
    for (let i = 0; i < 200; i++) fx.enemyHit(i, 0);
    expect(p.n).toBe(H.maxPerFrame * H.enemyHit);
    // A new frame has a new budget.
    fx.beginFrame(1, false);
    fx.death(0, 0);
    expect(p.n).toBe(H.maxPerFrame * H.enemyHit + H.death);
  });

  it('Low scales the counts down (at least one particle)', () => {
    const p = counter();
    const fx = new HitFx(p, Math.random);
    fx.beginFrame(TUNING.client.fxScale.low, false);
    fx.death(0, 0);
    expect(p.n).toBe(Math.round(H.death * TUNING.client.fxScale.low));
    p.n = 0;
    fx.beginFrame(0.01, false);
    fx.enemyHit(0, 0);
    expect(p.n).toBe(1);
  });

  it('nothing while paused', () => {
    const p = counter();
    const fx = new HitFx(p, Math.random);
    fx.beginFrame(1, true);
    fx.enemyHit(0, 0);
    fx.death(0, 0);
    fx.spawn(0, 0);
    fx.heroHit(0, 0);
    expect(p.n).toBe(0);
  });
});
