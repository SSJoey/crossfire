import { stepRevive, type ReviveHero } from '@crossfire/shared/rules/revive';
import { TUNING, type Tuning } from '@crossfire/shared/tuning';

export const DT = 1 / TUNING.tickHz;

export function hero(id: string, x = 0, z = 0, patch: Partial<ReviveHero> = {}): ReviveHero {
  return {
    id,
    x,
    z,
    status: 'standing',
    hp: 400,
    maxHp: 400,
    bleedOut: 0,
    reviveProgress: 0,
    canRevive: true,
    ...patch,
  };
}

export function runRevive(heroes: ReviveHero[], seconds: number): void {
  const ticks = Math.round(seconds / DT);
  for (let i = 0; i < ticks; i++) stepRevive(heroes, DT);
}

/**
 * Switches every hero aura off (stage 1d.3) in a test tuning, so tests written before the
 * auras keep their exact numbers. The aura tests turn them back on.
 */
export function auraOff(t: Tuning): Tuning {
  // Kindling's burn comes from a hit by an ally in range: a zero radius keeps it to a shared spot.
  t.heroes.ember.aura.radius = 0;
  t.heroes.ember.aura.dps = 0;
  t.heroes.bastion.aura.damageTakenMul = 1;
  t.heroes.tide.aura.regenPerSec = 0;
  t.heroes.gale.aura.attackRateMul = 1;
  // Stage 2c: the four new auras (stage H2: their new numbers).
  t.heroes.brand.aura.burningBonus = 0;
  t.heroes.brand.aura.otherBonus = 0;
  t.heroes.quarry.aura.xpBonus = 0;
  t.heroes.surge.aura.cooldownRateMul = 1;
  t.heroes.zephyr.aura.pierceFrac = 0;
  return t;
}

/**
 * Switches XP off (stage 2d) in a test tuning, so tests written before levels keep every hero at
 * level 1 however many enemies they kill. The level tests turn it back on.
 */
export function xpOff(t: Tuning): Tuning {
  t.xp.kill = {
    rusher: 0,
    ranged: 0,
    brute: 0,
    boss: 0,
    shield: 0,
    archer: 0,
    assassin: 0,
    revenant: 0,
    priest: 0,
    mortarMage: 0,
  };
  t.xp.combo = 0;
  t.xp.perHealHp = 0;
  t.xp.revive = 0;
  t.xp.perSoakHp = 0;
  return t;
}

/**
 * Switches the stage 3b citadel powers off in a test tuning (no Firebolts, no Stone ward, no
 * Spring, no Gale pulse), so the stage 3a citadel tests keep their exact numbers whatever heroes
 * they place. The overcharge is left as it is (the 3a tests never press G).
 */
export function citadelPowersOff(t: Tuning): Tuning {
  const p = t.citadel.powers;
  p.fire.targets = [0, 0];
  p.earth.damageTakenMul = [1, 1];
  p.earth.slowFrac = 0;
  p.water.repairPerSec = [0, 0];
  p.water.healPerSec = [0, 0];
  p.air.knockback = 0;
  return t;
}
