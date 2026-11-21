import type { Tuning } from '../tuning';

/**
 * Tuning for the test-only load room: heroes take no damage (every enemy hits for 0, no ring
 * drain), one enemy spawns every tick and the one wave never runs out, so the field stays at
 * `enemyCap`. The wave is the real mix (stage 1e): rushers, brutes and ranged 3:1:1, no boss.
 * Everything else (enemy AI, bolts, kills) runs as in a real game. Returns a copy.
 */
export function loadTuning(base: Tuning, enemyCap: unknown): Tuning {
  const t = structuredClone(base);
  const cap =
    typeof enemyCap === 'number' && Number.isFinite(enemyCap)
      ? Math.min(base.waves.enemyCap, Math.max(1, Math.floor(enemyCap)))
      : base.waves.enemyCap;
  for (const k of ['rusher', 'brute', 'ranged', 'boss'] as const) t.enemies[k].damage = 0;
  t.enemies.boss.slam.damage = 0;
  // Stage 3a: in Citadel mode the citadel never falls either; every hit is still computed.
  t.citadel.damageTakenMul = 0;
  t.ring.drainPerSec = 0;
  t.waves.enemyCap = cap;
  const n = base.loadTest.waveBase / 5;
  t.waves.table = [{ rusher: 3 * n, brute: n, ranged: n }];
  t.waves.spawnIntervalSec = 1 / base.tickHz;
  return t;
}
