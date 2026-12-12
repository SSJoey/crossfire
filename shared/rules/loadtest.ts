import type { Tuning } from '../tuning';
import { ENEMY_KINDS } from '../types';

/**
 * Tuning for the test-only load room: heroes take no damage (every enemy hits for 0, no ring
 * drain), one enemy spawns every tick and the one wave never runs out, so the field stays at
 * `enemyCap`. The wave is the real mix (stage 1e): rushers, brutes and ranged 3:1:1, no boss;
 * stage 3h adds one shieldbearer, archer and assassin each to that (3:1:1:1:1:1), stage 3i one
 * revenant and one bone priest (3:1:1:1:1:1:1:1; the priest still heals and raises).
 * Everything else (enemy AI, bolts, kills) runs as in a real game. Returns a copy.
 */
export function loadTuning(base: Tuning, enemyCap: unknown): Tuning {
  const t = structuredClone(base);
  const cap =
    typeof enemyCap === 'number' && Number.isFinite(enemyCap)
      ? Math.min(base.waves.enemyCap, Math.max(1, Math.floor(enemyCap)))
      : base.waves.enemyCap;
  for (const k of ENEMY_KINDS) t.enemies[k].damage = 0;
  t.enemies.assassin.dash.damage = 0;
  t.enemies.boss.slam.damage = 0;
  // Stage 3a: in Citadel mode the citadel never falls either; every hit is still computed.
  t.citadel.damageTakenMul = 0;
  t.ring.drainPerSec = 0;
  t.waves.enemyCap = cap;
  const n = base.loadTest.waveBase / 10;
  const row = {
    rusher: 3 * n,
    brute: n,
    ranged: n,
    shield: n,
    archer: n,
    assassin: n,
    revenant: n,
    priest: n,
    mortarMage: n,
  };
  // Stage 7: nine identical rows, so every Holdout minute has the same giant crowd queued (the
  // waves mode only ever reads the first: its one wave never ends). Holdout's `minuteScale` trims
  // a minute to about `holdoutMinuteEnemies`, spawning one enemy every few ticks, always at the cap.
  t.waves.table = Array.from({ length: 9 }, () => ({ ...row }));
  t.holdout.minuteScale = base.loadTest.holdoutMinuteEnemies / (11 * n);
  t.waves.spawnIntervalSec = 1 / base.tickHz;
  return t;
}
