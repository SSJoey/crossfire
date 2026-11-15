/**
 * Stage 2c.1 sanity run (headless): one of each of the 8 heroes in a real run, every hero
 * attacking and casting Q and E at the nearest skeleton. Checks that nothing throws and no
 * position goes NaN, and prints the tick time. Not a balance tool: `npm run sim` is.
 * Run: npx tsx tools/sim/eight.ts [seconds] [safe] < /dev/null. `safe`: skeletons deal no damage,
 * so the run reaches the later waves and the boss.
 */
import { HERO_IDS } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { CastId } from '@crossfire/shared/types';
import { World } from '../../server/src/sim/world';

const TICK_MS = 1000 / TUNING.tickHz;
const seconds = Number(process.argv[2] ?? 300);

const tuning = structuredClone(TUNING);
if (process.argv[3] === 'safe') {
  for (const k of ['rusher', 'brute', 'ranged', 'boss'] as const) tuning.enemies[k].damage = 0;
  tuning.enemies.boss.slam.damage = 0;
  tuning.ring.drainPerSec = 0;
}
const w = new World({ seed: 7, tuning });
for (const id of HERO_IDS) w.addHero(id, id, id);
w.start(0);

let now = 0;
let seq = 0;
let worst = 0;
let total = 0;
const ticks = Math.round((seconds * 1000) / TICK_MS);
let done = 0;
for (let k = 0; k < ticks && w.phase === 'running'; k++) {
  now += TICK_MS;
  seq++;
  let n = 0;
  for (const h of w.heroes.values()) {
    let ax = h.x;
    let az = h.z + 5;
    let best = Infinity;
    for (let i = 0; i < w.enemies.count; i++) {
      const e = w.enemies.items[i]!;
      const d = (e.x - h.x) ** 2 + (e.z - h.z) ** 2;
      if (e.targetable && d < best) {
        best = d;
        ax = e.x;
        az = e.z;
      }
    }
    // Spread the casts so the eight don't all fire on the same tick.
    const phase = (k + n * 7) % 40;
    const cast: CastId = phase === 0 ? 'q' : phase === 20 ? 'e' : 'none';
    const mx = (ax - h.x) * 0.05;
    const mz = (az - h.z) * 0.05;
    const len = Math.hypot(mx, mz);
    w.setInput(
      h.id,
      {
        seq,
        moveX: len > 1 ? mx / len : mx,
        moveZ: len > 1 ? mz / len : mz,
        aimX: ax,
        aimZ: az,
        attack: true,
        revive: true,
        cast,
        qHeld: false,
      },
      now,
    );
    n++;
  }
  const t0 = performance.now();
  w.step(now);
  const ms = performance.now() - t0;
  worst = Math.max(worst, ms);
  total += ms;
  done++;
  for (const h of w.heroes.values())
    if (!Number.isFinite(h.x) || !Number.isFinite(h.z) || !Number.isFinite(h.hp))
      throw new Error(`NaN hero ${h.id} at tick ${k}`);
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i]!;
    if (!Number.isFinite(e.x) || !Number.isFinite(e.z) || !Number.isFinite(e.hp))
      throw new Error(`NaN enemy ${e.uid} (${e.kind}) at tick ${k}`);
  }
}
const kills = w.playerStats().map((r) => `${r.hero} ${r.kills}k ${r.combos}c`);
console.log(
  `ticks ${done}, wave ${w.wave}, phase ${w.phase}${w.result ? ` (${w.result})` : ''}, ` +
    `mean tick ${(total / Math.max(1, done)).toFixed(3)} ms, worst ${worst.toFixed(2)} ms`,
);
console.log(kills.join(' | '));
