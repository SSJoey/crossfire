import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { Particles } from '../../../client/src/render/particles';

function puff(p: Particles, life = 1, x = 0): void {
  p.emit(x, 1, 0, 0, 1, 0, life, 0xffffff, 0.5, 0, 0);
}

describe('combo particles (1c.2)', () => {
  it('per-tier caps come from tuning, High ≥ Medium ≥ Low', () => {
    const c = TUNING.client.combo.particles;
    expect(c.high).toBeGreaterThanOrEqual(c.medium);
    expect(c.medium).toBeGreaterThanOrEqual(c.low);
    expect(c.low).toBeGreaterThan(0);
  });

  it('never holds more than its cap; the oldest particle is overwritten', () => {
    const p = new Particles(4, null);
    for (let i = 0; i < 5; i++) puff(p, 1 + i, i);
    expect(p.alive()).toBe(4);
    // Slot 0 now holds the fifth particle.
    expect(p.lifeAt(0)).toBeCloseTo(5, 9);
    expect(p.xAt(0)).toBeCloseTo(4, 9);
    expect(p.lifeAt(1)).toBeCloseTo(2, 9);
  });

  it('expired particles stop drawing', () => {
    const p = new Particles(8, null);
    puff(p, 0.1);
    puff(p, 1);
    p.update(0.2);
    expect(p.alive()).toBe(1);
    expect(p.alphaAt(0)).toBe(0);
    expect(p.alphaAt(1)).toBeGreaterThan(0);
    p.update(1);
    expect(p.alive()).toBe(0);
  });

  it('moves with velocity, gravity and drag, and dt 0 (paused) changes nothing', () => {
    const p = new Particles(2, null);
    p.emit(0, 1, 0, 2, 0, 0, 1, 0xffffff, 0.5, 0, 0);
    p.update(0.1);
    expect(p.xAt(0)).toBeCloseTo(0.2, 6);
    const x = p.xAt(0);
    const life = p.lifeAt(0);
    p.update(0);
    expect(p.xAt(0)).toBe(x);
    expect(p.lifeAt(0)).toBe(life);
  });

  it('lowering the cap drops the particles above it; raising it never passes the size', () => {
    const p = new Particles(6, null);
    for (let i = 0; i < 6; i++) puff(p);
    p.setCap(2);
    expect(p.cap).toBe(2);
    expect(p.alive()).toBe(2);
    for (let i = 0; i < 5; i++) puff(p);
    expect(p.alive()).toBe(2);
    p.setCap(100);
    expect(p.cap).toBe(6);
  });

  it('clear() empties the pool', () => {
    const p = new Particles(3, null);
    puff(p);
    puff(p);
    p.clear();
    expect(p.alive()).toBe(0);
  });
});

describe('casters cheer on a fuse (1c.2)', () => {
  it('the Cheer clip is in the shipped hero clip set', async () => {
    const { HERO_CLIP, HERO_CLIPS } = await import('../../../client/src/render/clips');
    expect(HERO_CLIP.cheer).toBe('Cheer');
    expect(HERO_CLIPS).toContain('Cheer');
  });
});
