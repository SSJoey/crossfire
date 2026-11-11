/** Stage 1f: aim assist on or off per player (the settings panel); the server applies it. */
import { describe, expect, it } from 'vitest';
import { Sim } from './sim1d';

describe('aim assist per player', () => {
  it('is on by default: a bolt snaps to an enemy near the aim line', () => {
    const s = new Sim([['a', 'ember']]);
    expect(s.hero('a').assist).toBe(true);
    s.pin(s.foe(11.5, 5)); // 0.29 rad off the aim line (+z), inside the 0.45 rad cone
    s.tick({ a: { attack: true } });
    const p = s.w.projectiles.items[0]!;
    expect(s.w.projectiles.count).toBe(1);
    expect(p.dirX).toBeGreaterThan(0.2);
  });

  it('off: the bolt flies along the aim line', () => {
    const s = new Sim([['a', 'ember']]);
    expect(s.w.setAssist('a', false)).toBe(true);
    s.pin(s.foe(11.5, 5));
    s.tick({ a: { attack: true } });
    const p = s.w.projectiles.items[0]!;
    expect(p.dirX).toBeCloseTo(0, 6);
    expect(p.dirZ).toBeCloseTo(1, 6);
  });

  it('off: a melee swing faces the aim point, not the enemy near the aim line', () => {
    const s = new Sim([['b', 'bastion']]);
    s.w.setAssist('b', false);
    s.foe(10.7, 1.8); // 0.37 rad off the aim line: assist would turn the swing toward it
    s.tick({ b: { attack: true, aimX: 10, aimZ: 5 } });
    expect(s.hero('b').facing).toBeCloseTo(0, 6);
  });

  it('off: gun shots fly along the aim line too', () => {
    const s = new Sim([['a', 'tide']]);
    s.w.setAssist('a', false);
    const a = s.hero('a');
    a.crate = 'gun';
    s.tick({ a: { cast: 'r' } });
    s.pin(s.foe(11.5, 5));
    s.tick({ a: { attack: true } });
    const p = s.w.projectiles.items[s.w.projectiles.count - 1]!;
    expect(p.gun).toBe(true);
    expect(p.dirX).toBeCloseTo(0, 6);
  });

  it('only the player who turned it off loses it', () => {
    const s = new Sim([
      ['a', 'ember'],
      ['b', 'ember'],
    ]);
    s.w.setAssist('a', false);
    expect(s.hero('b').assist).toBe(true);
    expect(s.w.setAssist('nobody', false)).toBe(false);
  });

  it('survives a new run (a setting, not run state)', () => {
    const s = new Sim([['a', 'ember']]);
    s.w.setAssist('a', false);
    s.w.start(s.now);
    expect(s.hero('a').assist).toBe(false);
  });
});
