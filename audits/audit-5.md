# Security audit 5 (Phase 3 and Phase 4 stages H1 and H2)

**When:** after Phase 3's stages 3a–3l, the 15-minute load test (2026-12-02) and Phase 4's stages H1 and H2 (both Docker-checked), before the next game night away from home.
**Focus (JCCJ, BRIEF-3.md and NOTES.md 2026-11-29):** server authority over what Phases 3 and 4 added (Citadel mode and its powers, the overcharge, the map pick, the four new crates, the new enemy kinds, The Coil, the reworked heroes' passives and auras); the new synced state; long runs; a regression pass on audits 1–4. This file is the checklist.
**How:** a cold subagent started from a Claude Code session, given only this prompt and the repo (the same deviation from the brief as audits 1–4, NOTES.md 2026-11-07). It gets one extra line on where to put scratch scripts, which ports to use, and to stop what it starts.
JCCJ decides on each finding before any fix. Every fix comes with a regression test in `tests/regression/` (or a config test for the Docker files), written first.

## Prompt for the cold audit

```text
You are doing security audit 5 of this repo. You have no build context on purpose.
Read audits/audit-5.md (this checklist) and the "Security guardrails and audits" section of BRIEF.md.
Audits 1–4 (audits/audit-1*.md to audit-4*.md and their findings files) covered network input, names,
rate limits, server authority over pickups, damage, cooldowns, XP, levels and ultimates, LAN exposure,
ports, Docker and logs. Do not repeat them, but report anything Phase 3 (stages 3a–3l, NOTES.md from
2026-11-21 on) or Phase 4 (stages H1 and H2, NOTES.md 2026-12-02 on) broke in them.
Treat every device on the game network as untrusted. Audit the code and config; do not change them.
For each checklist item, write PASS, FINDING or NOT APPLICABLE with evidence (file:line, or the
command you ran and its output). For each finding give: severity (high / medium / low), a concrete
reproduction (a script, a command, or the exact messages a hostile client sends), the impact, and a
proposed fix with the regression test that would prove it. You may write and run throwaway scripts
in a scratch folder to confirm a finding.
Write the report to audits/audit-5-findings.md and stop. Do not fix anything.
```

## Threat model

- **The networks (unchanged from audits 3 and 4):** JCCJ's home Wi-Fi, a friend's home Wi-Fi, or JCCJ's own phone hotspot or travel router. Hostile: any other laptop on that network (a modified client, raw `@colyseus/sdk`, a raw WebSocket or plain HTTP), any household device, and a guest who is not playing. **A player in the game is hostile too:** a modified client that cheats (faking overcharges, magnet targets, map picks or citadel toggles; cooldowns; movement through solids) or spoils the run for others.
- **Out of scope:** the internet (no port is ever forwarded) and a hostile Wi-Fi owner. Plain HTTP on a shared-password Wi-Fi is an accepted risk (audit 3).
- **Accepted risks so far (NOTES.md, Standing decisions):** XP farming without enemies (audit 4 B3), emoji tag characters in names (audit 3 A8), plain HTTP and WS, one device with dozens of addresses. Report anything that makes them worse.
- **The host laptop and its user are trusted. Web pages open in the host's browser are not.**
- **Run mode on a game night is Docker** (`docker compose up -d`). `CROSSFIRE_DEBUG=1` and `CROSSFIRE_LOAD_ROOM=1` are never set on a game night; check that every debug message and key stays closed without them.

## What Phases 3 and 4 added (read NOTES.md from "2026-11-21: Phase 3 planning session" on, and BRIEF-3.md)

Use `git diff 58e5699..HEAD` (audit 4's commit) to see everything. `server/src/http/guard.ts` was not changed in that range; confirm.

- **3a, 3b:** Citadel mode (a citadel with health, a hold platform that joins the obstacles, enemy targeting of it, repairs), Citadel powers and the overcharge (`'g'` in the input's cast; within 3 m of its wall, every 45 s per element).
- **3c:** the map pick (Open field, Three gates) and the citadel toggle through the host's `setMode`.
- **3d:** four new crates (magnet with a clicked target, sentry turret with a cap, rocket launcher, amphetamines); more crates with more heroes; `TurretState` in the synced state.
- **3e:** sound files (`tools/sounds.ts`, `client/public/sounds/`); the manifest is empty today.
- **3f:** the camera option (client only) and its settings.
- **3g to 3i:** enemy behaviour (waves from 2 or 3 sides, formations, hunting the downed) and five new kinds: shieldbearer, archer, assassin, revenant, bone priest (corpses, raising, enemy bolts, the archer's aim line).
- **3j to 3l:** ×1.5 Citadel maps, enemy roads stored as a network (`shared/rules/paths.ts`), The Coil (lanes, rock rows that block movement but not shots, a wall, a drain ring), aggro rules, Overview visibility and the minimap.
- **H1, H2 (Phase 4):** new hero stats; Area as zone power; new passives and auras (Kindling, Kindled fury, Retribution, Bulwark for allies, Shrapnel, Prospector, Sapping bolts, Shred, Piercing winds, the Mist floor). The ally auras ride the existing `HeroState.auras` uint32 (low byte level 1+, bits 8–15 level 2+, bits 16–23 level 3+; bits 64 and 128 are new). No new message.
- **Not built (do not audit):** the combo rework, the Mortar Mage, stages H3 and H4 (notes only).

## Where to look

- `server/src/rooms/HoldRoom.ts` (every `onMessage`, `onAuth`, `onJoin`, `onLeave`, `onDrop`), `server/src/rooms/state.ts` (synced schema, `TurretState`).
- `server/src/sim/`: `world.ts`, `heroes.ts`, `enemies.ts`, `enemyBolts.ts`, `corpses.ts`, `pickups.ts`, `walls.ts`, `ults.ts`, `waves.ts`, `numbers.ts`, `flares.ts`, `zones.ts`, `combos.ts`, `projectiles.ts`, `tick.ts`.
- `shared/rules/`: `validation.ts`, `abilities.ts`, `auras.ts`, `bonuses.ts`, `levels.ts`, `pickups.ts`, `citadel.ts`, `maps.ts`, `paths.ts`, `obstacles.ts`, `movement.ts`, `ring.ts`, `enemies3h.ts`, `enemies3i.ts`. `shared/types.ts` (`MSG`, `SERVER_MSG`, `InputMessage`, `AURA_BITS`), `shared/tuning.ts`, `shared/heroes.ts`.
- `server/src/http/guard.ts` (the LAN boundary), `server/src/index.ts`, `server/src/app.ts`, `server/src/lan.ts`, `server/src/bots/`, `server/src/log/`.
- `client/src/hud/`, `client/src/render/`, `client/src/settings.ts`, `client/src/net/`, `client/src/debug.ts`.
- `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `tools/docker-check.sh`, `tools/lan-check.ts`, `tools/sounds.ts`, `package.json`, `package-lock.json`.
- NOTES.md entries that mention audits, and the "Game-night host checklist (away from home; audit 3)".
- Tests: `tests/regression/`, `tests/unit/server/`, `tests/integration/`.

## Checklist

### Server authority over Phase 3

1. **Overcharge (`'g'`).** Within 3 m of the wall only, 45 s per element per player, the element must match, citadel mode only, power tiers capped; not while down, dead, paused or in the lobby; the cooldown across pause, reconnect and Back to lobby; crafted positions and repeated casts in one tick.
2. **`setMode`.** Map id, citadel flag and mode: host only, lobby only, unknown map ids, wrong types, extra fields, The Coil with the citadel off, repeated calls.
3. **Magnet target.** The clicked target is resolved on the server: clamped to range and map; NaN, Infinity, huge values; many per tick; can it pull heroes, the boss or something out of the map; does pull state grow without limit?
4. **Crates.** Pick-up claim races between two players, the crate-use rate (`R`), sentry turrets (per-owner and global cap, lifetime, placement clamp: inside a column, rock, wall, ring or the citadel; owner leaves or reconnects), rocket launcher and amphetamines (stacking, duration, reset on death or Back to lobby).
5. **The citadel.** Health, repair and the wave-end repair: only the sim changes them; no client path heals or damages it; power tiers; the hold platform as an obstacle (can a hero end up inside it, or can a dash cross it?); behaviour when it falls.
6. **Enemy sim abuse.** The bone priest's raising and the corpse pool bounds, revenant rise, the 120 cap holding with raises and spawns, assassin dashes and archer bolts against obstacles (audit 4 B1's class), unbounded enemy bolts or telegraphs, spawn queues, `shotSolids` on The Coil. Can a hero's position or action make the server loop, stall or exceed the 10 ms tick budget (try a worst case: 8 heroes, The Coil or Three gates in Citadel mode, 8 turrets)?
7. **Movement and geometry on the new maps.** Crafted move vectors and aim points (huge, NaN, Infinity, negative zero, very many per tick) against the Three gates wall, the Coil's rows and lanes and the citadel ring; can a hero or a dash end outside the map or inside a solid? Re-run audit 4's B1 probes on all three maps, citadel on and off; the B1 fix must still hold.
8. **Phase 4 (H1, H2).** Can a client set or influence the aura mask? Retribution (no recursion, no kill credit abuse, the boss), Sapping, Shred state (reset on a hero switch, disconnect, reconnect, Back to lobby), Prospector's XP (anything worse than audit 4 B3), Kindling and Kindled fury (burn slots), Piercing winds (pierce state), the Mist floor, and every level-scaled field (`HERO_LEVEL_FIELDS`): can a level or catch-up value go out of range (NaN, negative, above the cap)?
9. **Client-reported values.** `settings`, `perf` and `flare` are the only things taken from the client besides input; confirm nothing new is trusted (camera mode, minimap, sound settings stay on the client).

### Messages and synced state

10. **Every message since audit 4** (`git diff 58e5699..HEAD -- shared/types.ts server/src/rooms/HoldRoom.ts`): type and range checks, host-only and phase-only gates, rate limits, the frame gate in `guard.ts`. Each has a regression test in `tests/regression/`; list any that lacks one.
11. **Synced state added in Phases 3 and 4** (citadel, turrets, magnets, map id, corpses, enemy kinds, aura bits): nothing private or exploitable (other players' reconnect data, the seed, upcoming wave contents); schema field limits (a uint8 or uint16 that wraps) in a long endless run and with 8 players on the ×1.5 Citadel maps; patch size and bandwidth at 8 players.
12. **The `numbers` message.** Still private per player. New damage sources (Retribution, Shrapnel's splash, Kindling and Kindled fury burns, turrets, rockets) credit only their owner and never leak another player's numbers; rate and size stay bounded.

### Long runs and load

13. **Memory and pools.** Server pools and maps (turrets, corpses, bolts, shred states, burn slots, the numbers ledger incl. audit 4 B2's status) across long runs, joins and leaves; `npm run sim -- --mode endless`; the client's pools.
14. **Logs.** Log size per hour in endless at 8 players; lines a client can trigger (overcharges, crate use, raises, citadel events); whether a run that never ends writes a file that never closes.
15. **Load.** A 2–3 minute `npm run load-test` smoke (the 15-minute test passed on 2026-12-02): does anything queue without bound?

### Regression pass on audits 1–4

16. **Tests.** `tests/regression/` all pass; list what each covers and any Phase 3 or 4 path that bypasses a guarded one.
17. **The LAN boundary.** `guard.ts`: Host and Origin checks, the matchmaking gate, per-address limits, kicked addresses, connection caps, `/api/lan` (loopback only). Confirm no new route. Static serving: `client/public/sounds` and other new assets, path traversal, directory listing, and that `assets/` sources, `logs/` and `.env` are never served.
18. **Reconnect and seats.** Audit 3's A3 fix and the seat rules still hold with the citadel, map changes, Back to lobby and the consented leave.
19. **Docker and the host.** `docker compose config` (limits, log rotation, `restart: 'no'`, `cap_drop`, read-only), the image (`.dockerignore` incl. `assets/kenney`, digest pin, production deps), `npm audit --omit=dev`, dependencies added since audit 4 (diff `package.json` and `package-lock.json`), and read-only checks on the real laptop (`ss -tlnp`, `ss -ulnp`, `ufw status` if readable, `docker ps` and `inspect` if readable). Write down any command that needs sudo for JCCJ to run instead of running it. `npm run lan-check` still works and the game-night host checklist in NOTES.md is still right.
20. **The client.** Any new player text (turret owner labels, citadel toasts, the minimap, hero cards for the new passives) is text only, never HTML. Settings in localStorage: junk values are ignored. Sound files fail safely. `window.__crossfire` in the production build is still read-only and shows nothing the server doesn't already send.
21. **Debug gates.** With `CROSSFIRE_DEBUG` and `CROSSFIRE_LOAD_ROOM` unset (Docker and `npm run server`), `debugHero`, `debugCrate`, `debugLevel` and any other debug path are closed; check each `onMessage` handler.

## How to run things

- `npm ci`, then `npm test` (unit + integration + regression), `npm run lint`, `npx playwright test` (first time: `npx playwright install chromium`).
- `npm run build`, then `NODE_ENV=production PORT=<spare port> LOG_DIR=<scratch>/logs npm run server` starts a production game server. Never use port 2567 (the host's real game port).
- `npm run sim` (bot runs, headless), `npm run sim -- --mode endless` (endless report), `npm run load-test -- --minutes 2` (8 bots, 120 enemies).
- `tools/smoke-server.ts` and `server/src/bots/` show how a scripted client connects with `@colyseus/sdk`. `tests/regression/raw.ts` has raw HTTP and WebSocket helpers.
- `docker compose config` shows the resolved compose file without starting anything. No sudo.
