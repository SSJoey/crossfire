/**
 * Stage 7 (NOTES.md 2026-12-12, "Stage 7 planning"): Holdout mode's pure rules. A step every
 * minute: minute m uses the wave table's mix (minutes 1 to 9 = rows 1 to 9, minute 10 on = row 9
 * growing +8% a minute); the boss comes at 12:00 (Endless: and every 10 minutes after); a timed
 * run is won at 15:00.
 */
import { describe, expect, it } from 'vitest';
import { ENEMY_KINDS, GAME_MODES, isGameMode } from '@crossfire/shared/types';
import { sanitizeMode } from '@crossfire/shared/rules/validation';
import {
  holdoutBossHpMul,
  holdoutBossMinute,
  holdoutCounts,
  holdoutGap,
  holdoutMinute,
  holdoutWon,
  isHoldout,
} from '@crossfire/shared/rules/holdout';
import { playerFactor, waveCounts } from '@crossfire/shared/rules/scaling';
import { TUNING } from '@crossfire/shared/tuning';

const H = TUNING.holdout;
const total = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0);

describe('the modes', () => {
  it('Holdout (timed) and Holdout Endless are game modes; the others stay', () => {
    expect(GAME_MODES).toEqual(['waves', 'endless', 'holdout', 'holdoutEndless']);
    expect(isGameMode('holdout')).toBe(true);
    expect(isGameMode('holdoutEndless')).toBe(true);
    expect(isGameMode('holdout2')).toBe(false);
    expect(sanitizeMode({ mode: 'holdout', citadel: true, map: 'plateau' })).toEqual({
      mode: 'holdout',
      citadel: true,
      map: 'plateau',
    });
    expect(sanitizeMode({ mode: 'holdoutEndless' })?.mode).toBe('holdoutEndless');
    expect(sanitizeMode({ mode: 'Holdout' })).toBeNull();
  });

  it('isHoldout is true for the two Holdout modes only', () => {
    expect(isHoldout('holdout')).toBe(true);
    expect(isHoldout('holdoutEndless')).toBe(true);
    expect(isHoldout('waves')).toBe(false);
    expect(isHoldout('endless')).toBe(false);
  });
});

describe('tuning', () => {
  it('starts at 15 min, a step every 60 s, the boss at minute 12 and every 10 after', () => {
    expect(H.limitSec).toBe(900);
    expect(H.minuteSec).toBe(60);
    expect(H.bossAtMin).toBe(12);
    expect(H.bossEveryMin).toBe(10);
    expect(H.minuteScale).toBe(1);
  });
});

describe('holdoutMinute', () => {
  it('is 1-based and steps every 60 s', () => {
    expect(holdoutMinute(0)).toBe(1);
    expect(holdoutMinute(59.9)).toBe(1);
    expect(holdoutMinute(60)).toBe(2);
    expect(holdoutMinute(899)).toBe(15);
  });
});

describe('holdoutCounts', () => {
  it('minutes 1 to 9 are the table rows 1 to 9, with no boss', () => {
    for (const p of [1, 4, 8]) {
      for (let m = 1; m <= 9; m++) {
        const c = holdoutCounts(m, p, 'holdout');
        const w = waveCounts(m, p, TUNING.waves, 'waves');
        for (const k of ENEMY_KINDS) expect(c[k], `${k} minute ${m}`).toBe(w[k]);
        expect(c.boss).toBe(0);
      }
    }
  });

  it('minute 10 on is row 9 growing 8% a minute past 9 (the player factor too), Mage column kept', () => {
    const p = 4;
    const f = playerFactor(p) * (1 + 0.08);
    const c = holdoutCounts(10, p, 'holdout');
    expect(c.rusher).toBe(Math.ceil(Math.round(TUNING.waves.table[8]!.rusher! * f * 1e6) / 1e6));
    expect(total(c)).toBeGreaterThan(total(holdoutCounts(9, p, 'holdout')));
    expect(holdoutCounts(14, p, 'holdout').rusher).toBeGreaterThan(c.rusher);
    // Row 10's mix (the boss wave) is not used: minute 10 still has the full row 9 crowd.
    expect(total(c)).toBeGreaterThan(40 * playerFactor(p));
  });

  it('only a boss minute has a boss, always exactly one', () => {
    expect(holdoutCounts(12, 4, 'holdout').boss).toBe(1);
    expect(holdoutCounts(11, 4, 'holdout').boss).toBe(0);
    expect(holdoutCounts(13, 4, 'holdout').boss).toBe(0);
    expect(holdoutCounts(12, 8, 'holdoutEndless').boss).toBe(1);
  });

  it('minuteScale scales every count (and never the boss)', () => {
    const t = { ...TUNING, holdout: { ...H, minuteScale: 2 } };
    const a = holdoutCounts(5, 1, 'holdout');
    const b = holdoutCounts(5, 1, 'holdout', t);
    expect(b.rusher).toBe(a.rusher * 2);
    expect(holdoutCounts(12, 1, 'holdout', t).boss).toBe(1);
  });
});

describe('the boss', () => {
  it('timed: minute 12 only', () => {
    for (let m = 1; m <= 40; m++) expect(holdoutBossMinute(m, 'holdout'), `m${m}`).toBe(m === 12);
  });

  it('Endless: 12, 22, 32 ...', () => {
    const on = [];
    for (let m = 1; m <= 45; m++) if (holdoutBossMinute(m, 'holdoutEndless')) on.push(m);
    expect(on).toEqual([12, 22, 32, 42]);
  });

  it('HP x1.25 per earlier boss', () => {
    expect(holdoutBossHpMul(12)).toBe(1);
    expect(holdoutBossHpMul(22)).toBeCloseTo(1.25, 9);
    expect(holdoutBossHpMul(32)).toBeCloseTo(1.25 ** 2, 9);
  });
});

describe('holdoutGap and holdoutWon', () => {
  it('a minute of spawns spreads over the minute', () => {
    expect(holdoutGap(60)).toBeCloseTo(1, 9);
    expect(holdoutGap(600)).toBeCloseTo(0.1, 9);
    expect(holdoutGap(0)).toBeCloseTo(60, 9);
  });

  it('only the timed run is won, at the limit', () => {
    expect(holdoutWon(899.9, 'holdout')).toBe(false);
    expect(holdoutWon(900, 'holdout')).toBe(true);
    expect(holdoutWon(5000, 'holdoutEndless')).toBe(false);
    expect(holdoutWon(5000, 'waves')).toBe(false);
  });
});
