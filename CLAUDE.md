# Crossfire

Browser LAN co-op: up to 8 heroes defend a hold point against skeleton waves.
The hook: two different players' elemental zones overlapping within 1.6 s fuse into a combo (element pair picks the combo and its shape; same element twice is a signature).
Full brief: BRIEF.md in this repo (the master copy for Phase 1). Visual reference: the look test artifact.
Decisions since BRIEF.md: NOTES.md, Standing decisions.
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
- Simple custom physics on the XZ plane: heroes and enemies are circles, projectiles are points, and the map's solid columns and rocks are circles too (`TUNING.arena.obstacles`, shared by the server and the client). In Citadel mode the hold platform joins them (`obstaclesFor(citadel, t, map)` in `shared/rules/citadel.ts`). Stage 3c: two maps (`mapLayout` in `shared/rules/maps.ts`): Open field (today's arena) and Three gates (a wall of circles at 26 m with 3 gates; enemies outside walk the gate route). Stage 3j: in Citadel mode both are ×1.5 (`mapLayout(id, t, true)`: ring 30 m, map 60 m, the wall at 39 m), and enemies walk winding roads stored as a network (`shared/rules/paths.ts`). Stage 3k: a third map, The Coil, with 3 gates (since 2026-12-02 with the citadel on or off: with it off, skeletons walk the lanes with the citadel's targeting, then go for the nearest hero at the road's end); stage 3l (round 2, the smaller Coil): three lanes (25.8, 20.8, 15.8 m) between rock rows (23.3, 18.3, 13.3 m; 6, 6 and 2 gaps, 30° from the next row's; they block movement, not shots: `shotSolids`), the wall (28.3 m) on the outer lane, the drain at its outer edge (26.6 m), open ground round the citadel; enemies choose at junctions (inward always, one loopback, leaning to the emptier road), rejoin in their own lane, and go round a row through a gap. Phase 4 H4b: Quarry's Rampart adds six temporary pillar circles to those lists while it stands (heroes, shots, dashes, enemy movement; enemies and bots walk round an end, `shared/rules/rampart.ts`). Units check only the solids near them: the wall and each row are bands (`solidsNear`, same answers); enemy movement reads a grid of 4 m cells (`solidsAround`, 2026-12-07, same answers again). No physics engine.
- Reuse objects: enemies, projectiles and effects come from pools. No per-frame allocation in hot loops.
- Each match writes one JSON Lines event log to `logs/` on the host (names only, no other personal data).
- `server/src/http/guard.ts` is the LAN boundary, in front of Colyseus and Express: forged IP headers stripped, matchmaking gate, Host/Origin checks (no CORS echo), per-address connection and join limits (audits 1 and 3). New routes or messages go through it and get a regression test in `tests/regression/`.

## Art and assets
- Heroes: KayKit Adventurers (CC0). Ember = Mage, Bastion = Knight, Tide = Rogue_Hooded recoloured blue, Gale = Rogue; stage 2c: Brand = Barbarian (1H axe + spiked shield), Quarry = Rogue tinted sandy (2H crossbow), Surge = Knight tinted blue (2H axe), Zephyr = Mage tinted pale (wand + open spellbook).
- Enemies: KayKit Skeletons (CC0): Minion = rusher, Warrior = brute, Mage = ranged, scaled-up Warrior = boss; stage 3h: Minion with the large shield B = shieldbearer, Rogue with the crossbow = archer, Rogue with two blades tinted dark red = assassin (the archer's arrow is `Skeleton_Arrow`); stage 3i: Warrior with one blade tinted ghostly green = revenant, Mage tinted pale violet = bone priest.
- Citadel (stage 3a): KayKit Medieval Hexagon (CC0) `building_castle_green`, and `building_destroyed` after a fall.
- Three gates wall (stage 3c): the same pack's `wall_straight` and `building_tower_A_green` (a tower each side of each gate).
- The Coil (stage 3k): the same wall art at 55 m; stage 3l: lanes 34 and 24 in a dark and a light road shade, 1.6 m wide, and the rock rows as low rocks (today's rock shape, one instanced mesh).
- Sentry turret (stage 3d): KayKit Adventurers' `crossbow_2handed` on a post drawn in code, with a countdown ring in the owner's colour.
- Sounds (stage 3e): Kenney CC0 packs (Impact Sounds, RPG Audio, Interface Sounds, Music Jingles), downloaded by hand into `assets/kenney/`; `npm run sounds` copies the files named in `TUNING.client.sound.files` (with each pack's License.txt) to `client/public/sounds/`. Sounds without a file, or whose file fails, stay synthesized. Since 2026-11-26 the manifest is empty (synthesis only); JCCJ brings sounds back one at a time.
- `tools/assets.mjs` slims the models: strip unused clips, keep one shared animation set per rig, compress geometry.
- Visual identity: body = model, element = aura and effects colour, player = ground ring colour + name tag. In Overview (stage 3l): the flare ×3, hero rings ×2 and glowing, a red dot under each enemy.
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
hold Q to preview the zone and release to cast, E utility, R use the crate pick-up, Space ultimate (level 3, every 105 s), G overcharge the citadel's power of my element (Citadel mode, within 3 m of its wall, every 45 s per element), stand within 2 m of a downed hero to revive (no key, since P1a), H hide or show every HUD panel,
right-click flare (any state, every 10 s), Esc menu (pause for everyone, leave game), M mute, V camera (Close / Overview, stage 3f),
1 to 4 debug hero switch, Shift+1 to 4 for the four new heroes, 5 to 8 debug crates (Shift+5 to 8 for the four new ones: magnet, turret, rockets, amphetamines), L one level up (debug keys only with ?debug=1 on the page and CROSSFIRE_DEBUG=1 on the server).
The controls list (bottom right) can be hidden to a "? Controls" tab; the choice is remembered per browser. Stage 3l: a minimap (180 px) sits above it in both camera modes (wall, rows, roads, citadel, heroes, enemies, flares), with a Settings switch (on by default).
Aim assist is on by default: basic attacks snap to the nearest enemy in a cone around the aim direction.

## Status
Phases 1 (1a–1g) and 2 (2a–2h) are built, plus the hero stat bars; security audits 1–4 have passed (the last on 2026-11-19). Phase 3: stage 3a (Citadel mode), stage 3b (Citadel powers and the overcharge), stage 3c (the Three gates map and the map pick), stage 3d (four new crates: magnet, sentry turret, rocket launcher, amphetamines; 8 crate kinds at even odds, more crates with more heroes) are built (2026-11-21), stage 3e (sound files) is built (2026-11-22), stage 3f (the camera option: Close or Overview) is built (2026-11-25), stage 3g (enemy behaviour: waves from 2 or 3 sides, rangeds behind brutes, hunting the downed; fleeing undone) is built (2026-11-29), stage 3h (shieldbearer, archer, assassin) is built (2026-11-29), stage 3i (revenant, bone priest) is built (2026-11-30), stage 3j (Citadel fixes: ×1.5 Citadel maps, enemy roads, a 5 m threat radius, a 10% repair at each wave's end and 6 s breaks) is built (2026-11-30), stage 3k (The Coil, a Citadel-only map) is built (2026-11-30), and stage 3l (The Coil's lanes and rock rows, aggro 3 m / 10 m leash / 3 s out of the zone on every Citadel map, Overview visibility and a minimap) is built (2026-12-01); then the same day The Coil was made smaller (round 2), Overview 25% closer and the wave-end repair 5%; on 2026-12-02 The Coil works with the citadel off too.
Phase 3 was planned with JCCJ (claude.ai 2026-11-20, then in the repo 2026-11-21); its scope is frozen in BRIEF-3.md.
Before planning anything, read NOTES.md's Standing decisions and Open items (deferred hand checks, paused sim targets).
The full history of Phases 1 and 2 is in NOTES-archive.md.

## Phase 3
Phase 3: scope frozen 2026-11-21. The brief is BRIEF-3.md; the decisions are in NOTES.md, "2026-11-21: Phase 3 planning session", "Stage 3a build notes", "Stage 3b planning", "Stage 3b build notes", "Stage 3c planning", "Stage 3c build notes", "Stage 3d planning", "Stage 3d build notes", "Stage 3e planning", "Stage 3e build notes", "Stage 3f planning", "Stage 3f build notes", "Stage 3g planning", "Stage 3g build notes", "Stage 3h planning", "Stage 3h build notes", "Stage 3i planning", "Stage 3i build notes", "Citadel fixes planned", "Stage 3j build notes", "Stage 3k map design, The Coil", "Stage 3k planning", "Stage 3k build notes", "JCCJ's first look at The Coil", "Stage 3l planning", "Stage 3l build notes", "The Coil made smaller", "Overview closer, and a 5% repair" and "The Coil with Citadel off". 3a to 3l are built; the 15-minute load test passed on 2026-11-26, before 3g. The 15-minute load test was re-run on 2026-12-02 after 3l (all three runs passed; worst tick p95 + patch 6.9 ms on The Coil) and the full Playwright suite passed (63/63). Phase 4 (the hero rework, `hero-rework.md` entry in NOTES, filed 2026-12-02 as stages H1 to H4): stage H1 (the eight heroes' stats, Area as zone power, the 25% bands as tests) is built and Docker-checked (2026-12-02); stage H2 (the new passives and auras: Kindling, Kindled fury, Retribution, Bulwark for allies, Shrapnel, Prospector, Sapping bolts, Shred, Piercing winds, the Mist floor, bonuses add) is built and Docker-checked (2026-12-02, 2026-12-03). Security audit 5 passed with two low findings, fixed (`ws` 8.23.1, the B1 test on every map; 2026-12-03), Docker-checked; audit 5 is closed. Stage H3 (the new Qs and Es: Flame step and its trail, Flashpoint, Tidal pool, Cyclone, Storm cell, Wind wall; a server `fx` message) is built (2026-12-03) and Docker-checked (2026-12-04). Stage H3v (the eight Q looks, `client/src/render/qLooks/`; the push event carries Tide's position) is built (2026-12-04); it is Docker-checked (2026-12-04); its hand checks are open. On 2026-12-04 Ember's aura got its damage back (3/s within 5 m, alongside Kindling), Docker-checked; its hand checks are open too. H4 is split (JCCJ 2026-12-04): H4a (the ultimate ladder: cap 280, cooldown 105 s, Meteor 220 + burn, Inferno, Freeze, the boss rule for ultimate control, strongest burn wins) is built (2026-12-04) and Docker-checked (2026-12-04); its hand checks are open. H4b (Flurry replaces Hurricane, Rampart replaces Earthquake; simple cues only) is built (2026-12-04); it is Docker-checked (2026-12-04); its hand checks are open. H4v (the eight ultimate looks, `client/src/render/ultLooks/`; a `frozen` enemy bit, `fx` events for dome hits, High tide and Jet stream; screen flashes) is built (2026-12-05) and Docker-checked (2026-12-05); its hand checks are open. Phase 4's stages H1 to H4 are built; what comes next is JCCJ's call. On 2026-12-05 the reconnect kick was fixed and players can join a running game (NOTES.md, "Joining a run in progress"); built, Docker check and hand checks open. Stage P1a (revive by standing, bigger damage numbers with a size setting, HUD switches and H, lobby role labels, XP text) is built (2026-12-07) and Docker-checked (JCCJ, 2026-12-07); its hand checks are open. Stage P1b (the citadel and downed alerts with their sounds, crates on the minimap; client only) is built (2026-12-07) and Docker-checked (JCCJ, 2026-12-07); its hand checks are open; the field visuals are V1. Stage C1 (combos by element: any two zones of different owners fuse, ten combos with a fixed shape per element pair, the four same-element signatures as plain 5 s zones until C2) is built (2026-12-07) and Docker-checked (JCCJ, 2026-12-07); its hand checks are open. Stage C2 (combo numbers and signatures: the ten values by `TUNING.combos.dps` and `comboValue`; Conflagration's death bursts on Flashpoint's rule, Landslide's stun and +30%, Deluge's slow and heal, Hurricane's pull and throw-out) is built (2026-12-07) and Docker-checked (JCCJ, 2026-12-07); hand checks open. Stage M1 (the Mortar Mage, server only: the tenth enemy kind `mortarMage`, its 16 m standoff and lob marks in their own 16-slot pool `World.lobs`, one per player on waves 4 to 10 out of the Mages, bots chase it and step out of marks; no look until M2, it wears the Mage model) is built (2026-12-07) and Docker-checked (JCCJ, 2026-12-07); hand checks open. Each in its own session, starting in plan mode.
Tick budget (JCCJ 2026-11-30): measured at the end of 3j (9.5 ms), 3k (The Coil's worst case 11.8 ms, then 7.8 ms after the wall-band speed-up; Three gates in Citadel mode 8.1 ms) and 3l (The Coil 7.1 then 3.0 ms, Three gates in Citadel mode 7.3 then 3.4 ms; the drop between the two pairs is mostly the machine's state; after round 2, the smaller Coil, 8.1 ms). If it passes 10 ms again, apply in order: enemies think less often (staggered decisions), then a host graphics mode, then fewer, stronger, faster enemies. 2026-12-07: JCCJ's target is every 10 s window under 10 ms (the load test's `windows` check); the profile showed decisions cost 0.6% of the tick, so the collision work was cut instead (The Coil, 5 bots: 7.3 to 4.3 ms, worst window 5.2 ms); the host graphics mode is still unbuilt.
Everything in this file above "Status" describes the game as built today. Change it only when a stage lands.

## Working style
- Explain each setup step in one or two plain sentences.
- Keep changes small and reviewable. Commit at the end of each green stage.
