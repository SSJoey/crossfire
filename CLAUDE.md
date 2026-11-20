# Crossfire

Browser LAN co-op: up to 8 heroes defend a hold point against skeleton waves.
The hook: two different players' elemental zones overlapping within 1.6 s fuse into a combo.
Full brief: BRIEF.md in this repo (the master copy for Phase 1). Visual reference: the look test artifact.
Phase 2's scope and spec: the NOTES.md entry "2026-11-13: Phase 2 plan", until a Phase 2 brief exists.
If this file and the brief disagree, stop and ask. A later dated decision by JCCJ in NOTES.md replaces the brief's text on that point.

## Non-negotiable rules
- Follow the current stage exactly. Do not build later-stage features early.
- Never assume. If something is not specified, ask, then record the answer in NOTES.md.
- Write the stage's tests BEFORE its code. A stage is done only when all its tests pass and lint is clean.
- Start every session in plan mode. Show the plan, wait for approval, then code.
- One stage per session. Stop at the end of the stage for review.
- Record every decision and every deviation from the brief in NOTES.md, with the date.
- Check current versions and APIs in each library's docs before writing code. Do not rely on memory.

## Stack
- Client: three.js + TypeScript, bundled with Vite.
- Server: Node.js + Colyseus (rooms, join codes, state sync, reconnection) + TypeScript.
- Shared: a `shared/` package of types, constants and pure game rules used by both sides.
- Tests: Vitest (unit + integration), Playwright (browser smoke), headless bot clients (load).
- Lint: ESLint + Prettier from day one.
- Runtime: Docker Compose on Ubuntu, LAN only. Game nights run in Docker, never `npm run dev` (it sets `CROSSFIRE_DEBUG=1`); away from home, follow the game-night host checklist in NOTES.md (`npm run lan-check`).

## Architecture rules
- The server is authoritative. Clients send input only: move vector, aim point, button states, ability ids.
- The server runs the simulation at a fixed 20 Hz tick (starting value) and broadcasts state.
- Clients predict their OWN hero's movement and facing, then reconcile with the server. Everything else interpolates between snapshots.
- Game rules (damage, scaling, combos, revive, cooldowns, validation) are pure functions in `shared/rules/`, unit-tested without a browser.
- Every tunable number lives in `shared/tuning.ts`. They are starting values for playtesting.
- Simple custom physics on the XZ plane: heroes and enemies are circles, projectiles are points, and the map's solid columns and rocks are circles too (`TUNING.arena.obstacles`, shared by the server and the client). No physics engine.
- Reuse objects: enemies, projectiles and effects come from pools. No per-frame allocation in hot loops.
- Each match writes one JSON Lines event log to `logs/` on the host (names only, no other personal data).
- `server/src/http/guard.ts` is the LAN boundary, in front of Colyseus and Express: forged IP headers stripped, matchmaking gate, Host/Origin checks (no CORS echo), per-address connection and join limits (audits 1 and 3). New routes or messages go through it and get a regression test in `tests/regression/`.

## Art and assets
- Heroes: KayKit Adventurers (CC0). Ember = Mage, Bastion = Knight, Tide = Rogue_Hooded recoloured blue, Gale = Rogue; stage 2c: Brand = Barbarian (1H axe + spiked shield), Quarry = Rogue tinted sandy (2H crossbow), Surge = Knight tinted blue (2H axe), Zephyr = Mage tinted pale (wand + open spellbook).
- Enemies: KayKit Skeletons (CC0): Minion = rusher, Warrior = brute, Mage or Rogue = ranged, scaled-up Warrior = boss.
- `tools/assets.mjs` slims the models: strip unused clips, keep one shared animation set per rig, compress geometry.
- Visual identity: body = model, element = aura and effects colour, player = ground ring colour + name tag.
- Three graphics tiers: High (shadows + bloom), Medium (shadows), Low (no shadows, pixel ratio 1).

## Repo layout
client/src/   main.ts, render/, net/, input/, hud/
server/src/   index.ts, rooms/HoldRoom.ts, sim/, log/
shared/       types.ts, tuning.ts, heroes.ts, rules/
tools/        assets.mjs, bots/ (headless clients), load-test.ts
tests/        unit/, integration/, e2e/, regression/
assets/       source KayKit files (not served)

## Controls (laptop)
WASD move, mouse aims on the ground, left click basic attack (hold to repeat),
hold Q to preview the zone and release to cast, E utility, R use the crate pick-up, Space ultimate (level 3, every 90 s), hold F to revive,
right-click flare (any state, every 10 s), Esc menu (pause for everyone, leave game), M mute,
1 to 4 debug hero switch, Shift+1 to 4 for the four new heroes, L one level up (only with CROSSFIRE_DEBUG=1).
The controls list (bottom right) can be hidden to a "? Controls" tab; the choice is remembered per browser.
Aim assist is on by default: basic attacks snap to the nearest enemy in a cone around the aim direction.

## Status
Phase 1 (stages 1a–1g) is built and security audit 3 has passed (2026-11-13).
Phase 2 (stages 2a–2g) is scoped, planned and frozen with JCCJ (NOTES.md 2026-11-13); stage 2h (damage numbers) was added by JCCJ on 2026-11-18.
Stage 2a (polish bundle: 2 s wave breaks, flare in any state, Esc menu with Leave game, team panel health % and crates, controls toggle, host page hero picks) is done (2026-11-14). Its Docker check passed. Hand checks still open: the flare and its toast, the team panel with 4+ players, the controls toggle, and the host hero column.
Stage 2b (map v2: 20 m ring, spawns 27–32 m, 6 solid columns and 4 rocks that block movement, hero bolts, gun shots and enemy bolts) is built (2b.1 2026-11-14, 2b.2 2026-11-15). Its Docker check passed (2026-11-15). Open: JCCJ's hand check (sliding around columns, Flame step and Gust dash stopping, cover against skeleton mages, combos on the bigger field, fps on Low). Stage 2c (four new heroes: Brand, Quarry, Surge, Zephyr) is planned (NOTES.md 2026-11-15) in three slices: 2c.1 shared and server, 2c.2 bots, sim and assets, 2c.3 client. 2c.1 is built (2026-11-15): all 8 kits work on the server, but only the 4 Phase 1 heroes are playable (`PLAYABLE_HERO_IDS`) until 2c.3 brings the art. 2c.2 is built (2026-11-15): bots use the new E's, the sim's mix covers all 8, and all 8 heroes have model files. 2c.3 is built (2026-11-15): the client draws all 8 (models, zone, E and aura art), the playable gate is gone, so every hero can be picked by players and bots. The 2c Docker check passed (2026-11-16). Stage 2d (hero levels 1–3 and XP) is planned (NOTES.md 2026-11-16) in two slices. 2d.1 is built (2026-11-16): XP from kills, combos, healing teammates, revives and soak; levels scale health, basic, Q, passive and aura; catch-up; level, XP and packed aura levels synced; the debug level-up message; and the retune (waves 4–10 ×1.2, perExtraPlayer 1.1, enemy damage ×1.4, XP 90/300). 2d.2 is built (2026-11-17): gold level pips on name tags and team rows, a thin XP bar under the kit, a gold ring burst, chime and toast for everyone on a level-up, debug key L. The 2d Docker check passed (2026-11-17). Stage 2e (ultimates, Space at level 3, 90 s) is planned (NOTES.md 2026-11-17) in two slices. 2e.1 is built (2026-11-17): all 8 ultimates on the server (`'u'` cast id), synced cooldown and placed ultimates, bots cast them, the `ult` log line, and the 4-bot sim band widened to 1–3 in 5. 2e.2 is built (2026-11-18): Space casts the ultimate at level 3, a fifth HUD slot (locked "Lv 3" below level 3, gold when ready), a toast for everyone ("Ana: Meteor"), cast art and a placeholder sound per ultimate, the Meteor mark and impact, the Fortress dome, Rampage sparks and the Hurricane spin. The 2e Docker check passed (2026-11-18). Stage 2f (hero cards) is planned (NOTES.md 2026-11-18) in two slices; no backstory (JCCJ). 2f.1 is built (2026-11-18): `hud/cards.ts` gives each hero's kit with its level 1–3 numbers from the kit data, and the HUD's passive and aura lines follow my level. 2f.2 is built (2026-11-18): compact pick cards, a detail panel with a Lv 1–3 table and an animated model preview that follows the tier and runs only in the lobby. The 2f Docker check passed (2026-11-18). Stage 2g (endless mode and the mode picker) is planned (NOTES.md 2026-11-18) in two slices. 2g.1 is built (2026-11-18): endless waves past 10 by formula (wave-9 or wave-10 row +8% per wave, one boss every 10th with HP ×1.25 per earlier boss), only a wipe ends an endless run, the host-only `setMode` message (lobby only), the synced mode, `mode` in the `start` log line and the ended message, `npm run sim -- --mode endless` (report only). 2g.2 is built (2026-11-18): the host page's "10 waves" / "Endless" toggle buttons (lobby only), "Mode: …" in the player lobby, the HUD's "Endless wave" key, a 3 s "Wave 20: boss wave!" banner on endless boss waves, and "Endless run over" / "Wave N reached" on the end screen and host line. The 2g Docker check passed (2026-11-18). Stage 2h (damage numbers, added to Phase 2 by JCCJ) is planned (NOTES.md 2026-11-18) in two slices. 2h.1 is built (2026-11-19): the server sends each player a private `numbers` message with their own dealt (per enemy), taken and healed amounts, single hits at once and per-tick amounts summed over 0.4 s; combo damage to both partners; no new client message. 2h.2 is built (2026-11-19): floating numbers from a pool of 40 DOM labels (20 on Low), white dealt over the enemy, red taken over me, green healed over the hero healed, rising 1 m over 0.8 s from where the hit happened, 14–22 px by amount, and a "Damage numbers" settings switch (on by default, remembered per browser). Dealt numbers show a minus sign ("-24", JCCJ 2026-11-19). The 2h Docker check passed (2026-11-19); every Phase 2 stage is built. Every wave got ×1.3 (JCCJ 2026-11-19; the sim's run-length targets are paused). The 15-minute load test passed (2026-11-19: 2.1 ms, flat heap, 38.2 kB/s). Security audit 4 ran (2026-11-19): B1 (dashes through obstacles, medium) and B2 (damage-number ledger growth in endless, low) are fixed with regression tests; B3 (XP farming without enemies, low) is accepted. The Docker check of the fixes and the host checks passed; audit 4 is closed (2026-11-19). The deferred hand checks (NOTES.md 2026-11-15) run when JCCJ decides; remind JCCJ of them at the end of each stage (NOTES.md 2026-11-19). Ember's Heat "-1" numbers stay as they are (JCCJ). Hero stat bars (the first stage after Phase 2) are built (2026-11-19): five bars (Health, Damage, Range, Area, Speed) at level 1, computed from the kit, in the pick screen's detail panel. Its Docker check passed (2026-11-19). The flaky browser tests are fixed (2026-11-20: three full runs 51/51); on the way, an automatic reconnect that could kick a player (the client now holds messages during the reconnect handshake) and a mortar shell landing without its blast were fixed. Its Docker check passed (2026-11-20). Run the browser tests on mains power. Next: JCCJ is working out the next stage in a browser chat (2026-11-20); nothing is planned until JCCJ brings it back (open: the paused sim targets, the deferred hand checks). Every open hand check is deferred until JCCJ decides to run them (NOTES.md 2026-11-15 and 2026-11-19).
Read the latest NOTES.md entries for open hand checks and decisions before planning anything.

## Phase 2 at a glance (all stages built, load test and audit 4 done)
Order: 2a polish bundle · 2b map v2 (bigger ring, solid obstacles) · 2c four new heroes (8 in all) · 2d hero levels 1–3 and XP · 2e ultimates · 2f hero cards · 2g endless mode and mode picker · 2h damage numbers (added by JCCJ 2026-11-18), then the load test and security audit 4.
Not in Phase 2: Citadel mode and its abilities, new maps, new crates (magnet or lasso), better sounds, anything that carries over between runs.
Everything in this file above "Status" describes the game as built today. Change it only when a Phase 2 stage lands.

## Working style
- Explain each setup step in one or two plain sentences.
- Keep changes small and reviewable. Commit at the end of each green stage.
