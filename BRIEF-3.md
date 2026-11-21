# Crossfire: Phase 3 build brief

Nov 21, 2026 · @JCCJ · Scope frozen 2026-11-21

Sources: NOTES.md "2026-11-20: Phase 3 plan" (the scope and spec, worked out on claude.ai) and
"2026-11-21: Phase 3 planning session" (the critique, JCCJ's answers and the 3a test list).
A later dated decision by JCCJ in NOTES.md replaces this brief's text on that point.

## Goal

Phase 3 is done when a group can play a Citadel run (10 waves or endless) on either map, the
citadel's powers come from the team's elements, the four new crates work, and every Phase 1–2 test
still passes.

JCCJ's priorities: a) new ways to play (3a–3c), b) more tools within a run (3d), c) feel and
polish (3e, 3f; cut first if the phase drags).

## Out of scope

- More than 2 maps; a map editor.
- More heroes.
- Any mode beyond 10 waves, Endless, Citadel and Endless citadel.
- Crates beyond the four new ones.
- A citadel zone that fuses with heroes' zones (parked: combos assume two hero owners).
- Citadel upgrades between waves (a picking screen).
- Anything that carries over between runs.
- Mobile and touch, internet play, PvP, more than 8 players.
- **Rule:** adding to Phase 3 means removing something of equal size.

## Standing rules

CLAUDE.md and NOTES.md's standing decisions hold. Each stage:

- starts with a planning session (plan mode) that settles the stage's details and records them in NOTES.md;
- has its tests written before its code;
- is built as a server slice, then a client slice;
- ends with all tests green, lint clean, a Docker check (`bash tools/docker-check.sh`) and a reminder of the deferred hand checks.

Every number is a starting value in `shared/tuning.ts`.

## Stages

| Stage | Goal                                                              | After                                     |
| ----- | ----------------------------------------------------------------- | ----------------------------------------- |
| 3a    | Citadel mode                                                      | Docker check                              |
| 3b    | Citadel powers (one per element) and the overcharge               | Docker check                              |
| 3c    | The gate map and the map picker                                   | Docker check                              |
| 3d    | Four crates: magnet, sentry turret, rocket launcher, amphetamines | Docker check                              |
| 3e    | Sound files (cut first)                                           | Docker check                              |
| 3f    | Camera option (cut first)                                         | Docker check                              |
| —     | The 15-minute load test, then security audit 5                    | Before the next game night away from home |

### 3a: Citadel mode

**Goal:** the hold platform becomes a citadel the skeletons attack, and it can fall.

**Includes:**

- A "Citadel off / on" toggle on the host page next to "10 waves / Endless" (one `setMode` message with an optional `citadel` flag; host only, lobby only, synced, kept across Back to lobby, in the `start` log line).
- The citadel is the hold platform (radius `ring.holdRadius`, 2.6 m). Its health is 2,000 + 400 per player, fixed for the run, with no repair.
- Targeting: taunt > aggro > a hero in the way > the citadel.
  - Aggro comes from any hero damage except auras and damage over time. It lasts 6 s, is renewed by each counted hit, and ends at a 10 m leash or when the hero is downed or dead.
  - A hero is in the way when their edge is within 2 m of the enemy's edge and within 60° of the enemy's heading.
- Melee reach and the ranged 9 m distance are measured to the citadel's surface. Enemy bolts and the boss slam hit it.
- With the citadel on, it blocks shots like a column. With it off, the platform stays as today.
- The run ends `'fell'` when the citadel falls, even with heroes standing. A wipe still ends the run. The boss dying in the same tick is a win. Endless citadel ends only on a fall or a wipe.
- The citadel's look: a KayKit CC0 model if one fits, else three.js shapes.
- The health bar at the top centre (the boss bar sits below it), and the under-attack arrow (off screen, 1.5 s) or the hit-side flash (on screen).
- The end screen says "Citadel fell on wave N".
- Log lines: `citadelDamage` on `waveCleared` and `runEnded`, and a `citadelFell` line.
- Citadel runs in `npm run sim`, reported only (the targets stay paused).

**Acceptance criteria:**

- All 3a tests pass.
- With the citadel off, every earlier test passes unchanged.
- The 15-minute load test in Citadel mode at 120 enemies meets the tick budget (p95 ≤ 10 ms).

**Tests that must pass:** the list in NOTES.md, "2026-11-21: Phase 3 planning session › Stage 3a tests" (unit, edge, integration, regression, client, e2e, load).

### 3b: Citadel powers

**Goal:** the team's elements arm the citadel.

**Includes:**

- One power per element: Fire's Firebolts, Earth's Stone ward, Water's Spring, Air's Gale pulse (the table in the 2026-11-20 entry, as starting points).
- The tier counts standing heroes of that element (not downed, not dead): none = off, one = tier 1, two or more = tier 2. Bots count.
- The overcharge: a standing hero of that element within 3 m presses G (the cast id `'g'` in the input message). The cooldown is 45 s per element, shared by that element's heroes. Bots overcharge.
- Powers and overcharges never fuse into combos. The boss keeps its immunities.
- The power icons on the citadel bar, lit by tier.
- A "G: <power>" cue when I'm in range, of that element, and it's ready.
- A "Citadel: <power>" line on the hero cards, and a lobby summary of the powers the current team gives.
- An `overcharge` log line (element, name).

**Acceptance criteria:**

- Each power and each overcharge does what the table says at each tier.
- The tiers change in the tick a hero goes down or stands up.

**Tests that must pass:**

- Tiers 0, 1 and 2 with duplicate heroes; downed and dead heroes don't count.
- An overcharge is refused when out of range, of the wrong element, on cooldown, downed, paused, or with the citadel off.
- A faked `'g'` (regression).
- The cooldown shared between two heroes of one element.
- No combo from a power; the boss stays immune.

### 3c: The gate map and the map picker

**Goal:** a second map where enemies come in through 3 gates.

**Includes:**

- Map data in `shared/`: ring radius, obstacles, walls as chains of circles, gates, spawn areas, crate rules and the prop seed.
- Today's arena becomes map 1 in the same format.
- KayKit CC0 art only, with each licence checked; nothing paid without asking JCCJ.
- A map pick on the host page (in `setMode`; host only, lobby only, synced, in the `start` log line).
- Every mode works on both maps.

**Acceptance criteria and tests:**

- Map 1's data reproduces today's arena exactly, so the existing tests pass unchanged.
- No enemy gets in except through a gate.
- No spawn, crate or hero start lands inside a wall.
- A fake map id is rejected (regression).
- The sim runs on both maps.

### 3d: Four crates

**Goal:** more tools within a run. There are 8 crate types at even odds, and all of them use the slot and R.

**Includes:**

- **Magnet:** R arms it; the next click within 15 m picks a downed teammate, else a crate, else an enemy. It is used once, and a pull stops at an obstacle.
- **Sentry turret:** placed at your feet; it shoots the nearest enemy within 10 m for 15 s. It can't be attacked, each player has at most one, and turrets come from a pool.
- **Rocket launcher:** 3 shots, each 60 damage in a 3 m splash with knockback; no friendly fire.
- **Amphetamines:** +30% move speed for 8 s, self only; my own hero's prediction reads it.

The click radius, the mid-pull cases and the turret's targeting are settled at 3d's planning session.

**Tests that must pass:**

- Each crate's effect.
- Faked magnet targets (regression).
- A magnet target dying or standing up mid-pull.
- A pull through an obstacle stops at it.
- The turret cap and pool.
- The load test with 8 turrets.

### 3e: Sound files (cut first)

**Includes:**

- CC0 sound files (licence files in the repo, about 3 MB, loaded after the lobby) replace the synthesized sounds for hits, casts, ultimates, crates, the citadel and the HUD.
- Synthesis stays as the fallback. The 70% default and M to mute stay.
- This changes the 1g.2 decision ("synthesized, no sound files").

**Tests that must pass:**

- A missing file falls back to synthesis.
- Nothing loads before the lobby.
- The licence files are present.

### 3f: Camera option (cut first)

**Includes:** a per-player setting, remembered per browser:

- Close (today's camera);
- Overview (higher and wider, the whole ring in view, centred on the hold point or the citadel).

Aim still projects onto the ground.

**Tests that must pass:**

- The aim projection in both cameras.
- The setting is remembered.
- The fps on Low is a hand check.

## Security audit 5

Audit 5 runs after the 15-minute load test, after 3d (or after 3f if 3e and 3f are kept). It is a cold subagent given only `audits/audit-5.md`.

The threat model adds:

- a modified client faking overcharges, magnet targets, map picks or citadel toggles;
- turret and pull state growing without limit;
- the new synced fields.

Each finding is fixed with a regression test first.

## Performance budget

Unchanged from BRIEF.md. The load test adds Citadel mode, and in 3d, 8 turrets.
