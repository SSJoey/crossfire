# Security audit 4 (end of Phase 2)

**When:** after Phase 2's stages 2a–2h, the 2h Docker check and the 15-minute load test (all 2026-11-19), before the deferred hand checks close Phase 2.
**Focus (JCCJ, 2026-11-19):** server authority over what Phase 2 added (XP and levels, ultimates, the four new kits, the obstacles); the new messages and synced state; endless mode and long runs; a regression pass on audits 1–3. BRIEF.md has no audit 4 row; this file is its checklist.
**How:** a cold subagent started from a Claude Code session, given only this prompt and the repo (the same deviation from the brief as audits 1–3, NOTES.md 2026-11-07). It gets one extra line on where to put scratch scripts, which ports to use, and to stop what it starts.
JCCJ decides on each finding before any fix. Every fix comes with a regression test in `tests/regression/` (or a config test for the Docker files).

## Prompt for the cold audit

```text
You are doing security audit 4 of this repo. You have no build context on purpose.
Read audits/audit-4.md (this checklist) and the "Security guardrails and audits" section of BRIEF.md.
Audits 1–3 (audits/audit-1*.md, audit-2*.md, audit-3*.md and their findings files) covered network
input, names, rate limits, server authority over pickups, damage and cooldowns, LAN exposure, ports,
Docker and logs. Do not repeat them, but report anything Phase 2 (stages 2a–2h, NOTES.md from
2026-11-13 on) broke in them.
Treat every device on the game network as untrusted. Audit the code and config; do not change them.
For each checklist item, write PASS, FINDING or NOT APPLICABLE with evidence (file:line, or the
command you ran and its output). For each finding give: severity (high / medium / low), a concrete
reproduction (a script, a command, or the exact messages a hostile client sends), the impact, and a
proposed fix with the regression test that would prove it. You may write and run throwaway scripts
in a scratch folder to confirm a finding.
Write the report to audits/audit-4-findings.md and stop. Do not fix anything.
```

## Threat model

- **The networks (unchanged from audit 3):** JCCJ's home Wi-Fi, a friend's home Wi-Fi, or JCCJ's own phone hotspot or travel router. Hostile: any other laptop on that network (a modified client, raw `@colyseus/sdk`, a raw WebSocket or plain HTTP), any household device, and a guest who is not playing. **A player in the game is hostile too:** a modified client that cheats (XP, levels, ultimates, cooldowns, movement through obstacles) or spoils the run for others.
- **Out of scope:** the internet (no port is ever forwarded) and a hostile Wi-Fi owner. Plain HTTP on a shared-password Wi-Fi is an accepted risk (audit 3).
- **The host laptop and its user are trusted. Web pages open in the host's browser are not.**
- **Run mode on a game night is Docker** (`docker compose up -d`). `CROSSFIRE_DEBUG=1` and `CROSSFIRE_LOAD_ROOM=1` are never set on a game night; check that the debug messages stay closed without them.

## What Phase 2 added (read NOTES.md from "2026-11-13: Phase 2 plan" on)

- **2a:** 2 s wave breaks, the flare in any state (every 10 s), the Esc menu with "Leave game" (a consented leave), team panel health and crates, host page hero picks.
- **2b:** a 20 m ring, solid columns and rocks (`TUNING.arena.obstacles`) that block movement, hero bolts, gun shots and enemy bolts.
- **2c:** four new heroes (Brand, Quarry, Surge, Zephyr) with new E's, passives and auras (e.g. wind walls, dashes, shields, self-heals).
- **2d:** XP (kills, combos, healing teammates, revives, soak), levels 1–3, catch-up, the `debugLevel` message.
- **2e:** ultimates (`'u'` in the input's cast, level 3, every 90 s), placed ultimates in the synced state.
- **2f:** hero cards (client only).
- **2g:** endless mode (waves past 10 by formula, a boss every 10th wave, only a wipe ends it), the host-only `setMode` message (lobby only).
- **2h:** damage numbers: a private server-to-client `numbers` message per player (own dealt, taken and healed amounts only), a client settings switch.
- **Tuning after 2h:** every wave × 1.3; the enemy cap stays 120.

## Where to look

- `server/src/rooms/HoldRoom.ts` (every `onMessage`, `onAuth`, `onJoin`, `onLeave`, `onDrop`, `sendNumbers`), `server/src/rooms/state.ts` (synced schema).
- `server/src/sim/`: `world.ts`, `heroes.ts`, `ults.ts`, `walls.ts`, `waves.ts`, `numbers.ts`, `flares.ts`, `zones.ts`, `combos.ts`, `projectiles.ts`, `tick.ts`.
- `shared/rules/`: `validation.ts`, `abilities.ts`, `levels.ts`, `ultimates.ts`, `movement.ts`, `obstacles.ts`, `scaling.ts`, `numbers.ts`, `revive.ts`, `ring.ts`, `aim.ts`. `shared/types.ts` (`MSG`, `SERVER_MSG`, `InputMessage`, `NumbersMessage`), `shared/tuning.ts`, `shared/heroes.ts`.
- `server/src/http/guard.ts` (the LAN boundary), `server/src/index.ts`, `server/src/app.ts`, `server/src/lan.ts`, `server/src/bots/`, `server/src/log/`.
- `client/src/hud/` (names in toasts, team panel, cards, host page), `client/src/render/numbers.ts`, `client/src/settings.ts`, `client/src/net/`, `client/src/debug.ts`.
- `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `tools/docker-check.sh`, `tools/lan-check.ts`, `package.json`, `package-lock.json`.
- NOTES.md entries that mention audits, and the "Game-night host checklist (away from home; audit 3)".
- Tests: `tests/regression/`, `tests/unit/server/`, `tests/integration/`.

## Checklist

### Server authority over Phase 2

1. **XP.** Every XP source (kills, combos, healing teammates, revives, soak, catch-up): can a client earn XP it didn't, or farm it? E.g. heal loops between two players, a teammate taking ring damage on purpose to be healed, standing in soak, revive loops (down and revive on purpose), kills credited to the wrong player, XP while dead, paused, or in the lobby.
2. **Levels.** The cap (3), what a level raises, catch-up, and the `debugLevel` message: closed without `CROSSFIRE_DEBUG=1` in every path (Docker, `npm run server`)?
3. **Ultimates.** The `'u'` cast: level 3 only, the 90 s cooldown (and across pause, death, reconnect, Back to lobby), not while down, dead or paused; placed ultimates' positions clamped to range and map; one at a time where intended; their damage and heals within the kit's numbers.
4. **The four new kits and the old ones after 2c.** Every E and passive: cooldowns, range clamps, dashes and blinks (can Gust dash, Flame step or any dash pass through a column or rock, or leave the map?), wind walls (placement, length, count), shields (stacking), self-heals and heal-over-max (Brand, Surge, Rampage, Steroids, Lifetide), aura levels.
5. **Obstacles and movement.** Crafted move vectors and aim points (huge, NaN, Infinity, negative zero, very many per tick) against the obstacle and ring code: can a hero end up inside a column, outside the map, or cause NaN positions? Bolts through obstacles by aiming at an edge?
6. **Client-reported flags.** The aim assist setting (`MSG.settings`): does turning it on or off give anything beyond what the client could do itself? Anything else the server takes from the client as true.

### Messages and synced state

7. **Every message since Phase 1** (`setMode`, the ultimate cast, the flare in any state, `debugLevel`, `botHero` and host hero picks, the consented leave): type and range checks, host-only and phase-only gates, rate limits, and the frame gate in `guard.ts`. Each has a regression test in `tests/regression/`; list any that lacks one.
8. **The `numbers` message.** Does any player get numbers about another player (dealt by them, taken by them, heals they gave)? Can a client make the server send more (size or rate) to itself or others (e.g. many enemies in a zone; a message per tick)? Bandwidth at 8 players and 120 enemies.
9. **Synced state added in Phase 2** (level, XP, ultimate cooldown, mode, placed ultimates, walls, team panel data): nothing private or exploitable (e.g. other players' reconnect data, the run's seed, upcoming wave contents).
10. **Leave game (consented leave).** The seat, the hero and the player's XP after a leave; leave and rejoin loops (seats, logs, XP, reservation limits); leave during pause; a host page leave.
11. **Flares in any state.** The 10 s limit per player, coordinates clamped, what a flood costs (state, log, other clients).

### Endless and long runs

12. **Numbers over hours.** Wave number, enemy counts, boss HP growth (×1.25 per earlier boss), XP, timers, cooldowns, entity uids and the `numbers` ledger: overflow, Infinity, NaN, float drift, or schema field limits (e.g. a uint8/uint16 field that wraps) in a run of many hours or hundreds of waves.
13. **Memory and pools.** Server pools and maps (enemies, bolts, walls, ults, numbers ledger, per-player maps) across long runs, joins and leaves; the client's pools (damage numbers, effects, particles). Measure if you can (e.g. a fast-forwarded headless sim, `npm run sim -- --mode endless`).
14. **Logs.** Match log size per hour in endless (8 players), lines a client can trigger (ultimates, flares, levels, leaves), and whether a run that never ends writes a file that never closes.
15. **Load.** The × 1.3 waves at 8 players against the 120 cap: does anything queue up without bound (spawn queues, telegraphs)?

### Regression pass on audits 1–3

16. **Tests.** `tests/regression/` all pass; list what each covers and any Phase 2 path that bypasses a guarded one.
17. **The LAN boundary.** `guard.ts`: Host and Origin checks, the matchmaking gate, per-address limits, kicked addresses, connection caps, `/api/lan` (loopback only). Do any Phase 2 routes or messages skip it?
18. **Reconnect and seats.** Audit 3's A3 fix and the seat rules still hold with the consented leave, mode changes and Back to lobby.
19. **Docker and the host.** `docker compose config` (limits, log rotation, `restart: 'no'`, `cap_drop`, read-only), the image (`.dockerignore`, digest pin, production deps), `npm audit --omit=dev`, and read-only checks on the real laptop (`ss -tlnp`, `ss -ulnp`, `ufw status` if readable, `docker ps`/`inspect` if readable). Write down any command that needs sudo for JCCJ to run instead of running it. Does `npm run lan-check` still work, and is the game-night host checklist in NOTES.md still right?
20. **The client.** Names and other player text shown since Phase 2 (toasts like "Ana: Meteor", level-up toasts, the team panel, hero cards, the host page bot list): text only, never HTML. Damage numbers set as text. Settings in localStorage: junk values are ignored. `window.__crossfire` in the production build: still read-only, nothing the server doesn't already send.

## How to run things

- `npm ci`, then `npm test` (unit + integration + regression), `npm run lint`, `npx playwright test` (first time: `npx playwright install chromium`).
- `npm run build`, then `NODE_ENV=production PORT=<spare port> LOG_DIR=<scratch>/logs npm run server` starts a production game server. Never use port 2567 (the host's real game port).
- `npm run sim` (bot runs, headless), `npm run sim -- --mode endless` (endless report), `npm run load-test -- --minutes 2` (8 bots, 120 enemies).
- `tools/smoke-server.ts` and `server/src/bots/` show how a scripted client connects with `@colyseus/sdk`. `tests/regression/raw.ts` has raw HTTP and WebSocket helpers.
- `docker compose config` shows the resolved compose file without starting anything. No sudo.
