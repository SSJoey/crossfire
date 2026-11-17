/**
 * Stage 2e.1: bots cast ultimates, one simple rule per hero (NOTES.md 2026-11-17, answer 2). Each
 * rule fires at level 3 with the cooldown ready, and never below level 3 or on cooldown.
 */
import { describe, expect, it } from 'vitest';
import type { HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { EnemyKind, HeroStatus } from '@crossfire/shared/types';
import { decide, type BotEnemy, type BotUnit, type BotView } from '../../../server/src/bots/brain';

function unit(id: string, x: number, z: number, hero: HeroId, more: Partial<BotUnit> = {}): BotUnit {
  return {
    id,
    x,
    z,
    status: 'standing' as HeroStatus,
    hero,
    hp: 400,
    maxHp: 400,
    // Q and E on cooldown, so only the ultimate can be the cast.
    qCd: 3,
    eCd: 3,
    level: 3,
    uCd: 0,
    ...more,
  };
}
function enemy(x: number, z: number, kind: EnemyKind = 'rusher'): BotEnemy {
  return { x, z, state: 'moving', kind };
}
function ring(n: number, cx: number, cz: number, r: number): BotEnemy[] {
  return Array.from({ length: n }, (_, i) =>
    enemy(cx + Math.cos((i / n) * Math.PI * 2) * r, cz + Math.sin((i / n) * Math.PI * 2) * r),
  );
}
function view(me: BotUnit, others: BotUnit[] = [], enemies: BotEnemy[] = []): BotView {
  return { meId: me.id, heroes: [me, ...others], enemies, timeSec: 0, seed: 1, chasing: false };
}
const cast = (v: BotView) => decide(v, TUNING).cast;

/** The rule fires as given, and holds below level 3 and on cooldown. */
function fires(make: (more: Partial<BotUnit>) => BotView): void {
  expect(cast(make({}))).toBe('u');
  expect(cast(make({ level: 2 }))).not.toBe('u');
  expect(cast(make({ uCd: 1 }))).not.toBe('u');
}

describe('bot brain: ultimates (stage 2e)', () => {
  it('Ember: Meteor on a pack of 6+ within the cast range, aimed at it', () => {
    fires((m) => view(unit('a', 0, 4, 'ember', m), [], ring(6, 0, 12, 1.5)));
    const c = decide(view(unit('a', 0, 4, 'ember'), [], ring(6, 0, 12, 1.5)), TUNING);
    expect(Math.hypot(c.aimX - 0, c.aimZ - 12)).toBeLessThan(2);
    expect(cast(view(unit('a', 0, 4, 'ember'), [], ring(5, 0, 12, 1.5)))).not.toBe('u');
  });

  it('Brand: Rampage with 3+ enemies within swing reach', () => {
    fires((m) => view(unit('a', 0, 4, 'brand', m), [], ring(3, 0, 4, 1.8)));
    expect(cast(view(unit('a', 0, 4, 'brand'), [], ring(2, 0, 4, 1.8)))).not.toBe('u');
  });

  it('Bastion: Fortress with 2+ allies within the dome and an enemy within 4 m', () => {
    const allies = [unit('b', 1, 4, 'ember'), unit('c', -1, 4, 'tide')];
    fires((m) => view(unit('a', 0, 4, 'bastion', m), allies, [enemy(0, 7)]));
    expect(cast(view(unit('a', 0, 4, 'bastion'), allies.slice(0, 1), [enemy(0, 7)]))).not.toBe('u');
    expect(cast(view(unit('a', 0, 4, 'bastion'), allies, [enemy(0, 9)]))).not.toBe('u');
  });

  it('Quarry: Earthquake with 15+ risen enemies inside the ring', () => {
    fires((m) => view(unit('a', 0, 4, 'quarry', m), [], ring(15, 0, 0, 15)));
    expect(cast(view(unit('a', 0, 4, 'quarry'), [], ring(14, 0, 0, 15)))).not.toBe('u');
    // Outside the ring they don't count.
    expect(cast(view(unit('a', 0, 4, 'quarry'), [], ring(20, 0, 0, 25)))).not.toBe('u');
  });

  it('Tide: High tide for a downed ally in range, or 2+ hurt heroes in range', () => {
    const downed = unit('b', 3, 4, 'ember', { status: 'downed', hp: 0 });
    fires((m) => view(unit('a', 0, 4, 'tide', m), [downed]));
    const hurt = [unit('b', 3, 4, 'ember', { hp: 150 }), unit('c', -3, 4, 'gale', { hp: 150 })];
    expect(cast(view(unit('a', 0, 4, 'tide'), hurt))).toBe('u');
    expect(cast(view(unit('a', 0, 4, 'tide'), hurt.slice(0, 1)))).not.toBe('u');
    const far = unit('b', 15, 4, 'ember', { status: 'downed', hp: 0 });
    expect(cast(view(unit('a', 0, 4, 'tide'), [far]))).not.toBe('u');
  });

  it('Surge: Maelstrom with 5+ enemies within its radius', () => {
    fires((m) => view(unit('a', 0, 4, 'surge', m), [], ring(5, 0, 4, 5)));
    expect(cast(view(unit('a', 0, 4, 'surge'), [], ring(4, 0, 4, 5)))).not.toBe('u');
  });

  it('Gale: Hurricane with 4+ enemies within its radius', () => {
    fires((m) => view(unit('a', 0, 4, 'gale', m), [], ring(4, 0, 4, 2.5)));
    expect(cast(view(unit('a', 0, 4, 'gale'), [], ring(3, 0, 4, 2.5)))).not.toBe('u');
  });

  it('Zephyr: Jet stream when 2+ heroes in range have both Q and E on cooldown', () => {
    fires((m) => view(unit('a', 0, 4, 'zephyr', m), [unit('b', 3, 4, 'ember')]));
    const ready = unit('b', 3, 4, 'ember', { qCd: 0 });
    expect(cast(view(unit('a', 0, 4, 'zephyr', { qCd: 0 }), [ready]))).not.toBe('u');
  });

  it('a downed bot never casts', () => {
    const me = unit('a', 0, 4, 'gale', { status: 'downed', hp: 0 });
    expect(cast(view(me, [], ring(6, 0, 4, 2)))).toBe('none');
  });

  it(`the ultimate's radii come from the tuning`, () => {
    expect(TUNING.ultimates.hurricane.radius).toBeGreaterThan(2.5);
    expect(TUNING.ultimates.maelstrom.radius).toBeGreaterThan(5);
  });
});
