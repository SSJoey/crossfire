// Headless bot runs for tuning the run length (stage 1e.3):
//   npm run sim -- [--players 1,4,8] [--seeds 5] [--seed0 1] [--heroes mix|ember,gale] [--max 30] [--json]
//                  [--mode waves|endless] [--max-wave 40] [--citadel]   (--max defaults to 120 in endless)
// Citadel runs (stage 3a) add a report line; the targets stay paused.
// Endless (stage 2g) is report only: no bands, so it never fails.
// Each run is the real World with bot-brain heroes, stepped as fast as the CPU allows.
import { parseArgs } from 'node:util';
import { isHeroId, type HeroId } from '@crossfire/shared/heroes';
import { isGameMode, isMapId, type MapId } from '@crossfire/shared/types';
import { simulateRun } from './runner';
import {
  citadelPace,
  endlessPace,
  holdoutPace,
  judge,
  level3Pace,
  levelPace,
  TARGETS_ACTIVE,
  teamFor,
  ultHeroPace,
  ultPace,
  type RunStats,
} from './summary';

const { values } = parseArgs({
  options: {
    players: { type: 'string', default: '1,4,8' },
    seeds: { type: 'string', default: '5' },
    seed0: { type: 'string', default: '1' },
    heroes: { type: 'string', default: 'mix' },
    max: { type: 'string' },
    json: { type: 'boolean', default: false },
    mode: { type: 'string', default: 'waves' },
    'max-wave': { type: 'string', default: '40' },
    citadel: { type: 'boolean', default: false },
    map: { type: 'string', default: 'field' },
  },
});

const sizes = values.players.split(',').map(Number);
const seeds = Number(values.seeds);
const seed0 = Number(values.seed0);
const mode = values.mode;
// Endless runs with 8 bots last about an hour (stage 2g), so their default limit is longer.
// Stage 7: a timed Holdout ends itself at 15 min; Holdout Endless is capped at an hour.
const maxMinutes = Number(
  values.max ?? (mode === 'endless' ? '120' : mode === 'holdoutEndless' ? '60' : '30'),
);
const maxWave = Number(values['max-wave']);
const heroList = values.heroes === 'mix' ? 'mix' : values.heroes.split(',').map((h) => h.trim());
if (
  !sizes.every((n) => Number.isInteger(n) && n >= 1 && n <= 8) ||
  !(seeds >= 1) ||
  !Number.isInteger(seed0) ||
  !(maxMinutes > 0) ||
  !isGameMode(mode) ||
  !isMapId(values.map) ||
  !(Number.isInteger(maxWave) && maxWave >= 1) ||
  (heroList !== 'mix' && !heroList.every(isHeroId))
) {
  console.error(
    'Usage: npm run sim -- [--players 1,4,8] [--seeds 5] [--seed0 1] [--heroes mix|ember,gale] [--max 30] ' +
      '[--mode waves|endless|holdout|holdoutEndless] [--max-wave 40] [--citadel] [--map field|gates|coil|plateau|spiral]',
  );
  process.exit(2);
}
const heroes = heroList as 'mix' | HeroId[];

let allPass = true;
for (const players of sizes) {
  const runs: RunStats[] = [];
  console.log(`\n${players} player${players > 1 ? 's' : ''}:`);
  for (let i = 0; i < seeds; i++) {
    const seed = seed0 + i;
    const started = performance.now();
    const r = simulateRun({
      players,
      seed,
      heroes: teamFor(players, i, heroes),
      maxMinutes,
      mode,
      maxWave,
      citadel: values.citadel,
      map: values.map as MapId,
    });
    runs.push(r);
    if (values.json) console.log(JSON.stringify(r));
    else
      console.log(
        `  seed ${String(seed).padStart(3)}  ${r.result.padEnd(7)} wave ${String(r.wave).padStart(2)}  ` +
          `${r.minutes.toFixed(1).padStart(5)} min  downs ${r.downs} deaths ${r.deaths} revives ${r.revives}  ` +
          `kills ${r.kills}  bosses ${r.bosses}  Q ${r.casts.q} E ${r.casts.e} U ${r.casts.u} combos ${r.combos}  slam-drain ${r.slamDrainDowns}  ` +
          `[${r.heroes.join(' ')}]  (${((performance.now() - started) / 1000).toFixed(1)} s)`,
      );
  }
  if (mode === 'endless') console.log(`  => INFO: ${endlessPace(runs)}`);
  else if (mode === 'holdout' || mode === 'holdoutEndless') console.log(`  => INFO: ${holdoutPace(runs)}`);
  else {
    const v = judge(players, runs);
    if (!TARGETS_ACTIVE) {
      // Targets paused (JCCJ 2026-11-19): report only.
      console.log(`  => INFO (targets paused): ${v.line}`);
    } else {
      if (v.pass === false) allPass = false;
      console.log(`  => ${v.pass === null ? 'INFO' : v.pass ? 'PASS' : 'FAIL'}: ${v.line}`);
    }
  }
  if (values.citadel) console.log(`  => INFO: ${citadelPace(runs)}`);
  console.log(`  => levels: ${levelPace(runs)}`);
  console.log(`  => ${ultPace(runs)}`);
  console.log(`  => ${ultHeroPace(runs)}`);
  console.log(`  => ${level3Pace(runs)}`);
}
process.exit(allPass ? 0 : 1);
