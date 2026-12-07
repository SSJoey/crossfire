import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_KINDS } from '@crossfire/shared/types';
import {
  kindAt,
  slamFrac,
  summonCrossed,
  telegraphFrac,
  walkTimeScale,
} from '../../../client/src/render/enemyView';
import { BOSS_NAME, bossBarView, type BossBarEnemy } from '../../../client/src/hud/boss';
import { endScreenText, hostEndLine } from '../../../client/src/hud/end';

/** Stage 1e.2: the client side of the enemy kinds, the telegraph, the slam, the boss bar and the win. */

const BOSS = ENEMY_KINDS.indexOf('boss');
const RUSHER = ENEMY_KINDS.indexOf('rusher');

function foe(kind: number, hp: number, maxHp: number, state: BossBarEnemy['state'] = 'moving'): BossBarEnemy {
  return { kind, hp, maxHp, state };
}

describe('enemy kinds on the client (1e.2)', () => {
  it('maps the synced kind index to its name', () => {
    ENEMY_KINDS.forEach((k, i) => expect(kindAt(i)).toBe(k));
  });

  it('treats an unknown index as a rusher (never crashes on a bad patch)', () => {
    expect(kindAt(10)).toBe('rusher');
    expect(kindAt(255)).toBe('rusher');
    expect(kindAt(-1)).toBe('rusher');
    expect(kindAt(Number.NaN)).toBe('rusher');
  });

  it('scales the walk clip by the kind’s own base speed', () => {
    for (const k of ENEMY_KINDS) {
      const base = TUNING.enemies[k].speed;
      // At its base speed every kind walks at the same clip rate.
      expect(walkTimeScale(k, base)).toBeCloseTo(walkTimeScale('rusher', TUNING.enemies.rusher.speed), 6);
    }
    // A brute at the rusher's speed walks faster than its own base rate.
    expect(walkTimeScale('brute', TUNING.enemies.rusher.speed)).toBeGreaterThan(
      walkTimeScale('brute', TUNING.enemies.brute.speed),
    );
  });

  it('keeps the walk clip rate within 0.6–2', () => {
    expect(walkTimeScale('rusher', 0)).toBe(0.6);
    expect(walkTimeScale('rusher', 100)).toBe(2);
  });
});

describe('the spawn telegraph and the slam wind-up (1e.2)', () => {
  it('the telegraph fills from 0 to 1 over telegraphSec and clamps', () => {
    const T = TUNING.enemies.telegraphSec;
    expect(telegraphFrac(0)).toBe(0);
    expect(telegraphFrac(T / 2)).toBeCloseTo(0.5, 6);
    expect(telegraphFrac(T)).toBe(1);
    expect(telegraphFrac(T * 3)).toBe(1);
    expect(telegraphFrac(-1)).toBe(0);
  });

  it('the slam disc fills over the slam wind-up and clamps', () => {
    const W = TUNING.enemies.boss.slam.windupSec;
    expect(slamFrac(0)).toBe(0);
    expect(slamFrac(W / 4)).toBeCloseTo(0.25, 6);
    expect(slamFrac(W + 1)).toBe(1);
  });

  it('a boss summon shows once per threshold crossed', () => {
    // Thresholds 0.66 and 0.33 (tuning).
    expect(summonCrossed(1, 0.9)).toBe(0);
    expect(summonCrossed(0.7, 0.65)).toBe(1);
    expect(summonCrossed(0.65, 0.5)).toBe(0);
    expect(summonCrossed(0.5, 0.3)).toBe(1);
    // A big hit through both at once.
    expect(summonCrossed(0.9, 0.2)).toBe(2);
    // HP going up (never happens, but must not fire).
    expect(summonCrossed(0.2, 0.9)).toBe(0);
  });
});

describe('the boss bar (1e.2)', () => {
  it('is named Bone King (JCCJ, 2026-11-11)', () => {
    expect(BOSS_NAME).toBe('Bone King');
  });

  it('is hidden with no boss on the field', () => {
    expect(bossBarView([])).toBeNull();
    expect(bossBarView([foe(RUSHER, 10, 42)])).toBeNull();
  });

  it('is hidden while the boss is still a telegraph mark', () => {
    expect(bossBarView([foe(BOSS, 2500, 2500, 'telegraph')])).toBeNull();
  });

  it('shows the boss HP as a fraction, clamped to 0..1', () => {
    expect(bossBarView([foe(RUSHER, 1, 42), foe(BOSS, 1250, 2500)])!.frac).toBeCloseTo(0.5, 6);
    expect(bossBarView([foe(BOSS, -5, 2500)])!.frac).toBe(0);
    expect(bossBarView([foe(BOSS, 3000, 2500)])!.frac).toBe(1);
    expect(bossBarView([foe(BOSS, 10, 0)])!.frac).toBe(0);
  });

  it('marks the summon thresholds on the bar', () => {
    expect(bossBarView([foe(BOSS, 2500, 2500)])!.ticks).toEqual(TUNING.enemies.boss.summon.atHpFrac);
  });
});

describe('the end screen and host page after a run (1e.2)', () => {
  it('a win says Victory!', () => {
    const t = endScreenText('won');
    expect(t.title).toBe('Victory!');
    expect(t.eyebrow).toMatch(/won/i);
  });

  it('a wipe keeps the old text', () => {
    expect(endScreenText('wiped')).toEqual({ eyebrow: 'Run over', title: 'The hold has fallen' });
  });

  it('an unknown or empty result reads as a wipe', () => {
    expect(endScreenText('')).toEqual(endScreenText('wiped'));
  });

  it('the host page says the run was won, or where it ended', () => {
    expect(hostEndLine('won', 10)).toMatch(/won/i);
    expect(hostEndLine('won', 10)).toContain('Back to lobby');
    expect(hostEndLine('wiped', 7)).toBe('Run over at wave 7. Press "Back to lobby" for a new run.');
  });
});

describe('skeleton clips for the new kinds (1e.2)', () => {
  it('the client plays a cast, a slam, a heavy swing and a summon', async () => {
    const { SKELETON_CLIP, SKELETON_CLIPS } = await import('../../../client/src/render/clips');
    expect(SKELETON_CLIP.cast).toBe('Spellcast_Shoot');
    expect(SKELETON_CLIP.slam).toBe('1H_Melee_Attack_Jump_Chop');
    expect(SKELETON_CLIP.heavy).toBe('2H_Melee_Attack_Chop');
    expect(SKELETON_CLIP.summon).toBe('Spellcast_Summon');
    for (const c of [
      'Spellcast_Shoot',
      '1H_Melee_Attack_Jump_Chop',
      '2H_Melee_Attack_Chop',
      'Spellcast_Summon',
    ])
      expect(SKELETON_CLIPS).toContain(c);
  });
});
