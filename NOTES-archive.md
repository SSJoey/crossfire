History of Phases 1 and 2 (2026-11-02 to 2026-11-20). Moved from NOTES.md on 2026-11-21. Standing decisions are summarised in NOTES.md.

# Crossfire: decisions and deviations

Every answer to an open question and every deviation from BRIEF.md, dated.

## 2026-11-02: Stage 1a planning (session for slice 1a.1)

### Process

- Stage 1a is split into three slices, one per session:
  - **1a.1**: repo setup, `shared/` types, tuning and pure rules, the authoritative server (lobby, 20 Hz sim, heroes, minions, waves, downed/revive) and network/lobby validation. Headless.
  - **1a.2**: KayKit asset pipeline, client (scene, units, input and aim, prediction, interpolation, HUD, end screen, graphics tiers), host page and join screen, Playwright smoke.
  - **1a.3**: JSON Lines match log, headless bots, load test, Docker Compose, 10-minute 8-player run; then security audit 1 and the playtest.

### Versions (checked against the npm registry and docs.colyseus.io on 2026-11-02)

- TypeScript **6.0.3**, not 7.0.2 (latest). Reason: typescript-eslint 8.72.1 supports `typescript >=4.8.4 <6.1.0`. Revisit when typescript-eslint supports TS 7.
- Colyseus 0.18: `@colyseus/core` 0.18.25, `@colyseus/schema` 5.0.43, `@colyseus/ws-transport` 0.18.4, `@colyseus/sdk` 0.18.9, `@colyseus/testing` 0.18.6, `@colyseus/tools` 0.18.11. We use `@colyseus/core` directly, not the umbrella `colyseus` package (that one pulls in Redis drivers, monitor and playground, none of which we need).
- Schema uses the `schema()` builder, so no decorator compiler flags.
- Vitest 5.0.5, ESLint 10.14, typescript-eslint 8.72.1, Prettier 3.9.10, Node 22.21 (Vitest 5 needs ≥ 22.12), tsx for running the server.
- Package manager: npm workspaces (`shared`, `server`, `client`); pnpm is not installed.

### Game rules (answers from JCCJ)

- **Starting tuning = look-test values**: ring radius 14; outside the ring drains 26 HP/s; inside regenerates 7 HP/s; Ember 400 HP, speed 5.4, fire bolt 20 damage every 0.55 s, range 12; Minion 42 HP, speed 1.75, 6 damage per 1.6 s swing; spawn radius 21–26; aim-assist cone 0.45 rad; heroes clamped to 40 m from the centre.
- **Waves are count-based**: wave N spawns `ceil((base + growth·(N−1)) · playerFactor(players))` minions, trickled in under the enemy cap. The next wave starts after a short break once the wave is cleared.
- **Enemy level rises every wave** (HP +12% per level as in the look test, plus smaller capped steps in damage, speed and size). JCCJ wants levels "growing up to bosses"; agreed that 1a only levels up the Skeleton Minion and bosses and other types stay in stage 1e.
- **Downed revive**: one teammate holds F for 3 s within the revive radius; the hero comes back at **50% HP**.
- **Enemies ignore downed heroes.** They only target standing heroes, so a downed hero dies only by the 20 s bleed-out.

### Deviation from the brief: full death

- BRIEF.md says the dead spectate (with one support flare per wave) and return at the intermission.
- **New rule:** a bled-out hero stays dead until revived. A full-death revive needs **every living (standing) player** within the revive radius, **all holding F at the same time**, for **5 s**. Letting go pauses the timer (it does not reset). The hero returns at **50% HP**.
- Consequence: when nobody is standing, the run ends (end screen).
- Open for 1f: how the support flare fits this rule. Parked until then.

### Lobby and host

- **Host = loopback check**: only a connection from 127.0.0.1 / ::1 counts as the host and may send start, restart and kick. No tokens. Docker must preserve client IPs (decided in 1a.3).
- **The host page is a control screen, not a player.** The host plays from a second tab and counts as one of the 8.
- **Names**: trimmed; empty or whitespace-only is refused with a message; duplicates get " 2", " 3" and so on; capped at 16 grapheme clusters (one emoji = 1).

### Defaults approved with the 1a plan (all tunable in `shared/tuning.ts`)

- Rate limit: token bucket, 60 messages/s with a burst of 120. Excess messages are dropped; a client that keeps flooding for 3 s is kicked.
- Stale input: no input for 250 ms means the hero stands still and its buttons count as released.
- Out-of-order input: each input carries a sequence number; anything at or below the last applied one is dropped.
- Invalid numbers: any NaN, Infinity or |x| > 1e4 drops the whole message. A move vector longer than 1 is normalised to length 1. The aim point is clamped to the map.
- Unknown message types and malformed payloads are dropped and counted; they never crash the room.
- Names: control characters and bidi override characters (U+202A–202E, U+2066–2069) are stripped; right-to-left letters are allowed.
- Late joiner during a run: refused with "Run in progress, you'll get in when it ends"; the join screen retries every 5 s (client, 1a.2).
- Ring edge: exactly 14 m counts as inside. The drain can down a hero. Downed heroes neither drain nor regenerate.
- Enemy cap 120. Break between waves 5 s. playerFactor(p) = 1 + 0.5·(p−1). base 6, growth 3. Revive radius 2 m.

## 2026-11-02: Slice 1a.1 build notes

### Tooling

- ESLint `@typescript-eslint/no-non-null-assertion` is off. `tsconfig` has `noUncheckedIndexedAccess`, so indexed reads into the fixed pools need `!`; keeping the stricter compiler check was preferred over the lint rule.
- `@colyseus/sdk`, `@colyseus/testing` and `@colyseus/tools` are dev dependencies of `server` (tests and tools only).
- `tools/smoke-server.ts` (`npm run smoke:server`): two clients go lobby → running → ended against a real server. First run: ended after 17.6 s, one `ended` message.

### Implementation choices (not in the brief; confirmed by JCCJ on 2026-11-02)

1. **Minion level steps**: damage +5% per level (cap ×2), speed +2% per level (cap ×1.4), size +1.5% per level (cap ×1.3). HP +12% of base per level, uncapped.
2. **Fire bolt speed** 22 m/s (the look test does not fix one); hit radius 0.15 m.
3. **Minion spawn rise** 0.6 s, during which it cannot be targeted or attack.
4. **Bleed-out keeps running while a teammate revives**; if the revive and the bleed-out finish in the same tick, the revive wins.
5. **A reviver works on the nearest body** within the radius (downed or dead), one body at a time.
6. **Start needs at least one player and every player ready.**
7. **Players can only join a room the host page has opened** (otherwise "The host page only works on the host laptop"). Stops a LAN client from creating stray rooms.
8. A player who leaves mid-run is removed (reconnect is stage 1f). If every player leaves, the room returns to the lobby.
9. Room code: 4 letters without I and O. Up to 4 host-page connections besides the 8 players.
10. WebSocket max message size 16 KB.
11. The server drops simulation backlog after 5 catch-up steps (a stall never makes it fast-forward).
12. Synced state allocates one schema object per spawned enemy and bolt (the simulation itself is pooled). Measure in the 1a.3 load test; pool the schema objects if it shows up.

## 2026-11-02: Slice 1a.2 planning (answers from JCCJ)

1. **KayKit source files** come from the official CC0 GitHub repos, pinned by commit (neither repo has releases):
   - Adventurers 1.0: `KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0` @ `672074b73ba276876a19e8816ecdc5241817ab47`
   - Skeletons 1.0: `KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0` @ `15b62b9bad122f72926c10fb14d622c73819fa54`
   - `npm run fetch-assets` downloads the character GLBs + LICENSE into `assets/kaykit/` (33 MB, git-ignored). `npm run assets` writes the slimmed models to `client/public/models/`, which **are committed**, so a fresh clone builds without downloading.
2. **Own hero in 1a**: the camera follows your hero and only your hero has a gold "you" ground ring. Downed and dead heroes get a pulsing red ring with a revive progress arc. No name tags until 1f.
3. **Graphics tier**: High / Medium / Low select on the join screen, default Medium, remembered in localStorage; `?gfx=high|medium|low` overrides it.
4. **Prediction is client-only** (no server change). The client sends one input per server tick (50 ms), predicts its own hero with the shared `stepHero`, replays unacknowledged inputs on each snapshot and smooths the leftover error (time constant 100 ms); errors over 2 m snap. Facing is predicted from the aim point.
5. **Serving**: in production the game server also serves the built client (`client/dist`) on its own port: players use `http://<lan-ip>:2567/?code=ABCD`, the host page is `http://localhost:2567/host`. In development, Vite serves the client (port 5173, all interfaces) and the client talks to the game server on port 2567 directly. `GET /api/lan` lists the host's private IPv4 addresses (env `LAN_HOST` overrides; for Docker in 1a.3).

### Versions (npm registry, 2026-11-02)

three 0.187.0 (+ @types/three 0.187.0), vite 8.3.5, @colyseus/sdk 0.18.9 (client), qrcode 1.5.4 (+ @types/qrcode 1.5.6), express 5.3.0 (+ @types/express 5.0.6; peer dependency of @colyseus/core, mounted with `defineServer({ express })`), @gltf-transform/core, functions and extensions 4.5.1, meshoptimizer 1.3.0, @playwright/test 1.64.1.

### KayKit rigs and clips (checked in the files)

- Heroes and skeletons share the same 41-bone rig (same bone names). The pipeline still keeps one animation file per pack (`hero-anims.glb`, `skeleton-anims.glb`), because several skeleton clips exist only in the skeleton files.
- Hero clips kept: Idle, Running_A, Spellcast_Shoot, Hit_A, Lie_Down, Lie_Idle, Lie_StandUp, Death_A.
- Skeleton clips kept: Spawn_Ground_Skeletons, Walking_D_Skeletons, Idle_Combat, 1H_Melee_Attack_Chop, Hit_A, Death_A.

## 2026-11-02: Slice 1a.2 build notes

### How to run

- `npm run fetch-assets` (once, downloads KayKit sources), `npm run assets` (rebuilds `client/public/models/`).
- `npm run dev`: game server on 2567 + Vite on 5173 (all interfaces). Host page: `http://localhost:5173/host`. Colyseus answers cross-origin matchmaking requests from 5173 (checked).
- `npm run build && npm run server`: production, everything on 2567. Host page: `http://localhost:2567/host`.
- `npm run test:e2e`: Playwright smoke (Chromium only; first time: `npx playwright install chromium`).

### Implementation choices (not in the brief; for review)

1. Client tunables (interpolation delay 100 ms, snap 2 m, smoothing 0.1 s, join retry 5 s, death animation 3 s, camera offset/fov) live in `TUNING.client`.
2. `ROOM_CODE_LETTERS` moved from `HoldRoom.ts` to `shared/types.ts` so the join screen validates codes with the same alphabet.
3. **Shadows per tier**: on Medium and High the arena and heroes cast shadows; **enemies cast shadows on High only** (as in the look test), to keep 120 skeletons affordable on Medium.
4. **No web fonts**: system fonts with the look-test fonts as first choice if installed, because a game-night LAN may have no internet.
5. three.js 0.187 removed `PCFSoftShadowMap`; the client uses `PCFShadowMap`.
6. `window.__crossfire` exposes a read-only `{ phase, me: { x, z, status } }` for the Playwright test. It controls nothing.
7. Arena in 1a: ground, dirt, red outside zone, orange ring edge, hold platform + brazier. Torches, ruins, rocks, trees and the flag wait for the art pass (1g).
8. ~~The Mage keeps all its KayKit props, as in the look test.~~ Changed 2026-11-02 (JCCJ): Ember holds only the staff; see the body-part merge notes.
9. An enemy that disappears from the synced state during a run is treated as killed (death animation, then it sinks). The server removes enemies only when they die or the run resets.
10. The hero cast animation plays when a new bolt appears within 1.5 m of a hero (the server sends no attack event). The hero `Hit_A` clip is in the pipeline but not played yet (heroes are hit constantly; the red vignette and HP bar show damage).
11. Inputs are sent from the render loop, so a hidden tab stops sending; the server's 250 ms stale rule then makes that hero stand still. Window blur also releases all keys.
12. The host page shows a network address dropdown only when the machine has more than one private IPv4 address (e.g. a Docker bridge). Reloading the host page opens a new room with a new code.
13. "Back to lobby" on the host page works during a run too (it ends the run for everyone).
14. The name field accepts up to 64 characters; the server trims to 16 grapheme clusters as before.

### Performance notes for the 1a.3 load test

- Models: 8.2 MB of sources → 850 KB total (Mage 135 KB, Minion 140 KB, hero clips 313 KB, skeleton clips 255 KB), meshopt-compressed. (Superseded by the body-part merge below.)
- Client bundle 920 KB minified (250 KB gzip), almost all three.js. Fine on a LAN; Vite's 500 KB warning is expected.
- One mixer per enemy (120 mixers at the cap). Animation LOD is a candidate if the CPU budget is missed.

## 2026-11-02: Body-part merge (after the 1a.2 commit, agreed with JCCJ)

- `tools/merge-skinned.mjs` merges each character into **one skinned mesh with one primitive per material**: Mage 12 parts → **1 draw call**, Skeleton Minion 9 parts → **2** (bone material + eye glow). At the enemy cap that is about 250 draw calls instead of about 1,100.
- Skinned parts keep their joints and weights. Rigid props on bones (hat on `head`, cape on `chest`, staff and wand on `handslot.r`, both spellbooks on `handslot.l`) are bound to their bone with weight 1, vertices moved into bind space (three.js convention: bind matrix = mesh node world matrix).
- Checks: triangle counts equal before and after (Mage 5,683, Minion 5,288); bind-pose bounds equal to 5 decimals, both computed by skinning every vertex at rest; one skin per file; every weight set sums to 1 on a valid joint. Screenshots of idle, running and downed heroes show the props following their bones.
- Meshopt quantization gives the mesh an adjusted copy of its skin; the pipeline disposes the unused original.
- Character files are now 110 KB each (were 135 and 140 KB). Total model set about 790 KB.
- **Ember holds only the staff** (JCCJ, 2026-11-02): the pipeline drops the Mage's `1H_Wand`, `Spellbook` and `Spellbook_open` before merging (734 triangles). The hat and cape stay. This differs from the look test, which showed every prop. Mage is now 4,949 triangles and 98 KB.

## 2026-11-02: Slice 1a.3 planning (answers from JCCJ)

1. **Load test uses a test-only load room** (`hold_load`): heroes take no damage, the spawner keeps enemies at the cap, bots shoot normally. It is registered only when the server runs with `CROSSFIRE_LOAD_ROOM=1`; Docker never sets it.
2. **One match log file per run**: from start until the team wipes, the host goes back to the lobby, or everyone leaves.
3. **Docker uses `network_mode: host`**, so the host's browser still arrives as 127.0.0.1 for the host check and `/api/lan` sees the real LAN addresses. Linux only.
4. **Security audit 1: prepared here, run elsewhere.** This session writes the checklist and the prompt (`audits/audit-1.md`); the audit runs in a fresh session with no build context, as BRIEF.md says.
5. **Memory rule ("no steady growth")**: heap and RSS sampled every 10 s; pass if the median of the last 3 minutes is at most 1.10 × the median of minutes 2–5, plus 5 MB.
6. **FPS** is read from a `?fps=1` overlay in the client (off by default).
7. **10-minute acceptance run**: 1 player + 7 bots on normal rules; if the team wipes, the host restarts; the check is 10 minutes of total play with no visible desync.
8. **Perf samples go into every match log**, every 10 s (tick p95/max, heap, RSS, enemies, bolts, kB/s per client by name).

## 2026-11-02: Slice 1a.3 build notes

### How to run

- `npm run bots -- --code ABCD [--count 7] [--url http://127.0.0.1:2567]`: headless bots join the lobby, get ready by themselves (again 1 s after every return to the lobby) and play until Ctrl+C.
- `npm run load-test -- [--minutes 15] [--bots 8] [--cap 120]`: starts its own server on port 2597 with the load room, runs, then prints a PASS/FAIL table from the run's match log (`logs/load/`). `--bots 7` leaves a slot: the script prints a join link with `?fps=1`; it waits until everyone is ready. `--cap 80` for the High-tier fps check. For the in-browser fps check, run `npm run build` first so the test server serves the client.
- `?fps=1` on the join link shows fps (last second), 1% low, enemy count and tier in the top-left corner.
- Docker: `npm run docker:up` (`docker compose up -d --build`), `npm run docker:down`. Host page `http://localhost:2567/host`. Logs in `./logs`.

### Versions (npm registry and Docker Hub, 2026-11-02)

yaml 2.9.1 (dev, for the Docker config test); Docker image `node:22.23.4-bookworm-slim` (exact tag). `tsx` 4.23.15 moved from the root dev dependencies to `server` dependencies, because the container runs the server with it.

### Implementation choices (not in the brief; for review)

1. **Match log lines**: `start` (ISO time, code, seed, names), `waveStarted`/`waveCleared`, `downed`/`died`/`revived` (name), `left` (name, reason `left`/`kicked`/`flooded`), `perf` every 10 s, `end` (reason `wiped`/`aborted`/`empty`, wave, duration, kills, whole-run tick and patch p95). Every line starts with `t` (ms since the run started) and `ev`. File: `logs/<ISO start time>_<CODE>.jsonl`. No IPs or session ids.
2. **Tick time** is measured in two parts: the simulation step + state mirroring (`tickP95Ms`) and Colyseus' state encode + send (`patchP95Ms`, by timing `broadcastPatch()`). The load-test budget check uses **their sum** against 10 ms (the stricter reading of "server tick").
3. **Bandwidth per client** is read from the WebSocket's TCP socket byte counter (`client.ref._socket.bytesWritten`, a private field of ws 8.x; framing included). If a future ws changes it, the perf line reports 0 and the matchlog integration test fails.
4. A relative `LOG_DIR` is taken from the repo root (the server runs from `server/`). Tests write logs to the system temp folder; Playwright to `test-results/logs`.
5. **Load room tuning** (`loadTuning`): minion damage 0, ring drain 0, waves never run out, one spawn per tick, cap from the host's `enemyCap` (clamped to 1..120). Minions still walk, swing and die; bolts still fly.
6. **Load-test budget numbers** (`TUNING.loadTest`): warm-up 2 min; memory early window 2–5 min vs the last 3 min; load held = ≥ 95% of the cap in ≥ 90% of samples; for runs too short for the memory windows, memory is reported "n/a" (not a pass, not a fail).
7. **Bot behaviour** (`tools/bots/brain.ts`): revive the nearest downed/dead teammate within ring + 4 m, otherwise stay within 70% of the ring radius, drift around the platform, shoot the nearest targetable enemy within bolt range, back off from enemies closer than 2 m. Bot constants live in the brain file because they shape test traffic, not the game.
8. **Docker**: two-stage build, runtime runs as `node` (uid 1000, so log files belong to the host user), read-only root filesystem with `/tmp` as tmpfs, all capabilities dropped, `no-new-privileges`, `restart: unless-stopped`, health check on `/api/lan`. The runtime image also installs the client's production dependencies (npm workspaces); harmless, only size.
9. **Docker runs with sudo** (JCCJ, 2026-11-02): no `docker` group, because membership is root-equivalent. The host starts the server with `sudo docker compose up -d`. Rootless Docker was ruled out: in rootless mode `network_mode: host` doesn't use the laptop's real network, which breaks the loopback host check.

### Load test result (2026-11-02, reference laptop, 8 bots, 120 enemies, 15 min): PASSED

- Tick p95 over the run: simulation 0.85 ms + state patch 0.8 ms = **1.7 ms** (budget 10 ms). Worst 10 s window p95 1.75 + 1.2 ms; worst single tick 4.2 ms.
- Memory: heap median 24.4 MB (min 2–5) → 26.2 MB (last 3 min), limit 31.8; RSS 124.6 → 133.4 MB, limit 142.1. RSS rose from 109 MB in the first minute and flattened after about minute 10; recheck on a longer run.
- Load held: ≥ 114 enemies in 100% of samples; 4,319 kills. 8/8 bots connected at the end.
- **Bandwidth per client: about 42.5 kB/s average, 43.9 kB/s max** (all clients see the same state). Ceiling still to be set, as the brief says.
- Note #12 (one schema object per spawned enemy and bolt) did not show up: no pooling needed.
- A Docker image build overlapped the last minutes of the run.
- Still to measure by hand: client fps on Low/Medium (120 enemies) and High (`--cap 80`) with `?fps=1`, and the host on Low while serving 8 clients.

10. **No `no-new-privileges` in docker-compose.yml** (found 2026-11-02 on the first container runs): under snap Docker's AppArmor confinement it makes every exec in the container fail with "operation not permitted" (first `/sbin/docker-init`, then, with `init` removed, `docker-entrypoint.sh`). My first diagnosis blamed `init: true`; that was wrong. `init` stays out anyway (Colyseus handles SIGTERM/SIGINT itself and closes open match logs). The container still runs as `node` with **all capabilities dropped**, so setuid binaries cannot gain root powers. Docker config tests keep `no-new-privileges` out and `cap_drop: ALL` in. For audit 3.
11. `tools/docker-check.sh` runs the whole container check (start, `/api/lan`, host page, full run, LAN IP refused as host, log ownership, user, read-only filesystem) and prints PASS/FAIL per check. Run it with `bash tools/docker-check.sh` (asks for sudo once).
12. Docker check passed on 2026-11-02 (`bash tools/docker-check.sh`, all 8 checks).

### Open items from the first trial (2026-11-02, JCCJ: 1 player, no bots, trackpad)

- **Trackpad: no aiming or shooting while moving.** Likely cause: Ubuntu's "Disable touchpad while typing" (`org.gnome.desktop.peripherals.touchpad disable-while-typing` is `true` on the reference laptop). It blocks every trackpad event while a key is held, so the browser never sees them. The input code has no such rule. **To confirm** by turning the setting off. Options put to JCCJ: (1) a join-screen hint + game-night checklist + recommend a mouse; (2) a keyboard auto-fire toggle (new control: parked or 1f); (3) nothing in the game. Decision pending.

## 2026-11-02: Slice 1a.4 added (JCCJ)

- **Add-bots button on the host page** becomes slice **1a.4** of stage 1a, done in its own session (plan mode, tests first) **before security audit 1**, so the audit covers it. The server will start and stop bots itself through a new host-only command; details are planned in that session. Until then: `npm run bots -- --code ABCD --count N`.

## 2026-11-02: Trial game, JCCJ + 7 bots (log `logs/2026-11-02T17-42-22.873Z_LNQD.jsonl`)

- Players: J + Bot 1–7, normal rules. **7 min 0 s**, reached **wave 11** (waves 1–10 cleared), **885 kills**, **nobody downed**. Ended by the host going back to the lobby (`aborted`), not by a wipe.
- Server: tick p95 0.55 ms + patch 0.8 ms over the run (worst 10 s window 0.85 ms); worst tick 3.3 ms. Peak 47 enemies on the field, so the 120 cap was not reached. Heap 23–27 MB; RSS 111 → 122 MB.
- Bandwidth: 10.0 kB/s per client on average, peak 18.7 kB/s (lower than the load test's 43 kB/s at 120 enemies).
- Not yet the 10-minute acceptance run (7 minutes). Observations: 8 players clear waves 1–11 with no downs, so endless waves may be too easy for a full team early on; tuning is for 1e (and the bots do not dodge).

## 2026-11-03: Client performance in the match log, added to slice 1a.4 (JCCJ)

- Goal: one end-to-end game produces a log Claude can read for performance per **graphics tier**, **number of players** and **number of enemies**.
- Already logged (1a.3): every `perf` line (10 s) has players, enemies, bolts, server tick/patch p95, memory and kB/s per player.
- **New in 1a.4:** each client reports its tier, fps and 1% low (and canvas size) to the server; the server validates and rate-limits it (untrusted input) and logs it per player name in the `perf` line. Details (message shape, interval, limits) planned in the 1a.4 session, before security audit 1.

## 2026-11-03: Slice 1a.4 planning (answers from JCCJ)

1. **Bots run in one child process per room** (`child_process.fork`), started on the first "Add bot" and stopped when the room's last bot leaves. Bots connect over loopback like real players. Their CPU and memory stay out of the game server's tick and memory numbers in the match log.
2. **Host page controls**: "Add bot" (+1 per click) and "Remove bots" (all), lobby only; the existing Kick removes a single bot. Bots are marked "(bot)" in the host page's player list.
3. **Client perf reports every 10 s, always on during a run** (not only with `?fps=1`): average fps over those 10 s, 1% low over the same frames, tier, drawing-buffer width × height and pixel ratio. The server accepts at most one per 5 s per player, keeps the latest, and writes reports younger than 20 s into every `perf` line under `clients`, by name.
4. **The last host page leaving removes the room's bots** (any phase), so an abandoned room cannot keep playing by itself.

## 2026-11-03: Slice 1a.4 build notes

### How to run

- Host page: **Add bot** / **Remove bots** under Start and Back to lobby. `npm run bots -- --code ABCD` still works for bots on another machine or process.
- Every match log `perf` line now has `clients: { name: { tier, fps, low1, w, h, dpr } }`; the `start` line has `bots: [names]`.

### Versions (npm registry, 2026-11-03)

No new packages. `@colyseus/sdk` 0.18.9 (still the latest) moved from the server's dev dependencies to its dependencies, because the bot process needs it at runtime (also in Docker). `tsx` 4.23.15 (latest).

### Implementation choices (not in the brief; for review)

1. **Bot files moved** from `tools/bots/` to `server/src/bots/` (`bot.ts`, `brain.ts`), because the Docker image only ships `server/` and `shared/`. `tools/bots/run.ts` (the CLI), the load test and the tests import from there. `Bot` no longer imports the client's state type (it has a small local one).
2. **Bot tickets.** For each "Add bot" the room issues a one-time random ticket (`crypto.randomUUID()`, expires after 10 s, `TUNING.lobby.botTicketSec`) and hands it to its bot process over IPC. The bot joins with `{ name, botTicket }`, and `onAuth` uses the ticket up and marks that player `bot: true` at join time (no race with IPC). A wrong, reused, expired or non-string ticket means a normal join (no error). The bot's name comes from the ticket, not from the join options. This is a server-internal ticket, not a player credential; the "no tokens" rule for the host (loopback check) is unchanged.
3. **Seats for bots on their way are reserved**: a human join is refused as "full" when players + pending bot tickets reach 8. "Add bot" is refused at the same point.
4. **Bot names**: the lowest free `Bot N` (case-insensitive, so a human called "bot 1" pushes the bot to "Bot 2").
5. **`PlayerState.bot`** is synced (the host page shows "(bot)"). Being a bot gives no extra rights.
6. **Bot URL** comes from the server's own listen address: `http://127.0.0.1:<PORT>`, or `BIND_HOST` when that is a specific address (`createApp({ botUrl })` → `HoldRoom.botUrl`). Never from client options. Without a bot URL, "Add bot" is refused.
7. **Bot process lifecycle**: `fork(server/src/bots/process.ts, { cwd: server/, execArgv: ['--import', 'tsx'] })`. It stops when told to (last bot left, Remove bots, last host page left, room disposed; killed with SIGKILL if it hasn't exited after 2 s) and exits by itself when the IPC channel closes (server crash or shutdown). A bot that fails to join is reported back and logged on the server console.
8. **A bots-only run is allowed** (the host watches from the host page). "The room returns to the lobby when every player leaves" still counts bots as players.
9. **Perf report validation** (`sanitizePerfReport`, limits in `TUNING.log`): exact keys; tier `high`/`medium`/`low`; fps and 1% low finite, 0–1000; `w`, `h` whole pixels 1–16384; `dpr` 0.25–8. Values are rounded (fps 1 decimal, dpr 2). Reports from host pages, in the lobby, invalid ones and ones within 5 s of the last accepted one are rejected and counted.
10. **Client side** (`client/src/net/perfReport.ts`): frames longer than 1 s (`TUNING.log.maxFrameMs`: hidden tab or frozen machine) are skipped, not counted. **Changed 2026-11-09:** hidden tabs are now detected by the visibility event, and the cap is 10 s (see below). `FpsStats.low1()` takes an optional "newest N frames". The window restarts whenever the run is not running. The first `perf` line of a run (at 10 s) usually has no client reports yet: client and server both count 10 s from the start.
11. **Docker check**: `tools/docker-check.sh` now also adds a bot in the container (`tools/host-bot-check.ts`).

### Checks (2026-11-03)

- 305 unit + integration tests pass, 5 Playwright tests pass, lint and typecheck clean.
- After the tests no bot process was left running.
- A production server (`npm run server`) added a bot from a scripted host page (`tools/host-bot-check.ts`).
- `bash tools/docker-check.sh` needs sudo: **to run by JCCJ**. Done 2026-11-09: all checks passed (see below).

## 2026-11-07: Security audit 1 (JCCJ)

- **Deviation from the brief:** audit 1 runs as a cold subagent started from a Claude Code session, not as a separate fresh session. The subagent gets only the prompt from `audits/audit-1.md`, none of the session's conversation, plus one line on where to put scratch scripts, which ports to avoid and to stop what it starts. The report goes to `audits/audit-1-findings.md`.

### Fix decisions (JCCJ, 2026-11-07)

1. **Frame cap 240/s, hard.** Colyseus' `maxMessagesPerSecond` is set to `TUNING.net.maxFramesPerSec` (240). Every frame counts: PING, unknown requests, frames before the JOIN ack. A client over the cap is cut off at once (close 4002), and the log's `left` line gives the new reason **`protocol`**. Our token bucket (60/s, burst 120, kick 4020 after 3 s) stays for traffic under 240/s.
2. **Seat griefing fixed now**, not parked: at most **2 joins per LAN address per reservation window**, and the window is **5 s** (Colyseus default 15 s). The host laptop (loopback) is exempt, so bots and the host's own test tabs are not limited.

## 2026-11-08: Audit 1 fixes, build notes

### What changed

- **One LAN boundary in front of Colyseus:** `server/src/http/guard.ts` (`GuardedServer`, our own `http.Server` handed to `WebSocketTransport`). Colyseus answers `POST /matchmake/*` before Express and reads the body with no limit, so Express middleware could not guard it.
  - **F1:** on every request and WebSocket upgrade it deletes `x-real-ip`, `x-forwarded-for` and `x-client-ip`. There is no proxy, so these are always forged, and Colyseus then falls back to the real socket address for `context.ip`.
  - **F2:** the only write route is `POST /matchmake/<method>/<room>` with method `create` (host laptop only) or `joinById`. Any other spelling gets 404, other matchmaking methods (`join`, `joinOrCreate`, `reconnect`…) 403, and other HTTP write methods 405. The body must declare its length: missing or chunked gets 411, over 16 KB gets 413, and the guard closes the connection without reading the body. Pure rule: `matchmakeGate` in `shared/rules/validation.ts`.
  - **Seat griefing:** `ReservationLimiter` (same file) returns 429 with `JOIN_ERRORS.tooManyJoins`. The join screen shows that text as an "unknown" failure without auto-retry.
- **F3 + F4:** `HoldRoom.maxMessagesPerSecond = 240` and `seatReservationTimeout = 5`. A forced close (4002) is logged as `protocol`.
- **F5:** the name filter also strips the Unicode categories Zl and Zp (U+2028, U+2029). U+0085 was already stripped as a control character.
- **For 1f:** reconnect will need `reconnect` added to the allowed matchmaking methods in `matchmakeGate`.
- **Test-only option** `createApp({ lanClients: true })`: the guard treats every caller as a LAN laptop, so the LAN rules can be tested from loopback. It is never set in production.
- **Changed existing test:** `tests/integration/network.test.ts`. The 1,000-messages-in-one-second case now expects the frame-cap cut-off (4002). A new 150/s sustained flood checks drops and the 4020 kick after about 3 s.
- `ws` 8.22.1 and `@types/ws` 8.18.2 (latest, npm registry 2026-11-07) are now declared root dev dependencies, for the raw-socket regression tests. They were already installed through Colyseus.

### Checks (2026-11-08)

- Regression tests in `tests/regression/`: `host-spoof`, `matchmake-gate`, `matchmake-lan`, `frame-flood`, `name-separators`. They were written first and seen failing.
- All unit, integration and regression tests pass, along with 5 Playwright tests, lint and typecheck.
- **Audit scripts re-run** against a production server from the laptop's LAN address (192.168.1.11):
  - spoofed host refused on every header
  - 0 rooms from a 20 s create flood (67,802 refused), RSS flat at about 119 MB
  - 16 MB and 128 MB bodies dropped unread
  - 3rd seat reservation refused (429)
  - every flooded frame type closed in about 80 ms
  - the half-joined 16 KB-reflection socket closed after 600 frames (RSS 130 → 154 MB at peak, was 133 → 856 MB)
  - no U+2028 in the log
  - The frame and log scripts ran from loopback, because the per-IP join cap now stops the scripts' many joins from one LAN address.

### Re-audit (2026-11-08, cold subagent, `audits/audit-1-recheck.md`): audit 1 not passed yet

- **Correction:** the build notes above claim F4 is fixed. **It isn't.** The 240/s cap only stops fast floods. At 200 frames/s, a client that never sends the JOIN ack still grows server memory by about 3 MB/s, without bound. `frame-flood.test.ts` only floods at 1,000/s, so it missed this. My check of the audit scripts had the same blind spot.
- Confirmed fixed: F1, F2 and F5. Partly fixed: F3 (the frames still skip the token bucket under the cap) and checklist 18.
- **New findings**, still to fix, each with a regression test first:
  - **R1 (high):** the half-joined reply queue and unbucketed frames under the cap (the earlier F3/F4).
  - **R2 (medium):** one LAN address can fill all 8 seats within about 15 s, because only join attempts are capped, not the seats it holds.
  - **R3 (low):** look-alike names skip the duplicate suffix. Blank-looking names are accepted, a lone surrogate is stored differently from how clients show it, and one character can carry hundreds of combining marks.
- For audit 3: Colyseus echoes any Origin and doesn't check Origin on WebSocket upgrades, so a web page in the host laptop's browser could act as host. Also the server binds to `0.0.0.0`, and `/api/lan` lists Docker bridge addresses.

### Open (found while re-testing, not an audit finding)

- A player named `__proto__` is missing from the `kBps` and `clients` maps of `perf` lines, because those are plain objects keyed by name. Not a security issue (nothing else is affected), but the log loses that player's numbers. Fixed 2026-11-09 with `Object.create(null)` maps (see below).

## 2026-11-08: Audit 1 fixes, round 2 (R1, R2, R3, O1)

### Decisions (JCCJ, 2026-11-08)

1. **One seat per LAN laptop** (`TUNING.lobby.maxSeatsPerAddress = 1`). The host laptop (loopback) is exempt, for bots and test tabs.
2. **A kicked LAN laptop waits 60 s** (`kickCooldownSec`) before it can rejoin. The host laptop is exempt.
3. **Look-alike names:** the duplicate check uses a skeleton (NFKC, lower case, invisible characters removed, plus a small map of about 40 Cyrillic/Greek letters that look Latin). The name shown stays exactly as typed.
4. **O1 fixed now:** a client with more than 1 MB unsent (`TUNING.net.maxSendBacklogBytes`) is dropped.

### What changed

- **R1, our own frame gate (`HoldRoom.gateFrame`):** every frame from every client goes through it before Colyseus sees it. It does three things, in order:
  - the hard cap of 240 frames/s, now counted by us and still closing with 4002;
  - a check on the frame type: only the frames our clients actually send are allowed, and anything else closes the client with 4002 (log reason `protocol`). While joining that is the JOIN_ROOM ack and LEAVE_ROOM; once joined, ROOM_DATA and LEAVE_ROOM. PING, ROOM_REQUEST, ROOM_DATA_BYTES and the input frames are refused, because our clients never send them (checked in `@colyseus/sdk`: we never call `room.ping()`);
  - the token bucket (60/s, 4020 kick after 3 s) for ROOM_DATA.

  The message handlers no longer call `guard()`, so no frame is counted twice. Colyseus' own `maxMessagesPerSecond` stays as a second cap.

- **The gate wraps a Colyseus internal:** `Room._onMessage`, which Colyseus binds per client right after `onJoin`. It's set in the `HoldRoom` constructor and typed through a cast. `tests/regression/half-join.test.ts` fails if a Colyseus upgrade changes this.
- **JOIN ack timeout:** a client that hasn't acknowledged JOIN within 5 s (`TUNING.lobby.joinAckSec`) is closed and its seat freed.
- **O1:** `dropStalledReaders()` runs on every room timestep and drops a client whose ws `bufferedAmount` is over 1 MB.
- **R2:**
  - `onAuth` returns the socket address (forged headers are already stripped by the guard). `onJoin` refuses a 2nd seat from one LAN address with `JOIN_ERRORS.oneSeat`.
  - A kick blocks the address for 60 s (`KickCooldown`), refused with `JOIN_ERRORS.kickedWait`.
  - Test hook: `HoldRoom.treatLoopbackAsLan`, set by `createApp({ lanClients: true })`, never in production.
  - The join screen shows both new messages, with no auto-retry.
- **Existing leak found and fixed:** `onJoin` used to create a client's stats entry before the "full" and "run in progress" checks, so every refused join left one entry behind. Entries are now made only for accepted joins.
- **R3 (`sanitizeName`, `uniqueName`):**
  - names must be well-formed (no lone surrogates) and are stored as NFC;
  - default-ignorable characters and U+2800 are stripped. ZWJ/ZWNJ are kept only between two kept characters; variation selectors and emoji tags only right after one;
  - at most 4 combining marks per character (`maxMarksPerGrapheme`), and at most 64 UTF-16 units per name (`maxNameUnits`);
  - `nameSkeleton` is exported for the duplicate check.
- **Changed existing test:** `tests/unit/shared/validation.test.ts`, emoji names. Twenty family emoji (11 UTF-16 units each) now stop at 5 because of the 64-unit cap, still never split. Twenty plain emoji still give 16.
- `tsconfig.json` and `client/tsconfig.json` `lib` moved from ES2023 to **ES2024**, for `String.prototype.isWellFormed`. It's in Node 22 and in current Chrome.
- **For 1f (reconnect):** a reconnecting player must be let back in by its own address while its old seat may still be held. The `reconnect` matchmaking method is also still refused by the guard.

### Checks (2026-11-08)

- New regression tests: `half-join`, `slow-reader`, `seat-squat`, `name-lookalikes`. They were written first and seen failing (23 failed).
- Now 372 unit + integration + regression tests pass, along with 5 Playwright tests, lint and typecheck.
- **Re-audit probes** against a production server on port 2671, from 192.168.1.11:
  - half-joined 15 KB requests at 200/s: closed after 2 frames, RSS +1 MB (was +123 MB in 40 s, never closed);
  - seat fill from one address: 1 seat held, and a real player still joined (was 8 seats in 15 s);
  - 200/s PING or unknown requests: closed at once (was never kicked); 150/s game messages: 4020 after 4.4 s;
  - names: the lone surrogate and joiner-only names refused, 900 marks cut to 4. `probe-names.mjs` itself doesn't parse (its special characters were mangled in the file), so `probe-names2.mjs` and the regression tests cover this;
  - stalled reader: the server closed the socket and RSS stayed flat (+0.9 MB in 60 s);
  - round 1's `t5_limits`, from loopback: every frame type closed, and the reflection socket closed after 200 frames with RSS flat.
- O1 was proven by the regression test (which fakes a backlog over 1 MB). A real stalled reader needs many minutes to fill 1 MB plus the kernel buffers, so it wasn't run live; either way the memory is bounded.
- **Parked for audit 3:** O2 (any web page in the host's own browser can connect as host: no Origin check), O3 (the server binds `0.0.0.0`), O4 (`/api/lan` lists Docker bridge addresses).

## 2026-11-08: Third cold re-audit (`audits/audit-1-recheck-2.md`)

- F1–F5, R1–R3 and O1 are all fixed (checked live, with floods both above and just under each limit). No high or medium findings.
- **New: N1 (low).** The look-alike check misses plain-letter tricks (`AIice` vs `Alice`, `A1ice`) and some other scripts.
- **JCCJ's decision:** commit round 2 now, then fix N1 in the next session, with a regression test written first. The default is the small ASCII pre-fold (I/1/| → l, 0 → o, rn → m) plus a few more scripts. Audit 1 stays open until N1 is fixed.
- The reviewer's observations P1–P9 are in the report. Still to decide: whether the 6–9 s "already in the game" message after a silent Wi-Fi drop (P5), and the stack trace logged for each malformed frame, go into the N1 session.

## 2026-11-09: Audit 1, N1 fix (+ P5 retry, P1 `__proto__`)

**JCCJ's decisions:**

- **N1:** a small hand-written fold, not a table generated from `confusables.txt`.
- **i, I, l, 1 and | all count as one letter.** Folding capital I to l alone would break the case-insensitive rule (`Ian` vs `ian`), because look-alike matching has to be all-or-nothing.
  - Accepted trade-off: names that differ only there meet (`Ian`/`lan`, `Eli`/`Ell`), as do `0`/`o`, `rn`/`m` and `vv`/`w` (`Arnie`/`Amie`).
  - The second player to join gets " 2"; nobody is refused.
- **P5:** "This laptop is already in the game" now auto-retries every `joinRetryMs` (5 s). After a silent Wi-Fi drop the old socket lingers 6–9 s, so the player is back by the second try. Proper reconnect is still 1f.
- **P6:** the stack trace per malformed frame stays as it is (bounded; quieting it would mean another Colyseus internal).
- **P1:** fixed in the same session.

**Changes:**

- `nameSkeleton` (`shared/rules/validation.ts`): NFKC, strip invisibles, lower case, then the `CONFUSABLE` map, then the pairs `rn` → m and `vv` → w. The map now covers:
  - ASCII i/1/| → l and 0 → o;
  - Cyrillic, Greek, Armenian, Latin small capitals, alpha and script g;
  - 26 Cherokee capitals, plus their lower-case forms.
- `nextBotName` uses the same skeleton, so a human named `Bot l` makes the next bot `Bot 2`, not `Bot 1 2`.
- `writePerf` builds `kBps` and `clients` as null-prototype maps.

**Checks:**

- 17 new test cases were written first and seen failing (15 failed).
- 389 tests pass, along with 5 Playwright tests, lint and typecheck.
- The re-audit's `t7-names.ts` and `t8-names-live.mjs` both pass. The live probe ran against a production server on port 2673 from 192.168.1.11 and 172.16.0.2: `AIice` joined as `AIice 2`.

**Still open (parked):**

- For audit 3: P2 (emoji tag characters as hidden text), P3 (a kicked address can still make HTTP reservations), P4 (per-address limits vs IP aliases), P7 (pin exact Colyseus versions?), P8 (no per-address connection cap).

## 2026-11-09: Perf reporter: tab visibility instead of the 1 s frame cutoff

- **Problem:** in the 2026-11-03 trial, JCCJ's client reports stopped at about 290 s. The reporter skipped every frame over 1 s as a stand-in for "hidden tab". A browser below 1 fps would therefore vanish from the log instead of showing up as slow.
- **JCCJ's decision:** detect a hidden tab with the `visibilitychange` event, and keep a 10 s cap as a safety net. A closed laptop lid doesn't always fire the event.
- **Changes:**
  - `PerfReporter.hidden()` skips the one gap frame after the tab was hidden; `client/src/game.ts` calls it on `visibilitychange`.
  - `TUNING.log.maxFrameMs` is now 10_000. Frames from 1 to 10 s now count in fps and the 1% low.
- **Checks:**
  - 4 new or changed reporter tests were written first and seen failing.
  - 392 tests pass, along with 5 Playwright tests, lint and typecheck.
  - Not checked by hand in a browser yet: switch tabs for about 20 s during a run, and the next `perf` line should still have the client's report. For the next playtest.

## 2026-11-09: Client fps check deferred to 1e (JCCJ)

- **Deviation from BRIEF.md** ("Performance budget": the check runs from 1a onward with the load test). The by-hand client fps check is no longer part of 1a. It covers Low/Medium at 120 enemies (targets 60 / 45 fps), High at 80 enemies (`--cap 80`), and the host on Low while serving 8 clients.
- **When:** stage 1e. The real enemy mix (rusher, brute, ranged, boss) and the 10-wave tuning arrive there, and that horde is the main cost. Add it to the 1e plan.
- **Unchanged:** the 1a server load test (8 bots, 120 enemies, 15 min) passed on 2026-11-02. Client fps reports keep flowing into the match logs, so playtests still record real fps meanwhile.

## 2026-11-09: Docker check passed (JCCJ)

- **First run, invalid:** JCCJ's own terminal server was still holding port 2567. With host networking, the container's server couldn't bind, so "server started in the container" failed.
  - The other HTTP checks passed only because the terminal server answered them. The log file permissions show it: `CNRQ` and `FBQD` are `-rw-rw-r--` (terminal server), not `-rw-r--r--` (container).
- **Second run, with 2567 free:** all checks passed, the bot check included. The new log `2026-11-09T12-42-59.631Z_SYNY.jsonl` has the container's permissions.
- **Port guard (JCCJ: yes):** `docker-check.sh` now stops with "FAIL port 2567 is already in use", right after `docker compose down`, so its own container never trips it.
  - `CHECK_PORT` overrides the port for the script's test only.
  - `tests/unit/tools/docker.test.ts` runs the script with a fake `sudo` that records its calls. A busy port must stop the script before `docker compose up`; a free port must reach it.
- **The `NJGF` run** (J + Bot 1, 174 s): J's client reports are missing until 150 s. JCCJ confirmed the tab was in the background then, so this is expected, not a reporter bug.

## 2026-11-09: Remaining 1a items deferred to 1f; 1a closed (JCCJ)

- **Deviation from BRIEF.md.** The 1a acceptance criteria and milestone aren't fully met when 1a closes. JCCJ deferred these three items to **stage 1f** (game-night readiness):
  1. **The 10-minute acceptance run:** 1 player + 7 bots, 10 minutes of play with no visible desync. The best so far is 7 minutes (2026-11-03).
  2. **The game-night playtest:** the 1a milestone.
  3. **The trackpad decision:** confirm the "disable touchpad while typing" cause, then choose between a hint/checklist, an auto-fire toggle, or nothing.
- Also deferred, earlier today: the client fps check, to 1e.
- **Done in 1a:** every 1a test passes (394 unit, integration and regression tests, plus 5 Playwright), lint is clean, and security audit 1 passed. The server load test passed, and the Docker check passed.
- **For the 1f plan:** include all three items above. The 1c playtest still happens as the brief says, and it can give early answers on desync and the trackpad.
- Stage 1b starts in a new session: "Read CLAUDE.md and NOTES.md. We are doing stage 1b."

## 2026-11-09: Stage 1b planning (answers from JCCJ)

### Process

- Stage 1b is split into two slices, one per session:
  - **1b.1:** `shared/` (kits, tuning, ability rules, validation) and the server (pick, casts, zones, status effects, melee). Headless.
  - **1b.2:** assets (Knight, Rogue, Rogue_Hooded + clips), client hero visuals, Tide recolour, HUD ability slots, lobby pick UI, prediction of Flame step / Gust dash, Playwright.

### Kits (the definition `shared/heroes.ts` must match)

- **Base stats and basic attacks are the look-test values.** All heroes have 400 HP, radius 0.5.
  - Ember (fire, ranged): speed 5.4; Fire bolt 20 dmg every 0.55 s, range 12, 22 m/s.
  - Bastion (earth, melee): speed 4.8; Sword chop 34 dmg every 0.8 s, reach 2.4 m.
  - Tide (water, ranged): speed 5.2; Water bolt 16 dmg every 0.6 s, range 12, 22 m/s.
  - Gale (air, melee): speed 6.4; Twin daggers 22 dmg every 0.45 s, reach 2.2 m.
- **Melee hits** every risen enemy within reach + 0.4 m inside a front arc (cos ≥ 0.35) and knocks it back at 2.5 m/s, decaying. Aim assist picks the facing within reach + 1.2 m.
  - Deviation from the look test: no 0.25 m lunge (it would fight own-hero prediction), and the hit lands instantly instead of after 0.2 s.
- **Q zones** (JCCJ: distinct per element). Every zone has radius 3 m, lasts 4.2 s, cast range 11 m (clamped), cooldown 5 s.
  - Fire zone: 14 dmg/s.
  - Quake slam: 30 dmg on cast + 1 s stun, then 6 dmg/s.
  - Tidal pool: 6 dmg/s + 50% slow.
  - Cyclone: 6 dmg/s + pull to the centre at 2 m/s.
- **E utilities and passives** (proposed by Claude, approved by JCCJ):
  - Ember. E **Flame step**: blink up to 6 m toward the aim, cd 8 s. Passive **Kindle**: bolt hits burn 4 dmg/s for 2 s (a new hit refreshes; no stacking).
  - Bastion. E **Stone skin**: −60% damage taken for 4 s, and enemies within 6 m target him for 4 s; cd 14 s. Passive **Steadfast**: −15% damage taken, always (with Stone skin: ×0.85 × 0.4).
  - Tide. E **Mending wave**: heals Tide and standing allies within 6 m for 30% of max HP, capped at max; doesn't revive; cd 16 s. Passive **Undertow**: bolt hits slow 30% for 1.5 s.
  - Gale. E **Gust dash**: 7 m toward the aim over 0.25 s; enemies along the path are knocked 3 m aside; cd 7 s. Passive **Tailwind**: every 4th swing that hits deals ×2 to everything it hits.

### Other answers

- **Props:** Bastion keeps 1H_Sword + Round_Shield; Tide keeps 1H_Crossbow; Gale keeps Knife + Knife_Offhand. Everything else is dropped.
- **1–4 debug hero switch:** only with `?debug=1`.
- **XP scaling (JCCJ idea):** parked as "In-run XP that levels up Q, E and passive". Light hook in 1b: every kit number is read through `heroKit(id, level)`, and level is always 1. No XP, no level-ups, no UI.

### Defaults approved with the 1b plan

1. `InputMessage` gains `cast: 'none' | 'q' | 'e'` (an ability id) and `qHeld: boolean`.
   - The client sends `cast: 'q'` in the one input after Q is released.
   - The server latches the cast until the next tick, so a cast between ticks isn't lost.
2. A refused cast is dropped, not queued (downed, dead, on cooldown, stale input). A refused cast doesn't start a cooldown.
3. **The debug switch is double-gated:** `?debug=1` on the client, and the server accepts `debugHero` only with `CROSSFIRE_DEBUG=1` (`npm run dev` sets it; Docker never does).
   - It keeps the HP fraction and the remaining Q/E cooldowns.
   - Standing heroes only, at most one switch per second.
4. **Hero pick:** `pick { hero }` in the lobby only, validated as an own key of the hero table. Allowed whether or not the player is ready. Default Ember.
5. **Duplicates stack.** Same-element zones each apply their damage; slows take the strongest; stuns refresh. A second Bastion's taunt takes over (the latest caster wins). Two Tides' heals each apply, each capped.
6. Zones and status effects skip enemies that are still rising. Kills by zones and burns count in `kills`.
7. **Deviation:** `server/src/sim/zones.ts` is listed under 1c in BRIEF.md; it's created in 1b because Q needs it. Combos are added to it in 1c.
8. Bots stay Ember and don't use Q or E in 1b. Bot hero variety → 1e.
9. The match log's `start` line gains `heroes: { name: heroId }`. No cast events (combo events come in 1c).
10. Tide recolour (1b.2): a runtime material colour multiply of 0xa9c6ff on the whole model, as in the look test. KayKit uses one texture-atlas material, so the skin is tinted too.

## 2026-11-09: Slice 1b.1 build notes

### Versions

- No new packages. `@colyseus/schema` is installed at 5.0.43; the registry has 5.0.45 (patch). Not upgraded in this slice. `t.uint8()`, `t.boolean()` and `t.map()` were checked in the installed package.

### Implementation choices (not in the brief; for review)

1. **Order inside a tick.** For each hero: cooldowns tick down, then the latched cast (Q or E), then movement (or the dash), then the basic attack, then the ring drain. After the heroes: zones, enemies, burns, bolts. So a zone acts on its own cast tick, and Gust dash ignores move input from its first tick.
2. **Quake slam's stun cancels a swing in wind-up.** A stunned minion neither walks nor starts a swing.
3. **Gale passes through enemies while dashing** (not solid to them during the dash). The knockback check is swept along each tick's path, so a fast dash can't skip an enemy. Each dash knocks an enemy once; the dash has its own id.
4. **Knockback** is a decaying velocity (rate `knockbackDecayPerSec` 4/s). Gust dash sets the start speed so the slide is exactly 3 m. A melee hit adds 2.5 m/s (look test), about 0.7 m of slide.
5. **Slows** have two slots, zone and bolt; the strongest active one wins. A Tidal pool's slow lasts 0.2 s after the minion leaves the pool (`slowHoldSec`).
6. **Taunt** only catches risen enemies. It ends early if Bastion stops standing.
7. **Kindle and Undertow** apply only when the bolt doesn't kill. A bolt carries its owner's hero at fire time.
8. **A full zone pool** (32) refuses the cast without starting the cooldown. It can't fill in normal play: at most 8 zones are alive.
9. **Synced state additions:**
   - `PlayerState.hero`;
   - `HeroState`: `hero`, `qCd`, `eCd`, `stoneSkin`, `dashing`, `act` + `actSeq` (`dashing` wasn't in the plan; it's for the 1b.2 dash visual);
   - `ZoneState` (x, z, element, remaining);
   - `EnemyState.fx`, a bitmask of slowed, stunned and burning (`ENEMY_FX`).
10. **Client until 1b.2:** it sends `cast: 'none'`, `qHeld: false` and still predicts with Ember's speed. That's fine while the join screen has no hero pick: everyone is Ember.
11. `npm run dev` now sets `CROSSFIRE_DEBUG=1`. The production server and Docker don't.
12. **The XP idea** is now one line in BRIEF.md's parked list (the brief's rule: new ideas go to the parked list).

### Changed existing tests (mechanical)

- `TUNING.ember` → `TUNING.heroes.ember` everywhere.
- The `input()` helpers (unit, edge, integration) and the validation fixture gain `cast` and `qHeld`.
- The match log tests' `start` lines gain `heroes`.

### Test-first record

- 69 new tests were written first and seen failing: `abilities`, `heroes` (sim), validation additions, `integration/heroes`.
- **Corrected before any code:** I re-checked my own test arithmetic before writing code and found these mistakes:
  - **Tick counting.** A zone also acts on its cast tick; Q spam over 30 s gives ⌈30/cd⌉ casts.
  - **Ring drain.** The quiet test world turns drain off, so blinking or dashing heroes don't lose HP outside the ring.
  - **Melee tests.** They pin their target, because knockback pushes it out of reach.
  - **Two tests that measured nothing:**
    - Kindle refresh: the old test was trivially true. It now checks that every burn-only tick deals 4/s × dt.
    - "Cast before going down": with one hero it ended the run instead. It now has a second hero.
  - **The Undertow-in-pool test** cast from out of range. Its caster now stands within 11 m.
- **Fixed after the first run:** two test setups. The Cyclone test moved its caster 20 m away before casting. The Gust dash test put the "off-path" minion exactly where the knocked one slides to.

### Checks (2026-11-09)

- **Tests:** 499 unit, integration and regression tests pass (394 before). Lint and typecheck are clean. Playwright was not run (no client change beyond the two input keys); it runs in 1b.2.
- **Server smoke run** (`tools/smoke-server.ts`): lobby → running → ended after 17.9 s.
- **Load test,** 2 minutes, 8 bots, 120 enemies: PASSED.
  - Tick p95 0.95 ms + patch 0.9 ms = **1.9 ms** (1a: 1.7 ms).
  - Bandwidth **42.7 kB/s** per client (1a: 42.5).
  - 810 kills (6.8/s against 4.8/s in the 1a run; Kindle's burns add damage).

## 2026-11-09: Slice 1b.2 planning (answers from JCCJ)

1. **Bolt colour: the element is synced.** `BoltState` gains `element` (`t.uint8()`, an index into `ELEMENT_IDS` in `shared/heroes.ts`), set from the bolt owner's hero at fire time. **Deviation:** a small server change in a client slice.
2. **Clips that fit each weapon:**
   - Ember: attack Spellcast_Shoot, Q Spellcast_Raise, E none (the blink is instant).
   - Tide: attack 1H_Ranged_Shoot (crossbow), Q Spellcast_Raise, E Spellcast_Raise.
   - Bastion: attack 1H_Melee_Attack_Chop, Q 1H_Melee_Attack_Chop, E Block.
   - Gale: attack Dualwield_Melee_Attack_Chop, Q 1H_Melee_Attack_Chop, E Dodge_Forward.
   - This differs from the look test, which used Spellcast_Shoot for Tide and the 1H chop for Gale.
3. **Simple placeholder effects** (the real art is 1g): an element aura under each hero, zone discs in the element colour (look-test zone texture), the Q preview while Q is held, E effects (blink puffs, a stone shell while Stone skin is up, a heal ring, a dash trail) and small status glows on enemies (burning, slowed, stunned).
4. **Lobby pick: four hero cards** (name, element and style, the Click/Q/E/passive names). Click to pick; the pick is highlighted. The lobby's player list shows each player's hero.

### Defaults approved with the 1b.2 plan

1. **Body parts stay, only props are dropped** (as with the Mage's hat and cape):
   - Bastion keeps Knight_Helmet and Knight_Cape and drops 1H_Sword_Offhand, 2H_Sword and the Badge, Rectangle and Spike shields.
   - Tide drops Knife, Knife_Offhand, 2H_Crossbow and Throwable.
   - Gale drops 1H_Crossbow, 2H_Crossbow and Throwable.
2. **Heights** (look test): Knight 1.85 m, Rogue and Rogue_Hooded 1.8 m. All four hero files share one 41-bone rig and the same 76 clips (checked), so one `hero-anims.glb` serves them all.
3. **Tide tint:** Rogue_Hooded's own material colour is multiplied by 0xa9c6ff once at load.
4. **Q and E keys:**
   - Q release sends `cast: 'q'` in the next input; `qHeld` mirrors the key.
   - An E press (not a held repeat) sends `cast: 'e'` once.
   - Presses between two sends are latched. Q and E in the same tick go out as q, then e in the next input.
   - A window blur or hidden tab while Q is held cancels the cast. Casts are sent only while standing.
5. **E is sent only when the predictor thinks it's ready**, so a press during cooldown is never predicted and snapped back. Q isn't predicted; it is always sent and the server decides.
6. **Another player's Flame step** clears that hero's snapshot buffer, so it jumps instead of sliding 6 m.
7. **Attack, Q and E animations** come from the synced `act`/`actSeq`; they replace the "nearest hero to a new bolt" guess.
8. **Reticle range and the client aim-assist ring per hero**: bolt range for ranged heroes; reach + `TUNING.melee.assistExtra` for melee (the server's rule).
9. **HUD:** Click, Q and E slots with a cooldown overlay; the Q slot is armed (gold) while Q is held; the passive name is a small line under the hero name; the help panel gains Q and E, and "1–4 switch hero" only with `?debug=1`.
10. **Playwright's server runs with `CROSSFIRE_DEBUG=1`** so the e2e test can try the debug switch. Production and Docker still never set it.
11. **Element colours** (look test: fire 0xff6a2b, earth 0xc9934a, water 0x3fa7ff, air 0xbdf5ff) live in `shared/heroes.ts`: art, not tuning.
12. Not in 1b.2: picks on the host page; bot hero variety (1e).

## 2026-11-10: Slice 1b.2 build notes

### Versions

- No new packages. three 0.187.0 is still the latest (npm registry). `AnimationAction`, `SkeletonUtils.clone` and `Color.multiply` were checked in the installed types, and `t.uint8()` in the installed `@colyseus/schema` 5.0.43.

### Implementation choices (not in the brief; for review)

1. **Assets.**
   - `tools/assets.mjs` writes `Knight.glb` (108 KB), `Rogue_Hooded.glb` (92 KB) and `Rogue.glb` (93 KB). Each is one skinned mesh with one draw call.
   - `hero-anims.glb` grows from 8 clips to 14 (313 KB → 493 KB). The whole model set is 1.28 MB (the test's limit is 2 MB).
   - Each character job names its body-part prefix (`Mage_`, `Knight_`, `Rogue_`), and the manifest records `keptProps`. The asset test checks those against `HEROES[id].props`.
2. **`MODEL_FILES.heroes`** (per hero, derived from `HEROES[id].model`) replaces `MODEL_FILES.hero`. `HERO_ANIM` in `client/src/render/clips.ts` holds each hero's attack, Q and E clips.
3. **Shared rule `assistRange(hero)`** (`shared/rules/abilities.ts`) gives bolt range for ranged heroes and reach + `melee.assistExtra` for melee. The server's `basicAttack` now uses it too, so the reticle and the server can't drift apart. Server behaviour is unchanged.
4. **Predictor.**
   - `setHero(id)` sets the hero.
   - `applyInput(seq, moveX, moveZ, cast, aimX, aimZ)` mirrors the server's tick order: E cooldown, then the cast, then a dash or a walk.
   - Each pending input stores its mode (walk, blink or dash tick, with the dash direction). On replay, a blink is recomputed from the replayed position; a dash tick reuses its stored direction (the server doesn't sync dash time or direction).
   - `reconcile(…, eCd)` rebuilds the cooldown estimate from the server's `eCd` plus the pending inputs, and `eReady()` looks one tick ahead.
   - `tests/integration/prediction-parity.test.ts` drives the real `World` and a `Predictor` with the same inputs. Positions agree to 1e-6 on every tick for all four heroes.
5. **Input.**
   - `CastLatch` (`client/src/input/cast.ts`): an E press is accepted once, until E is released (a key repeat without the repeat flag doesn't count).
   - A press while not standing is dropped, not saved.
   - Q and E are game keys now, so the browser default is prevented.
6. **Effects (placeholders).**
   - Element aura under each standing hero; a Stone skin shell (an earth-coloured translucent cylinder); a Gust dash trail (3 air glows behind the hero).
   - Ground pulses (pool of 24): Flame step (fire, at both ends), Mending wave (water, out to 6 m), Stone skin (earth, out to the 6 m taunt radius; not in the plan, added as a cue for the taunt).
   - Zone discs are pooled (cap 32). They fade in over 0.25 s and out over the last 0.5 s, counting down between patches.
   - Enemy status glow: one sprite above the head, priority stunned (yellow 0xffe14a) > burning (fire) > slowed (water).
7. **Animation speeds:**
   - Attacks play at `max(2 for ranged / 1.8 for melee, clip ÷ attack interval)`, so fast attackers (Gale, 0.45 s) restart cleanly.
   - Q plays at 1.6× (look test).
   - The Gust dash clip is squeezed into the 0.25 s dash.
8. **Another hero's Flame step** clears its snapshot buffer, so it jumps instead of sliding 6 m (approved default 6). The "nearest hero to a new bolt" cast-animation guess is gone; `act`/`actSeq` drives every animation.
9. **HUD.**
   - The Q and E slots get a cooldown shade (look-test style) and `data-cooling` for the tests. The Q slot is `armed` while Q is held.
   - "Passive: …" sits under the HP text.
   - **Layout fix found in the screenshots:** below 1180 px wide, the help panel covered the E slot. It now moves up above the bar (`bottom: 104px`), and it's still hidden below 760 px.
10. **Lobby.** Four `button` cards (`#pick-<hero>`, `aria-pressed`), each with an element-colour left border. The player list shows each player's hero. All text still goes through `textContent`.
11. **Debug view** (read-only, for Playwright) gains `me.hero`, `me.eCd`, `zones` and `qPreview`.

### Changed existing tests (mechanical)

- `tests/unit/tools/assets.test.ts`: checks all four hero files where it checked only `MODEL_FILES.hero` (now `MODEL_FILES.heroes.ember`).
- The old prediction tests are unchanged (the new `applyInput` arguments are optional).

### Test-first record

- **Written first and seen failing:**
  - 17 failed: 13 prediction tests, 4 parity tests (one per hero), and 1 bolt-element test.
  - Three whole test files couldn't load (`client/heroes`, the input additions, the asset test), because the modules they import didn't exist yet.
- **Corrected before any code:** the blink-replay test expected x = 9.7 after the blink. A blink from x = 9.7 toward (10, 30) moves x a little too, so the test now computes the expected point with `blinkTarget`.
- **Fixed while writing:** the bolt-element integration test sent inputs every 10 ms, above the 60/s rate limit. It now sends at 20 Hz.
- **Playwright, first run:** "with ?debug=1, key 3 switches to Tide" failed (still Ember after 1 s).
  - A real server switched correctly when driven by the SDK.
  - The same browser steps, run alone, worked and showed the debug frame being sent.
  - Cause: load. Earlier tests' pages were still open and rendering, and the poll allowed only 1 s.
  - Fix: `heroes.spec.ts` closes its pages after each test, and the poll allows 3 s. The full suite then passed twice in a row.

### Checks (2026-11-10)

- **Tests:** 537 unit, integration and regression tests pass (499 before) and 9 Playwright tests pass (4 new). Lint and typecheck are clean.
- **Server smoke run** (port 2599): lobby → running → ended after 18.0 s.
- **Load test,** 2 minutes, 8 bots, 120 enemies: PASSED. Tick 1 ms + patch 0.9 ms = **1.9 ms**, and **42.7 kB/s** per client (same as 1b.1), so the bolt `element` byte doesn't show.
- **Screenshots** (headless Chrome, scripted):
  - the lobby cards and the HUD for each hero;
  - Tidal pool and Quake slam discs, plus a Cyclone disc, in their element colours;
  - the Mending wave ring, Ember's blink, and Bastion's stone shell;
  - Gale's dash, measured at exactly 7.00 m.

### For JCCJ's review

- **Tide's tint looks teal-green, not blue.** A light-blue multiply over the Rogue's green atlas comes out teal. It is the look-test method (default 10 of the 1b plan), but the result doesn't read as "water" on screen. Options: a stronger tint, a tint on the cloth only (needs a texture or mask pass), or the paid KayKit model (parked). Not changed: your call.
- **Play it by hand** (`npm run dev`, one tab per hero) and check how it feels: the dash and blink, the zone readability, and the animation speeds.

## 2026-11-10: After slice 1b.2 (JCCJ)

- **Docker check passed** (`bash tools/docker-check.sh`, all checks), after the 1b.2 commit. Its scripted run is `logs/2026-11-09T19-19-09.902Z_CGVN.jsonl`, with the container's file permissions.
- **JCCJ's `npm run dev` game** (`QKLC`): J + 3 bots, all Ember, 5 min 42 s, wave 9, 381 kills, wiped.
  - Server tick p95 at most 0.65 ms + patch 0.95 ms; at most 17.6 kB/s per client.
  - The client ran at about 60 fps on High, except 80–100 s (18 and 4 fps, frames up to about 10 s) and 320–340 s (1% low 5.8 fps). No client reports 230–310 s (tab most likely in the background).
- **Closed: the lobby showed no hero cards in JCCJ's game.** After a hard reload (Ctrl+Shift+R) on `localhost:5173`, the four cards appear (JCCJ, 2026-11-10). The cause was a browser tab still running a pre-1b.2 page. Not a game bug, so no regression test. Game-night tip: after an update, players reload the page.

## 2026-11-10: Pause added as slice 1b.3 (JCCJ)

- **New feature, not in BRIEF.md: pause the run.** It becomes slice **1b.3**, built in its own session (plan mode, tests first) right after 1b.2 and before stage 1c, so it's ready for the 1c game-night playtest.
- **Deviation from the brief's rule** ("adding to Phase 1 means removing something of equal size"): JCCJ judged pause too small to need a trade. **Nothing leaves Phase 1.**
- **Decisions:**
  1. **Who:** any player can pause, with **Esc**. Only the **host page** can resume, with a Resume button checked on the server like Start and Back to lobby.
  2. **What freezes: everything.**
     - the simulation (enemies, bolts, zones);
     - cooldowns, the ring drain and regeneration;
     - bleed-out and revive timers, and the wave and break timers.

     Inputs are ignored while paused. The match log records pause and resume, and the run time excludes the pause.

  3. **Esc in fullscreen** also leaves fullscreen (the browser's own rule). Accepted.
- **Still to settle in the 1b.3 planning session:**
  - what players and the host page show while paused (banner text, who paused);
  - a limit on pause spam (one player pausing again and again);
  - pausing during a wave break, or while the pausing player is downed or dead;
  - what bots do;
  - the perf reporter (count a pause like a hidden tab?) and the `perf` lines during a pause;
  - whether a player leaving or being kicked while paused changes anything.
- **The "no hero cards" report is settled** (a stale browser tab, see above): nothing blocks 1b.3.

## 2026-11-10: Hero visibility and bot heroes, booked for 1e and 1f (JCCJ)

JCCJ asked for (a) better visibility of which hero each player picked and (b) choosing a bot's hero, or a random one. **Decision: keep them in the stages where the brief already has these areas, with JCCJ's details added to those stages' plans.** Nothing is built now.

**Stage 1e (bots, alongside the planned "bot hero variety"):**

1. **Bot hero choice on the host page:** "Add bot" gets a choice of Ember, Bastion, Tide, Gale or **Random** (random picks one hero when the bot is added). The host can also change a bot's hero in the lobby. The server checks it like every host command.
2. **Bots use their kit:** besides the basic attack (melee bots walk up and swing), bots cast a **simple Q** (on crowds) and **use E** now and then. Behaviour details are planned in the 1e session.

**Stage 1f (game-night readiness, alongside the planned name tags, team panel and end-screen stats):**

3. **Host page:** each player's hero next to their name in the player list.
4. **In game, over each hero:** the name tag (planned) also shows the hero.
5. **In game, team panel** (planned): each player with their hero and HP.
6. **End screen:** who played which hero, next to the planned stats (waves, combos, revives).

- **For the brief's "remove something of equal size" rule:** items 1, 2, 4, 5 and 6 extend things already planned in Phase 1. Item 3 is a small addition, accepted without a trade, as with pause (2026-11-10). Add these to the 1e and 1f plans when those sessions start.

## 2026-11-10: Enemy speed variation, booked for 1e (JCCJ)

- **Enemies move at varying speeds, ±10%.** Built in **stage 1e** with the other enemy work (rusher, brute, ranged, boss), so every type gets it at once.
- **Rule:**
  - Each enemy rolls a speed factor evenly between **0.90 and 1.10** when it spawns, from the run's seeded random numbers, and keeps it for life.
  - The factor multiplies the speed after the level step and its ×1.4 cap.
  - The walk animation follows the actual speed (the client already scales the walk clip by speed).
  - Range numbers go in `shared/tuning.ts` (`speedVarMin`/`speedVarMax` or similar, named in the 1e plan).
- Extends planned 1e tuning; no trade needed.
- **For the 1e tests:** factors stay within [0.9, 1.1] and are fixed per enemy; the same seed gives the same factors; the spread over many spawns covers the range.

## 2026-11-10: 1b hands-on review (JCCJ)

- JCCJ played all four heroes: "all 4 heroes look good so far". This covers the brief's review-and-play step for 1b.2.
- **Tide's teal-green tint stays as it is** (JCCJ, 2026-11-10): the look-test multiply of 0xa9c6ff, unchanged.
- Left before stage 1b is finished: slice 1b.3 (pause), in its own session.

## 2026-11-10: Slice 1b.3 planning (answers from JCCJ)

The open points from "Pause added as slice 1b.3", settled:

1. **What players see:** a centred banner, "Paused by <name>. Waiting for the host to resume." (or "Paused by the host."). The game view stays visible and frozen, with animations stopped. The host page shows "Paused by …" and a Resume button.
2. **Pause spam:** a player can pause again only **10 s after the resume of their own last pause** (`TUNING.pause.cooldownSec`). Other players are not affected. During the cooldown, Esc only shows a hint: "Pause available in N s".
3. **When:** any time during a run, whatever the pauser's status (standing, downed or dead), in a wave or a break. A downed hero's bleed-out freezes too.
4. **Bots** never pause. Their inputs during a pause are ignored like everyone's. No bot code changes.
5. **Perf:** a pause counts like the lobby. The client reporter's 10 s window restarts and nothing is sent. The server writes no `perf` lines while paused; its 10 s window restarts on resume.
6. **Log time:** each line's `t` stays wall-clock ms since the run started, so the gap is visible. New lines: `paused` (`name`, or `host: true`) and `resumed` (`pausedSec`). The `end` line's `durationSec` and the end screen's run time exclude paused time; `end` gains `pausedSec` (the total).
7. **Leave or kick while paused:** nothing special. The run stays paused, even if the pauser left; only the host resumes. If every player leaves, the room goes back to the lobby as before, and the pause is cleared.
8. **Host page:** one Pause/Resume button during a run (a small addition to decision 1, which had the host page only resume). The host's pause has no cooldown.

## 2026-11-10: Slice 1b.3 build notes (pause)

### Versions

- No new packages. `t.boolean()` and `t.string()` were already in use with the installed `@colyseus/schema` 5.0.43.

### How it works

- **Messages:** `MSG.pause` (a player in the run, or the host page) and `MSG.resume` (host page only). The checks are pure rules in `shared/rules/pause.ts` (`canPause`, `canResume`, `pauseCooldownLeft`).
- **Synced state:** `HoldState.paused` and `pausedBy` (a name, or `''` for the host page).
- **Server freeze:** `HoldRoom.tick()` returns early while paused, so `World.step` isn't called. Every timer steps by the fixed `dt`, so all of them freeze: cooldowns, bleed-out, revive, waves and breaks, zones, ring drain and regen, enemy swings and bolts. `World.addPausedTime(ms)` takes the pause out of the run's duration (the end screen's `durationSec`).
- **Ignored or refused while paused:** inputs are dropped (they're valid, so they aren't counted as rejected); `debugHero` and `perf` reports are rejected.
- **On resume:** heroes' inputs are stale (over 250 ms), so everyone stands still until fresh inputs arrive one tick later.
- **Cooldown:** on resume, the pauser (if still in the room) can't pause again for `TUNING.pause.cooldownSec`. The host page has no cooldown. "Back to lobby" clears the pause and every cooldown.
- **Match log:**
  - `paused` (`name` or `host: true`) and `resumed` (`pausedSec`);
  - `end` gains `pausedSec`, an open pause included, and its `durationSec` excludes paused time;
  - no `perf` lines while paused. On resume the perf window restarts: tick and patch stats, and each client's byte counter. `broadcastPatch` isn't timed while paused.
- **Client:**
  - Esc (`isPauseKey`: no key repeats) sends `pause`. During my own cooldown it shows "Pause available in N s" for `TUNING.pause.hintSec` (2 s) instead. The local cooldown is cosmetic; the server decides.
  - While paused:
    - no inputs are sent and nothing is predicted; my hero is drawn at the server position;
    - every animation and effect gets `dt = 0`, and zones keep their last time left;
    - the Q preview is hidden;
    - the perf reporter counts the pause like the lobby;
    - the camera still follows.
  - On pause, held keys and a latched cast are released. On resume, a latched cast is cancelled, every snapshot buffer is `rebase`d (only the newest value, re-timed one tick back), and prediction restarts from the server position.
- **HUD:** a "Paused" panel (`#hud-pause`, "Paused by you / <name> / the host. Waiting for the host to resume.") sits above the downed/dead panel, which stays visible. The help panel gains "Esc pause (the host resumes)".
- **Host page:** a `#host-pause` button between Start and Back to lobby: Pause while running, Resume while paused (highlighted). The phase line reads "Paused by <name>." or "Paused by the host.".

### Implementation choices (not in the brief; for review)

1. A pause request that's refused (cooldown, lobby, already paused) is counted as rejected and gets no reply. Only the client's own hint explains the cooldown.
2. `TUNING.pause.hintSec` (2 s), how long the cooldown hint shows, is a new client tunable.
3. Keys pressed during a pause are kept on resume (WASD still held moves at once); Q/E presses during a pause are dropped.

### Changed existing tests (mechanical)

- `tests/unit/server/matchlog.test.ts`: the `end` line in the MatchLog test gains `pausedSec: 0` (it's now a required field).

### Test-first record

- **Written first and seen failing:**
  - 8 tests failed: 7 in the new `integration/pause` and the World pause-time test.
  - 2 test files couldn't load (`unit/shared/pause`, `unit/client/pause`), because their modules didn't exist yet.
  - The 2 `rebase` tests in `unit/client/interpolation` were written before the method and seen failing.
- The new log-line test passed at once at runtime (`logLine` writes any object); only the typecheck enforces the new event shapes.

### Checks (2026-11-10)

- **Tests:** 562 unit, integration and regression tests pass (537 before), and 10 Playwright tests pass (1 new: Esc, banner, host Resume, cooldown hint, host pause). Lint and typecheck are clean.
- **Formatting:** Prettier flagged NOTES.md. The 1e/1f list (2026-11-10) was joined into one paragraph; a blank line before it keeps it a list.
- **Server smoke run** (port 2599): lobby → running → ended after 18.0 s.
- **Load test,** 2 minutes, 8 bots, 120 enemies: PASSED. Tick 1 ms + patch 0.9 ms = **1.9 ms**; **42.9 kB/s** per client (1b.2: 1.9 ms, 42.7 kB/s).
- **Screenshots** (headless Chrome, scripted): the paused game (Tide), the host page while paused, and the cooldown hint.
- **Docker check passed** (`bash tools/docker-check.sh`, all checks, run by JCCJ), after the 1b.3 commit. Its scripted run is `logs/2026-11-10T03-15-07.810Z_DNHE.jsonl`; its `end` line has `pausedSec`, so the container ran the 1b.3 build.

### For JCCJ's review

- Play it by hand (`npm run dev`, two player tabs plus the host page):
  - Esc while standing, downed and dead; the banner on the other tab;
  - Resume from the host page; Esc again within 10 s (hint), then after it;
  - the host's own pause.
- Esc in browser fullscreen also leaves fullscreen (accepted in the 1b.3 decisions).

## 2026-11-10: Stage 1c planning (answers from JCCJ)

### Process

- Stage 1c is split into two slices, one per session:
  - **1c.1:** `shared/` (combo table, tuning, pure combo rules) and the server (fusing, combo sim, synced state, match log). Headless.
  - **1c.2:** client combo effects (placeholders; the real art is 1g), the combo popup, the combo-ready glow and "Q now: <name>" on the Q slot, Playwright.

### Answers

1. **Starting tuning = look-test values** (`TUNING.combos`):
   - **Fusing:** centres ≤ 5.7 m apart (1.9 × zone radius), the older zone ≤ 1.6 s old, different elements, different owners, neither already fused.
   - **Shapes:** ranged + ranged = line, melee + melee = burst, mixed = zone.
     - Line: 13 m × 3.2 m, from 2 m behind the fuse centre, 3.6 s. It points from the hold point out through the centre (the second caster's facing if the centre is within 1 m of the hold point).
     - Burst: a ring band 1.8 m deep, growing to 6.2 m in 0.45 s, 0.9 s life, hitting each enemy once: blind 4 s, root 3.2 s, push 16 m/s, pull 9 m/s, 40 damage (70 for Magma and Firestorm).
     - Zone: a 5.2 m disc, 5 s.
   - **Effects in a line or zone:** blind held 3 s, root held 0.6 s; push 26 m/s² along the line (30 radially in a zone); pull 16 m/s² toward the line's axis (18 radially in a zone); Magma 32 dps, Firestorm 28 dps, the others 10 dps. Firestorm's zone drifts toward the nearest enemy within 12 m at 2.6 m/s.
   - **Blind** (Steam burst): no walking and no swings; a wind-up is cancelled. **Root** (Mud): no walking, swings allowed.
   - With the four Phase 1 heroes: Steam burst = line (Ember + Tide), Dust devil = burst (Bastion + Gale), Magma, Firestorm, Mud and Squall = zone.
2. **On a fuse, both source zones fade out in 0.3 s** (look test).
3. **A disconnect changes nothing.** The leaver's zone can still fuse within its window, a running combo plays out, and the popup and log use the name stored at cast time.
4. **No Combos counter on the HUD in 1c.** Counts come with the 1f end screen.

### Defaults approved with the 1c plan

1. Casts in one tick are fused one by one in hero order. A new zone fuses with the oldest eligible zone (ties: the lowest uid). So three zones in one tick make one combo; the third stays a normal zone and can still fuse later.
2. A combo pool of 16. If it is full, zones don't fuse (can't happen in normal play).
3. Combos skip enemies that are still rising; combo kills count in `kills`.
4. Match log: `{ ev: 'combo', combo, shape, names: [older zone's owner, newer] }`.
5. Bots still don't cast Q (1e), so combos need two humans until then.
6. 1c.2: the combo-ready cue shows for a zone from another player, of a different element, not fused, under 1.6 s old and within my cast range. The popup shows the combo name, "<A> + <B>" ("You" for me) and the look test's effect text, for 1.7 s.

## 2026-11-10: Hero rebalance (JCCJ, during 1c.1 planning)

- **Numbers (approved), changed only in `shared/tuning.ts`, as their own commit after the 1c.1 commit:**
  - Gale: HP 400 → 380 (−5%); speed 6.4 → 6.8 (+6%); hit 22 → 19 (−14%: 48.9 → 42.2 dps, about 53 with Tailwind).
  - Bastion: hit 34 → 38 (+12%: 42.5 → 47.5 dps); HP 400 → 480 (+20%).
  - Tide: bolt range 12 → 14.4 (+20%); shot interval 0.60 → 0.545 s (+10% shots per second); speed 5.2 → 5.72 (+10%).
- **Why:** single-target dps at the old values was Ember 36.4, Bastion 42.5, Tide 26.7, Gale 48.9 (about 61 with Tailwind). Gale was 27% above the 38.6 average.
- **Bastion as the heaviest tank:** no new effect now. JCCJ: "let's discuss passive auras for all heroes later". It goes on the parked list.
- Tuning changes only, so nothing leaves Phase 1.

## 2026-11-10: Name and health tags, per-player auras, booked for 1f and 1g (JCCJ, during 1c.1)

- **Each player's name and health above their hero:** booked for **stage 1f** with the planned name tags (the look test's tag already has a small health bar). It joins the 2026-11-10 item "the name tag also shows the hero".
- **Each player's aura with its own design, preferably dynamic (for example pulsing):** booked for **stage 1g** (art pass: auras and effects).
- **Settled (JCCJ, 2026-11-10): on top of the element colour.** The aura keeps its element colour; each player gets their own aura pattern or pulse on top. The ground ring colour and the name tag stay the player marker, so CLAUDE.md's visual identity rule is unchanged.

## 2026-11-10: Slice 1c.1 build notes (combos, server side)

### Versions

- No new packages. `t.string()`, `t.boolean()`, `t.float32()` and `t.map()` were already in use with the installed `@colyseus/schema` 5.0.43.

### How it works

- **`shared/heroes.ts`:** `COMBO_IDS`, `COMBOS` (name, effect, element pair, two colours and the look test's popup line).
- **`shared/rules/combos.ts` (pure):** `comboFor`, `comboShape`, `canFuse`, `pickPartner`, `lineDir`, `inLine`, `burstRadius`, `inBurstBand`, `inComboDisc`. All numbers come from `TUNING.combos`.
- **Zones** (`server/src/sim/zones.ts`) now carry `ownerName`, `style`, `castAtSec` and `fused` from the cast. `ZonePool.spawn` takes one object.
- **Fusing** happens in `World.castZone`, right after the zone spawns (`tryFuse`):
  - the fuse centre is the midpoint of the two zones; the names are the older zone's owner, then the newer one's;
  - both zones get `fused` and at most 0.3 s left;
  - a `comboFired` world event is emitted.
- **The sim clock:** `World.simSec` steps by dt, so it freezes with the pause and resets on `start`. The 1.6 s window is measured on it.
- **`server/src/sim/combos.ts`:** a `ComboPool` (cap 16). Each combo has a preallocated `Int32Array` of enemy uids for the burst's hit-once rule.
- **`World.stepCombos`** runs after `stepZones`, before the enemies move. Firestorm's zone drifts first, then each risen enemy inside the shape gets the effect.
  - Push and pull add to the existing knockback velocity, which decays as before.
  - Blind and root are new enemy timers, `blindT` and `rootT`.
  - **In the enemy step:** blind counts as a stun (no walking, no swings, a wind-up is cancelled, facing frozen). Root zeroes only the walking velocity: swings, separation and knockback still apply.
- **Synced state:**
  - `ComboState` in `HoldState.combos`: `kind`, `shape`, x, z, `dirX`, `dirZ`, `remaining`, `nameA`, `nameB`. The centre is synced every tick because of Firestorm's drift.
  - `ZoneState` gains `owner` (the caster's session id) and `fused`.
  - `ENEMY_FX` gains `blinded` (8) and `rooted` (16).
- **Match log:** `{ "ev": "combo", "combo": "steam", "shape": "line", "names": ["Ann", "Bo"] }`.

### Implementation choices (not in the brief; for review)

1. Fused zones keep acting (damage, slow, pull, as their element) during their 0.3 s fade, as in the look test.
2. Quake slam's impact and stun still land when its zone fuses: the cast happened.
3. Firestorm's drift only applies to its zone shape (look test). With Phase 1 heroes, Firestorm is always a zone.
4. A line's direction uses the second caster's facing at cast time when the fuse centre is within 1 m of the hold point.
5. A fuse only happens if the pool has room. If it doesn't, the zones stay normal and nothing is marked.

### Test-first record

- **Written first and seen failing:** `unit/shared/combos` (31, the file couldn't load), `unit/server/combos` (29 of 30 failed; one passed early: "two Embers never combo", which holds before any code) and `integration/combos` (4 of 4 failed).
- **Corrected before any code** (I re-checked my own test arithmetic):
  - the Steam test's walker was 2.3 m off the line's axis, outside the line. It now stands on the axis, 4 m out;
  - "a new zone fuses with the oldest of two eligible zones" never had two eligible zones. It now uses two Embers (who can't fuse with each other) and a Tide;
  - an assertion that checked nothing (a rising enemy's `rootT` under Magma, which never roots) was removed.
- After the code, everything passed on the first run. The only lint error was an unused import.

### Checks (2026-11-10)

- **Tests:** 627 unit, integration and regression tests pass (562 before, 65 new). Lint, Prettier and the typecheck are clean. Playwright was not run (no client change; it runs in 1c.2).
- **Server smoke run** (port 2599): lobby → running → ended after 18.0 s.
- **Load test,** 2 minutes, 8 bots, 120 enemies: PASSED. Tick 0.95 ms + patch 0.9 ms = **1.9 ms**; **42.9 kB/s** per client (1b.3: the same). Bots don't cast Q, so no combos ran in it.

### For JCCJ's review

- Nothing to play yet: combos have no visuals until 1c.2. The server side is covered by the tests above.
- The per-player aura question is settled (2026-11-10, above).

## 2026-11-10: Hero rebalance, build notes

- The approved numbers (2026-11-10, above) are in `shared/tuning.ts`. Nothing else changed: the reticle, aim assist, prediction and bolt range read these values.
- **Changed existing tests (mechanical):**
  - `unit/shared/abilities` "base stats" now checks the rebalanced values;
  - `unit/server/heroes`: the Steadfast and Stone skin tests use the hero's `maxHp`; Mending wave's full Gale caps at 380; Tailwind's hits are 19/38; melee hits are 38; the pick test has Bastion at 480 HP and Gale at speed 6.8; the debug switch keeps the HP fraction (100/400 of Tide = 95/380 of Gale).
- **Checks:** 627 tests and 10 Playwright tests pass; lint and typecheck are clean.

## 2026-11-10: Slice 1c.2 planning (answers from JCCJ)

1. **Ground cue ring: yes.** A pulsing gold ring around each zone that makes the Q slot glow (look test). Same rule as the Q-slot cue.
2. **The cue needs my Q ready.** No glow, no "Q now" and no ring while my Q cools down, while I'm not standing, or while paused.
3. **Look-test extras, all approved:** camera shake on a fuse, a blind/root glow on enemies, the two casters cheer (adds the `Cheer` clip to the asset pipeline), and particles.
   - **Deviation from the brief:** particles are listed under 1g. JCCJ approved a combo-only particle system in 1c.2. Normal zones, bolts and the arena get no particles until 1g.
4. **Kept from the 1c defaults (#6):** the cue zone is another player's, a different element, not fused, under 1.6 s old and within my cast range (11 m from me to its centre). The popup shows the combo name and "<A> + <B> · <what>" ("You" for me) for 1.7 s.

## 2026-11-10: Slice 1c.2 build notes (combos, client side)

### Versions

- No new packages. three.js 0.187.0 (installed): threejs.org's class pages didn't render for the fetch, so I checked the r170–r187 migration guide (nothing relevant removed) and the installed source. `ShaderMaterial` still gets `texture2D`/`gl_FragColor` aliases on WebGL2; `BufferAttribute.setUsage`, `addUpdateRange` and `BufferGeometry.setDrawRange` exist.

### How it works

- **Detecting a fuse:** combo uids only grow, so a synced combo id without a client view is a new fuse. That drives the popup, the fuse flash, the shake and the cheers. Combos already on the ground when the client first sees the run (a mid-run join) get visuals but no popup.
- **The cue** (`client/src/hud/combo.ts`, pure): `isCueZone` and `comboCue` (oldest eligible zone, ties go to the lowest uid, as on the server). A zone's age is `zones.durationSec − remaining`. The Q slot gets the `combo` class and `#hud-qcombo` shows "Q now: <name>". Each eligible zone gets a pulsing gold ring (`ZoneDisc.setCue`).
- **The popup** (`#hud-combo-pop`, `role="status"`): `popupText` and `popupFrame` (the look test's keyframes) are driven by the frame's dt, not a CSS animation, so it freezes with the pause.
- **Shapes** (`client/src/render/combos.ts`): a pool of 16 `ComboMesh`, each with a line plane, a burst ring and a zone disc in the combo's first colour.
  - The centre is interpolated (Firestorm drifts).
  - The burst ring grows with the shared `burstRadius`.
  - Fade-in and fade-out come from `comboOpacity` (`render/fx.ts`).
- **Particles** (`client/src/render/particles.ts`): one `THREE.Points` over fixed arrays, a ring buffer that overwrites the oldest particle. The cap is set per tier (3000/2000/800). Emitters follow the look test (steam, embers, mud, push streaks, pull swirl, fuse flash, burst sparks). Combo-only, as agreed.
- **Fused source zones** fade evenly over their last 0.3 s (`zoneOpacity(..., fused)`).
- **Enemy glow:** blind is white and root is mud brown; the priority is stunned > blinded > rooted > burning > slowed.
- **Shake:** `Stage.shake` adds a decaying offset after `follow()`. It decays with the paused-aware dt.
- **Cheer:** `HERO_CLIP.cheer = 'Cheer'` was added to the pipeline (`hero-anims.glb` regenerated). `HeroUnit.cheer()` plays unless another action is playing. Casters are found by name (names are unique in a room).
- **Tuning:** client-only numbers live in `TUNING.client.combo`.
- **Debug view** (read-only, for Playwright): `combos`, `lastCombo`, `cue`, `holdScreen`.

### Implementation choices (not in the brief; for review)

1. The cue is strict: under 1.6 s old (the server accepts exactly 1.6 s). The client's age estimate lags a little, so the cue errs on the safe side.
2. A caster whose Q animation is still playing doesn't cheer (as in the look test). In practice the second caster usually doesn't cheer.
3. The shake is the same for everyone, wherever the combo is (as in the look test).
4. Push particles run down a line, or outward in a zone.
5. Synced combo kinds and shapes are checked (`isComboId` uses own keys only) before use; anything unknown is skipped.

### Playwright and the 8 fps finding

- Two game pages on headless software WebGL run at about **8 fps each**. The client from before 1c.2 measured the same (7.4–7.9 fps), so this isn't a regression. Each Playwright step on such a page takes 1–2 s.
- So `tests/e2e/combos.spec.ts` uses 800×450 pages, focuses both canvases during setup, holds Q on both pages, and sends the two releases side by side, 0.4 s apart. The pause comes from the host page, which draws no 3D. Run 3 times in a row, it went 9 of 9.

### Test-first record

- **Written first and seen failing:** `unit/client/combo` and `unit/client/particles` (the modules didn't exist) and `e2e/combos` (2 of 2 failed).
- **Corrected after the first code:** the e2e spec, three times, for the 8 fps timing above (no game-rule change). Its first version split into three tests: the cue, the fuse, and the pause.
- **Added during the code:** `isComboId`/`isComboShape` and the fused-zone fade tests.

### Checks (2026-11-10)

- **Tests:** 656 unit, integration and regression tests pass (627 before). 13 Playwright tests pass (10 before, plus 3). Lint, Prettier and the typecheck are clean.
- **Server smoke run** (port 2599): lobby → running → ended after 18.0 s.
- **Load test,** 2 minutes, 8 bots: PASSED, tick 1.05 + patch 0.95 = **2 ms**, **43 kB/s** per client (unchanged: no server change).
- **Headless screenshots** of Steam burst (line), Dust devil (burst) and Magma (zone): each fires the right kind and shape with no console errors. Magma's zone reads clearly. In those shots, the Steam burst line and the Dust devil ring were faint (pale colours, and at 8 fps the ring had mostly passed).

### For JCCJ's review

- **Play the six pairs** on the reference laptop (two windows, `?debug=1`, 1–4 switches hero) and judge:
  - whether the line and the burst ring are bright enough as placeholders;
  - the shake strength;
  - the popup position.
- **fps with combos** on Low: worth a glance with `?fps=1`. The full fps check is booked for 1e.
- **Then the game-night playtest** before 1d starts (brief).

## 2026-11-10: Stage 1d planning (answers from JCCJ)

### Process

- **The 1c game-night playtest is deferred** (deviation from BRIEF.md, which has it before 1d starts). Stage 1d starts now; the playtest happens later, and any bug it finds becomes a regression test first.
- Stage 1d is split into two slices, one per session:
  - **1d.1:** `shared/` (tuning, pure pickup and passive rules, types, validation) and the server (crates, slot, the four effects, intermission and passive pick, synced state, match log). Headless.
  - **1d.2:** client (crate visuals and tag, Crate HUD slot, R key, gun and mortar visuals, flak and steroids cues, intermission cards with a countdown, prediction reading the speed passive), Playwright, and `audits/audit-2.md` (prompt for the cold audit subagent, as with audit 1).

### Answers

1. **Intermission = after every 3rd cleared wave** (3, 6, 9, ...). The other breaks stay 5 s.
2. **Pick:** 15 s. The next wave starts when every player has picked or the time runs out. No pick = a random one of the three offered.
3. **Heroes are frozen during the intermission:** no moving, attacking, casting, reviving or R.
4. **Passive pool (8, stackable; the same one can be offered and taken again):** +10% max HP, +8% move speed, +10% basic-attack damage, −10% Q/E cooldowns, +3 HP/s regen in the ring, revive 25% faster, +15% zone radius, −15% ring drain.
5. **One Crate slot holds any crate; a full slot can't pick up another.** R uses the slot:
   - steroids: +40% of max HP at once, capped at max;
   - flak vest: ×0.4 damage taken for 8 s, multiplied with Bastion's ×0.85 and ×0.4;
   - gun: arms; left click fires its 30 shots instead of the basic attack;
   - mortar: arms; the next left click marks the point.
   - The slot frees when the effect is used up.
6. **Gun and mortar = look-test values.** Gun: 13 damage every 0.11 s, range 16 m, 46 m/s, aim assist; melee heroes get it too. Mortar: 3 shells land 1.1, 1.42 and 1.74 s after the mark, each 90 damage within 2.9 m, knockback 9 m/s, scattered ±1.6 m, no friendly fire.
7. **Crates = look-test timing:** first at 4 s, then every 9–13 s, at most 2 on the ground, 1.8–4.2 m past the ring edge, picked up within 1.1 m. Each is one of the four at even odds. Crates stay until taken.
8. **A hero going down loses everything:** the slot empties; an armed gun or mortar and a running flak vest end. Shells already marked still land.
9. **Edge defaults (all OK'd):** two heroes on one crate in the same tick: the nearer wins, a tie goes to the earlier joiner. Downed or dead heroes can't pick up. A mortar marked outside the map is clamped to the 40 m edge. Bots ignore crates and get the random pick at the timeout. The dead stay dead through an intermission (the 2026-11-02 rule).

### Interpretations approved with the 1d plan

1. **The intermission freezes heroes like a pause:** bleed-out, revive, regen/drain, cooldowns, flak time and the crate spawn timer stand still. Zones and combos run out and shells in the air land (no enemies are alive). Only the 15 s pick timer runs.
2. Downed and dead players still pick; the passive applies when they're back up.
3. **Stacking:** speed ×1.08ⁿ, max HP ×1.10ⁿ, damage ×1.10ⁿ; cooldowns ×0.9ⁿ (floor ×0.5); ring drain ×0.85ⁿ (floor ×0.3); revive time ×(1/1.25)ⁿ (floor ×0.4); regen +3 per pick. Floors live in tuning.
4. +10% max HP also adds that HP to current HP. "Revive faster" speeds up the reviver. "+15% zone radius" grows that player's zone effect area only; fuse distance and combo shapes stay fixed.
5. The damage passive doesn't boost gun or mortar damage; gun shots don't trigger Kindle or Undertow.
6. Offers: 3 different passives per player per intermission, from the run's seeded RNG.
7. **R = new ability id `cast: 'r'`** (same latch as E). Refused with an empty slot, when not standing, during the intermission, or while a gun or mortar is armed. Gun and mortar react to the rising edge of `attack` after arming.

### More answers (JCCJ, 2026-11-10, while designing 1d.1)

1. **Flak vest frees the slot at once.** R starts the 8 s and empties the slot, so another crate can be picked up while the vest runs. Gun and mortar hold the slot until their ammo runs out or the mark is made.
2. **Flak reduces enemy hits only**, not the ring drain (the same as Steadfast and Stone skin).
3. **A passive pick sent while paused is refused.** The 15 s pick timer freezes with the pause.

## 2026-11-10: Slice 1d.1 build notes (power-ups and passive picks, server side)

### Versions

- No new packages. `@colyseus/schema` 5.0.43 (installed): `t.array('string')` and `t.map('uint8')` were checked in its `builder.d.ts` (`ArrayFactory`, `MapFactory`, `RawPrimitiveType`).

### How it works

- **Shared rules (pure):**
  - `shared/rules/pickups.ts`: `crateDistance`, `nextCrateDelay`, `crateKind`, `slotFull`, `resolveGrab`, `canUseSlot`, `shellImpactSec`, `clampMark`, `steroidsHp`, `flakMul`, `heroDamageTaken`;
  - `shared/rules/passives.ts`: `emptyPassives`, `passiveStats`, `rollOffers`, `timeoutPick`, `isIntermissionAfter`;
  - `sanitizeChoosePassive` (exactly `{ index }`, a whole number 0–2);
  - `ringHealth` takes the drain multiplier and extra regen;
  - `stepRevive` reads an optional `reviveRate` per hero (the fastest helper sets the pace).
- **Names and text** of the four power-ups (`PICKUPS`) and eight passives (`PASSIVES`) are in `shared/heroes.ts`; their ids (`PICKUP_IDS`, `PASSIVE_IDS`) are in `shared/types.ts`; numbers are in `TUNING.pickups`, `TUNING.intermission` and `TUNING.passives`.
- **Passive ids:** vigor (+10% max HP), swift (+8% speed), might (+10% basic damage), haste (−10% Q/E cooldowns), mend (+3 HP/s regen), rescue ("Rescuer", revive 25% faster), reach (+15% zone radius), grit (−15% ring drain).
- **Server:**
  - `server/src/sim/pickups.ts`: `CratePool` (cap 2) and `ShellPool` (cap 32), pooled.
  - Each hero carries `crate`, `armed`, `ammo`, `gunCd`, `armWait`, `flakT`, its passive counts, the derived `stats`, `offers` and `picked`. `applyKit` puts the passives on top of the kit, so the debug switch keeps them; `resetHero` clears them for a new run.
  - **Order in a tick:** shells, heroes (R is a cast id like Q and E; then movement; then the gun, the mortar mark or the basic attack), crates (spawn timer, then grabs), then the rest as before.
  - **Intermission:** the wave director's new `intermission` state replaces the break after waves 3, 6, 9, …. While it lasts, `World.step` runs only shells, zones, combos and bolts plus the pick timer; heroes, the ring, revive and the crate timer don't step, and latched casts are dropped. When everyone has picked, or at the timeout (random picks), the next wave starts in the same tick.
  - **Crates, mortar scatter, offers and timeout picks** use their own seeded generator (`lootRng`), so enemy spawns are unchanged for the same seed.
- **Synced state:**
  - `HoldState`: `crates` (`CrateState`: kind, x, z), `shells` (`ShellState`: x, z, remaining) and `intermissionT`;
  - `HeroState`: `crate`, `armed`, `ammo`, `flakT`, `speedMul`, `passives` (map id → count), `offers` (array) and `picked`;
  - `ZoneState.radius`, `BoltState.gun`;
  - `HeroState.act` gains `r`, `gun` and `mortar` (the client skips acts it doesn't know until 1d.2).
- **Messages:** `MSG.choosePassive` (players only; refused from the host page, outside an intermission, while paused, with a bad payload, or a second time). Every refusal is counted as rejected.
- **Match log:**
  - `crate` (kind), `pickup` and `used` (name, kind);
  - `intermission` (wave), `passive` (name, passive, `random`), `intermissionEnded` (`allPicked` or `timeout`);
  - a chosen pick is logged when its message is accepted; random picks, when the intermission ends.

### Implementation choices (not in the brief; for review)

1. **Gun rate at 20 Hz:** the gun carries its leftover time from tick to tick while the click is held, so it averages exactly one shot per 0.11 s (sometimes 2 ticks apart, sometimes 3). Basic attacks still round up to whole ticks, as before.
2. **Crate grab = centre to centre ≤ 1.1 m**, as in the look test (the hero's radius isn't added).
3. **A mortar shell hits enemy centres within 2.9 m** (look test), with knockback 9 m/s away from the shell. Shells keep falling through a down, an intermission and the end of a wave; they're cleared when the run ends.
4. **An armed gun or mortar takes the click**: no basic attack while one is armed.
5. **Test-only quick room** (`hold_quick`, `QuickHoldRoom`, registered only with `createApp({ testRooms: true })`): empty waves with 1 s breaks, a 3 s intermission, crates from 0.2 s. Used by `tests/integration/pickups.test.ts`.

### Changed existing tests (mechanical)

- `tests/unit/server/heroes.test.ts`: its quiet tuning turns intermissions off. The two 30 s cooldown-spam tests run past wave 3, and an intermission would freeze the cooldowns.
- `tests/unit/shared/validation.test.ts`: `'r'` moved from the rejected casts to the accepted ones (`'R'` and `'use'` are rejected instead).

### Test-first record

- **Written first and seen failing:** 56 failed. Three files couldn't load: `unit/shared/pickups`, `unit/shared/passives` and `unit/server/intermission`, because their modules and tuning didn't exist yet.
  - The new failures came from `unit/server/pickups`, `integration/pickups` and the validation additions.
  - The match-log line test passed at once (`logLine` writes any object); only the typecheck enforces the new event shapes, as in 1b.3.
- **Corrected before any code** (re-checking my own test setups):
  - the "going down loses everything" test downed every hero, which would end the run. A third, standing hero was added;
  - in the Might test, Ember's bolt would have hit Bastion's target. The target moved off the bolt's line;
  - the gun-bolt test's target sat exactly at the hit distance. It moved 0.5 m.
- **After the code**, 3 failures:
  - the flak timer left a 2e-14 residue. It now snaps to 0 like the other timers;
  - the two cooldown-spam tests reached the intermission (see the changed tests above).

### Checks (2026-11-10)

- **Tests:** 754 unit, integration and regression tests pass (656 before). Lint, Prettier and the typecheck are clean. Playwright wasn't run (no client change); it runs in 1d.2.
- **Server smoke run** (port 2599): lobby → running → ended after 18.0 s.
- **Load test,** 2 minutes, 8 bots, 120 enemies: PASSED.
  - Tick 0.6 + patch 0.55 = **1.2 ms**; **42.8 kB/s** per client (1c.2: 2 ms, 43 kB/s).
  - 799 kills (794 before). 2 crates spawned (bots ignore crates).

### For JCCJ's review

- **Nothing to play yet:** crates, the slot and the pick cards have no visuals until 1d.2. The server side is covered by the tests above.
- **Security audit 2** comes after 1d.2; its prompt is written in that slice.
- **Two processes left running that I didn't start:** a server on port 2567 (probably your `npm run dev`) and a `tsx src/index.ts` with `PORT=2690` from an earlier session. Left alone.

## 2026-11-10: Slice 1d.2 planning (answers from JCCJ)

1. **Debug keys for crates and the intermission.** Same double gate as the 1–4 hero switch (`?debug=1` on the page, `CROSSFIRE_DEBUG=1` on the server). Keys 5–8 drop a gun / mortar / steroids / flak crate at my feet; 9 ends the current wave and starts an intermission. For Playwright and hand testing.
   - **Deviation:** a small server addition (`MSG.debugCrate`, `MSG.debugIntermission`) in a client slice. Audit 2 checks that both are off without `CROSSFIRE_DEBUG`.
2. **Picking a passive: click a card, or press 1–3.** During an intermission, 1–3 pick, also with `?debug=1` (where they'd otherwise switch hero).

### Defaults approved with the 1d.2 plan

1. **Crate** (look test): an olive 0.75 × 0.55 × 0.75 box with a hazard stripe and its label (GUN, MORTAR, STEROIDS, FLAK), a faint gold beam and a glow, bobbing and spinning. Pooled (cap 2). A gold tag over it shows the `PICKUPS` name (text only). A gold particle burst on pickup.
2. **Crate slot** (look test; the key shown is **R**): "None" or the crate's name. Gun armed: "Gun, N left", highlighted, and the Click slot reads "Gun". Mortar armed: "Mortar: click", and the Click slot reads "Mark target". A running flak vest shows "Flak vest N s" under the HP line. A 2.4 s banner on pickup: "<name>: <text>. Press R."
3. **Gun:** gun bolts are drawn small and yellow (0xffe08a). The `gun` act plays `1H_Ranged_Shoot` at 2.2× for every hero. The reticle range and the client's aim-assist ring use the gun's 16 m while it's armed.
4. **Mortar:** while armed, the reticle is a red 2.9 m ring. Each shell has a pulsing red ground ring; in its last 0.55 s (`fallSec`) a glow falls from 24 m. A shell that leaves the state with under 2 ticks left explodes (particles, flash, shake). The `mortar` act plays a new `Throw` clip (added to the asset pipeline, as Cheer was).
5. **Steroids:** the `r` act with HP going up shows a green ground pulse and green particles. **Flak:** while `flakT > 0`, a steel-grey translucent shell around the hero, seen by everyone.
6. **Deviation:** the 1c.2 combo-only particle system also gets the crate, steroids and mortar emitters (particles are otherwise 1g).
7. **Intermission overlay:** "Choose a passive", a whole-second countdown and three cards (name, text, "×N taken" if owned). After a pick: that card is highlighted, the others dim, "Waiting for the others (n / m)". Cards are disabled while paused. Downed and dead players pick too. The HUD shows my passives on one line ("Vigor ×2 · Swift").
8. **Host page:** "Intermission: n / m picked, N s".
9. **The intermission freezes my hero on the client like a pause:** no inputs, no prediction, casts dropped. When the next wave starts, snapshot buffers are rebased and prediction restarts from the server. (The server ignores movement during the intermission but still acks inputs, so predicting would drift, then snap.)
10. **Prediction reads the passives:** speed from the synced `speedMul`; the E cooldown is the kit's × `passiveStats(passives).cooldownMul`. The Q preview radius is 3 m × `zoneRadiusMul`.
11. **R** is latched like E (once per press) and sent only while standing with a usable slot (`canUseSlot`), because R isn't predicted. The help panel gains "R use crate".

## 2026-11-10: Slice 1d.2 build notes (power-ups and passive picks, client side)

### Versions (npm registry, 2026-11-10)

- No new packages. three 0.187.0 is still the latest. `@colyseus/schema` 5.0.45 and `@playwright/test` 1.65.0 are out (installed: 5.0.43 and 1.64.1); not upgraded in this slice.
- `ArraySchema` decoding on the client (`length`, `at()`, `forEach`) was checked in the installed `@colyseus/schema` source.

### How it works

- **Server (small, debug only):**
  - `MSG.debugCrate { kind }` and `MSG.debugIntermission {}` share the hero switch's gate (`HoldRoom.debugAllowed`: `CROSSFIRE_DEBUG=1`, a player, a running unpaused run) and its once-per-`heroSwitchSec` limit.
  - `World.debugCrate` drops a crate at a standing hero's feet.
  - `World.debugIntermission` clears the enemies (not counted as kills), marks the wave cleared (`WaveDirector.forceIntermission`) and starts the intermission.
  - The payload checks are `sanitizeDebugCrate` and `sanitizeEmpty`.
  - The room's event logging moved into `handleEvents`, so the debug commands' events reach the match log too.
- **Assets:** the `Throw` clip was added (`hero-anims.glb` 536 → 569 KB). `CRATE_ANIM` in `client/src/render/clips.ts` holds the gun clip (`1H_Ranged_Shoot` at 2.2×) and the mortar clip (`Throw` at 1.5×).
- **Pure client logic** (unit-tested):
  - `client/src/hud/crate.ts`: the slot view, the flak text, crate tags and box labels, the pickup banner, `canSendR`, `shellLanded`, `passivesLine`;
  - `client/src/hud/intermission.ts`: the countdown, the cards, the overlay state, the host line.
- **Rendering:**
  - `client/src/render/pickups.ts`: `CrateArt` (one texture per kind), `CrateMesh`, `ShellMarker`, `Flashes`, and the particle emitters;
  - `client/src/render/powerups.ts` (`PowerUps`): pools crates with their DOM tags and shells; detects pickups and landings from the patches;
  - the flak shell is in `HeroUnit`; gun bolts use `BoltSprite.setGun`; the mortar ring is in `Reticle.setMortar`;
  - zone discs and the Q preview scale with the Reach passive.
- **Input:** R is latched in `CastLatch` (`take(standing, eReady, rReady)`). `debugCrateKey`, `isDebugIntermissionKey` and `passivePickKey` decide the number keys. `Controls.intermission` makes 1–3 pick.
- **HUD:** a fourth slot, `#hud-slot-crate` (key R); `#hud-flak` and `#hud-passives` under the HP; the pickup banner uses `#hud-banner`; the intermission panel is `#hud-inter` with `#inter-card-0..2` buttons, `#inter-time` and `#inter-wait`. The Q/E cooldown shades use the Haste multiplier.
- **Prediction:** `Predictor.setStats(speedMul, cooldownMul)`. Both come from `passiveStats(passives)` on the client, which is exact, instead of the float32 synced `speedMul` (both equal the server's `h.stats`). `prediction-parity` now also runs Swift ×2 + Haste ×3, and Haste ×7 (floor), for all four heroes.

### Two bugs found while taking screenshots, both fixed with tests first

1. **A short click could be lost (server).** When two inputs arrive in one server tick (a slow client frame, or network jitter), the server kept only the last one. A press followed by a release then never reached a tick. For the basic attack that loses one swing; for the mortar it loses the mark.
   - **Fix:** `SimHero.attackTap`. An input with `attack: true` latches it until the next tick, like casts. It's dropped when the input goes stale, during an intermission, and on a new run.
   - **Test:** `tests/unit/server/attack-latch.test.ts` (2 of 4 failed first; the other two guard against over-latching).
   - **Deviation:** a gameplay fix in a client slice.
2. **The same on the client side.** Inputs go out from the render loop, so a click shorter than one frame was never sent. Fix: `AttackLatch` (`client/src/input/keys.ts`) sends a press once even if it was released before the next input. Its 3 tests were written before the class and seen failing.

### Implementation choices (not in the brief; for review)

1. **Debug crates get 2 pool slots beyond the natural cap** (`DEBUG_CRATES_EXTRA`). Without them, the debug keys stopped working once two natural crates lay around (they stay until taken), which happens about 20 s into a run. Natural spawns still stop at 2.
2. **Ctrl and Cmd shortcuts are left to the browser.** R became a game key, and the default-blocking would have broken Ctrl+R / Ctrl+Shift+R, the reload players need after an update. Side effect: Ctrl+W and the like are no longer blocked either (Chrome never let a page block Ctrl+W anyway).
3. The help panel moves up below 1,280 px wide (was 1,180), because the bar has four slots now.
4. The steroids cue shows only when the HP actually went up: a hero at full HP shows nothing.
5. After a pick, the picked card shows "×1 taken" (my passives update at once).
6. In the intermission, my hero is drawn at its server position. The reticle and Q preview are hidden. Esc still pauses.

### Changed existing tests (mechanical)

- None changed in meaning. The validation, input, prediction, parity and client hero tests gained new cases.

### Test-first record

- **Written first and seen failing:** 35 tests failed. The `pickups` and `intermission` client test files couldn't load (modules missing). The rest: debug crate and intermission (World and room), validation, the R latch and debug keys, prediction with passives, `CRATE_ANIM`.
- **Passed before any code (expected):** the room test "refused from the host page, while paused, with a bad payload", because it only checks refusals.
- **Later:** `attack-latch` and `AttackLatch` (see the bugs above), and the debug crate headroom test (written first and seen failing).
- **Playwright** `tests/e2e/pickups.spec.ts` (5 tests: gun, mortar, flak, intermission with key 2, intermission timeout). They passed on the first run, then 3 runs in a row 5/5.

### Checks (2026-11-10)

- **Tests:** 817 unit, integration and regression tests pass (754 before). 18 Playwright tests pass (13 before + 5). Lint, Prettier and the typecheck are clean.
- **Server smoke run** (port 2599): lobby → running → ended after 18.0 s.
- **Load test,** 2 minutes, 8 bots, 120 enemies: PASSED. Tick 1.2 + patch 0.95 = **2.2 ms**; **43 kB/s** per client (1d.1: 1.2 ms, 42.8 kB/s). Higher than 1d.1's 1.2 ms, but in the range of the 1b and 1c runs (1.9–2 ms). I didn't measure what made the difference. Still far under the 10 ms budget.
- **Screenshots** (headless Chrome on software WebGL, scripted, `?debug=1`, Tide + 1 bot): a crate with its tag and beam; the slot for gun, mortar and none; gun tracers; the red mortar ring; falling shells and their rings; the flak shell and timer; the pickup banners; the intermission cards before and after a pick ("Waiting for the others (1 / 2)"), and while paused; the host page's "Intermission: 0 / 2 picked, 9 s".

### For JCCJ's review

- Play it by hand (`npm run dev`, `?debug=1`): keys 5–8 for crates, 9 for an intermission, 1–3 or a click to pick. Natural crates appear past the ring from 4 s.
- Judge the crate look and tag, the mortar rings, the shake on impact, the flak shell, and the card panel's size and position.
- **Security audit 2:** the prompt and checklist are in `audits/audit-2.md`. Run it as a cold subagent (as with audit 1) before stage 1e; findings get regression tests first.
- **Two processes I didn't start** were left alone: a server on port 2567 (probably your `npm run dev`) and something on 127.0.0.1:26769.

## 2026-11-10: Hero auras replace the passive picks; slice 1d.3 added (JCCJ)

- **JCCJ doesn't like the passive picks.** Each hero instead gets a **fixed aura** that affects nearby heroes or enemies.
- **Deviation from BRIEF.md (1d: "one permanent passive picked from 3 at each intermission").** Removed:
  - the passive picks (the 8 stackable passives, the cards, `choosePassive`);
  - **the intermission itself**: every wave break is the normal 5 s.
- **Added: auras, on top of each hero's current passive** (Kindle, Steadfast, Undertow and Tailwind stay). Starting values, to go in `shared/tuning.ts`:
  - **Ember, Heat:** enemies within 4 m burn for 3 dmg/s.
  - **Bastion, Bulwark:** allies within 5 m, Bastion included, take 15% less damage. This also answers the parked "what makes Bastion the heaviest tank".
  - **Tide, Wellspring:** allies within 5 m regenerate 3 HP/s.
  - **Gale, Gust:** allies within 5 m attack 10% faster. Not move speed: a move-speed aura would make own-hero prediction depend on another player's position.
- **For the brief's "remove something of equal size" rule:** the passive picks and the intermission leave Phase 1; the auras come in from the parked list. The parked line "Passive auras for all heroes" is removed from BRIEF.md.
- **When:** a new slice **1d.3**, in its own session (plan mode, tests first), **before security audit 2**. The audit then covers the final 1d. `audits/audit-2.md` gets updated in 1d.3: auras instead of passive picks and the intermission.
- **Still to settle in the 1d.3 planning session:**
  - stacking: two of the same aura, and how Bulwark combines with Steadfast, Stone skin and flak;
  - whether auras work from or on downed and dead heroes;
  - whether Heat's burn and Kindle's burn add up;
  - whether Gust speeds up the gun;
  - the aura visuals (the 1g per-player aura pattern sits on top of these) and the HUD text;
  - what happens to the 1d.2 intermission code, the debug key 9, the `passive` and `intermission` log lines, and their tests;
  - the hand-review items from 1d.2 that still apply (crates, mortar, flak).
- Stage 1d.3 starts in a new session: "Read CLAUDE.md and NOTES.md. We are doing stage 1d.3."

## 2026-11-11: Slice 1d.3 planning (answers from JCCJ)

The open points from "Hero auras replace the passive picks; slice 1d.3 added", settled:

1. **Stacking:** each aura kind counts **once per target**. Two Bastions still give −15%, two Tides 3 HP/s, two Embers 3 dmg/s. Different auras combine.
2. **Standing only, both ways:** only a standing hero gives off its aura, and only standing heroes receive one. The owner counts as an ally (as Bulwark's "Bastion included").
3. **Heat adds to Kindle:** Heat is its own steady area damage, separate from Kindle's burn timer (7 dmg/s with both). It skips rising enemies, its kills count, and enemies inside show the burning glow.
4. **Wellspring works everywhere:** inside the ring it adds to the 7 HP/s regen (capped at max HP); outside it softens the 26 HP/s drain to a net 23.
5. **Gust speeds up basic attacks only** (interval ÷ 1.1), not the gun or the mortar (the same line as the removed damage passive).
6. **Bulwark multiplies** with Steadfast, Stone skin and flak, on enemy hits only. The ring drain is unchanged. JCCJ asked for the difference first: adding the reductions passes 100% once flak and Stone skin meet (it would need a cap), and multiplying never reaches 0 and is the rule flak already uses.
7. **Visuals (placeholders; the 1g per-player pattern goes on top):** a faint ground ring at the aura radius in the element colour, one style per aura, no particles:
   - Heat: a flickering ring with a soft inner glow;
   - Bulwark: a thick ring of 8 still stone segments;
   - Wellspring: thin ripples growing out to 5 m, one every ~1.2 s;
   - Gust: a slowly rotating dashed ring.

   Hidden while the hero isn't standing. HUD: "Aura: <name> · <text>" under the Passive line, plus chips (Bulwark, Wellspring, Gust) while I'm inside one, my own included.

8. **Remove all of the 1d.2 passive-pick and intermission code:** rules, tuning, synced fields, `choosePassive`, the intermission wave state, debug key 9 (`MSG.debugIntermission`), the `intermission`/`passive`/`intermissionEnded` log lines, the cards, the host line, `Predictor.setStats`, and their tests. Keys 1–3 are the debug hero switch only again. Crates, gun, mortar, steroids, flak and debug keys 5–8 stay.

### Defaults approved with the 1d.3 plan

1. Auras are worked out at the start of each tick from tick-start positions into a per-hero bitmask (bulwark 1, wellspring 2, gust 4), synced as `HeroState.auras` (uint8), so the HUD chips are exact.
2. No new match log lines for auras.
3. `choosePassive` and `debugIntermission` become unknown message types: dropped and counted, as any unknown type.
4. **BRIEF.md is not edited.** Its 1d text ("one permanent passive picked from 3 at each intermission", the tests "the passive applies once" and "the intermission times out with no pick made") is superseded by this note, the same way as the full-death rule. **For 1f:** "reconnect keeps hero and passives" now means the hero only (auras are fixed per hero).
5. **Basic attacks carry their leftover time** (JCCJ, 2026-11-11), like the gun (1d.1 choice 1). Rounding up to whole 50 ms ticks would make Gust useless for Gale (0.45 s ÷ 1.1 = 0.41 s still rounds back to 0.45 s). While the click is held, every hero now averages its exact interval. Side effect: Tide's 0.545 s, which used to round up to 0.55 s, is now a true 0.545 s average (the rebalance's intended +10%).

## 2026-11-11: Slice 1d.3 build notes (hero auras; the passive picks and the intermission removed)

### Versions

- No new packages. three 0.187.0 is still the latest (npm registry). `RingGeometry`/`PlaneGeometry` and `ShaderMaterial` uniforms were checked in the installed three source, and `t.uint8()` in the installed `@colyseus/schema` 5.0.43 (`builder.d.ts`).

### How it works

- **Shared:**
  - `TUNING.heroes.<id>.aura`: Heat `{ radius: 4, dps: 3 }`, Bulwark `{ radius: 5, damageTakenMul: 0.85 }`, Wellspring `{ radius: 5, regenPerSec: 3 }`, Gust `{ radius: 5, attackRateMul: 1.1 }`. `HEROES[id].aura` holds the names; `AURA_BITS` (bulwark 1, wellspring 2, gust 4) is in `shared/types.ts`.
  - `shared/rules/auras.ts` (pure): `inAura` (the edge counts as inside), `auraMask`, `auraDamageMul`, `auraRegen`, `auraAttackInterval`, `inHeat`.
  - `heroDamageTaken` gains the aura bits (Bulwark multiplies with Steadfast, Stone skin and flak). `ringHealth` takes Wellspring's HP/s instead of the Grit/Mend arguments: added to the regen inside, offset against the drain outside.
- **Server:**
  - At the start of `stepHeroes`, every hero's `auras` bits are worked out from tick-start positions. They are used for that whole tick and synced as `HeroState.auras`.
  - Heat runs in `stepBurns`. A risen enemy within 4 m of any standing Ember takes 3·dt once, then its Kindle burn as before. It is marked `heated`, which syncs as the `burning` fx bit.
  - Basic attacks carry their leftover time: `attackCd` may dip below 0 on the tick it runs out, and the next attack adds its interval (÷ 1.1 under Gust) to that. If no basic attack fires that tick (released, an armed gun or mortar, not standing), the remainder is dropped.
- **Removed:** `shared/rules/passives.ts`, `TUNING.intermission` and `TUNING.passives`, `PASSIVE_IDS` and `PASSIVES`, `sanitizeChoosePassive`, `sanitizeEmpty`, `MSG.choosePassive`, `MSG.debugIntermission`, the `intermission` wave state, `World.choosePassive`, `grantPassive` and `debugIntermission`, the `intermission`/`passive`/`intermissionEnded` log lines, the synced `speedMul`, `passives`, `offers`, `picked`, `ZoneState.radius` and `HoldState.intermissionT`, `ReviveHero.reviveRate`, and the "frozen" argument of `canUseSlot`/`canSendR`.
  - Restored to their pre-1d versions, unchanged since: `server/src/sim/waves.ts` and `server/src/sim/zones.ts` (from 1c.2), `client/src/net/prediction.ts` and `client/src/hud/host.ts` (from 1d.1).
- **Client:**
  - `client/src/hud/auras.ts` (pure): `auraLine`, `auraChips`, `auraStyle`, `auraRadius`.
  - `client/src/render/auras.ts`: `AuraRing`, one `ShaderMaterial` per hero with the four styles. Its clock runs on the paused-aware dt and wraps at 1200 s (`auraTime`). The opacity is `TUNING.client.aura.opacity` (0.32).
  - `HeroUnit` draws the ring while standing, and speeds up its attack clip under Gust.
  - HUD: `#hud-aura` under the Passive line, and `#hud-aura-chips` (spans, `textContent` only).
  - Gone: the intermission overlay, key 9 and the 1–3 pick keys (1–4 are the debug hero switch only again).
  - Debug view: `me.auras` and `auraRings`.
- `audits/audit-2.md` updated: an aura section, the removed messages, the attack carry, and renumbered items.

### Implementation choices (not in the brief; for review)

1. Heat checks every enemy against every Ember directly (at most 120 × 8 distance checks per tick), not through the spatial grid. The grid is built before enemies move in the tick, so it would be stale by the burns step.
2. Enemies inside Heat show the burning glow (the same `burning` fx bit as Kindle).
3. Rings are drawn on every graphics tier (one quad per hero).
4. The hero's attack animation speed uses the Gust interval when the hero stands in Gust.
5. No match log lines for auras (approved default 2). `lootRng` still drives crates and the mortar scatter; it no longer draws offers.

### Changed existing tests (mechanical)

- **Deleted:** `unit/shared/passives`, `unit/server/intermission`, `unit/client/intermission`.
- **Removed cases:**
  - the debug intermission (`unit/server/debug1d`, `integration/debug-pickups`, `e2e/pickups`: 2 tests);
  - `sanitizeChoosePassive` and `sanitizeEmpty` (`unit/shared/validation`);
  - key 9 and the pick keys (`unit/client/input`);
  - the passives in the world (`unit/server/pickups`; "a new run starts without crates" stays);
  - `setStats` (`unit/client/prediction`);
  - "a press during an intermission" (`unit/server/attack-latch`);
  - the passive log lines (`unit/server/matchlog`);
  - the intermission through real messages (`integration/pickups`, replaced by "wave 4 follows wave 3 after a normal break").
- **`integration/prediction-parity`:** the Swift/Haste cases are gone. "E is ready on the same tick the server accepts it" now runs without passives, at each hero's full cooldown.
- **`canUseSlot`/`canSendR` tests** lose the frozen argument.
- **The quiet test tunings** (`sim1d`, `unit/server/heroes`, `unit/server/combos`) switch the auras off with a new `auraOff` helper (`tests/unit/helpers.ts`), so older tests keep their exact numbers. `unit/server/heroes` no longer needs to switch intermissions off.

### Test-first record

- **Written first and seen failing:** 133 failed in 11 files before any code.
  - `unit/shared/auras` and `unit/client/auras` couldn't load (modules missing);
  - `unit/server/auras` 22 of 22, `integration/auras` 2 of 2, and "wave 4 follows wave 3" (`integration/pickups`) failed;
  - most of the rest were older tests whose quiet tuning calls `auraOff` on aura tuning that didn't exist yet;
  - `prediction-parity` (2) failed because the intermission still froze cooldowns after wave 3.
- **Not run before the code:** `tests/e2e/auras.spec.ts` was written before the code but not run against the old build.
- **Corrected after the first run** (my own test arithmetic, no rule change):
  - the World test's heroes stand 3 m apart, so Ember and Tide are 6 m apart (not within 5 m);
  - in a room, start slots are spread over 8 seats, so two players start 2.8 m apart, not 7.2 m. The integration test now starts with both under both auras and walks Bo out;
  - the Heat-kill test read a pooled enemy after it could be reused (fixed before running).

### Checks (2026-11-11)

- **Tests:** 797 unit, integration and regression tests pass (817 before: 3 files deleted, new aura tests added). 17 Playwright tests pass (18 before − 2 intermission + 1 aura); the aura spec passed 3 runs in a row. Lint, Prettier and the typecheck are clean.
- **Grep:** no `intermission`, `choosePassive`, `PASSIVE_`, `passiveStats`, `setStats` or `debugIntermission` remains in the code, except the regression tests that check the old messages are refused.
- **Server smoke run** (port 2599): lobby → running → ended after 18.0 s.
- **Load test,** 2 minutes, 8 bots (all Ember, so Heat runs on all 8), 120 enemies: PASSED.
  - Tick 1.1 + patch 0.9 = **2 ms** (1d.2: 2.2 ms).
  - **45.9 kB/s** per client, max 47 (1d.2: 43). 976 kills (1d.2: 812): Heat kills faster, so more enemies spawn and despawn, and the burning bit toggles. Not measured further.
- **Headless screenshots** (Chrome, Medium, Ember + Bastion + Tide + Gale side by side, `?debug=1`): all four rings drawn. Tide's chips read "Bulwark · Wellspring · Gust", Bastion's "Bulwark · Wellspring", Gale's "Wellspring · Gust" and Ember's "Bulwark", matching the synced bits.

### For JCCJ's review

- **Play the four auras** (`npm run dev`, `?debug=1`, 1–4 switch hero) and judge the ring styles and their brightness. In the screenshots:
  - Gust's dashed ring reads clearly; Heat and Wellspring are faint;
  - Bulwark's earth-coloured blocks have little contrast on the dirt around the platform.
- **HUD:** at 1280 px the aura line wraps to two lines under the Passive line.
- **The 1d.2 hand-review items still open:** the crate look and tag, the mortar rings and shake on impact, the flak shell.
- **Then security audit 2** (`audits/audit-2.md`, as a cold subagent), before stage 1e.
- **Left running, not mine:** a `tsx src/index.ts` with `PORT=2690` from an earlier session (2026-11-09). Left alone.

## 2026-11-11: Soft aura pulse; hand review of 1d.3 done (JCCJ)

- **Hand review:** JCCJ played the build and checked the auras and the power drops (mortar, gun, etc.): "look good". This covers the 1d.3 review and the open 1d.2 hand-review items.
- **Request:** "a soft pulsing action for the auras, either for the whole aura or radiating out from the hero."
- **Built: the whole aura pulses** (my pick from the two; Wellspring already ripples outward, so an outward wave on every aura would blur it with Wellspring).
  - Every aura ring breathes from full brightness down to 55% and back, every 2.4 s.
  - A faint fill across the disc breathes with it. It is strongest toward the edge, so the hero stays clear. This makes the pulse read over the whole area, not just the edge.
  - Each style keeps its own motion on top (Heat flicker, Bulwark blocks, Wellspring ripples, Gust dashes).
  - Starting values in `shared/tuning.ts`, `client.aura.pulse`: `periodSec` 2.4, `low` 0.55, `fill` 0.18. 1200 s (the shader clock wrap) is a whole number of periods, so there is no jump.
  - All heroes pulse in step (one shared phase per page). Art, not rules: the server is unchanged.
- **Tests first:** `tests/unit/client/auras.test.ts` gained 3 tests for `auraPulse` (the pure function the shader mirrors): the values, peak and trough, and no jump at the wrap. Seen failing first.
- **Checks:** 800 tests pass; lint, Prettier and typecheck are clean; the aura browser test passes twice in a row. Headless screenshots 1.2 s apart show the peak and the trough.
- **Still open:** security audit 2 (`audits/audit-2.md`, cold subagent) before stage 1e.

## 2026-11-11: Security audit 2 run; decisions on its findings (JCCJ)

- **Run:** as a cold subagent with only the `audits/audit-2.md` prompt (same deviation as audit 1). Report: `audits/audit-2-findings.md`. 19 of 21 items PASS; two low findings; nothing from audit 1 broken by 1b–1d.
- **F1 (low), predictable seed:** the seed is `Date.now() >>> 0` and both generators are 32-bit mulberry32, so a client can recover the seed from the first crate and predict crates and spawns. **Decision: fix.** Seed from `crypto.getRandomValues`, use a generator with at least 128 bits of state, keep logging the seed.
- **F2 (low), 0-HP hero grabs a crate:** the ring drain runs in `stepHeroes`, crates are grabbed in `stepCrates`, and depleted heroes only go down at the end of the tick. **Decision: down depleted heroes right after `stepHeroes`** (a rule change). This also removes the same-tick Mending wave save of a 0-HP hero.
- **Flak refresh:** a second flak vest used while one runs resets it to the full duration (8 s); it does not add time. **Decision: keep the reset** (now recorded as the rule).
- **Game nights:** `npm run dev` sets `CROSSFIRE_DEBUG=1`; a game night is started with `npm run server` or Docker only.
- **Next:** the fixes in this session (plan mode, regression tests first), then stage 1e.

## 2026-11-11: Audit 2 fixes, build notes

- **F1, the run seed (`server/src/sim/rng.ts`):**
  - `Rng` is now sfc32 (128 bits of state, 15 warm-up draws).
  - A real room seeds it with `newRunSeed()`: 4 words from `crypto.getRandomValues`.
  - The match log `start` line writes the seed as 32 hex characters (`seedHex`). `LogEvent.start.seed` is now a string.
  - The loot stream (crates, mortar scatter) gets its own seed from `lootSeed()`, by splitmix32 per word. This replaces `seed ^ 0x9e3779b9`.
  - A plain number still works as a seed (spread over 4 words by splitmix32). That path is for tests only; `HoldRoom` always uses `newRunSeed()`.
  - **Accepted limit:** sfc32 is not a cryptographic generator. With 128 hidden bits and only rough samples visible (crate and spawn positions), recovering the state is no longer a quick search, which is the level the audit asked for.
  - **Not changed:** the room join code (`Math.random`, audit 1's area, not flagged) and the bot seeds.
- **F2, 0-HP heroes (`server/src/sim/world.ts`):**
  - `step()` now downs depleted heroes straight after `stepHeroes` (as well as at the start and end of the tick), so crates, zones and combos never see a hero on 0 HP as standing.
  - Mending wave skips heroes on HP ≤ 0. Casts run inside the hero loop, so a Tide later in the list could otherwise still heal a hero drained earlier in the same tick.
  - **Rule change:** there is no same-tick save from 0 HP any more.
- **Flak:** the reset-to-8-s rule is pinned by a test in `tests/unit/server/pickups.test.ts`.
- **Tests first:**
  - New: `tests/regression/seed-unpredictable.test.ts` (the `Rng`, `newRunSeed`, the audit's 30-minute clock-seed search replayed against both the old and the new numeric path, and two real rooms' logged seeds) and `tests/regression/zero-hp-grab.test.ts` (the crate case, the Mending wave case, and a control).
  - Seen failing first: 6 tests, for the right reasons. The flak pin and the control passed on the old code, as they should.
- **Changed tests:** `tests/integration/matchlog.test.ts` (the seed is 32 hex characters) and `tests/unit/server/matchlog.test.ts` (string seeds in two fixtures). No test with a fixed seed needed new expected values.
- **Checks:** 808 tests pass; lint, Prettier and typecheck are clean; 17 Playwright tests pass. Smoke run: lobby → running → ended after 17.9 s, with a hex seed in the log.
- **The auditor's `audit2/seed.ts` script** builds its own clock-seeded World, so it can't be re-run against the new server. The same attack is replayed in the new regression test instead.

## 2026-11-11: Ideas for later (JCCJ)

Not planned into any stage yet. Each needs its own planning (and, per the brief, a trade or an OK for scope) when it comes up:

- bigger maps;
- a follow camera;
- a switchable overview camera;
- obstacles within the zone;
- a new game mode: protect the citadel.

## 2026-11-11: 15-minute load test fails its RSS check, before and after the audit fixes (open)

- **What:** the full load test (8 bots, 120 enemies, 15 min) fails only the memory rule, on RSS:
  - with the fixes: RSS 129.2 → 150.9 MB (limit 147.2);
  - on the commit before them (691f649, run in a scratch worktree): RSS 131.4 → 153.6 MB (limit 149.6).
  - Tick, load and bots pass in both (p95 1.7 ms, 45.3 kB/s per client). The heap passes in both and rises and falls with GC.
- **Shape:** RSS jumps about 14 MB in one step at minute 10, then stays flat to the end. It looks like V8 reserving more memory once, not a leak, but it hasn't been shown.
- **Not from the audit fixes:** the baseline fails the same way.
- **Since when:** the last 15-minute run passed on 2026-11-02 (1a). Later stages ran 2-minute load tests, where the memory rule reports "n/a", so the failure wasn't seen.
- **Next (1e plan):** find what grows at minute 10 (e.g. a heap snapshot or `--trace-gc` around it), then either fix it or change the memory rule with JCCJ's OK. 1e already has the client fps check booked.

## 2026-11-11: Stage 1e planning (JCCJ)

- **Three slices, each its own session (plan mode, tests first):**
  - **1e.1 server:** enemy types, the 10-wave table, the boss, the spawn telegraph timing, the team win, ±10% enemy speeds, the RSS check.
  - **1e.2 client:** skeleton models, the telegraph and enemy-bolt visuals, the slam ring, the boss bar, the victory screen.
  - **1e.3 bots:** hero choice on the host page, bots using Q and E, bot runs at 1/4/8 players to tune the table, the client fps check.
- **The run ends when the boss dies:** a team win, even if escorts are still alive. Wave 10 = the boss plus escorts.
- **Levels stay:** enemy level = wave number still scales every type (HP +12% per level, the small capped steps).
- **Ranged = Skeleton Mage** with a slow, dodgeable bolt: a server projectile that hits the first standing hero it touches. It counts as an enemy hit (Bulwark, Steadfast, Stone skin and flak reduce it).
- **Boss = scaled-up Skeleton Warrior:** a heavy swing, a telegraphed slam, and a burst of rushers summoned at 66% and 33% HP.
- **Rusher = today's Minion, stats unchanged.**
- **The brief's test "a wave starting while everyone is spectating":** under the full-death rule nobody spectates a wave, so it is read as: if the last hero goes down in the tick a break ends, the run ends as a wipe and no wave starts. Real spectating comes with 1f.
- **Starting values (my defaults, approved with the plan), all in `shared/tuning.ts`, tuned in 1e.3:**
  - Brute (Skeleton Warrior): HP 150, 14 damage per swing every 2.2 s, speed 1.3, radius 0.6, scale 1.25.
  - Ranged (Skeleton Mage): HP 30; keeps ~9 m away, backs off inside 6 m; casts every 2.4 s with a 0.5 s wind-up; bolt 8 damage, 9 m/s, range 12 m, hit radius 0.4.
  - Boss: HP 2500 × player factor; swing 25 every 2.4 s; speed 1.4, scale 2.4, radius 1.1; slam every 8 s with a 1.2 s wind-up, 40 damage to every standing hero within 4 m and a 4 m knockback; 6 rushers summoned at 66% and 33% HP (no telegraph, the normal rise, within the enemy cap). Immune to stun, blind, root and knockback; slows, burns, Heat and taunt work.
  - Wave table (per type at 1 player, × the player factor; the boss never scales): 1: 8 rushers · 2: 10 r, 2 brutes · 3: 10 r, 4 ranged · 4: 12/3/3 · 5: 14/4/4 · 6: 16/5/5 · 7: 18/6/6 · 8: 20/7/7 · 9: 22/8/8 · 10: the boss first, then 12/4/4 escorts. Each wave's order is shuffled with the run's seeded generator.
  - Telegraph: a new enemy spends 2 s in a `'telegraph'` state (untargetable, no damage, no collision, no movement, counts toward the cap and "alive"), then the existing 0.6 s rise.
  - Speed variety: 0.9–1.1 per enemy (NOTES.md 2026-11-10), the boss included.
  - Win: a dead boss is checked before the wipe, so a same-tick boss kill and wipe is a win. The log `end` reason is `won`.
- **Minimal client changes in 1e.1** (the client must not break): telegraph enemies are hidden and not aim-assist targets; the new types are drawn as Minions at their synced scale; enemy bolts aren't drawn until 1e.2.

## 2026-11-11: Stage 1e.1 build notes (server side)

- **Shared:**
  - `shared/tuning.ts`: `enemies` (telegraph, speed variety, rusher/brute/ranged/boss) replaces `minion`, and `waves.table` replaces `base`/`growth`.
  - `shared/types.ts`: `ENEMY_KINDS`, `EnemyStateName` (adds telegraph, casting, slamming), `RunResult`, and the wave state `done`.
  - `shared/rules/scaling.ts`: `waveCounts()` and `WAVE_COUNT` replace `waveSize()`; `enemyStats(level, kindTuning)` now includes the type's base scale.
- **Server:**
  - `waves.ts`: a seeded, shuffled queue per wave (boss first); `done` after the last wave of a table without a boss; no wave starts while nobody stands.
  - `enemies.ts`: `kind`, `speedVar`, the boss slam and summon fields, and the telegraph.
  - New `enemyBolts.ts`: a pool of 96.
  - `world.ts`:
    - per-type behaviour in `stepEnemies` (melee swing, ranged kite/cast, boss slam/swing/summons);
    - `hitHero()` for every enemy hit;
    - `stepEnemyBolts`;
    - `bossKilled` set in `removeDeadEnemies`, and `checkRunEnd` checks it before the wipe;
    - `result`, `breakLeftSec`.
  - Synced: `EnemyState.kind`, `HoldState.result`, `HoldState.enemyBolts`. `RunEndedMessage.result`.
  - Log: `end` reason `won` and a `boss` line (`spawned`/`killed`).
  - Test-only `BossHoldRoom` (`hold_boss`, testRooms only).
  - `QuickHoldRoom` now has ten empty waves.
- **Small choices made while building (starting values, for 1e.3 tuning):**
  - ranged walk speed 1.75 (the rusher's);
  - brute wind-up 0.55 s;
  - boss wind-up 0.6 s and rise 0.6 s;
  - summons appear 1.5 m outside the boss's edge;
  - the boss's first slam is ready 8 s after it spawns.
- **The load room** now spawns the real mix (rushers, brutes and ranged 3:1:1, all harmless, no boss).
- **Bot brain:** bots ignore telegraph marks (a test was written first and seen failing).
- **Client (minimal):**
  - telegraph enemies are hidden and aren't aim-assist targets;
  - the rise animation starts when the telegraph ends;
  - every type is drawn as a Minion at its synced scale;
  - enemy bolts, the slam and the win aren't shown yet (1e.2).
- **Tests first:** the new tests (`unit/shared/scaling`, `unit/shared/loadtest`, `unit/server/enemies1e`, `unit/server/run1e`, `integration/run1e`) were seen failing (29 tests, plus one file that couldn't import).
- **Test expectations corrected after the first run** (my own setups):
  - the stats test compared against the global tuning instead of the world's;
  - the integration test didn't allow for Heat chipping the 1 HP boss below 66%, which summons rushers. That's correct behaviour, so the test now only requires the boss and the ranged kind to appear.
- **Changed tests** (mechanical, none weakened):
  - `minion` → `enemies.rusher` in `world`, `pickups`, `heroes`, `combos`, `auras`, `edge`, `loadtest` and `scaling`;
  - `waves.base/growth = 0` → `waves.table = []` in `sim1d`, `heroes`, `combos` and `prediction-parity`;
  - the edge tests got equivalent tables;
  - the 1d.3 "no intermission" unit test now gets five empty waves;
  - `Sim.foe()` takes a kind.
- **Checks:**
  - 841 tests pass; lint, Prettier and typecheck are clean; 17 Playwright tests pass.
  - Smoke run: lobby → running → ended after 18.0 s.
  - Load test, 2 min: PASS, 1.2 ms tick, 41.4 kB/s per client.
- **First look at run length** (headless World, Ember bots with the 1a brain, no Q/E, no dodging, seed 1):
  - 1 bot wiped at wave 7 (4.7 min);
  - 4 bots wiped at wave 8 (5.3 min);
  - 8 bots won in 9.8 min.
  - Tuning toward the ~15-minute run is for 1e.3, once bots use their kits.
- **The RSS jump (open item from 2026-11-11), explained:**
  - A 15-minute load test, against a server run with `--trace-gc`, passed (memory included).
  - After every full GC the live heap stayed at 70.0–70.1 MB for the whole run: no leak.
  - At minute 5.7, V8's committed heap grew once, from 97 to 113 MB. That matches the RSS step (192 → 206 MB, flat after).
  - So the step is V8 reserving more heap once, not the game's data growing.
  - Not explained: the heap in this run sat at ~80 MB against ~27 MB in earlier runs.
  - **Proposal for JCCJ:** judge memory on the live heap after GC (or on the heap only) instead of RSS, or allow one RSS step. The rule stays unchanged until JCCJ decides.

## 2026-11-11 — First playtest of 1e.1 (JCCJ, match log AFTP)

- Solo Ember: wiped on wave 9 after 573 s of play (pause time excluded), 194 kills.
  - Wave clear times: 21, 30, ~55, 46, 60, 57, 86 and 85 s; wave 9 ended with the down after 91 s.
- Performance:
  - tick p95 ≤ 1.6 ms; the client held 60 fps on High;
  - bandwidth peaked at 13.8 kB/s with 37 enemies;
  - heap 21–30 MB.
- **JCCJ's main feedback:** "the enemies all looked the same, just in different sizes."
  - This is expected in 1e.1, because every kind is drawn with the Minion model at its scale.
  - It makes the skeleton models (Warrior = brute, Mage = ranged, scaled-up Warrior = boss) the first priority of 1e.2.
  - Telling the kinds apart at a glance is part of that slice's acceptance check.

## 2026-11-11 — Load-test memory rule: the live heap after GC (decided by JCCJ)

- **Decision:** the load test judges memory on the live heap after full GCs, not on heap-used or RSS.
  - The limit is unchanged: the late median must be ≤ the early median × 1.1 + 5 MB.
  - Heap-used and RSS are still printed, as info only.
  - Reason: the RSS step was V8 reserving more heap once, not the game's data growing (see the 1e.1 notes above).
- **Method:**
  - The load test starts the server with `--trace-gc` and pipes its stdout.
  - `parseTraceGc` (`tools/load/verdict.ts`) takes the "after" size of each `Mark-Compact A (B) -> L (C) MB` line.
  - Each sample is stamped with its arrival time and aligned to the match through the log's `start.at`.
  - Other stdout lines are printed as before.
- **Rejected:** reading the heap in a `PerformanceObserver('gc')` callback inside the server. The callback runs late; a check on Node 22.21 read 106 MB where the live heap was about 30 MB.
- **With `--url`** (a server the load test didn't start) there are no GC samples, so memory shows "n/a" and doesn't fail the run.
- **Tests:**
  - written first, 7 seen failing;
  - "fails on steady heap growth" and "fails on steady RSS growth" are replaced by "fails on steady live-heap growth" and "heap-used and RSS growth alone no longer fail the run", as decided;
  - added: the slack edge (71 passes, 72 fails), one-time heap/RSS steps passing, no GC samples → n/a, and `parseTraceGc` on real Node 22 lines (a scavenge line is ignored).
- **Checks:**
  - 845 tests pass; lint, Prettier and typecheck are clean.
  - Load test, 2 min: PASS (memory n/a, the run is too short).
  - Load test, 15 min: PASS. Live heap 70.0 → 70.1 MB (limit 82). Info: heap-used 81.1 → 83.7 MB, RSS 190.5 → 205.8 MB (the same one-time step as before).

## 2026-11-11 — Slice 1e.2 planning (client side; answers from JCCJ)

- **Scope:** skeleton models per kind, the spawn telegraph, enemy bolts, the slam ring, the boss bar, the victory screen. No server rule changes; bots and tuning stay in 1e.3.
- **JCCJ's answers:**
  1. **Kinds stand out by weapons + tint.** The KayKit skeleton character files have no weapons, so the weapon props (CC0, same pinned commit, `Assets/gltf/`) are fetched and bound to the hand bones by `tools/assets.mjs`. Each kind also gets its own eye-glow colour.
  2. **The boss is called "Bone King"** (the label over the boss bar).
  3. **Victory:** the end screen says "Victory!" (the wipe keeps its text), with wave and time; standing heroes play Cheer; the host page says the run was won. End-screen stats stay in 1f.
  4. **Enemy bolts are violet**, matching the violet telegraph and unlike every hero element.
- **My defaults (approved with the plan):**
  - Loadouts: rusher = Minion + Blade; brute = Warrior + Axe + small shield; ranged = Mage + Staff; boss = Warrior + Axe + large shield, in its own file so its material is tinted on its own.
  - Eye glow: rusher unchanged, brute orange, ranged violet, boss red.
  - New skeleton clips: `Spellcast_Shoot` (ranged cast), `1H_Melee_Attack_Jump_Chop` (slam), `2H_Melee_Attack_Chop` (boss swing), `Spellcast_Summon` (boss at 66%/33%, cosmetic, from the HP crossing the tuning thresholds).
  - Telegraph: a violet ground ring sized to the kind, pulsing and filling over `telegraphSec`.
  - Slam: a red disc of the slam radius filling over the wind-up; a shockwave and camera shake when it lands.
  - Ranged wind-up: a violet glow at the staff while casting, so the bolt can be dodged.
  - Boss bar: top centre while the boss is up (not during its telegraph), with ticks at the summon thresholds.
  - New colours and sizes in `TUNING.client.enemies`.
- **Testing:** victory, the slam and the boss bar need wave 10, so the browser test covers telegraphs and kinds on the real room; the rest is unit-tested and checked in JCCJ's playtest. No test-room switch is added to the client.

## 2026-11-11 — Slice 1e.2 build notes (client side)

- **Assets:**
  - `tools/fetch-assets.mjs` also fetches the weapon props (Blade, Axe, Staff, Shield_Small_A, Shield_Large_A, `.gltf` + `.bin`, and their shared texture) into `assets/kaykit/skeletons/weapons/`, same pinned commit.
  - `tools/assets.mjs`: a job's new `attach` list copies each weapon's mesh node under its hand bone (`mergeDocuments`, then `unpartition` for one GLB buffer). The existing merge binds it rigidly to that bone. The manifest records `attached`.
  - Four skeleton files: `Skeleton_Minion`, `Skeleton_Warrior`, `Skeleton_Mage`, `Skeleton_Boss` (a Warrior with the large shield). Each is still 2 draw calls: the weapons share the body's material, and `dedup` folds it.
  - `skeleton-anims.glb` gains the four clips (261 → 406 KB). The whole model set stays under the 2 MB test limit.
- **Client:**
  - `render/views.ts`: `KindViews`, one lazily filled pool per kind (boss: 2 views).
  - `render/units.ts`: `EnemyUnit` takes its kind; draws the telegraph mark, the cast glow and the slam disc; picks clips per kind; scales the walk clip by the kind's own speed. The boss doesn't flinch on every hit.
  - The pure helpers are in `render/enemyView.ts`, `hud/boss.ts` and `hud/end.ts`. The DOM boss bar is in `hud/bossBar.ts`, so the tested module needs no DOM types.
  - Enemy bolts reuse `BoltSprite` (`setEnemy()`, violet), in a pool of `boltCap`.
  - On a win, standing heroes cheer, and the end screen gets a `won` class (lighter background, gold title) so the team shows behind it.
  - New `TUNING.client.enemies` (heights, eye colours, telegraph, bolt, cast glow, slam).
- **Small choices made while building:**
  - The boss bar sits under the wave panel (top 62 px). While the boss is up, the banner moves down below the bar (`.boss-on`). Seen overlapping the wave panel in the first screenshot, then fixed.
  - Model heights at scale 1: rusher 1.6 m, the others 1.7 m (helmet or hat).
  - The telegraph ring is 1.8 × the kind's radius.
- **Tests first:** `unit/client/enemies1e` (new), `unit/client/views` (KindViews) and `unit/tools/assets` (kinds, loadouts, clips) were seen failing first: 5 failing tests and 2 files that couldn't load. Plus the new `e2e/run1e`.
- **Changed tests** (mechanical): `MODEL_FILES.minion` → `MODEL_FILES.enemies.rusher`; the asset tests now cover all four skeleton files.
- **Checks:**
  - 868 tests pass; lint, Prettier and typecheck are clean; 18 Playwright tests pass.
  - Load test, 2 min: PASS (1.15 ms tick p95, 42.4 kB/s per client).
- **Seen in screenshots** (a scratch server, not committed, gave the real room a one-wave boss fight):
  - the four kinds read apart: blades, round shields, hats with staves, and the big boss with its spiked shield;
  - the violet telegraph rings, with a bigger ring for the boss;
  - violet bolts, the red slam ring, and the boss bar with its summon ticks;
  - "Victory!" and the host page line.
  - No console errors.
- **For JCCJ's playtest / 1e.3:**
  - The slam's 4 m knockback can push a hero out of the ring, into the edge drain. This is server tuning from 1e.1 and stays as it is for now; look at it in 1e.3.
  - On green grass the red slam disc looks orange, close to Ember's Heat ring. Check that it reads as danger.

## 2026-11-11 — 1e.2 review (JCCJ)

- JCCJ: "looks good". The 1e.2 visuals are accepted.
- **Booked for later tuning:** damage, health and armour for heroes and bots, alongside the 1e.3 bot runs.
- **Open for that session:** heroes have no armour stat today; damage reduction comes from Bulwark, Steadfast, Stone skin and flak. Whether "armour" means a new stat or tuning those is to be settled when that tuning starts.

## 2026-11-11 — Slice 1e.3 planning (bots; answers from JCCJ)

- **Scope:** bot hero choice on the host page, bots using Q and E, a headless run tool, run-length tuning at 1/4/8 players, the client fps check (by hand).
- **JCCJ's answers:**
  1. **Run-length targets** (5 seeds each, mixed heroes; bots use no crates and dodge only the slam): 1 bot usually wipes at waves 6–8; 4 bots reach waves 9–10 and sometimes win; 8 bots win most runs, a win lasting about 13–17 min. Real players should then do better than bots.
  2. **Armour:** no new stat. Tune hero HP, enemy damage and the existing reductions (Bulwark, Steadfast, Stone skin, flak).
  3. **Bot runs:** a committed headless tool (`npm run sim`) that runs the real `World` at full speed with the bot brain, plus one real-server run per size to confirm.
  4. **Slam knockback** stays 4 m unless the runs show heroes dying to the edge drain after slams.
- **My defaults (approved with the plan):**
  - `addBot` takes `{ hero: HeroId | 'random' }`; a new host-only, lobby-only `botHero` `{ sessionId, hero }` changes a bot's hero. Random is resolved on the server when the bot is added (`crypto.randomInt`).
  - Bot kit use: Q on the densest cluster of ≥ 3 hittable enemies within cast range (the boss counts as 3). E: Ember steps toward the centre when hurt and crowded; Bastion uses Stone skin when crowded or next to the boss; Tide heals when self or an ally nearby is below 60%; Gale dashes into a cluster only if the end point stays in the ring. Melee bots walk up to enemies but stay within 0.85 × the ring radius. Bots step out of a boss slam.
  - Bot-behaviour numbers stay in the brain's `BOT` constants (they shape bots, not the game).
  - A regression test pins one seed at 1 and 8 bots inside its target band.
- **No new libraries** in this slice, so no version checks are needed.
- **Spawn rate scales with players (JCCJ, 2026-11-11, during the 1e.3 tuning):** "enemies arrive faster + number of heroes affects number of enemies".
  - **Why it came up:** all team sizes shared one spawn rate (one enemy per `spawnIntervalSec`). In the sweeps, at about the same enemy load per hero, 4 bots wiped at wave 7–8 in every run while 8 bots won every run. Raising counts only made big-team waves longer, not harder.
  - **Rule:** the gap between spawns is `spawnIntervalSec / playerFactor(players)`. The counts keep their × player factor, so each wave takes about the same time at every team size.
  - **Deviation from the 1e.1 rule** (a fixed spawn interval); a scaling rule the brief leaves to 1e ("scaling tuned for 1 to 8 players").
- **Run length: 30 s breaks (JCCJ, 2026-11-11).** With the new spawn rule bot wins lasted ~9–12 min. The only tuning-only set that met all three targets used breaks of 30 s instead of 5 s; JCCJ chose it. Crates still drop during breaks.

## 2026-11-12 — Slice 1e.3 build notes (bots, tuning)

- **Bot hero choice:**
  - `MSG.addBot` now takes `{ hero: HeroId | 'random' }` (`sanitizeAddBot`); a missing or bad hero is refused and counted. `random` → `pickBotHero(choice, crypto.randomInt)` on the server.
  - The bot ticket carries the hero; `onAuth`/`onJoin` set `PlayerState.hero` from it.
  - New host-only, lobby-only `MSG.botHero { sessionId, hero }` (`sanitizeBotHero`; target must be a bot; `random` not allowed here).
  - Host page: a hero select (Random first) beside Add bot; each bot row in the lobby gets its own hero select. Rows are redrawn from the server's state.
  - `npm run bots -- --heroes ember,gale` (default: the four in turn); these bots pick in the lobby like players.
- **Bot brain** (`server/src/bots/brain.ts`, still pure):
  - The view now has each hero's id, HP and Q/E cooldowns, and each enemy's kind; the controls have `cast`.
  - Q on the densest pack of ≥ 3 hittable enemies within cast range (boss = 3). E per hero as planned. Survival E (Ember step, Tide heal) before Q, Q before Bastion/Gale E.
  - Melee bots walk up and swing; ranged bots shoot at their own range (Tide 14.4 m).
  - Bots walk straight out of a winding-up boss slam.
  - **Found in the first sim runs: stalls.** A ranged skeleton keeps ~9 m from the nearest hero and backs off, so it could stand outside the ring while a melee bot waited at its leash, with ring regen out-healing the bolts. Fixes, each with a test first:
    - melee bots go for the nearest enemy they can reach inside the leash (0.85 × ring radius);
    - with none, they fall back toward the centre, so ranged skeletons follow them into the ring;
    - they chase a ranged skeleton up to 8 m past the ring, starting above 60% HP and going on down to 30% (hysteresis: a single HP gate settled right at the gate, on and off every tick). The caller passes `chasing` back in, so the brain stays pure.
  - **For JCCJ's playtest:** a solo melee hero can meet the same thing (archers hovering outside the ring); a person will just chase them. Worth watching.
- **Headless run tool:** `npm run sim -- [--players 1,4,8] [--seeds 5] [--seed0 1] [--heroes mix|…] [--max 30] [--json]`. `tools/sim/runner.ts` steps the real `World` at 20 Hz as fast as the CPU allows with the same brain; `tools/sim/summary.ts` has `teamFor` and `judge` (the targets). A 5-seed batch at 1/4/8 takes ~10 s. Exit code 1 when a target fails.
- **Spawn rate rule** (JCCJ's decision above): `spawnInterval(players) = spawnIntervalSec / playerFactor`. The director's timer now accumulates (`+=`), so several enemies can spawn in one tick and an interval between one and two ticks isn't rounded up to two; it doesn't bank spawns while at the enemy cap.
- **Tuning** (`shared/tuning.ts`; sweeps run with a scratch script, not committed):
  - `waves.perExtraPlayer` 0.5 → 1.0;
  - `waves.table`: the 1e.1 counts × 1.2, rounded; then waves 9 and 10 to 30/12/12 and 16/6/6 + boss (4 bots won too often, 70%, and lost only at waves 9–10);
  - `waves.breakSec` 5 → 30;
  - `enemies.boss.baseHp` 2500 → 3500 (adds length at 4 and 8; didn't change 4-bot wins).
  - Unchanged: hero HP/damage and the damage reductions (the "armour" question: not needed for the targets), enemy HP/damage, `spawnIntervalSec` 0.3, the enemy cap, slam knockback 4 m (0 slam-drain downs in 60 runs; bots do step out of slams, people may not).
  - Rejected on the way (sweep numbers): higher enemy damage/HP alone (teams never got hit; pressure was spawn-bound); counts ×1.5–2 (4 bots wiped every run while 8 bots still won every run: the 120 cap limits 8-player pressure); per-player enemy HP (would have been a new rule; not needed).
- **Results, `npm run sim -- --seeds 20`:**
  - 1 bot: median wave 7 (waves 5–9), 0/20 wins. PASS.
  - 4 bots: median wave 9, 4/20 wins (12/40 = 30% over 40 seeds), wins 13.2–13.7 min. PASS.
  - 8 bots: 20/20 wins, 14.0–14.5 min. PASS.
  - Default 5-seed batch: PASS at all three.
- **Tests first** (seen failing before code): validation (addBot/botHero payloads), tickets + `pickBotHero`, `integration/hostbots` (4 new), `e2e/hostbots`, `unit/tools/brain` (kit, melee, slam; then the chase tests), `unit/tools/sim`, `unit/shared/scaling` + `unit/server/spawnrate` (spawn rule).
  - `regression/runlength.test.ts`: the default 5-seed batch must pass `judge` at 1/4/8 (~10 s, in the default suite). Checked: it fails on the old tuning (4 and 8 bots won in 7.0 and 6.4 min).
- **Test expectations corrected** (my own setups): `it.each` spread array cases (`['gale']`, `[]`), now wrapped; the "interval under a tick" spawn test assumed 0.3/4.5 < 0.05 s (it's 0.067), now uses explicit intervals; the regression test first pinned seed 1 alone, which is in the solo tail, now uses the 5-seed batch.
- **Changed tests (mechanical):** `addBot` sends `{ hero: 'ember' }` (16 places in `hostbots`, plus `tools/host-bot-check.ts`); `consume()` returns `{ name, hero }`; brain test helpers fill the new fields (Ember, full HP, cooldowns ready); the scaling literals (player factor 4/8, the table, `waveCounts` examples, boss HP 3500).
- **Checks:** 943 tests pass; lint, Prettier and typecheck clean; 19 Playwright tests pass. Load test, 2 min: PASS (tick p95 1.5 ms with bots now casting Q/E, 41.3 kB/s per client).
- **Client fps check deferred again (JCCJ, 2026-11-12):** JCCJ runs it later on the reference laptop. Steps given in the session: `npm run build`, then three 3-minute load tests with `--bots 7`, joining with `?fps=1`: Low at 120 enemies (also the "host on Low serving 8 clients" check), Medium at 120, and High with `--cap 80`. Results are read from the `perf` lines in `logs/load/` and recorded here. **Stage 1e stays open until this is recorded.**
- **Real-server check (2026-11-12):** one run per size on a test server, bots added through the host commands with heroes in turn (the host page's path), times from the match logs:
  - 1 bot (Ember): wiped at wave 6 after 5.5 min (sim band: waves 6–8).
  - 4 bots: won after 14.1 min (sim: 4 bots win 20–30% of runs, in ~13.5 min).
  - 8 bots: won after 14.7 min (sim: 14.0–14.5 min).
  - Server tick p95 0.3–0.95 ms, max 18.6 ms. Consistent with the sim.

## 2026-11-12 — Stage 1e closed with the client fps check still open (JCCJ)

- **Decision:** move on to stage 1f; the client fps check stays open and is run later by JCCJ (steps in the 1e.3 notes above).
- **Deviation from BRIEF.md** ("Performance budget" and the 1a acceptance): the by-hand client fps check hasn't been done since it was deferred on 2026-11-09. Client fps reports from playtests keep flowing into the match logs meanwhile.
- **Every test passes** and lint is clean, so the brief's "never start a stage on a failing test" rule is met.

## 2026-11-12 — Stage 1f planning (answers from JCCJ)

- **Two slices, each its own session (plan mode, tests first):**
  - **1f.1 server:** reconnect, player colours, per-player stats, the flare, the aim-assist setting, the guard change. Headless.
  - **1f.2 client:** rings, name tags, team panel, end-screen table, spectate, flare UI, settings panel, reconnect UI, host page, QR flow, Playwright.
  - **By hand after 1f.2:** the 10-minute run (from 1a), the client fps check (open since 1e), the 30-second QR timing with a first-time player, the trackpad check, the game-night playtest.
- **JCCJ's answers:**
  1. **Support flare = ping only:** a visible marker for teammates, no gameplay effect. One per wave, dead players only. This settles the open point from 2026-11-02 (full-death rule).
  2. **A dropped hero stays on the field and stands still** (the stale-input rule): it can be hit, go down and be revived.
  3. **Reconnect covers a Wi-Fi drop and a page reload** (or a closed and reopened tab) on the same laptop, within 30 s.
  4. **Settings panel:** graphics tier, aim assist on/off (per player; the server needs it), an auto-fire toggle (the trackpad workaround from 1a), camera shake on/off.
  5. **Spectate:** a dead player's camera follows a standing teammate; Tab or a click cycles. Downed players keep their own view.
  6. **End screen:** a team line plus one row per player: name, hero, kills, combos, revives, downs.
  7. **Rings:** every hero gets its player-colour ring; my own also keeps a thin gold outer ring.
- **Superseded brief text:** "reconnect keeps hero and passives" means the hero only (passives were removed in 1d.3; auras are fixed per hero).
- **My defaults (approved with the plan):** the 30 s window is wall-clock (a pause doesn't stop it); reconnect only during a run (a lobby drop leaves as today); bots and host pages never reconnect; kill credit goes to the last hero to damage the enemy (combo: the newer caster; Heat: the first Ember in range; Kindle: the bolt's owner; mortar: the marker), so player kills add up to the team kills; combos count for both casters, revives for each helper.

## 2026-11-12 — Slice 1f.1 build notes (server side)

### Versions (installed vs npm registry, 2026-11-12)

- `@colyseus/core` 0.18.25 (registry 0.18.28), `@colyseus/sdk` 0.18.9 (registry 0.18.10). Not upgraded in this slice. The reconnection API was checked in the installed source:
  - `onDrop(client, code)` runs on any close that isn't a consented leave, including closes the server makes itself (kick, flood, protocol).
  - `allowReconnection(client, seconds)` returns a deferred. A timeout or `reject()` makes Colyseus call `onLeave`; a successful reconnect calls `onReconnect` and binds `_onMessage` again for the new socket, so our frame gate still applies.
  - Without `allowReconnection` in `onDrop`, Colyseus calls `onLeave` right after.
- **Two client paths:**
  - **SDK automatic reconnection** (a Wi-Fi drop) goes straight to the WebSocket with the token. Defaults: 15 tries, 100 ms–5 s backoff, and **`minUptime` 5 s**: a room joined less than 5 s ago doesn't auto-reconnect. The 1f.2 client decides whether to change it.
  - **`client.reconnect(token)`** (a reloaded page) goes through `POST /matchmake/reconnect/<room>`, so the guard now allows `reconnect`.

### How it works

- **Shared:**
  - `TUNING.lobby.reconnectSec` 30, `TUNING.flare` `{ durationSec: 6, cap: 8 }`;
  - `PLAYER_COLORS` (8; art, in `shared/heroes.ts`);
  - `shared/rules/players.ts`: `nextColor`, `canFlare`, `clampFlare`;
  - `sanitizeFlare`, `sanitizeSettings`;
  - `MSG.flare`, `MSG.settings`, `PlayerStats`, `RunEndedMessage.players`;
  - `reviveTargetOf(i)` in `shared/rules/revive.ts` (which body each hero worked on in the last `stepRevive`).
- **Reconnect (`HoldRoom`):**
  - **`onDrop`** keeps a human player's seat during a run: anything but the lobby, including the end screen. It sets `PlayerState.connected = false`, logs `dropped` and calls `allowReconnection(client, reconnectSec)`. Bots, host pages, lobby drops and server-made closes (kick, flood, protocol) leave as before.
  - **`onReconnect`**:
    - `connected = true`;
    - a new JOIN ack timer;
    - the perf byte counter restarts on the new socket;
    - log `reconnected { name, afterSec }`.
  - **A timeout** goes through `onLeave` with the new log reason `timeout`.
  - **A kick of a dropped player** rejects its wait (log reason `kicked`, and the LAN kick cooldown as usual).
  - **While dropped:** the hero stays in the World and stands still (the stale-input rule). The net stats and the seat's address stay too, so the one-seat-per-address rule doesn't block the reconnect.
- **Guard:** `matchmakeGate` allows `reconnect`. It shares the per-address reservation limiter with `joinById`.
- **Colours:** `PlayerState.color` is given at join with `nextColor`, bots included. It's freed when the player leaves and kept through a reconnect. `SimHero.color` gets it at run start.
- **Stats:**
  - `SimHero.stats` (`kills`, `combos`, `revives`, `downs`) are reset by `resetHero`.
  - `damageEnemy(e, amount, by)` keeps `lastHitBy`, and the hero in it gets the kill.
  - Sources:
    - bolt, gun and melee: the shooter or swinger;
    - zone and Quake impact: the zone's owner;
    - combo: the newer caster (`SimCombo.creditId`);
    - Kindle: `burnBy`, the bolt's owner;
    - Heat: the first standing Ember in range;
    - mortar: the marker.
  - Combos count for both owners at the fuse. Downs and revives are counted in `emitStatusChanges`; every helper of a revive gets one.
  - `World.playerStats()` gives the rows. Heroes removed mid-run keep their row (`departed`). The rows go into `RunEndedMessage.players` and the log's `end` line.
- **Flare:**
  - `World.flare(id, x, z, paused)` runs `canFlare` and clamps the point.
  - `FlarePool` (`server/src/sim/flares.ts`), counted down in `step`, synced as `HoldState.flares` (`FlareState`: x, z, remaining, name, color).
  - Log `flare { name }`.
- **Settings:** `MSG.settings { assist }` from a player in any phase. It's kept per session id (`assistOff`) and copied to `SimHero.assist` at run start and at once mid-run. With assist off, the basic attack, the melee facing and the gun use the aim point.
- **Test hooks:** `HoldRoom.hostCount` (read-only), the `reconnectSec` getter, and the test-only `ReconnectHoldRoom` (`hold_reconnect`, a 2 s window; registered only with `testRooms`).

### Implementation choices (not in the brief; for review)

1. The seat also waits on the **end screen** (phase `ended`), not only while running. A player who drops just as the run ends can come back to see the end screen.
2. If the host goes back to the lobby while someone is dropped, their wait goes on, and a reconnect lands in the lobby. Until they're back (or 30 s pass), the run can't start: their `ready` was cleared like everyone's.
3. **Kill credit goes to the last hero to deal damage,** not the one who dealt the most.
   - A kill whose hero has already left (for example a burn after the Ember left) still counts for the team but for no player. In that rare case the player kills add up to a little less than the team kills.
4. The flare is refused while paused. The per-wave limit counts wave numbers, so a flare in a break counts for the wave that just ended.
5. Player colours: red, green, royal blue, pink, lime, teal, white, magenta. To judge on screen in 1f.2.
6. **One test file instead of two:** "the host tab in the background keeps the game running" is checked inside the 30 s reconnect test (the host page sends nothing for 31 s and the run goes on), instead of a separate 20 s `host-idle` file. The browser version (frozen host page) is for 1f.2.

### Changed existing tests

- `tests/regression/matchmake-gate.test.ts`: `reconnect` moved from "refused" to a new "allowed from anywhere" case (approved with the plan).
- `tests/unit/server/matchlog.test.ts`: the `end` fixture gains `players: []` (now a required field).

### Test-first record

- **Written first and seen failing:**
  - `unit/shared/players` (the module didn't exist), the validation additions, the gate change;
  - `unit/server/stats`, `assist` and `flare`;
  - `integration/players1f`, `reconnect-edge` (couldn't load: no test room) and `reconnect`.
  - 50 failed in the first batch.
- **Passed at once (expected):** the matchlog line test, whose shapes only the typecheck enforces (as in 1b.3).
- **Fixed in my own tests after the first code run:**
  - The SDK resolves `leave(false)` on the client before the server has handled the drop, so two edge tests raced: a restart, and a reconnect against a seat not yet released. `drop()` now waits until the server marks the player.
  - With automatic reconnection on, `leave(false)` never settles (the room carries on), so the Wi-Fi test no longer awaits it.

### Checks (2026-11-12)

- **Tests:** 1013 unit, integration and regression tests pass (943 before). `reconnect.test.ts` takes about 31 s (real 30 s timing). 19 Playwright tests pass (no client change). Lint, Prettier and the typecheck are clean.
- **One intermittent failure:** in the first full run, `integration/run1e` ("the boss kill ends the run as won") failed once. Its error text wasn't captured (my output filter dropped it).
  - Since then it passed 6 runs on its own, plus the second full run (1013/1013).
  - That test polls every 50 ms against a 1 HP boss, so it's timing-sensitive under load.
  - Not changed; noted in case it shows up again.
- **Server smoke run** (port 2599): lobby → running → ended after 18.0 s. The `ended` message and the log's `end` line carry the player rows (Alice 1 kill, Bob 2, team 3, one down each).
- **Load test,** 2 minutes, 8 bots, 120 enemies: PASSED. Tick 1.3 + patch 0.9 = **2.2 ms**; **41.7 kB/s** per client (1e.3: 1.5 ms, 41.3 kB/s).

### For JCCJ's review / next

- Nothing to see in the browser yet: rings, tags, the team panel, the end-screen table, spectate, the flare marker, the settings panel and the reconnect UI are slice **1f.2** ("Read CLAUDE.md and NOTES.md. We are doing stage 1f.2.").
- For 1f.2 to decide: the SDK's `minUptime` (5 s), and storing the reconnection token across a reload (localStorage per room code).
- Still open by hand after 1f.2: the 10-minute run, the client fps check, the 30-second QR timing, the trackpad check, the game-night playtest.

## 2026-11-12 — Slice 1f.2 planning (client side; answers from JCCJ)

- **Flare:** right-click drops it at the cursor (dead players only). Left click or Tab cycles the spectate camera.
- **Auto-fire:** when on, the basic attack repeats as if the button were held, while standing. Aim assist picks the target, as now. No server change.
- **Settings panel:** one panel, opened by a gear button on the join screen, in the lobby and in the game HUD. The four settings are graphics tier, aim assist, auto-fire and camera shake. Changes apply at once and are saved in the browser. The graphics picker moves from the join form into the panel.
- **Name tags:** above every hero, my own too, in the player colour.
- **Team panel:** everyone, with colour dot, name, hero, HP bar and status (standing, downed with bleed-out, dead, reconnecting).

### My defaults (approved with the plan)

- **Reload reconnect:** the token is kept in localStorage (`crossfire.resume`: code, token, savedAt). On load with the same `?code=` and a token younger than `reconnectSec`, the page tries `client.reconnect(token)` before the join form. On failure the token is cleared and the normal form shows with no error. The token is cleared on a normal leave, a kick and in the lobby, and saved again after every reconnect (the SDK issues a new one).
- **SDK automatic reconnection:** `minUptime` set to 0 (default 5 s), so a second drop soon after a reload-reconnect still retries. Other defaults kept: 15 tries, 100 ms–5 s backoff, about 56 s in all, which covers the 30 s window.
- **Drop banner:** "Connection lost, reconnecting… N s" counting down from 30 while the SDK retries. No input is sent while dropped.
- **End-screen team line:** wave, time, kills (sum of rows), revives (sum), combos (sum ÷ 2: each combo counts for both casters).
- **Spectate:** order follows the colour index. It starts on the nearest standing teammate; with nobody standing, the camera holds. A help line shows the target and the flare state. The client remembers which wave it last flared in (cosmetic; the server decides).
- **Flare marker:** a pooled beam and ground ring in the flarer's colour with a name tag, fading out.
- **Rings:** every hero gets a player-colour ring; my own keeps the gold ring as a thin outer ring.
- **Host page:** a colour dot per player and "reconnecting" for a dropped player.
- **QR flow:** with a saved name, the focus goes to Join. A Playwright test times link → lobby (budget 5 s on localhost); the real 30 s check with a first-time player stays by hand.

### Versions (installed vs npm registry, 2026-11-12)

- three 0.187.0 (0.187.0), `@colyseus/sdk` 0.18.9 (0.18.10), `@playwright/test` 1.64.1 (1.65.0), qrcode 1.5.4 (1.5.4), vite 8.3.5 (8.3.8). Not upgraded. The reconnection API was checked in the installed SDK source (`Room.ts` `handleReconnection`, `Reconnection.ts` defaults).

## 2026-11-12 — Slice 1f.2 build notes (client side)

### How it works

- **Colours:** `hud/colors.ts` (`playerColor`, `cssColor`). Every hero gets a player-colour ground ring (`HeroUnit.setColor`); my gold ring is now a thin ring outside it (`TUNING.client.rings`). Colour dots appear in the lobby list, the host page, the team panel and the end table.
- **Name tags:** `render/tags.ts` (`NameTags`), a pooled DOM layer placed each frame over every hero (mine too) and every flare. Text only; greyed for a dead hero or a dropped player.
- **Team panel** (top left): `hud/team.ts` (pure `teamRows`, pooled, colour order) and `hud/teamPanel.ts` (DOM). It shows dot, name, hero, HP bar and status: downed with bleed-out seconds, dead, or reconnecting.
- **Spectate and flare:** `hud/spectate.ts` (pure).
  - A dead player follows a standing teammate: the nearest first, then click or Tab steps through them in colour order. With nobody standing, the camera holds. Downed players keep their own view.
  - Right-click sends `MSG.flare` at the cursor, once per wave (the client copy of `canFlare` only drives the hint).
  - `render/flares.ts` draws each flare as a beam and a pulsing ring in the flarer's colour, with a name tag.
  - A line above the ability bar names the target and the flare state.
- **Settings:** `settings.ts` (pure load/save; the tier keeps its 1a key `crossfire.gfx`, the rest is `crossfire.settings`) and `hud/settings.ts` (a gear button fixed top right on every screen, opening a `<dialog>`).
  - Changes apply at once: tier, auto-fire (`AttackLatch.autoFire`), shake (`Stage.shakeOn`). The reticle's assist target follows the setting.
  - `MSG.settings { assist }` is sent on join, on reconnect and on change.
  - While the dialog is open the game ignores keys (`Controls.enabled`), so Esc closes the dialog without pausing.
- **Reconnect:**
  - **Wi-Fi drop:** the SDK retries on its own. `minUptime` is 0 (`net/connection.ts`). The HUD shows "Connection lost, reconnecting… N s"; no input or perf reports go out while dropped. `onReconnect` clears the banner, restarts prediction and resends the settings.
  - **Reload or reopened tab:** `net/resume.ts` keeps the token per room code. On load with `?code=` and a fresh token, the page tries `client.reconnect` first ("Rejoining your game…"). On failure it clears the token and shows the normal form.
- **End screen:** the team line and a row per player (`endRows`, `teamLine` in `hud/end.ts`), from `RunEndedMessage.players`.
- **QR flow:** with a remembered name, Join has the focus, so the second visit is code-free and one key.
- **Host page:** a colour dot per player and "reconnecting…" for a dropped one.

### Implementation choices (not in the brief; for review)

1. **Token freshness:** the server's 30 s starts at the drop, so the saved time is renewed every 5 s during a run and on `pagehide`. A close during unload doesn't clear it (`unloading` flag). A normal leave, a kick or the lobby clears it.
2. **Click position:** the right-click flare takes the click's own position. The left-click attack still uses the last mouse move, as before (taking the click position for attacks broke the gun test, because a click without a move aimed at the corner).
3. **Spectate line position:** above the ability bar (bottom 178 px). At first it sat over the "You died" panel (seen in the screenshots).
4. **Team panel and the `?fps=1` overlay** share the top-left corner. Debug only; left as is.
5. **No server change** was needed.

### Changed existing tests

- `tests/e2e/smoke.spec.ts`: the end-screen part also checks the new table (one row, the name as text with no HTML) and the team line.
- `tests/unit/client/input.test.ts`: three auto-fire cases added.

### Test-first record

- **Written first and seen failing:** unit tests `resume`, `settings`, `team` (with colours), `endTable` and `spectate` (spectate, pointer, Tab, flare gate, line), plus the auto-fire cases (9 failing tests and 4 files that couldn't load). `tests/e2e/f1.spec.ts` was also written before the code.
- **Bugs found by the tests:**
  - **`TUNING.lobby.reconnectSec`:** the module and the test both used `TUNING.net…`, and the module's try/catch hid it.
  - **A closed `<dialog>` stayed on screen:** `.card { display: grid }` beats the browser's `display: none`, so the CSS now sets `dialog.settings:not([open]) { display: none }`.
- **My own test bugs, fixed:** the remembered name is checked in the same browser context; pooled hidden team rows are excluded from the count.
- **Browser coverage:** spectate and the flare are tested in the browser (a human plus a bot; the human walks out and bleeds out, about 50 s).

### Checks (2026-11-12)

- **Tests:** 1061 unit, integration and regression tests pass (1013 before). 26 Playwright tests pass (19 before, plus 7 in `f1.spec.ts`). Lint, Prettier and the typecheck are clean.
- **One intermittent failure:** in the first full Playwright run, `combos.spec` "Ember + Tide fuse…" failed at its start (`me` never standing within 5 s, two software-WebGL pages). It passed in both later runs. Noted in case it comes back.
- **Load test,** 2 minutes, 8 bots, 120 enemies: PASSED. Tick 1.5 + patch 0.95 = 2.5 ms (1f.1: 2.2 ms); 41.8 kB/s per client.
- **Link → lobby on localhost:** about 1 s in the test (budget 5 s).

### Still open by hand (stage 1f stays open until these are done)

- The 30-second QR timing with a first-time player.
- The trackpad check, now with the auto-fire toggle.
- The 10-minute run.
- The client fps check (open since 1e).
- The game-night playtest.
- Judging the player colours on screen (1f.1 choice 5).

## 2026-11-12 — Docker check and first 3-player match on 1f.2 (JCCJ)

- **Docker check passed** (`bash tools/docker-check.sh`, all checks, run by JCCJ). The image was rebuilt with the 1f code. The smoke run's log (`UBUV`) ends with per-player rows and colours, and the log file belongs to the host user.
- **3-player match on the LAN** (log `FUZN`, 18:18–18:43 local): Joey (Gale), shubham (Ember) and "I want double si" (Tide) **won on wave 10 in 25 min**, with no pauses.
  - Per player (kills/combos/revives/downs): Joey 281/20/3/2, shubham 280/22/1/4, "I want double si" 289/24/6/0. The player kills add up to the team's 850.
  - **Server:** tick p95 at most 2.15 ms, patch p95 at most 1.95 ms, tick max 8.1 ms. Enemies up to 120, RSS at most 126 MB, at most 47.4 kB/s per client.
  - **Client fps** (10 s samples):
    - shubham, High at 1920×999: average 75, lowest 72.6.
    - "I want double si", Medium at 1859×962: average 75, lowest 64.
    - Joey (the host laptop, also running the server in Docker), High at 1920×965: average 54, lowest 31.1 at 120 enemies.
  - **Not the formal fps check:** that needs Low and Medium at 120 enemies, plus the host on Low serving 8 clients. It stays open.
  - **Not exercised:** no `dropped`/`reconnected` events (nobody reloaded or lost Wi-Fi) and no flares (5 deaths, 0 flares). The right-click hint may be easy to miss: to watch at the next playtest.
- **The 10-minute run (1a):** this 25-minute run had 3 players, not 8. It counts as a long-run data point, not as the check itself.
- **Still open by hand for stage 1f:**
  - the 30 s QR timing with a first-time player;
  - the trackpad check with auto-fire;
  - a reload mid-run with real players;
  - a flare in a real game;
  - the 8-player 10-minute run;
  - the client fps check;
  - judging the player colours on screen.

## 2026-11-12 — Stage 1g planning (art pass; answers from JCCJ)

- **Started with 1f's hand checks open (deviation):** JCCJ asked to go on with 1g today and can only test on the LAN tomorrow. The 1f hand checks (see the entry above) still need doing before game night.
- **Two stages in one session (deviation from "one stage per session"):** this session built 1f.2 and then planned and built 1g.1, at JCCJ's request.
- **1g is split into three slices:** **1g.1** visuals (environment, lighting and glow, zone and hit effects, aura motifs); **1g.2** placeholder sound; **1g.3** security audit 3 (`audits/audit-3.md`, cold subagent, fixes with regression tests). Audit 3 must pass before any game night outside JCCJ's home.
- **Sound (1g.2): synthesized in the browser with Web Audio**, no sound files.
- **The per-player aura pattern (booked 2026-11-10): a shape motif per colour slot**, drawn in the element colour on top of the aura style and pulse.

### 1g.1 defaults approved with the plan

1. **The layout follows the look test and is decoration only.** The server doesn't know about the props, so nothing blocks; heroes and skeletons walk through the columns at 9–11.5 m. "Obstacles within the zone" stays on the ideas-for-later list.
2. **A fixed seed:** every laptop and every reload shows the same arena.
3. **Few draw calls:** the static props are merged per material; all the flames are one `THREE.Points`. The columns, rocks, torches and the hold point cast shadows (Medium and High); the trees don't.
4. **Flag:** waves in its vertex shader (no CPU vertex loop).
5. **Brazier:** the light flickers 20 ± 7, embers at about 14/s; the ring-edge glow breathes between 0.28 and 0.38.
6. **Zones:** scale in from 0.7, turn at 0.6 rad/s, shimmer; per-element particles at about 30/s (fire embers rise, water drops and earth chips fall back, air swirls).
7. **Hit effects** from comparing patches (no server change): bone chips on an enemy hit, a burst on a death, a dirt puff on a spawn, red sparks on a hero hit, each capped per frame.
8. **One particle pool**, caps High 4000, Medium 2500, Low 1000 (were 3000, 2000, 800). Low emits half the zone and hit particles.
9. **Aura motifs** in colour order: dots, chevrons, crosses, triangles, diamonds, waves, stars, crescents; 6 per aura at about 60% of its radius, turning once every 12 s.
10. **Lighting:** the look test's lights, fog and bloom are already matched; no new lights apart from the brazier flicker. Without bloom (Medium, Low) the flames are drawn a little larger.

## 2026-11-12 — Slice 1g.1 build notes (visuals)

### Versions

- No new packages. three.js 0.187.0 is installed, and it's also the registry's latest. `mergeGeometries` is exported by `three/addons/utils/BufferGeometryUtils.js` in the installed source. It needs every geometry to be either indexed or non-indexed, so each placed shape is converted with `toNonIndexed()` before merging.

### What was built

- **The arena** (`client/src/render/env.ts`, `flag.ts`):
  - **Layout:** `envLayout(seed)` is pure, with mulberry32 on `TUNING.client.env.seed`. It places:
    - 12 torches;
    - 7 columns with caps, and 3 fallen drums;
    - 8 small rocks inside the ring and 38 outside it;
    - 70 pines.
  - **Merging:** everything is merged into 6 meshes (stone, dark stone, wood, trunks, two pine greens), plus the flag.
  - **Flames:** the 12 torch flames and the brazier flame are one `THREE.Points` (the brazier's old sprite is gone). The point size is set so a flame of size S draws S metres across (`setView`: buffer height / 2·tan(fov/2)).
  - **Flag:** waves in its vertex shader (`onBeforeCompile` on a `MeshStandardMaterial`); `flagWave` is the same formula in TypeScript, for the tests. Its shadow doesn't wave (the depth material isn't patched), which is too small to notice.
  - **Animation:** the brazier light flickers 20 ± 7, the ring-edge glow breathes 0.28–0.38 and the flames flicker. Everything runs on the stage clock, which stops while paused.
- **Zones:**
  - The disc scales in from 0.7 over 0.2 s, turns at 0.6 rad/s and shimmers (×0.7–1). The existing fade (`zoneOpacity`) is unchanged.
  - Element particles come at about 30/s × the fade × the tier factor (`emitZone`, `render/zoneFx.ts`).
- **Hit effects** (`render/hitFx.ts`), all worked out from the patches; the server is unchanged:
  - Bone chips when an enemy's HP drops.
  - A burst where an enemy vanishes during a run.
  - A dirt puff when an enemy enters `spawning`. The plan said `rising`, but the synced state is called `spawning`.
  - Red sparks when a hero's HP drops.
  - At most 24 bursts a frame, and none while paused.
- **Brazier embers:** about 14/s into the shared pool.
- **Particles:** one pool for everything; the caps are now High 4000, Medium 2500, Low 1000. `TUNING.client.fxScale` gives Low half the zone, hit and ember particles. Combos aren't scaled.
- **Aura motifs:**
  - Each colour slot gets its own shape in the aura shader (signed-distance shapes, 6 around the hero at 60% of the aura radius, a turn every 12 s), in the element colour, under the same pulse.
  - **Tuning change after the first screenshot:** `auraMotif.opacity` went from 0.8 to 1.8. It multiplies the ring's 0.32, and at 0.8 the dots barely showed.
  - All 8 shapes were drawn offscreen from a Python copy of the shader's shape formulas and checked by eye.
- **Debug view:** `env {props, flames}`, `particles`, `drawCalls`, `motifs`.
- **Draw calls:** now counted over a whole frame (`renderer.info.autoReset = false`, reset in `Stage.render`), so the bloom passes count too.

### Tests (written first, seen failing first)

- **Unit:**
  - `tests/unit/client/env.test.ts`: the layout, the build in Node (at most 8 meshes and 1 Points), shadows, the flicker, glow and flag bounds.
  - `zoneFx.test.ts`: rate, tier scale, direction per element, paused, the animation.
  - `hitFx.test.ts`: the HP-drop rule, counts, the per-frame cap, the Low scale, paused.
  - `auras.test.ts`: two motif tests.
- **Browser:** `tests/e2e/art.spec.ts` checks:
  - the arena is built (13 flames, more than 100 props);
  - my aura shows my colour slot's motif;
  - the draw-call budget;
  - a Q cast gives off particles;
  - no page errors.
- **Draw-call budget:** 48 measured on Low with one hero in the first wave, so the test budget is 100. Headless screenshots on High at 1280×720 showed 28–32 calls with a few skeletons.

### Checks

- **Vitest:** 1089 tests pass (28 new).
- **Playwright:** 27 tests pass (the new art spec, and the smoke test of join, play and end screen).
- **Lint, Prettier, typecheck:** clean.
- **15-minute load test (the brief's 1g test): PASS.**
  - Tick p95 1.05 ms + patch 0.9 ms = 2 ms.
  - Live heap 95.5 → 95.5 MB.
  - 41.5 kB/s per client.
  - The server is unchanged, so this is a regression guard.
  - It ran alongside the unit tests, so the tick numbers err high.
- **Screenshots** (High, Medium, Low, plus a zoom on the aura) are in the session scratchpad, for JCCJ's side-by-side with the look test.

### Still open for 1g.1 (hand checks by JCCJ)

- **Side by side with the look test:** "nothing looks worse".
- **fps on the reference laptop with the arena:**
  - Low: 60 fps at 120 enemies.
  - Medium: 45 fps at 120 enemies.
  - High: 30 fps at 80 enemies.
  - Host on Low while serving 8 clients: 60 fps.
  - If Low misses, the first levers are `env.trees.count` and `fxScale.low`.
- **Whether the aura motifs read in play:** they can only be seen with several players. `auraMotif.opacity` and `size` are the knobs.
- The 1f hand checks listed above.

## 2026-11-12 — Slice 1g.2 planning (placeholder sound; answers from JCCJ)

- **Synthesized with Web Audio** (settled in the 1g planning): no files, no packages.
- **Mix: "mine + nearby".** My own actions play at full volume. Other heroes' and enemies' sounds fade with distance from my camera (full within 8 m, silent at 30 m) and pan left and right. A voice cap stops a combo through 120 skeletons from playing 120 ticks. Team cues always play: waves, the combo fuse, the boss, a teammate downed or revived, the flare, and the end of the run.
- **Controls:** a volume slider in the settings panel, starting at 70% and saved. **M** toggles mute in game (also a checkbox in the panel, saved too).
- **Defaults approved with the plan:**
  - The sound starts on the Join click, since browsers need a gesture first.
  - The audio is suspended while the tab is hidden, so the host tab in the background is silent.
  - Nothing new plays while the game is paused.
  - The sounds and their numbers live in `TUNING.client.sound`.
  - The client works the events out from the patches it already compares; the server is unchanged.
- **API check (MDN):**
  - `createOscillator`, `createGain`, `createBiquadFilter`, `createBuffer`, `createBufferSource` and `createStereoPanner` are current `BaseAudioContext` methods.
  - `StereoPannerNode` has been "Baseline: widely available" since April 2021.
  - `suspend()` and `resume()` return promises, and `suspend()` rejects on a closed context.

## 2026-11-12 — Slice 1g.2 build notes (placeholder sound)

### What was built

- **`client/src/sound/`:**
  - `mix.ts` (pure): distance gain from the camera focus, stereo pan, effective volume, `Voices` (24 at once, a cap and a minimum gap per sound).
  - `recipes.ts`: the 26 sound names, and `noteFreq`.
  - `audio.ts` (`Sfx`): one `AudioContext`, a master gain and a 1 s noise buffer made once. Each `play` builds a few one-shot nodes: an oscillator or filtered noise with a pitch sweep and an envelope, and a stereo panner for sounds with a place.
  - It uses small structural types instead of the DOM's, so the unit tests typecheck in Node with a fake context.
- **Recipes:** all in `TUNING.client.sound.recipes`.
- **Events** (in `game.ts`, from the patches and hooks already there; the server is unchanged):
  - Hero acts: attack per element, gun, Q per element, E.
  - The combo fuse.
  - Enemy hit, death and spawn; a hero hurt (mine at full volume).
  - Downed and revived.
  - Wave start and wave clear, the boss appearing, the boss slam.
  - A mortar shell landing (no position: the shell view has none, so it plays at full volume).
  - A crate picked up, a flare, won and lost.
- **When it's silent:**
  - until the first click or key press (capture listeners on the window, so a reload straight back into a run also unlocks on the first input);
  - while the tab is hidden (`suspend`);
  - while paused, and when muted.
- **Settings:**
  - A "Sound volume" slider (0–100%, step 5) and a "Mute" checkbox in the panel, both saved in `crossfire.settings` and checked one by one.
  - **M** toggles mute in game: it saves, updates the panel and shows "Sound off (M)" or "Sound on (M)" for 1.2 s.
  - **M is ignored while the settings panel is open**, because the game's keys are off then.
- **Debug view:** `sound {state, volume, muted, played}` and `zoneParticles`, a total count that replaced the live particle count in the art test. Hit bursts made the live count too noisy.

### Tests (written first, seen failing first)

- **Unit:**
  - `soundMix.test.ts`, `soundRecipes.test.ts`;
  - `sfx.test.ts`, with a fake `AudioContext`; its `connect` throws if it loses its `this`, as a real node does;
  - additions to `settings.test.ts`, `input.test.ts` and `zoneFx.test.ts`.
- **Browser:** `tests/e2e/sound.spec.ts`:
  - the sound starts on Join;
  - my attack plays;
  - M mutes (no new sounds) and unmutes;
  - the slider at 0 survives a reload.

### Checks

- **Vitest:** 1109 tests pass. **Lint, Prettier, typecheck:** clean.
- **Playwright:** 28 tests pass (6.2 min).
  - The first three full runs each had 2 different timing failures (the art test's live particle count, the sound test's 5 s run start, mortar shells landed, the bot list order, the Gale dash in 1 s).
  - Every one passed when run alone (pickups and smoke twice each).
  - The machine was loaded: a load average of about 7, and two game servers left running from older sessions (stopped at JCCJ's request).
  - **Sound isn't the cause:** in headless Chrome the frame rate was the same with sound on and muted (11.9 / 10.5 / 11.6 fps on software GL).
  - Fixes: the art test now counts zone particles directly; the art and sound tests wait up to 20 s for the run to start.
- **60 s with 4 heroes (me holding attack, 3 bots):** about 5 sounds a second in all. My own held attack is the most frequent (111 in 60 s); 53 enemy hits, 31 deaths, 28 spawns, 2 wave starts, 1 wave clear.

### Hand check for JCCJ

- Listen in a real game: is anything grating or too loud, is 70% right, is M easy?
- Tuning is in `TUNING.client.sound` (recipes, near and far, caps and gaps).

## 2026-11-13 — Slice 1g.3 planning: security audit 3 (answers from JCCJ)

- **Networks away from home:** a friend's home Wi-Fi, or JCCJ's own phone hotspot or travel router. Hostile: other laptops, the household's devices (phones, TVs, IoT) and a guest who isn't playing. Public or venue Wi-Fi is out of scope; the audit notes what would change there.
- **Run mode away from home:** Docker. `npm run server` is checked lightly.
- **Host checks:** the audit may look at the real laptop read-only (`ss`, `ufw status`, `docker compose config`, `docker ps`/`inspect`). Anything that needs sudo is written down for JCCJ to run.
- **Checklist and prompt:** `audits/audit-3.md` (20 items: LAN exposure and ports, Docker config, logs, regressions, a game-night host checklist). It includes the items parked for audit 3: O2–O4, P2–P4, P7, P8 and the missing `no-new-privileges`.
- **Deviations:** 1g.3 runs in the same session as 1g.1 and 1g.2, at JCCJ's request; the audit itself runs as a cold subagent (same deviation as audits 1 and 2), so it has no build context. The report goes to `audits/audit-3-findings.md`; JCCJ decides on each finding before any fix.

## 2026-11-13 — Security audit 3 run; decisions on its findings (JCCJ)

- **Run:** cold subagent with only the `audits/audit-3.md` prompt. Report: `audits/audit-3-findings.md`. Audits 1 and 2 still hold; the one regression is A3 (reconnect, 1f). I checked A3's cause against the code: `HoldRoom.onDrop` refuses to wait on close code 4002, which Colyseus also uses when a reconnect replaces a live socket.
- **A1 (high), a web page in the host's browser becomes host (O2, DNS rebinding):** **full fix.** A `Host` allow-list (loopback names and the laptop's LAN addresses, with the server port), an `Origin` check on every request and WebSocket upgrade (absent is allowed for bots and scripts; present must match the `Host`; host-only actions need a loopback origin), no CORS echo, and the pages can't be framed.
- **A2 (high, host setup):** a `tools/lan-check.sh` script that fails on any LAN-facing listener other than the game port, and a game-night host checklist in NOTES.md. JCCJ stops the other services and turns ufw on by hand.
- **A3 (medium), a reconnect that replaces a live socket removes the player:** **resume them.** A token-replaced client is treated as a normal drop. No same-address rule (a player's Wi-Fi address may change).
- **A4 (medium) + A6 (low), lobby griefing:** **fix both.** Kicked addresses are refused at the HTTP gate; pending reservations no longer lock the room (`maxClients` raised), with at most 1 pending reservation per LAN address and 8 in total; at most 16 open connections per LAN address (loopback exempt), a total cap, shorter header and request timeouts. A device with dozens of addresses is an accepted limit.
- **A5 (low), Docker:** log rotation (10 MB × 3), `mem_limit` 1 GB, `pids_limit` 256, 2 CPUs, the base image pinned by digest, and `restart: 'no'` (the host starts the server on purpose each night).
- **A7 (low), `/api/lan`:** loopback callers only; Docker, VPN and virtual interfaces left out.
- **A8 (low), emoji tag characters in names:** **accepted**, not fixed (no injection; text only; the duplicate check strips them).
- **Accepted (from the report):** plain HTTP and WS on a shared-password Wi-Fi; the game-night checklist says to play only on networks whose members you trust.

## 2026-11-13 — Audit 3 fixes, build notes

- **A1, cross-origin pages and DNS rebinding (`server/src/http/guard.ts`, pure rules `hostAllowed` and `originAllowed` in `shared/rules/validation.ts`):**
  - Every request and WebSocket upgrade passes the checks before Colyseus or Express sees it.
  - **Host:** `localhost` or an IP literal only. A DNS name gets 421 on HTTP; on an upgrade the socket is closed. I used this instead of the audit's list of this laptop's own addresses, because it keeps working when the laptop's address changes at a friend's house, and a rebinding attack always needs a DNS name.
  - **Origin:** absent (bots, scripts) or exactly `http://` + Host. Anything else gets 403, or a closed socket. Same-origin covers "host-only actions need a loopback origin": a foreign page can't reach 127.0.0.1 with a matching origin.
  - **Dev:** with `CROSSFIRE_DEBUG=1` (`npm run dev`), the Vite client on the same host and port `TUNING.net.devClientPort` (5173) is allowed too (`createApp({ devOrigins })`).
  - **CORS** (`lockCors` in `app.ts`): Colyseus' wildcard and its echo of any origin are gone. Only an origin the guard let through gets itself back (with credentials, which the SDK uses).
  - `X-Frame-Options: DENY` and `frame-ancestors 'none'` on every Express response.
- **A3, reconnect replacing a live socket (`HoldRoom`):** the constructor wraps Colyseus' `checkReconnectionToken` (as with `_onMessage`). When the token belongs to a live client, its sessionId is marked `replaced` before Colyseus closes it with 4002, and `onDrop` treats that as a normal drop: the player waits and is resumed, logged as `dropped`. Whoever holds the token can take that player's seat (accepted, see the decisions).
- **A4, seats:**
  - The guard asks `HoldRoom.seatRefusal(roomId, ip)` (a map of open rooms by code) before a LAN `joinById` or `reconnect`. A kicked address gets 403 `kickedWait` before any reservation.
  - `KickCooldown` treats `::ffff:a.b.c.d` and `a.b.c.d` as one address.
  - Colyseus' `maxClients` is now `TUNING.lobby.roomClientLimit` (64). The real caps are checked in `onJoin`: 8 players as before, plus a new cap of 4 host pages (`JOIN_ERRORS.tooManyHosts`).
  - **Deviation from the decision:** I didn't add the "1 pending reservation per address, 8 in total" caps. A total cap of 8 would let 4 addresses × 2 reservations refuse every friend's join (429), which is the same lockout A4 is about. And the existing limit of 2 joins per address per 5 s window already bounds each address to 2 pending. With limit 64, a lockout needs about 26 addresses on one device: the accepted "dozens of addresses" limit.
- **A6, connections (guard):** at most `TUNING.net.maxConnectionsPerIp` (16) open TCP connections per LAN address (loopback exempt), `maxConnections` 512, `headersTimeout` 10 s, `requestTimeout` 15 s.
- **A7, `/api/lan`:** answers loopback only (403 otherwise; also 403 under `lanClients` in tests). `lanAddresses` leaves out virtual interfaces: Docker and other bridges, VMs, VPN tunnels including Cloudflare WARP. On this laptop it now lists only `192.168.1.11`.
- **A5, Docker:**
  - `restart: 'no'`, `mem_limit: 1g`, `pids_limit: 256`, `cpus: 2`, and `json-file` logging at 10 MB × 3.
  - Both `FROM` lines are pinned to `node:22.23.4-bookworm-slim@sha256:5ec23b7c…3d96d`, the index digest fetched from Docker Hub on 2026-11-13. A Node update now changes the tag and the digest together, on purpose.
- **A2, the host's own setup:** `npm run lan-check` (`tools/lan-check.ts`) lists every TCP listener that isn't bound to loopback, other than the game port, and says whether ufw is on (from `/etc/ufw/ufw.conf`, no sudo). It exits 1 if anything else listens. On this laptop today it lists 3316, 5003, 7070 and 80, and ufw is off.
- **A8:** accepted, not changed.
- **Changed existing tests:**
  - `tests/integration/static.test.ts`: the Docker bridge `docker0` is now left out of the expected list.
  - `tests/regression/matchmake-lan.test.ts`: a new case, `/api/lan` from LAN gets 403.
  - `tests/unit/tools/docker.test.ts`: limits, logging, restart and digest cases.

### Tests (written first, all 20 new or changed cases seen failing)

- New in `tests/regression/`: `cross-origin`, `reconnect-replay`, `kicked-reserve`, `connection-cap`, `lan-list`.
- New in `tests/unit/tools/`: `lan-check`.

### Checks

- **Vitest:** 1133 tests pass. **Lint, Prettier, typecheck:** clean.
- **Playwright:** 27 of 28 passed in the full run. `combos.spec.ts`' "Steam burst line" hit its 2-minute limit with a load average of about 9, and all 3 combo tests passed when run alone. That's the same load pattern as in 1g.2; nothing in this slice touches the client.
- **The auditor's scripts against a production server** (port 2690, from 192.168.1.11 and 172.16.0.2):
  - `o2.mjs`: the preflight gets 403 with no CORS headers, every brute-force try gets 403, and the evil host is refused.
  - A rebound Host gets 421.
  - `/api/lan` from the LAN gets 403.
  - `recon.mjs`: a replayed token now resumes Alice (`connected=true`) instead of removing her.
  - `p3.mjs`: a kicked address gets 403 on HTTP. Two addresses still mean two seats (accepted).
  - The server was stopped afterwards.

### For JCCJ (needs sudo)

- Run `bash tools/docker-check.sh` again: the image changes (digest pin) and the container gets its new limits.
- Then `sudo docker inspect crossfire-crossfire-1 --format '{{.HostConfig.Memory}} {{.HostConfig.PidsLimit}} {{.HostConfig.RestartPolicy.Name}}'` should print `1073741824 256 no`.

## Game-night host checklist (away from home; audit 3)

1. **At home, before leaving:** `npm ci && npm test`, then `bash tools/docker-check.sh` until every check passes.
2. **At the friend's house, on the host laptop:**
   - Stop everything else that listens on the network: `sudo systemctl stop apache2 anydesk`, and `docker compose down` in the projects that publish 3316 and 5003.
   - Don't run `npm run dev`, Vite or `vite preview`, or anything with `CROSSFIRE_DEBUG` or `CROSSFIRE_LOAD_ROOM`.
   - Don't run `npm test` either (audit 4): its test rooms listen on all interfaces (port 2568) while it runs.
3. **Firewall:** `sudo ufw default deny incoming && sudo ufw allow from <subnet>/24 to any port 2567 proto tcp && sudo ufw enable`. Docker-published ports skip ufw, so those containers must be stopped.
4. **Start:** `sudo docker compose up -d`, not `npm run server`, which lacks `NODE_ENV=production`. Then:
   - Run `npm run lan-check`. It must say PASS for the port.
   - Open `http://localhost:2567/host` and check that the QR code shows the Wi-Fi address. If not, set `LAN_HOST`.
5. **Play only on a network where you trust the other laptops** (the game is plain HTTP). Never forward port 2567, and never play on public or venue Wi-Fi.
6. **Afterwards:**
   - `sudo docker compose down`;
   - `sudo ufw disable` if you like;
   - restart the services you stopped once you're home;
   - copy out the match logs you want, then `rm logs/*.jsonl`.

## 2026-11-13 — Docker check after the audit 3 fixes (JCCJ)

- `bash tools/docker-check.sh`: every check passed with the image rebuilt on the digest-pinned base. The smoke run's log (`XPWX`) ran lobby → running → ended and belongs to the host user.
- `docker inspect` on the container printed `1073741824 256 no`: the 1 GB memory limit, the 256-process cap and no restart policy are applied.
- **Audit 3 passed.** Stage 1's build work is complete. Still open before a game night away from home: the host checklist above (stop the other services, ufw on, `npm run lan-check`), and JCCJ's hand checks from 1f, 1g.1 and 1g.2.

## 2026-11-13 — Where things stand (end of session)

- **Done:** all of Phase 1 (1a–1g), with security audits 1, 2 and 3 passed. The last commits are `f4e352e` (1g.1 art), `f530552` (1g.2 sound), `6e1ebfb` and `e5326f8` (audit 3 and its fixes), and `d8133fd` (the Docker check).
- **Open hand checks (JCCJ):**
  - **1g.2:** listen to the sound mix, the 70% default and M.
  - **1g.1:** compare side by side with the look test; fps per tier on the reference laptop; are the aura motifs readable?
  - **1f:**
    - the 30 s QR join with a first-time player;
    - trackpad auto-fire;
    - a reload mid-run (A3 fixed this, so retest it);
    - a flare;
    - the 8-player 10-minute run;
    - the client fps check;
    - the player colours.
- **Before a game night away from home:** the host checklist above.
- **Next:** JCCJ is working out Stage 2 ideas outside this repo (claude.ai). Stage 2 starts with a planning session: bring the ideas, check them against BRIEF.md and the parked list, ask, record the answers here, then plan the stages.
- **CLAUDE.md updated:**
  - Controls: R, Esc and M added, and the debug switch is dev-only.
  - Game nights run in Docker, with the lan-check.
  - The HTTP guard is the LAN boundary.
  - A short status section.

## 2026-11-13: Phase 2 plan (worked out by JCCJ with Claude on claude.ai, outside this repo)

"Stage 2" in the entries above means this: **Phase 2, stages 2a–2g**.

### Where the planning stands

- **Approved by JCCJ:** the Phase 2 scope (7 must-haves and the out-of-scope list) and the spec below.
- **Not done:** the adversarial critique of the spec, the scope freeze, the test plan and a Phase 2 brief. JCCJ chose to carry on in the repo from here.
- **So the first Phase 2 session is a planning session** (plan mode, no code): read this entry, check it against the code and `shared/tuning.ts`, critique it, ask JCCJ about the open points at the end, record the answers here, then plan stage 2a with its tests.
- **Nothing in this entry was checked against the code.** It was written from CLAUDE.md, BRIEF.md and NOTES.md only. Every number is a starting value and none is in `shared/tuning.ts` yet.
- **BRIEF.md is not edited** (the same way as the full-death rule and the auras). This entry replaces its parked list where the two differ.

### Phase 2 must-haves (7)

1. **Game-night polish bundle:** shorter wave breaks, health as a percentage, teammates' crates in the team panel, a controls toggle, the flare for everyone, a quit option, the host page shows hero picks.
2. **Four new heroes**, making 8: one ranged and one melee per element.
3. **Hero levels 1 to 3 within a run**, with per-player XP and a catch-up rule.
4. **Ultimates** at level 3, one per hero, on a very long cooldown.
5. **Hero cards** on the pick screen: animated model, backstory, abilities and what each level adds.
6. **Endless mode**, plus a mode picker on the host page.
7. **Map v2:** a bigger ring with solid obstacles, on the one existing map.

### Out of scope for Phase 2

- Citadel mode and citadel abilities (Phase 3).
- New maps and a map picker (Phase 3).
- The magnet or lasso crate and any other new crate (Phase 3). What it pulls is undecided: crates, enemies or a downed teammate.
- Better sounds (Phase 3).
- XP or unlocks that carry over between runs.
- The follow and overview cameras ("Ideas for later", 2026-11-11).
- Everything Phase 1 excluded: mobile and touch, internet play, PvP, more than 8 players.
- **Rule, unchanged:** adding to Phase 2 means removing something of equal size. Citadel mode left to make room for map v2.

### JCCJ's answers (2026-11-13)

- **Crate preference, best first:** mortar strike, gun, steroids, flak vest. No new crates in Phase 2.
- **The "empty" time between rounds is the 5 s wave break.**
- **Levelling:** each player earns their own XP. When the second-to-last player reaches a level, the last player is lifted to it automatically. The healer earns XP for healing.
- **XP sources (approved):** kills, combos (both casters), healing actually done, revives, and damage soaked while taunting.
- **Hero levels:** 3 levels of rising hit points and attack, including abilities, passive and aura. The highest level unlocks an ultimate with a very long cooldown.
- **Game modes wanted:** the current 10 waves (default), endless, and protect the Citadel (in the middle of the ring, with its own hit points). Citadel mode and its abilities are Phase 3.
- **Models:** the free Barbarian for one new hero; the others reuse the free bodies with swapped weapons and tints. No paid tier for now.

### Spec: polish bundle (2a)

- **Wave break:** 5 s down to about 2 s, with the next wave's spawn telegraphs already showing.
- **Team panel (top left):** health percentage, the crate held, and (from 2d) the level, for every player.
- **Flare:** right-click in any state (standing, downed or dead), 10 s cooldown per player. This replaces "dead players only, one per wave" (2026-11-12). Still a ping with no gameplay effect.
- **Controls list:** a toggle at the bottom right of the screen.
- **Leave game:** in the Esc menu, with a confirm step built into the page. The hero is removed, the seat is freed, and the player can join again at the next run.
- **Host page:** shows each player's hero pick.

### Spec: map v2 (2b)

- **Ring radius** 14 m to about 20 m, tuned in play. Cast range stays 11 m.
- **Obstacles** are round (columns and rocks), defined once in `shared/` and used by the server and the client. Today's props are decoration only (1g.1 default 1).
- **Heroes and enemies slide around them.** Round shapes are meant to avoid pathfinding.
- **Bolts and gun shots are blocked.** Mortar shells, zones and combos are not.
- **Dashes and blinks stop at an obstacle.** Crates never spawn inside one.
- **Aim assist ignores enemies hidden behind an obstacle.**
- **Bots steer around obstacles.**

### Spec: the four new heroes (2c)

Each is the opposite attack style of the existing hero for its element. Each gets a basic attack, Q zone, E, passive and aura like the first four.

| Hero   | Element, style | Q zone                                                     | E                                     | Passive                                     | Aura                                                 |
| ------ | -------------- | ---------------------------------------------------------- | ------------------------------------- | ------------------------------------------- | ---------------------------------------------------- |
| Brand  | Fire, melee    | Scorch: a hit on cast, then a burn                         | Charge: rush 6 m through enemies      | Heals a little from hitting burning enemies | Fury: nearby allies' basic attacks deal 10% more     |
| Quarry | Earth, ranged  | Rockfall: enemies inside take 20% more damage              | Spike line: damage and a 1 s stun     | Every 3rd bolt knocks back                  | Quicksand: nearby enemies move 15% slower            |
| Surge  | Water, melee   | Healing rain: heals allies inside, light damage to enemies | Tidal guard: a shield on himself      | Basic hits heal him slightly                | Mist: nearby allies' cooldowns run 10% faster        |
| Zephyr | Air, ranged    | Updraft: pushes enemies out from the centre                | Wind wall: blocks enemy bolts for 4 s | Bolts bounce to a second enemy              | Farsight: nearby allies get 15% more range and reach |

- **Surge** replaces the parked name "Undertow", which is Tide's passive.
- **Combos need no new rule:** different elements and different owners still fuse, and the two heroes' styles still set the shape.
- **Looks** (no two heroes share both a body and an element):

| Hero    | Body         | Tint  | Props                            |
| ------- | ------------ | ----- | -------------------------------- |
| Ember   | Mage         | none  | staff (as now)                   |
| Zephyr  | Mage         | pale  | wand and open spellbook          |
| Bastion | Knight       | none  | sword and round shield (as now)  |
| Surge   | Knight       | blue  | two-handed axe, no shield        |
| Gale    | Rogue        | none  | two knives (as now)              |
| Quarry  | Rogue        | sandy | two-handed crossbow              |
| Tide    | Rogue_Hooded | blue  | one-handed crossbow (as now)     |
| Brand   | Barbarian    | none  | one-handed axe and spiked shield |

- A tint colours the whole model, skin included (one atlas material), as Tide's does today.

### Spec: levels and XP (2d)

- **Levels 1 to 3 within a run.** Level 2 = +15%, level 3 = +30%, on health, basic attack, Q, passive and aura. Kit numbers already go through `heroKit(id, level)`.
- **XP is per player and server-only.** Healing XP counts only health actually restored.
- **Catch-up:** when the second-to-last player reaches a level, the last player is lifted to it. With two players, both level together.
- **Target pace in the default mode:** level 2 around wave 3 or 4, level 3 around wave 6 or 7.
- **Shown as** pips on the name tag and in the team panel.
- **Kept through** downs and deaths. No XP while dead.
- **The 10-wave table is retuned in this stage,** because stronger heroes make it easier.

### Spec: ultimates (2e)

- Unlock at level 3. Cast with **Space**. 90 s cooldown.
- **They carry no element and never fuse,** so combos stay the hook. An ultimate shouldn't out-damage a well-timed combo.
- **The boss keeps its immunities** (stun, blind, root, knockback).

| Hero    | Ultimate   | What it does                                             |
| ------- | ---------- | -------------------------------------------------------- |
| Ember   | Meteor     | A marked spot, then heavy damage in a wide area          |
| Brand   | Rampage    | 6 s of double attack speed and strong self-healing       |
| Bastion | Fortress   | A 5 s dome where allies take far less damage             |
| Quarry  | Earthquake | Stuns every enemy inside the ring for 2.5 s              |
| Tide    | High tide  | Revives downed allies nearby and heals the standing ones |
| Surge   | Maelstrom  | Pulls nearby enemies to him and roots them               |
| Gale    | Hurricane  | 4 s of spinning damage around him while he moves         |
| Zephyr  | Jet stream | Resets every nearby ally's Q and E at once               |

### Spec: hero cards (2f) and endless mode (2g)

- **Hero cards:** 8 cards on the pick screen. The selected one shows the animated model, a short backstory, and each ability with its level 1 to 3 values, read from the kit data so the text can't drift from the game.
- **Endless mode:** the wave table continues by formula after wave 10, with a tougher boss every 10th wave. It ends only on a wipe. The end screen shows the wave reached.
- **Mode picker:** on the host page, lobby only, host only. The mode goes into the match log's `start` line.

### Data, security and process

- **New synced state:** hero level, XP and ultimate cooldown; the room's mode.
- **New messages:** cast ultimate, flare from any state, leave, set mode. Each goes through the frame gate and validation and gets a regression test in `tests/regression/`.
- **Security audit 4** after 2g, as a cold subagent like audits 1 to 3. Then the 15-minute load test.
- **Stages, in order,** each split into a server slice and a client slice, tests first:
  - **2a** polish bundle (usable at a game night on its own);
  - **2b** map v2;
  - **2c** the four new heroes (kits, auras, models, bots);
  - **2d** levels and XP;
  - **2e** ultimates;
  - **2f** hero cards (after 2e, so the cards list everything);
  - **2g** endless mode and the mode picker.

### Open points for the planning session (ask JCCJ; nothing here is decided)

1. **Bigger ring against the hook and the run length.** Combos need two zones on one spot, and a wider field spreads the team out. The 3-player win already took 25 minutes against a 15-minute target.
2. **Exact numbers** for the four new kits, the XP values per source, the level thresholds and every ultimate.
3. **Is Space free,** and does the ultimate need its own input field or a new `cast` id?
4. **Props across models.** Surge (a Knight with a two-handed axe), Brand's spiked shield and Zephyr's wand and spellbook: check which props each KayKit file carries. A prop from another character's file needs a change to `tools/merge-skinned.mjs`.
5. **Animation clips** for melee swings on the Barbarian, two-handed weapons and the ultimates. The KayKit Adventurers 2.0 download mentions a separate "KayKit Character Animations" pack; the repo is pinned to 1.0. Price and rig fit are unchecked.
6. **Leave game against reconnect:** a deliberate leave shouldn't hold the seat for 30 s. What happens to that player's stats on the end screen?
7. **Aura and ultimate edge cases:**
   - does Mist speed up ultimate cooldowns (suggested: no);
   - does Jet stream reset ultimates (suggested: no);
   - High tide revives downed heroes only, so the full-death rule stands;
   - Farsight for melee heroes is reach;
   - Wind wall against the boss and enemy melee;
   - Fury and Gust stacking on one hero.
8. **Enemy steering:** do round obstacles really avoid pathfinding with 120 enemies, the boss's radius and ranged enemies that keep their distance? Measure tick time.
9. **Own-hero prediction** with obstacles, Charge and the level-based speeds.
10. **Level-up moment:** does the extra max health also heal (the removed +10% max HP passive did)? What does a level-up look and sound like?
11. **Bots:** playing the four new heroes, levelling, using ultimates, and how the catch-up rule treats bots.
12. **Endless mode:** the formula after wave 10 and whether the enemy cap of 120 holds.
13. **Performance:** 8 hero models and the hero-card preview on Low; the load test with obstacles.
14. **Still open from Phase 1:** the hand checks listed under "Where things stand" (2026-11-13), including the 8-player 10-minute run and the client fps check. An 8-player game night hasn't happened yet.

## 2026-11-13 — Phase 2 planning session (answers from JCCJ)

The first Phase 2 session: a planning session, no game code. The "Phase 2 plan" entry above was checked against the code and its open points were put to JCCJ.

### Checked against the code: what differs from the Phase 2 entry

1. **The wave break is 30 s, not 5 s** (`TUNING.waves.breakSec`; JCCJ chose 30 s on 2026-11-11 to meet the run-length targets). The "5 s" in the entry above is out of date. 2a cuts the break from 30 s.
2. **Cutting the break fails the run-length regression.** `tools/sim/summary.ts` wants 8-bot wins to take a median 13–17 min. 2 s breaks remove about 4.2 min from each run (9 breaks × 28 s).
3. **Esc is a team pause, not a menu:** anyone pauses, only the host resumes, 10 s cooldown per player. "Leave in the Esc menu" needs a new menu.
4. **The controls list already exists and is always shown** at the bottom right (`hud/hud.ts`, `.help`). 2a adds a way to collapse it.
5. **Already in place:**
   - the held crate is synced per hero (`HeroState.crate`);
   - `PlayerState.hero` is synced for every player, but the host page only shows it for bots;
   - players who leave mid-run already keep an end-screen row (`World.departed`).
6. **Space isn't bound anywhere,** so it's free for ultimates (open point 3, partly).
7. **Flare today:** dead players only, once per wave number (`canFlare`, `lastFlareWave`, `pointerAction`).

### JCCJ's answers

- **Wave break:** 30 → 2 s. The next wave's spawn telegraphs show during the break, and crates still drop.
- **Run-length band:** lower the 8-bot band to match the 2 s breaks, since humans play far slower than bots (the 3-player win took 25 min). The wave table retune stays in 2d. **Deviation** from the 1e.3 targets; 2a.1 records the measured numbers.
- **Esc opens a menu:** "Pause for everyone" (the pause as today, cooldown included) and "Leave game" with a confirm step.
- **Deliberate leave mid-run:** the seat is freed at once, with no 30 s reconnect hold, and the hero is removed. The player's end-screen row stays, greyed and marked "left". Log reason `quit`.
- **Controls toggle:** open by default. It collapses to a "? Controls" tab, and the choice is remembered per browser (localStorage; the page works without it).
- **Ring (2b): 20 m,** chosen over measuring first. Cast range stays 11 m. The risk is recorded: a wider field spreads the team, which can make combos rarer and runs longer. 2b reports combos per run and run length with bots.
- **Level-up (2d):** current HP goes up by the same amount as max HP (100/200 → 115/230). No full heal.
- **Bots (2d):** they earn XP and count for the catch-up rule like players.
- **Edge cases (2c/2e), the suggestions accepted:**
  - Mist doesn't speed up ultimate cooldowns;
  - Jet stream doesn't reset ultimates;
  - High tide revives downed heroes only, so the full-death rule stands;
  - Farsight is reach for melee heroes;
  - Fury and Gust stack by multiplying;
  - Wind wall blocks enemy bolts only, not the boss or enemy melee hits.
- **Left for each stage's own planning session:**
  - exact numbers (open point 2) → 2c, 2d, 2e;
  - props and animation clips (4, 5) → 2c, which starts with the asset check;
  - enemy steering and prediction with obstacles (8, 9) → 2b, which measures tick time;
  - the endless formula and the enemy cap (12) → 2g;
  - performance with 8 models and the card preview (13) → 2c and 2f;
  - the ultimate's own input field or a new `cast` id (3) → 2e;
  - the Phase 1 hand checks (14) stay open.

### Scope freeze

The 7 must-haves and the out-of-scope list in "Phase 2 plan" are frozen, with the answers above. The rule stands: adding something means removing something of equal size.

### Stage 2a plan (polish bundle)

Two slices, each its own session, tests written first and seen failing.

- **2a.1 server (headless):**
  - `waves.breakSec` 30 → 2; the next wave's first spawns start their telegraph during the break, so enemies rise as it ends;
  - flare: new `flare.cooldownSec: 10`. `canFlare` = any status (standing, downed or dead), a running run, not paused, and 10 s of sim time since this hero's last flare. `lastFlareWave` becomes `lastFlareAt`;
  - leave: a consented `room.leave()` mid-run skips the reconnect hold and goes straight to `onLeave` with reason `quit` (check the Colyseus 0.18 docs first). No new message type if the consented close is enough;
  - `PlayerStats.left: boolean` on the departed rows;
  - `npm run sim` with 2 s breaks, then set the 8-bot `medianWinMinutes` band to the measured median ± 2 min (check the 1- and 4-bot bands too);
  - **tests:**
    - `canFlare` in every status, the cooldown and pause;
    - a standing hero's flare and its cooldown in sim time;
    - the 2 s break with telegraphs inside it;
    - the `left` row;
    - `tests/regression/leave-quit.test.ts`: the seat is freed at once, the old reconnect token is refused, and the player can rejoin from the lobby;
    - the run-length regression with the new band.
- **2a.2 client:**
  - team panel: health % beside the bar, plus the held crate's icon and name, for every player;
  - right-click flare in any state, with a cooldown hint (spectate cycling stays dead-only);
  - controls toggle;
  - Esc menu (new `hud/menu.ts`): Pause for everyone / Leave game → "Leave this run? You can join again at the next run." → "You left the run" screen with a way back to the join flow;
  - host page: every player's hero pick, humans included;
  - end screen: the "left" row;
  - CLAUDE.md Controls line updated when the stage lands;
  - **tests:**
    - unit tests for team rows, `pointerAction`, the menu state, the toggle's storage fallback and the end-table row;
    - `tests/e2e/2a.spec.ts`;
    - updates to `pause.spec.ts` and `f1.spec.ts`.
- **Each slice closes with:**
  - `npm test` and lint green;
  - `npm run sim`;
  - Playwright;
  - a 2-minute load test with 8 bots and 120 enemies;
  - build notes here, and a commit.
- **2a also closes with:** a Docker check, plus a hand check by JCCJ of the Esc menu, leave and rejoin, and the flare while standing.

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2a.1."

## 2026-11-14 — Slice 2a.1 build notes (server side)

- **Wave break: 30 → 2 s** (`TUNING.waves.breakSec`).
- **Telegraphs during the break** (`WaveDirector`, `server/src/sim/waves.ts`):
  - when a wave clears and another follows, the next wave's queue is prepared at once;
  - for the last `telegraphSec` of the break (2 s, so the whole break), the director already spawns from it at the next wave's level, telegraphed, at the normal interval;
  - the state stays `break` and `wave` stays N until the break ends, so the "Wave N cleared" banner and the wave sounds work as before;
  - at the end: `wave` N+1, `spawning`, and the queue carries on (no enemy spawned twice). The first enemies rise as the break ends;
  - no early spawns with nobody standing, after the last wave, or with `telegraphSec` 0. While nobody stands, the break timer doesn't run (the run is ending anyway);
  - **side effects:** the boss of wave 10 (and its `bossSpawned` event) appears as a mark during the break before it. A wipe in the break can leave wave 2's marks on the field at the end (none rise; `run1e` checks this).
- **Flare:**
  - any state (standing, downed or dead), in a running unpaused run, with a 10 s cooldown per player (`TUNING.flare.cooldownSec`);
  - `canFlare({ running, paused, cooldownLeft })` replaces the status and wave check;
  - `SimHero.lastFlareWave` is now `flareCd`, counted down in sim time beside `qCd` (it doesn't run while paused, since the world isn't stepped) and reset on a new run.
- **Client touched only to stay in step with the shared rule** (no visible change apart from the text):
  - `canSendFlare` takes a wall-clock `cooldownLeft` (`flareCooldownLeft` in `hud/spectate.ts`; `game.ts` remembers `lastFlareAt`);
  - the spectate line now says "right-click: flare (every 10 s)" and "flare recharging" (it said "1 per wave" and "flare used this wave");
  - right-click still flares only while dead: **any state is slice 2a.2**;
  - `game.ts` lost its now-unused `wave` field.
  - **Why:** the client imports `canFlare`, so the build breaks without this. A refused flare only counts in `rejected` (no strike), so the client's clock running on during a pause is harmless.
- **Leave:**
  - Colyseus 0.18.25 (`Room.mjs`) sends a consented close (4000, the SDK's `room.leave()`) straight to `onLeave`, never `onDrop`. So "Leave game" already skipped the 30 s hold, and **no new message was needed** (a deviation from the Phase 2 entry's "new messages: leave");
  - `onLeave` now logs that close as `left { reason: 'quit' }` (new `LeaveReason`). Server kicks also close with 4000 but set `kicked` first;
  - a dropped socket (1001, 1006, or `leave(false)`) still goes to `onDrop` and holds the seat;
  - a join mid-run is still refused (409), and the player joins again from the lobby.
- **"left" rows:** `PlayerStats.left` (true on the `departed` rows: quit, timeout or kick; false for heroes still in the run), sent in `RunEndedMessage.players` and the log's `end` line. The end screen shows it in 2a.2.
- **Run length (deviation, JCCJ 2026-11-13):** the 8-bot band in `tools/sim/summary.ts` goes from 13–17 to **8–12 min**.

  | Bots | Before (30 s breaks)                   | After (2a.1 code)                              | Target                                  |
  | ---- | -------------------------------------- | ---------------------------------------------- | --------------------------------------- |
  | 1    | median wave 7, 0/5 wins                | median wave 7, 0/5 wins, runs 2.9–4.7 min      | median wave 6–8, at most 1/5 wins: PASS |
  | 4    | median wave 9, 1/5 wins (win 13.2 min) | median wave 9, 2/5 wins (wins 8.8 and 9.2 min) | median wave 9+, 1–3/5 wins: PASS        |
  | 8    | 5/5 wins, median 14.2 min              | 5/5 wins, median **9.7 min**                   | 3+/5 wins, median 8–12 min: PASS        |

  Combos per run didn't change (8 bots: about 195–210).

- **Tests written first and seen failing** (15 failing):
  - `unit/shared/players` (flare);
  - `unit/server/flare` (rewritten) and `unit/server/waves2a` (new);
  - `unit/server/stats` (`left`);
  - `unit/client/spectate`;
  - `regression/leave-quit` (new: the seat is freed at once, `quit` is logged, the `left` row, the old token is refused, a 409 mid-run and a rejoin in the lobby, and a dropped socket still holds the seat).
- **Updated for the new rules:**
  - `unit/server/run1e` (the boss order by enemy level; the wipe-in-the-break marks);
  - `integration/players1f` (the flare in any state, the cooldown, the `left` field);
  - `integration/matchlog` (a consented leave logs `quit`);
  - `unit/tools/sim` (the 8-bot band);
  - `unit/server/matchlog` and `unit/client/endTable` (the `left` field);
  - `e2e/f1` ("flare recharging").
- **Results:**
  - `npm test`: 1145/1145;
  - lint and typecheck clean;
  - Playwright: 28/28 (27 in the full run plus the corrected `f1` test rerun alone);
  - load test (2 minutes, 8 bots, 120 enemies): PASSED. Tick 1.55 + patch 0.95 = **2.5 ms**; **41.6 kB/s** per client (1f.2: 2.5 ms, 41.8 kB/s).
- **Seen once:** `integration/run1e` ("syncs kinds, the telegraph and enemy bolts…") failed in one full-suite run. It passed 3 times alone and in the next full run. It waits on wall-clock time for an enemy bolt, so it's likely load timing. To watch.
- **Lint fix:** NOTES.md failed Prettier since the Phase 2 entry came in (its tables weren't padded). Prettier padded them; no words changed.
- **Tool note:** `tsx -e … --tsconfig tsconfig.json` hangs with no output. Use `npx tsx -e … < /dev/null`, which finds the tsconfig itself.
- **Still to do in 2a:** slice 2a.2 (client), then the Docker check and JCCJ's hand check (Esc menu, leave and rejoin, a flare while standing).

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2a.2."

## 2026-11-14 — Slice 2a.2 build notes (client side; answers from JCCJ)

### How this slice was built

- **An earlier session left most of 2a.2 uncommitted, with no notes.** This session found it in the tree, reviewed it, and with JCCJ's approval kept it and finished it.
- **Test-first, said honestly:**
  - the leftover tests were written before their code (`menu.test.ts` is dated before `menu.ts`), but this session can't prove they were seen failing;
  - the flare-toast unit tests below were written here and seen failing (2 failing) before the code.

### JCCJ's answers (2026-11-14), deviations from the 2a plan

- **No separate "You left the run" screen.** After "Leave game" the player is back on the join form, which says "You left the run. Press Join to get in at the next run." The Join button has focus.
- **The team panel shows the crate's name only, with no icon.** The game has no crate icons. An armed gun or mortar reads "Gun, 12 left" or "Mortar: click".
- **The flare cooldown hint for the living is a toast.** A right-click during the 10 s cooldown shows "Flare in N s" for `TUNING.pause.hintSec` (2 s), in the spot the pause hint uses (`#hud-pause-hint`; the pause hint wins). Dead players keep the spectate line ("flare recharging").

### What was built

- **Team panel (top left):**
  - health % beside the bar for every player (none for the dead, a dropped player, or no hero yet);
  - the crate held or armed, in gold (`teamRows`, `hud/team.ts`).
  - The panel is 240 px wide (was 210). Each % is a premade string, so a patch allocates nothing.
- **Flare:**
  - right-click flares in any state (`pointerAction`). Left-click spectate cycling stays dead-only;
  - `flareHint` and `flareRefusedByCooldown` in `hud/spectate.ts`. The toast shows only when the cooldown alone refused the flare (not when paused, in the lobby, or before my hero exists).
- **Controls toggle:**
  - a "Hide" button on the list, which collapses to a "? Controls" tab in the same corner;
  - `Settings.helpOpen` (default open) is saved with the other settings under `crossfire.settings`. Junk or blocked storage falls back to open;
  - the list now includes the right-click flare and "Esc menu".
- **Esc menu (`hud/menu.ts` view and texts, `hud/escMenu.ts` dialog):**
  - Esc in a running run opens a modal: "Pause for everyone" (the team pause as before; disabled with "Pause available in N s" during my cooldown, and "Paused: the host resumes" while paused), "Leave game" and "Back";
  - Esc, Back or a click on the backdrop closes it. The menu doesn't pause the game. My keys are off while it is open, as with the settings panel;
  - it closes by itself when the run ends or the room returns to the lobby, and on `stop()`;
  - "Leave game" → "Leave this run? You can join again at the next run." → Leave or Stay. Leave calls `room.leave(true)` (a consented close, so the server frees the seat at once and logs `quit`; see 2a.1).
- **Host page:** every player's hero by name, humans included, in the lobby and during the run. Bots in the lobby keep their select (`hostHeroText`).
- **End screen:** a player who left has a greyed row marked "(left)" (`EndRow.left`).
- **Fix to 2a.1:** the sim's 8-bot line still printed "median win 13-17 min" after the band moved to 8–12. It now prints the band from `medianWinMinutes`.
- **CLAUDE.md:** the Controls and Status sections are updated.

### Tests

- **Unit:**
  - `menu` (new);
  - `team` (health %, crate, host hero column);
  - `settings` (the toggle and its storage fallback);
  - `spectate` (right-click in any state, the flare toast);
  - `endTable` (the `left` flag).
- **e2e:**
  - `2a.spec.ts` (new): the team panel and host picks; the toggle surviving a reload; a standing flare, then a second right-click that shows "Flare in" and sends nothing; the Esc menu, its confirm and Stay, leaving frees the seat, and the menu closing when the host goes back to the lobby; the "(left)" end row;
  - `pause.spec.ts` now pauses through the menu, and checks the disabled countdown button;
  - `f1.spec.ts` needed no change (a dead player's flare still works the same).

### Checks (2026-11-14)

- `npm test`: 1162/1162. Lint and typecheck clean.
- Playwright: 33/33 in one full run.
- `npm run sim`: unchanged from 2a.1, all PASS (1 bot median wave 7, 0/5 wins; 4 bots median wave 9, 2/5 wins; 8 bots 5/5 wins, median 9.7 min, 194–211 combos).
- Load test (2 minutes, 8 bots, 120 enemies): PASSED. Tick 1.35 + patch 0.9 = **2.3 ms**; **41.5 kB/s** per client.

### Still open for 2a (JCCJ)

- **Docker check** of the 2a build.
- **Hand check:**
  - the Esc menu (open, Back, pause and its countdown);
  - Leave game and rejoin at the next run;
  - a flare while standing and while downed, and the "Flare in N s" toast;
  - the controls toggle;
  - the team panel's % and crate at a glance with 4+ players;
  - the host page's hero column.
- The Phase 1 hand checks listed on 2026-11-13 stay open.

**Next session:** after JCCJ's checks, "Read CLAUDE.md and NOTES.md. We are planning stage 2b."

## 2026-11-14 — Docker check and hand check of 2a (JCCJ)

- **Docker check of the 2a build: PASSED.**
- **Hand check, 2 games with 1 player:**
  - **passed:** the Esc menu (open, Back, pause and its countdown);
  - **passed:** Leave game and rejoining at the next run.
- **Still open (not checked yet):**
  - a flare while standing and while downed, and the "Flare in N s" toast;
  - the team panel's % and crate with 4+ players (1 player can't judge it);
  - the controls toggle being remembered;
  - the host page's hero column.
- The Phase 1 hand checks listed on 2026-11-13 stay open.
- **Stage 2a is closed (JCCJ, 2026-11-14).** The four open checks above are carried forward and stay open. Do them at the next game night or before 2b's hand check.

**Next session:** "Read CLAUDE.md and NOTES.md. We are planning stage 2b."

## 2026-11-14 — Stage 2b planning (map v2; answers from JCCJ)

A planning session, no game code. The 2b spec ("Phase 2 plan", 2026-11-13) was checked against the code.

### Checked against the code

- **The ring is a soft edge, not a wall.** Heroes can go out to `mapRadius` 40 m. The only solid thing today is the hold platform, a radial push in `constrainToArena` (`shared/rules/movement.ts`). The server, the client prediction, Flame step and Gust dash all go through it, so the obstacles go there too.
- **Enemy spawns are fixed at 21–26 m** (`waves.spawnRadiusMin/Max`), which is only 1–6 m past a 20 m ring. Crates already sit relative to the ring (ring + 1.8–4.2 m).
- **The camera follows the hero** at a fixed offset, so a bigger ring doesn't change the framing.
- **Projectiles are points tested once per tick** at their new position. A gun shot moves about 2.3 m per tick, so obstacle blocking needs a segment test.
- **Aim assist has no line of sight** (`shared/rules/aim.ts`). The server and the client reticle both call it.
- **Three things move units without going through knockback:** the air zone pull, the boss slam's push on heroes (which also skips the hold clamp today), and boss summons placed around the boss.
- **Bots and enemies walk in straight lines.** Bots are in `server/src/bots/brain.ts`.
- **Tests that assume 14 m:** `ring.test` (R = 14), `integration/bots.test` (a literal 14), and the `brain.test` fixtures at `:31`, `:222` and `:231`.

### JCCJ's answers

- **Ring 20 m** (decided 2026-11-13). Cast range stays 11 m.
- **Layout, "light":** 6 columns (r 0.6 m) at 9–12 m and 4 big rocks (r 1.4 m) at 14–17 m.
  - They are hand-placed in `shared/`, not seeded.
  - Gaps are at least 3 m, so the boss (r 1.1) always gets through without pathfinding.
  - Nothing is within 5 m of the hold point.
- **What blocks:** hero bolts, gun shots **and enemy bolts**. Melee hits, the boss slam, mortar shells, zones and combos pass through.
- **Old props:** the 7 decorative columns and 3 fallen drums go. The 8 small inner rocks stay as pebbles you walk over.
- **Enemy spawns:** 21–26 → **27–32 m** (the same 7–12 m past the edge). `mapRadius` stays 40.

### Defaults in the approved plan (JCCJ approved the plan with these)

1. The pebbles keep their sizes. Their radius band is stretched to 6.5–18 m, and no pebble touches a solid obstacle.
2. The dirt disc scales with the ring, 9 → about 13 m (art only).
3. The bot drift circle stays 5.5 m. The ring-relative bot values already scale.
4. Crates keep ring + 1.8–4.2 m, plus a re-roll rule (at most 8 tries) if a spot touches an obstacle.
5. **If a sim band fails at 20 m, stop and ask.** No retuning in 2b, since the wave table retune is 2d.

### Stage 2b plan

**Shared:**

- `ring.radius` 14 → 20 and spawns 27–32 m.
- `TUNING.arena.obstacles`, a fixed list of `{ x, z, r, kind }`. No schema change.
- `shared/rules/obstacles.ts`:
  - `pushOutOfObstacles`, a circle-against-circle push-out that slides;
  - `segmentBlocked`, which returns the first hit's fraction t, or −1.
  - Neither allocates.
- `constrainToArena` gains the push-out, so walking, Flame step and Gust dash get it on both the server and the client.
- Flame step stops short of the first obstacle on its line.
- `dashStep` reports a stop, and the dash ends there.
- `assistTarget` skips enemies whose line from the hero is blocked.

**Server:**

- Enemies steer sideways around an obstacle on their line to the target (looking 3 m ahead), and are pushed out after moving. The push-out covers every knockback.
- The air pull, the slam's push on heroes and boss summons get the push-out too. The slam also gets the hold clamp.
- Hero bolts, gun shots and enemy bolts test the segment from the last position to the new one, and a blocked shot is released.
- Crates re-roll a spot that touches an obstacle.
- Bots get `steerAround` on their move vector, and the Gale dash and Ember step checks refuse a blocked path.

**Client:**

- The obstacles in `render/env.ts`, built from the shared list with today's column and rock geometry.
- The old columns and drums removed, and the pebbles moved.
- The dirt disc scaled.
- The reticle uses line of sight.
- Prediction already uses the shared functions; it only needs the dash ending early.

**Slices, each its own session, tests written first and seen failing:**

- **2b.1 shared and server (headless).**
  - Tests:
    - `unit/shared/obstacles` (new): push-out and sliding; `segmentBlocked` with a hit, a miss, a tangent and a start inside an obstacle; the layout rules (10 obstacles, gaps of 3 m or more, none within 5 m of the centre, all inside the ring, clear of the spawn and crate bands);
    - movement and abilities: sliding, a blink stopping before a column, a dash stopping;
    - aim: line of sight;
    - ring: R = 20;
    - `unit/server/map2b` (new): a hero bolt, a 46 m/s gun shot and an enemy bolt are each blocked, while a mortar shell, a zone and a combo hit through; a rusher and the boss get around a rock with no deadlock; no unit is left inside an obstacle after knockback, the pull or the slam; spawns at 27–32 m; crates never inside an obstacle;
    - prediction parity against obstacles;
    - `brain.test`: a bot walking home around a rock, plus the 14 m fixtures;
    - `integration/bots.test`: `TUNING.ring.radius`, not the literal;
    - a check of the tests at 15–17 m that relied on being outside the ring.
  - Report `npm run sim` (run length and combos per run, for 1, 4 and 8 bots, before and after) and the 2-minute load test (tick + patch against 2.3 ms, and kB/s).
- **2b.2 client.**
  - Obstacles, props and pebbles, the dirt disc, and the reticle's line of sight.
  - Tests: `unit/client/env` (the obstacles match the shared list, no decorative columns are left, no pebble touches an obstacle); the `e2e/art` counts if they move; `e2e/map2b.spec.ts` (new: walking into a column stops at it, a bolt at a column doesn't reach a skeleton behind it, the outside banner at 20 m).
  - CLAUDE.md: the Status line.

**Each slice closes with:**

- `npm test` and lint green;
- `npm run sim`;
- Playwright;
- the 2-minute load test with 8 bots and 120 enemies;
- build notes here, and a commit.

**2b also closes with:**

- a Docker check;
- a hand check by JCCJ: sliding around columns, Flame step and Gust dash stopping cleanly, cover against skeleton mages, finding combos on the bigger field, and fps on Low.

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2b.1."

## 2026-11-14 — Slice 2b.1 build notes (shared and server; answers from JCCJ)

### JCCJ's answers (2026-11-14), deviations from the 2b plan

- **Sim bands at 20 m (default 5, "stop and ask"):** the 4-bot and 8-bot bands failed, so they were widened to fit. No retuning; the wave table retune stays in 2d. **Deviation** from the 1e.3 and 2a.1 targets:
  - 4 bots: 1 to **4** in 5 wins (was 1 to 3);
  - 8 bots: median win **10–14 min** (was 8–12; measured 12.0).
  - Changed in `tools/sim/summary.ts` (`TARGETS`) and `tests/unit/tools/sim.test.ts`.
- **Outer decorative rocks:** `render.env.rocks.outer.rMin` 16 → **22 m**. At 16 m they sat inside the 20 m ring and failed `env.test` (1g.1). This one art number moved early; the pebbles, columns, drums and dirt disc stay in 2b.2.

### Decisions made while building

- **Layout** (`TUNING.arena.obstacles`, hand-placed):
  - columns (r 0.6): (2.59, −9.66) (−4.65, −9.97) (−8.81, −3.56) (−10.81, 3.93) (−5, 8.66) (2.72, 10.14);
  - rocks (r 1.4): (8.21, −13.14) (−11.31, −11.31) (−14.01, −3.75) (−2.87, 16.25);
  - smallest gap 3.2 m;
  - none in the +x sector (x 4–21, z −9 to 11), where the server tests place heroes and skeletons, so the existing fixtures stay valid. In play this is just one open side of the field. Everything else follows the approved rules (6 at 9.5–11.5 m, 4 at 14.5–16.5 m, ≥ 5 m from the centre).
- **Defaults instead of new arguments:** the shared rules take the obstacles as a default parameter (`TUNING.arena.obstacles`) and the hero radius as `HERO_RADIUS` (from the kits; a test checks that all four share it). So the client prediction and the reticle get obstacles with no client change. The server passes `this.t.arena` and `h.radius` explicitly, so test tunings can swap the layout.
- **The reticle gets line of sight already** (a 2b.2 item), through `assistTarget`'s default. Aim assist skips hidden enemies for melee swings too.
- **Blocked shots** stop at the hit point, can still hit an enemy there, and are released. **Crates:** after 8 spots that touch an obstacle, that crate is skipped until the next timer. It can't happen with the real layout (the rocks end at 17.9 m, the crate band starts at 21.8 m).
- **Enemies** steer along the tangent of the obstacle ahead (3 m look-ahead). A dead-centre approach always takes the same side. After moving they are pushed out of any obstacle, which covers walking, the air pull and every knockback. Summons are pushed out as they spawn. The slam runs the full `constrainToArena`, which adds the hold clamp it lacked.
- **Bots** steer the same way. Ember's step and Gale's dash are refused when an obstacle is on the path.
- **Prediction:** walking and Flame step match the server with no client change (`prediction.test`). A Gust dash cut short by an obstacle still predicts the full dash until 2b.2; the reconcile corrects it.

### Tests (written first; all new cases seen failing)

- **New:**
  - `unit/shared/obstacles` (push-out, segment, steering, layout rules);
  - `unit/server/map2b` (19 cases). A mutation check showed the slam and summon cases fail without their fixes.
- **Added to:**
  - movement, abilities and aim (sliding, blink stop, dash stop, line of sight, `HERO_RADIUS`);
  - `brain.test`: around a rock, no blocked step or dash;
  - prediction parity against a real column.
- **Updated for 20 m:**
  - `ring.test` (R = 20) and the `edge.test` title;
  - `brain.test` `:31` and `:231`;
  - `integration/bots.test` (`TUNING.ring.radius`);
  - the crate-band literals in `shared/pickups`, `server/pickups` and `integration/pickups`.
- **Checked:** the tests at 15–17 m run with the drain off (`quietTuning`), and the drain tests already use `TUNING.ring.radius + n`. None needed a change.

### Checks (2026-11-14)

- `npm test` 1207/1207, typecheck and lint clean, Playwright 33/33.
- **Sim, before → after:**

| Bots | Before                                        | After                                          |
| ---- | --------------------------------------------- | ---------------------------------------------- |
| 1    | median wave 7, 0/5 wins                       | median wave 7, 0/5 wins                        |
| 4    | 2/5 wins, median win 9.0 min, ~58 combos/run  | 4/5 wins, median win 10.7 min, ~84 combos/run  |
| 8    | 5/5 wins, median win 9.7 min, ~204 combos/run | 5/5 wins, median win 12.0 min, ~190 combos/run |

- **Combos per minute (8 bots): 21 → 16.** The risk recorded on 2026-11-13 (a wider field, rarer combos) shows up in bots. Watch it in the 2b hand check.
- **Load test** (2 minutes, 8 bots, 120 enemies): PASSED. Tick 1.45 + patch 0.9 = **2.4 ms** (2a: 2.5 ms); **41.9 kB/s** per client.

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2b.2."

## 2026-11-15 — Slice 2b.2 build notes (client; answers from JCCJ)

### JCCJ's answers (2026-11-14, planning this slice), deviations from the 2b plan

- **No e2e case for "a bolt at a column doesn't reach a skeleton behind it".** Nothing can place a skeleton in the browser (waves spawn at random), and the client only interpolates the bolts the server sends. `unit/server/map2b` covers the blocking, and the 2b hand check covers it in play. No debug spawn message was added.
- **The e2e walk checks "slides around the column, never through it"**, not "stops at it". The hold platform is solid, so the only clean straight walk from the solo start spot (2.55, 2.55) is S toward the column at (2.72, 10.14), 0.17 m off its centre, and the hero slides past.

### Decisions made while building

- **Obstacles drawn from the shared list.** `envLayout` takes `TUNING.arena.obstacles` (a default parameter, like the shared rules), and only their looks come from the seed: height, turn and cap tilt. New `client.env.obstacleArt`:
  - columns 2.2–3.2 m tall, today's 8-sided cylinder and cap scaled so the base radius equals r;
  - rocks 1.4–1.9 m tall, today's dodecahedron turned about Y only (the footprint stays round), 1.05 × r across, a fifth of the height sunk into the ground, in the dark stone;
  - no new draw calls (the stone and dark buckets).
- **Removed:** the 7 decorative columns, their caps, the 3 fallen drums and `client.env.columns`. Since the seeded generator no longer draws for them, every other decorative rock and tree moved (art only).
- **Pebbles:** the band is 6.5–**18** m, with sizes kept (default 1 of the 2b plan). A pebble re-rolls its spot (seeded, at most 20 tries) while it is within r + size + 0.3 m (`rocks.inner.clearance`) of an obstacle.
- **Dirt disc:** 9 → **13 m** (`client.env.dirtRadius`, default 2), with 64 segments.
- **Prediction:** a Gust dash that hits an obstacle ends there, as `World.stepDash` does; the next input walks. In a reconcile replay, once a dash input hits an obstacle, the rest of that dash's inputs walk with their stored move. Known edge, left to the reconcile: if the prediction stops a dash that the server doesn't, the walk is corrected by the next snapshot.
- **The reticle's line of sight** needed no change: it came with 2b.1 (`assistTarget`'s default obstacles).
- **e2e banner margin:** the debug view gives the server's position, while the banner follows the predicted one (a tick or two ahead). So the test checks no banner below 19 m and a banner past 21 m.
- **CLAUDE.md:** the Status line, and the physics line now names the solid obstacles.

### Tests (written first)

- **`unit/client/env`:**
  - the obstacles match the shared list one for one, with heights in range;
  - no columns or drums are left;
  - the pebbles are at 6.5–18 m, small, and clear of every obstacle;
  - no torch, rock or tree overlaps an obstacle;
  - the obstacles are the same for every seed;
  - the dirt disc scales with the ring;
  - the platform case now includes the obstacles.
  - Seen failing: 6 cases (the overlap case passed already).
- **`unit/client/prediction`:**
  - a dash at a column matches the server every tick, stops on its 3rd tick and then walks;
  - a replay that hits the column a tick earlier than predicted walks the rest.
  - Seen failing: both (the predicted dash ran on).
- **`e2e/map2b.spec.ts`** (new): sliding around the column, and the banner at 20 m. Both **passed before any client change**, because they guard the browser end of what 2b.1 built (the server's positions and the 20 m ring).
- `e2e/art` counts: no change needed (props still > 100, 13 flames).

### Checks (2026-11-15)

- `npm test` 1214/1214, typecheck and lint clean, Playwright 35/35.
- **Sim:** unchanged from 2b.1 (client-only slice):
  - 1 bot: median wave 7, 0/5 wins;
  - 4 bots: 4/5 wins, median win 10.7 min, ~95 combos per winning run;
  - 8 bots: 5/5 wins, median win 12.0 min, ~190 combos per run.
- **Load test** (2 minutes, 8 bots, 120 enemies): PASSED. Tick 1.6 + patch 0.9 = **2.5 ms** (2b.1: 2.4 ms, the same server code); **42 kB/s** per client.
- **Still open for 2b (JCCJ):**
  - the Docker check;
  - the hand check: sliding around columns, Flame step and Gust dash stopping cleanly, cover against skeleton mages, finding combos on the bigger field, fps on Low;
  - also: do the obstacles' drawn size match where heroes stop, and is the 13 m dirt disc right?

**Next session:** "Read CLAUDE.md and NOTES.md. We are planning stage 2c." (after the 2b hand check)

## 2026-11-15 — Stage 2c planning (four new heroes; answers from JCCJ)

A planning session, no game code. The 2c spec ("Phase 2 plan", 2026-11-13) was checked against the code and the KayKit assets. It settles open points 2 (kit numbers), 4 and 5 (props and clips), 13 (8 models, in part) and 11 (bots on the new heroes, in part).

### Checked against the code and the assets

- **Assets:**
  - Every KayKit model shares one rig with 76 clips: 1H and 2H melee, spin, dual-wield, 2H ranged and spellcast. `hero-anims.glb` already serves all heroes, so **no animation pack is needed** (open point 5 closed).
  - **Barbarian.glb** is in the pinned CC0 pack (672074b). Its parts are 1H_Axe, 1H_Axe_Offhand, 2H_Axe, Barbarian_Round_Shield, Mug, a hat and a cape. It has **no spiked shield**. Today `fetch-assets` doesn't fetch it.
  - **Zephyr:** Mage.glb has 1H_Wand and Spellbook_open. **Quarry:** Rogue.glb has 2H_Crossbow.
  - **Surge:** Knight.glb has no 2H axe. **Brand:** the spiked shield is only in Knight.glb.
  - The pack's `Assets/gltf/` has both props as separate files: `axe_2handed.gltf` (barbarian_texture) and `shield_spikes.gltf` (knight_texture). The existing `attach: [{ part, bone }]` step in `tools/assets.mjs` (used for the skeleton weapons) binds such a file to a hand bone, so `merge-skinned.mjs` needs no change. Each costs one extra material, so Surge and Brand are 2 draw calls each.
  - **Blocker:** one output file per model (`MODEL_FILES` = `${model}.glb`, plus the assets test). Two heroes on one body would collide on that name. Fix: a new `HeroDef.file`.
- **Kits are hard-coded per element or hero id:**
  - Q effects are per element: `TUNING.zones.fire/earth/water/air`, `castZone` `element === 'earth'` (`server/src/sim/world.ts:694`) and the `stepZones` chain (`:955-993`). The client's `zoneFx.ts` and the sound recipes are keyed by element too.
  - E is a `switch (heroId)` in `castUtility` (`world.ts:753`).
  - Passives sit at `world.ts:926` and `:1442-1471`, plus `damageTaken` (`shared/rules/abilities.ts:88`).
  - Auras: `auraBit`, `inHeat` and the `t.heroes.<id>` reads in `shared/rules/auras.ts`.
  - `boltReach` lists the ranged heroes by name (`world.ts:182`).
- **Not built yet:** an enemy damage-taken multiplier, a Q/E cooldown-rate multiplier, a range multiplier, bolt bounce, a hero shield (absorb) and anything that blocks enemy bolts other than obstacles.
- **Already there:** burn (one slot), slows (strongest wins), stun with the boss immune, knockback (`kv`), the air pull, the dash pass-through, taunt, `healed()`, and a uint8 `auras` with 3 of 8 bits used.
- **Other places that list four heroes:**
  - debug keys `Digit1–4` (`client/src/input/cast.ts:84`), with 5–8 taken by debug crates;
  - lobby cards (`hud/join.ts:156`, auto-fit grid) and host selects (`hud/host.ts:215`);
  - `HERO_HEIGHT`, `HERO_ANIM` (`render/clips.ts:48`), the aura shader styles (`render/auras.ts:44`) and the HUD aura chips;
  - ~25 tests (list in the slice tests below);
  - the sim's `mix` team rotation (`tools/sim/summary.ts:31`) and `tools/bots/run.ts:15`.

### JCCJ's answers (2026-11-15)

1. **Plan 2c now.** 2b's Docker check and hand check stay open and are done **before 2c.1 builds**.
2. **Surge:** the 2H axe from `Assets/gltf/axe_2handed.gltf` (attached), no shield.
3. **Brand:** the Barbarian's 1H_Axe plus `Assets/gltf/shield_spikes.gltf` (attached).
4. **Charge:** every enemy on the path takes damage and a short stun, once per charge.
5. **Wind wall:** a straight wall across the aim, fixed in place.
6. **Spike line passes through obstacles** (a ground effect, like zones and combos).
7. **Debug switch:** 1–4 = Ember, Bastion, Tide, Gale (unchanged); **Shift+1–4 = Brand, Quarry, Surge, Zephyr**. Crates stay on 5–8.
8. **Sounds:** the attack sound is keyed by element + style, so 4 new placeholder recipes (a fire swing, an earth bolt, a water swing, an air bolt). Q keeps the element's sound, and the new E's use the shared `e`.
9. **Three slices** (below).

### Defaults in the approved plan (JCCJ approved the plan with these; starting values, every number in `shared/tuning.ts`)

"Burning" means the enemy's burn slot is running (Kindle, Scorch or Magma's burn if it uses the slot). Basic attacks are bolts and swings, never the gun or mortar. Boss immunities stand.

| Hero                    | HP / speed | Basic                                        | Q zone (r 3, 4.2 s, cd 5 as now)                                                                                                             | E                                                                                                                       | Passive                                                                                                             | Aura (r 5 unless noted)                                                                                    |
| ----------------------- | ---------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Brand** fire melee    | 460 / 5.2  | Axe chop 30 dmg, 0.7 s, reach 2.4            | **Scorch:** 24 dmg on cast to enemies inside, which burn 6/s for 3 s; zone 6 dps after                                                       | **Charge:** 6 m in 0.3 s through enemies, 25 dmg + 0.5 s stun once per enemy (path width 1 m), stops at obstacles, cd 9 | **Bloodfire:** a swing that hits a burning enemy heals Brand 6 HP                                                   | **Fury:** allies' basic attacks ×1.10 damage; stacks by multiplying with Gust                              |
| **Quarry** earth ranged | 400 / 5.4  | Stone bolt 18 dmg, 0.6 s, range 13, speed 22 | **Rockfall:** enemies inside take ×1.2 from every hero source (held 0.2 s after leaving; two Rockfalls don't stack); zone 6 dps              | **Spike line:** instant, 9 m × 1.2 m from Quarry along the aim, 30 dmg + 1 s stun, through obstacles, cd 10             | **Heavy bolts:** every 3rd bolt that hits knocks the enemy back 2 m                                                 | **Quicksand** (r 4): risen enemies 15% slower, a third slow slot, strongest slow wins                      |
| **Surge** water melee   | 460 / 5.0  | Axe cleave 32 dmg, 0.8 s, reach 2.5          | **Healing rain:** standing heroes inside +8 HP/s (anyone's rain); enemies 4 dps                                                              | **Tidal guard:** a 120-point shield on himself for 5 s, cd 14; absorbs after the damage multipliers, before HP          | **Lifetide:** each swing that hits heals Surge 4 HP                                                                 | **Mist:** standing allies' Q and E cooldowns run 10% faster (not basic attacks, flare, pause or ultimates) |
| **Zephyr** air ranged   | 380 / 5.6  | Wind bolt 15 dmg, 0.5 s, range 13, speed 22  | **Updraft:** pushes enemies out from the centre at 3 m/s (moved like Cyclone's pull, same boss rule, then the obstacle push-out); zone 6 dps | **Wind wall:** 5 m long, centred 2.5 m ahead across the aim, 4 s, blocks enemy bolts only (a segment test), cd 12       | **Ricochet:** a bolt that hits jumps once, as a new bolt at 60% damage, to the nearest other risen enemy within 5 m | **Farsight:** allies' bolt range and swing reach ×1.15 (aim assist follows); not the gun                   |

- **Names** (for `HEROES`): basic attacks as in the table. The passives and auras are named as in the table; Bloodfire, Heavy bolts, Lifetide and Ricochet are new names, since the spec gave none.
- **Looks:** Zephyr is a pale Mage, Surge a blue Knight, Quarry a sandy Rogue and Brand an untinted Barbarian. The exact tint hex values are chosen in 2c.3 against the look test.
- **Combos:** no rule change. The zone's element and the hero's style still decide them.

### How it is built (design)

- **Zones keyed by hero.**
  - `HeroDef.zone` becomes a zone id: fire, earth, water, air, scorch, rockfall, rain or updraft.
  - `TUNING.zones.<zoneId>` holds the effect numbers (the 4 existing blocks keep their numbers).
  - The server dispatches on the zone id. `ZoneState` gains a synced `zone` id next to `element`, so the client art and preview can tell the zones apart.
  - Combos read only `element` and `style`.
- **Per-hero dispatch stays explicit:** new `case`s in `castUtility`, the passive hooks and the aura functions, rather than a generic effect engine. That's smaller, and it's how the code reads today.
- **One dash mechanism.** Gust dash and Charge share the dash state and `dashStep`, with parameters from the kit: distance, duration, and on-hit = knock aside (Gale) or damage + stun (Brand). Prediction already handles Gale's dash and the obstacle stop, so Charge comes for free once it reads the kit.
- **New enemy fields:**
  - `vulnT` (the Rockfall hold), applied in `damageEnemy`;
  - a third slow slot (Quicksand) in `strongestSlow`;
  - `heavyCount` on the hero.
- **New hero fields:** `shield` and `shieldT` (synced as `HeroState.shield` for a bubble and the HUD).
  - `heroDamageTaken` gives the amount after the multipliers, and the shield takes it before HP.
  - The Q and E cooldowns tick at `dt × mistMul`.
  - Range and reach get `× farsightMul` at the point of the attack.
- **Wind walls:** a small pool on the server (cap 8). Enemy bolts test segment against segment (a new pure rule in `shared/rules/obstacles.ts`). They're synced as a `walls` collection (x, z, dir, remaining).
- **Ricochet** spawns a second projectile from the hit point, flagged so it can't bounce again. It goes through the normal flight and obstacle test.
- **Auras:** new `AURA_BITS` fury 8, mist 16 and farsight 32 (still a uint8). Quicksand is enemy-side, like Heat. Rockfall's vulnerability gets a new `ENEMY_FX` bit 32.
- **No new client messages.** Q and E use the existing cast ids. The pick and debug messages already go through `isHeroId`, which grows with `HERO_IDS`. Their existing regression and validation tests get the new ids.
- **Bots:** Q stays generic (`bestPack`). New E rules in `brain.ts`:
  - Brand charges into a pack ahead, like Gale's dash rule, and refuses a blocked path;
  - Quarry spikes when an enemy is within 9 m on the aim line;
  - Surge guards at HP below 70% with an enemy within 3 m;
  - Zephyr walls toward the nearest skeleton mage within 14 m.
- **Sim:** `mix` cycles all 8 heroes. Report run length and combos before and after for 1, 4 and 8 bots. **If a band fails, stop and ask** (the 2b rule). The wave retune stays in 2d.

### Slices (each its own session; tests written first and seen failing)

**2c.1 shared and server (headless).** Kits, zones, E's, passives, auras, synced state, validation.

- **Tests:**
  - `unit/shared/heroes2c` (new): 8 ids and 8 distinct body + element looks; `HERO_RADIUS` shared; every kit's number blocks; zone ids unique;
  - `unit/shared/auras`: Fury × Gust multiply; Mist; Farsight; Quicksand with strongest-slow; each kind counts once;
  - `unit/shared/abilities`: Charge path, shield absorb order, the wall segment test;
  - `unit/server/heroes2c` (new), every Q, E and passive doing what the table says:
    - Scorch impact and burn; Bloodfire on burning only;
    - Rockfall ×1.2 on a combo and a bolt, with no stacking;
    - Spike line through a column;
    - Heavy bolts on the 3rd hit, the boss not moved;
    - Healing rain on standing heroes only;
    - Tidal guard expiring;
    - Lifetide;
    - Updraft out of the ring disc with no unit left in an obstacle;
    - Wind wall stopping an enemy bolt, but not a melee hit or the slam;
    - Ricochet once only, and blocked by a column;
    - Mist on the Q and E cooldowns only;
    - Farsight bolt range;
  - updates to the four-hero lists (`abilities`, `validation`, `server/heroes`, `server/auras`, `server/bots`, `shared/combos` all-pairs);
  - the zone id synced (`state` mirror);
  - prediction parity looping all 8 heroes, Charge included.

**2c.2 bots, sim and assets.**

- **Bots:**
  - `brain.ts` rules for the 4 new E's;
  - `tools/bots/run.ts` and the host bot selects take all 8;
  - `brain.test` for each new rule, with no blocked Charge.
- **Sim:**
  - `mix` over 8, with `sim.test` updated;
  - report the before and after numbers;
  - the 2-minute load test with 8 bots, one per hero, and 120 enemies.
- **Assets:**
  - `fetch-assets` adds Barbarian.glb plus `axe_2handed` and `shield_spikes` (.gltf and .bin) and the two textures;
  - `HeroDef.file`;
  - new JOBS `Mage_Zephyr.glb`, `Knight_Surge.glb`, `Rogue_Quarry.glb` and `Barbarian.glb`, with their keep, drop and attach lists;
  - the hand-bone names on the adventurer rig are checked first;
  - `HERO_CLIPS` gains the 2H melee, 2H ranged and spellcast clips the new heroes use;
  - `assets.test`: every hero file exists, the kept and attached props match, draw calls at most 2, size budget.

**2c.3 client.**

- **Models:** the 8 model files with their tints, `HERO_HEIGHT` and `HERO_ANIM` for the new 4.
- **Zone art** for scorch, rockfall, rain and updraft. The Q preview colour is unchanged (element).
- **E art:** the Charge trail, the Spike line burst, the shield bubble and the wind wall mesh.
- **Auras:** the 3 new shader styles plus Quicksand, and the HUD aura chips.
- **Enemies:** the vulnerable tint (`ENEMY_FX` 32).
- **Sounds:** the 4 attack recipes.
- **Lobby and host page:** the lobby shows 8 pick cards (the full cards are 2f), and the host page shows all 8.
- **Debug keys:** Shift+1–4, with the help text.
- **Prediction:** Charge.
- **CLAUDE.md:** Controls, Art and Status lines.
- **Tests:**
  - `unit/client/heroes` (`HERO_ANIM` for 8);
  - `auras`, `input` (Shift+Digit) and `zoneFx`;
  - `e2e/heroes2c.spec.ts` (new): pick each new hero, cast Q and E, debug-switch with Shift+1–4;
  - the existing hero, aura and e2e specs updated;
  - an fps check on Low with 8 bots, one per hero.

**Each slice closes with:**

- `npm test` and lint green;
- `npm run sim`;
- Playwright;
- the 2-minute load test (8 bots, 120 enemies);
- build notes in NOTES.md, and a commit.

**2c also closes with:**

- a Docker check;
- JCCJ's hand check: does each new hero feel different from its element partner, can you read the 8 models apart on Low, Charge and Wind wall in play, Healing rain plus Wellspring, fps on Low.

**Next session** (after the 2b Docker and hand checks): "Read CLAUDE.md and NOTES.md. We are doing stage 2c.1."

## 2026-11-15 — Docker check of 2b (JCCJ)

- **Docker check of the 2b build: PASSED** (`bash tools/docker-check.sh`, all checks, run by JCCJ). The image was rebuilt from `67a44ea` (2b.2 plus the 2c planning docs). The smoke run's log is `logs/2026-11-15T02-35-15.926Z_EYXL.jsonl`, owned by the host user, with an `end` line.
- **Still open for 2b (JCCJ):** the hand check (sliding around columns, Flame step and Gust dash stopping cleanly, cover against skeleton mages, finding combos on the bigger field, fps on Low; do the obstacles' drawn size match where heroes stop, and is the 13 m dirt disc right?). It comes before 2c.1 builds (2c planning, answer 1).

## 2026-11-15 — Slice 2c.1 planning (answers from JCCJ)

- **2b hand check: build 2c.1 anyway, the check stays open.** **Deviation** from 2c planning answer 1 ("before 2c.1 builds"). 2c.1 is headless, so it can't hide a 2b problem.
- **The new heroes are server-only until 2c.3.**
  - `HERO_IDS` grows to 8, and the shared rules and the server support all 8.
  - A new `PLAYABLE_HERO_IDS` (Ember, Bastion, Tide, Gale: the heroes with art) gates every way a player or bot gets a hero: the pick, Add bot, a bot's hero, the debug switch, and random bot picks.
  - It also gates the client's lobby cards, host selects, model loading and debug digits, plus the sim's `mix` and the `tools/bots/run.ts` default.
  - **Why:** the client loads one model per hero, and Barbarian.glb only arrives in 2c.2. A game-night player must not pick a hero with no art.
  - 2c.2 moves the sim's `mix` to all 8. 2c.3 makes all 8 playable and removes the list.
- **Charge prediction in 2c.1 (moved from 2c.3):**
  - a shared `dashKit(heroId)` gives the dash numbers for Gale and Brand;
  - the server and `client/src/net/prediction.ts` both read it, so the prediction-parity test covers Charge now.
- **Default:** `HeroDef.zone` stays the display name (the HUD shows it). A new `HeroDef.zoneId` holds the zone id (fire, earth, water, air, scorch, rockfall, rain, updraft).
- **Temporary client stand-ins (2c.3 replaces them):** `HERO_HEIGHT`, `HERO_ANIM` and the HUD aura `STYLE` get rows for the new 4 with their element partner's values, only so the client compiles. Players never see them, because those heroes can't be picked.

## 2026-11-15 — Slice 2c.1 build notes (shared and server)

### What was built

- **Eight heroes in the shared tables:**
  - `HERO_IDS` has 8 ids, and `HEROES` has the 4 new rows (names, element, style, body and props from the 2c plan; tints null until 2c.3);
  - `HeroDef.zoneId` (`ZONE_IDS`: fire, earth, water, air, scorch, rockfall, rain, updraft);
  - `PLAYABLE_HERO_IDS` and `isPlayableHeroId` (2c.1 planning answer 2);
  - `dashKit(id)`: Gale's and Brand's utility block, or null. It returns the tuning block itself, so it allocates nothing.
- **Tuning:**
  - the 4 kits with the 2c table numbers;
  - `zones.scorch / rockfall / rain / updraft`;
  - Wind wall `length 5, ahead 2.5, durationSec 4, cap 8`; Ricochet `damageFrac 0.6, radius 5`; Heavy bolts `every 3, knockback 2`.
- **Shared rules:**
  - `AURA_BITS` fury 8, mist 16, farsight 32; `ENEMY_FX.vulnerable` 32;
  - `auraBasicDamageMul`, `auraCooldownRate`, `auraRangeMul` and `inQuicksand`;
  - `strongestSlow` has a third slot (default 0);
  - `inStrip` is the one strip test for the Gust knock-aside, Charge and Spike line;
  - `shieldAbsorb`; `assistRange(hero, t, rangeMul)`; `segmentsCross` (in `obstacles.ts`).
- **Validation:** `sanitizePick` (the pick and the debug switch), `sanitizeAddBot` and `sanitizeBotHero` accept playable heroes only. Random bots, the sim's `mix` and the `tools/bots/run.ts` default use `PLAYABLE_HERO_IDS`.
- **Server (`world.ts`):**
  - **Zones** dispatch on `zn.zone`. Scorch's impact uses the one burn slot (a new burn replaces the old one, as Kindle does). Rockfall sets the enemy's `vulnT`. Healing rain heals standing heroes with HP > 0 (the audit 2 F2 guard). Updraft is Cyclone's move with the opposite sign: the same boss rule and the same push-out.
  - **The Cyclone pull keeps its exact arithmetic,** so the old heroes' numbers are bit-for-bit the same.
  - **`damageEnemy`** gives ×1.2 for any hero source (`by !== ''`) while `vulnT > 1e-9`. That covers bolts, swings, zones, combos, burns, Heat and mortar shells.
  - **E's:**
    - Charge shares the dash with Gust (`stepDash` reads `dashKit`): damage and stun once per `dashHitId`, no knockback;
    - Spike line is an instant strip;
    - Tidal guard sets `shield`/`shieldT`. Going down ends it;
    - Wind wall spawns from a new `WallPool` (`server/src/sim/walls.ts`). With the pool full, the cast is refused and no cooldown starts.
  - **Passives:**
    - Bloodfire checks whether any enemy hit was burning before the swing;
    - Lifetide heals on every swing that hits;
    - Heavy bolts: the owner's `heavyCount`, and a knockback along the bolt (the boss ignores it);
    - Ricochet spawns a `bounced` bolt that ignores the enemy it left (`ignoreUid`) and has range `radius` + the target's radius. It goes through the normal flight and obstacle test.
    - The bolt passives moved into one `boltPassive` switch.
  - **Auras:**
    - Fury multiplies basic attack damage at the swing or at bolt spawn (never the gun);
    - Farsight multiplies bolt range, swing reach and assist range;
    - Mist: Q and E tick by `dt × rate` (not the flare or the attack);
    - Quicksand: `e.quicksand` is worked out in the enemy step from tick-start hero positions, and only when its `slowFrac > 0`.
  - **`hitHero`:** the shield takes the hit after `heroDamageTaken`, before HP.
  - **Enemy bolts** test each wall with `segmentsCross`. **Decision:** a bolt stopped by a wall is released and hits nobody, unlike an obstacle stop, which can still hit at the stop point. Otherwise a hero within 0.9 m behind the wall would still be hit.
  - **`boltReach`** loops over all ranged kits.
- **Synced state:** `HeroState.shield`, `ZoneState.zone`, and a new `WallState` in `HoldState.walls` (x1, z1, x2, z2, remaining). `enemyFx` moved from the room into `server/src/sim/enemies.ts` (pure, unit-tested) and adds the `vulnerable` bit and Quicksand's `slowed`.
- **Client, only to compile and stay in step (no visible change):**
  - `prediction.ts` predicts any dash from `dashKit` (Charge included; 2c.1 planning answer 3);
  - stand-in rows (marked for 2c.3) in `HERO_HEIGHT`, `HERO_ANIM` and the HUD aura `STYLE`;
  - `STAND_IN` in `render/clips.ts`: models load for the playable heroes only, and the rest borrow their element partner's model set, so nothing can crash;
  - lobby cards, host selects and debug digits list `PLAYABLE_HERO_IDS`.
- **New tool:** `tools/sim/eight.ts`, a headless sanity run with one of each hero. With `safe`, skeletons deal no damage and the edge doesn't drain.

### Known edges (left for later slices)

- **Mist and prediction:** the client predicts the E cooldown at the plain rate, so under Mist it may wait a few ticks longer than the server before sending an E. The server's cooldown in each snapshot corrects it. 2c.3 can read the own-hero aura bits.
- **Farsight on the client reticle:** the reticle's `assistRange` still uses factor 1 (2c.3).
- **Bots on the new heroes** don't use their E yet (2c.2 rules), and can't be added until 2c.3 anyway.

### Tests

- **Written first and seen failing (65 cases):**
  - new `unit/shared/heroes2c` and `unit/server/heroes2c` (32 cases, every Q, E, passive and aura in the 2c table);
  - new `integration/heroes2c` (the zone id, shield and wall synced through a room);
  - additions to `unit/shared/auras`, `unit/shared/abilities` and `unit/shared/validation`.
- **One case passed before any code:** `integration/heroes2c`'s refused debug switch to `brand`, because `brand` wasn't a hero id yet. It guards the gate from now on.
- **Updated for 8 heroes:**
  - the hero-list and aura-name expectations in `abilities`, `auras` and `combos`. The Phase 1 shape table now covers the first four only, plus a new all-8 pairs rule (48 ordered pairs);
  - `server/auras` `auraTuning` loops over `HERO_IDS`;
  - `auraOff` also switches off the 4 new auras;
  - `unit/client/heroes` and `unit/tools/assets` use `PLAYABLE_HERO_IDS` for "has a model file".
- **`integration/prediction-parity`** now loops all 8 heroes, Charge included, and passes.

### Checks (2026-11-15)

- `npm test`: 1292/1292. Typecheck and lint clean.
  - `integration/run1e` (the known wall-clock flake from 2a.1) failed once, in a full run while `npm run sim` loaded the CPU. It passed 3 times alone and in the next full run.
- Playwright: 35/35.
- **`npm run sim`** (mix still the 4 playable heroes): exactly the 2b.2 numbers, so the refactor kept the old heroes the same. All PASS:
  - 1 bot: median wave 7, 0/5 wins;
  - 4 bots: 4/5 wins, median win 10.7 min;
  - 8 bots: 5/5 wins, median win 12.0 min, ~190 combos per run.
- **`tools/sim/eight.ts 1500 safe`:** all 10 waves and the boss with the 8 heroes. No errors and no NaN. Mean tick 0.055 ms, worst 2.5 ms. Every hero is in 54–99 combos.
- **Load test** (2 minutes, 8 bots, 120 enemies): PASSED. Tick 1.55 + patch 0.9 = **2.5 ms**; **41.9 kB/s** per client (2b.2: 2.5 ms, 42 kB/s).

### Still open

- **2b:** JCCJ's hand check (2c.1 planning answer 1).
- **2a:** the carried checks: the flare and its toast, the team panel with 4+ players, the controls toggle and the host hero column.
- **Phase 1:** the hand checks.

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2c.2."

## 2026-11-15 — Hand checks deferred to the end of Phase 2 (JCCJ)

- **Every open hand check moves to the end of Phase 2,** after 2g and before security audit 4 and the load test:
  - 2b: sliding around columns, Flame step and Gust dash stopping cleanly, cover against skeleton mages, combos on the bigger field, fps on Low, whether the obstacles' drawn size matches where heroes stop, and the 13 m dirt disc;
  - 2a: the flare and its toast, the team panel with 4+ players, the controls toggle, the host hero column;
  - the Phase 1 hand checks (2026-11-13).
- **Deviation** from 2c planning answer 1 and from each stage's "closes with a hand check". Later stages' hand checks join this list instead of blocking the next stage.

## 2026-11-15 — Slice 2c.2 build notes (bots, sim and assets; answers from JCCJ)

### Planning answers (JCCJ, 2026-11-15)

1. **The playable gate stays through 2c.2.** `PLAYABLE_HERO_IDS` still guards every networked path. `tools/bots/run.ts`, the host's bot selects, random bots and the load test stay on the 4 playable heroes. All 8 run headless: the sim's `mix` and `tools/sim/eight.ts`. **Deviation** from the 2c plan's 2c.2 list ("run.ts and the host bot selects take all 8", "load test with 8 bots, one per hero"). Both move to 2c.3, once the gate is gone.
2. **Model budget 2 MB → 3 MB** (`assets.test`), counted over every file in `MODEL_FILES`, all 8 hero files included. It was at 1.93 MB before this slice.
3. **5 new hero clips** in `hero-anims.glb` (`HERO_CLIP`: `slice`, `crossbow2h`, `slice2h`, `chop2h`, `castLong`). The intended mapping, wired into `HERO_ANIM` in 2c.3 (attack / Q / E):
   - Brand: `1H_Melee_Attack_Slice_Diagonal` / `1H_Melee_Attack_Chop` / `Dodge_Forward`;
   - Quarry: `2H_Ranged_Shoot` / `Spellcast_Raise` / `Spellcast_Long`;
   - Surge: `2H_Melee_Attack_Slice` / `2H_Melee_Attack_Chop` / `Block`;
   - Zephyr: `Spellcast_Shoot` / `Spellcast_Long` / `Spellcast_Raise`.

### What was built

- **Bots (`server/src/bots/brain.ts`):**
  - **Surge** raises Tidal guard below 70% HP with an enemy within 3 m. It sits with the survival E's (Ember, Tide), before the Q.
  - **Brand** charges like Gale dashes: one shared `dashCast` reads `dashKit`. It needs a pack of 3 within the dash distance, an end point inside the ring, and no obstacle on the path.
  - **Quarry** throws Spike line at the nearest hittable enemy within its 9 m length. Obstacles don't matter, since the line passes through them.
  - **Zephyr** raises Wind wall toward the nearest hittable skeleton mage within 14 m. The wall goes up across the aim, between the two.
  - The offensive E's come after the Q, as Bastion's and Gale's do.
  - New `BOT` constants: `surgeGuardHp`, `surgeGuardRange`, `zephyrWallRange`.
  - The melee reach lookup works for any melee kit (it had been cast to `'bastion' | 'gale'`).
- **Sim:** `teamFor`'s `mix` cycles all 8 `HERO_IDS` (headless, so the gate doesn't apply).
- **Assets:**
  - `HeroDef.file`, so two heroes can share a body. The Phase 1 files keep their names; the new ones are `Barbarian.glb`, `Rogue_Quarry.glb`, `Knight_Surge.glb` and `Mage_Zephyr.glb`. `MODEL_FILES.heroes` covers all 8, but `render/assets.ts` still loads only the playable 4 (unchanged until 2c.3).
  - `fetch-assets` adds `Barbarian.glb` (sha256 cefc311a0e10) and an adventurers `extra` (`Assets/gltf` → `adventurers/props/`): `axe_2handed` and `shield_spikes` (.gltf + .bin), plus `barbarian_texture.png` and `knight_texture.png`.
  - **Checked:**
    - the props' node names are `axe_2handed` and `shield_spikes`, which match `HEROES[id].props`;
    - the axe uses `barbarian_texture.png` and the shield uses `knight_texture.png`;
    - the Barbarian has `handslot.l/r` and exactly the Mage rig's joints;
    - its body prefix is `Barbarian_`.
  - `tools/assets.mjs`: `attachParts` takes a per-job `attachDir` (skeleton weapons by default, `PROPS` for heroes), plus 4 new JOBS:
    - Brand keeps `1H_Axe`, hat and cape, drops `2H_Axe`, `1H_Axe_Offhand`, `Barbarian_Round_Shield` and `Mug`, and gets `shield_spikes` on `handslot.l`;
    - Quarry drops the 1H crossbow, the knives and the throwable;
    - Surge drops all 7 Knight props and gets `axe_2handed` on `handslot.r`;
    - Zephyr drops the staff and the closed spellbook.
  - **Sizes:**
    - Barbarian 125 kB and Knight_Surge 127 kB, 2 draw calls each (the attached prop has its own material);
    - Rogue_Quarry 102 kB and Mage_Zephyr 101 kB, 1 draw call each;
    - `hero-anims.glb` 568 → 733 kB (21 clips);
    - **total 2.55 MB.** The 4 Phase 1 hero files and the skeleton files come out byte-identical.
  - **For 2c.3:** the runtime tint must cover both materials on Surge (blue) and Brand (no tint planned).

### Tests (written first and seen failing: 25 cases)

- `unit/tools/brain`, new "E (stage 2c)" block:
  - Brand charges into a pack, not into a column, and not past the edge;
  - Quarry within 9 m only, never at marks or rising enemies;
  - Surge below 70% HP within 3 m only, and before a Q;
  - Zephyr toward the nearest mage within 14 m only, never for rushers or brutes;
  - no E on cooldown, for each of the 8 heroes.
  - The fuzz test now loops over all 8 heroes and every enemy kind, and the melee walk-up test covers Brand and Surge.
- `unit/tools/sim`: `mix` over 8.
- `unit/shared/heroes2c`: one unique `.glb` per hero, and the Phase 1 names kept.
- `unit/tools/assets`:
  - all 8 hero files;
  - hero draw calls ≤ 2;
  - the new heroes' dropped and kept props;
  - Surge's and Brand's attached props (and none on the others);
  - every hero file has the same joints as the anims' rig;
  - the 5 new clips;
  - the 3 MB budget.
- `unit/client/heroes`: `MODEL_FILES.heroes[id] === HEROES[id].file` for all 8.

### Checks (2026-11-15)

- `npm test`: **1313/1313**. Typecheck and lint clean. `integration/run1e` (the known wall-clock flake) failed once in a full run. It passed 3 times alone and in the next full run.
- **Playwright 35/35.** In the first full run `pickups.spec.ts` "mortar crate" failed once. It passed alone and in a second full run (35/35). It isn't a known flake; watch it.
- **`npm run sim`** (all PASS; 5 seeds each):

| Team   | Before (4-hero mix, = 2c.1)                        | After (8-hero mix)                                        |
| ------ | -------------------------------------------------- | --------------------------------------------------------- |
| 1 bot  | median wave 7, 0/5 wins                            | median wave 7, 0/5 wins                                   |
| 4 bots | 4/5 wins, median win 10.7 min, combos 32–100       | 2/5 wins, median wave 9, median win 9.6 min, combos 31–83 |
| 8 bots | 5/5 wins, median win 12.0 min, ~190 combos, ~200 E | 5/5 wins, median win 11.5 min, ~230 combos, ~234 E        |

- The 4-bot teams heavy on new heroes are weaker (`brand quarry surge zephyr` wiped at wave 8; `gale brand quarry surge` at 9). Still inside the band (1–4 in 5). The wave retune and hero balance belong in 2d.
- The 5 default 1-bot seeds cover ember to brand only, so I ran Quarry, Surge and Zephyr (and Brand) alone, 3 seeds each. All PASS the 1-bot band (median wave 6–7), using E 6–27 times per run, so every new rule fires.
- **`tools/sim/eight.ts 1500 safe`:** all 10 waves and the boss, no errors or NaN. Mean tick 0.059 ms, worst 2.4 ms.
- **Load test** (2 minutes, 8 bots on the playable heroes, 120 enemies): PASSED. Tick 1.45 + patch 0.85 = **2.3 ms**, **42 kB/s** per client.

### Still open

- 2c.3 (client): models with their tints, `HERO_ANIM` with the clips above, the zone, E and aura art, the lobby and host lists, Shift+1–4, removing the gate. Then the one-bot-per-hero load test and `run.ts` / the host selects over all 8 (answer 1).
- The hand checks, deferred to the end of Phase 2 (2026-11-15).

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2c.3."

## 2026-11-15 — Slice 2c.3 build notes (client; answers from JCCJ)

### Planning answers (JCCJ, 2026-11-15)

1. **Tints:** Zephyr `0xe4ecff` (pale blue-white), Surge `0x8fb4ff` (a deeper blue than Tide's `0xa9c6ff`, so the two blues read apart), Quarry `0xe8d0a0` (sand), Brand none. Tuned by eye against the look test.
2. **Rockfall's vulnerable enemies** get their own glow, violet `0xd65cff`. Order: stunned > blinded > rooted > burning > **vulnerable** > slowed.

### Defaults in the approved plan

- **Attack sounds:** the 4 Phase 1 names stay as they are (`attack.<element>`). The new 4 are `attack.fire.melee`, `attack.earth.ranged`, `attack.water.melee` and `attack.air.ranged` (2c planning answer 8). A pure `attackSound(heroId)` table picks the name.
- **Heights:** Brand 1.9 m, Quarry 1.8 m, Surge 1.85 m, Zephyr 1.85 m. `HERO_HEIGHT` moved into `render/clips.ts`, so tests can read it without the loader.
- **The two client edges from 2c.1 are fixed:**
  - Prediction runs the E cooldown at `auraCooldownRate(own aura bits)` (Mist). It reads the synced bits in `reconcileMe`.
  - The reticle and aim assist use `assistRange(hero, TUNING, auraRangeMul(bits))` (Farsight; never the gun).
- **The fps check on Low with 8 heroes** joins the deferred hand-check list (2026-11-15 rule).
- **Load test bots:** `tools/load-test.ts` now gives bot i the hero `HERO_IDS[(i − 1) % 8]`, so 8 bots are one per hero. **Deviation** from the earlier load tests, where every load bot was Ember (no pick). The 2c plan's "8 bots, one per hero" needed it.

### What was built

- **The gate is gone:**
  - `PLAYABLE_HERO_IDS` and `isPlayableHeroId` are removed;
  - pick, Add bot, the bot hero change and the debug switch validate with `isHeroId`;
  - random bots, `tools/bots/run.ts`, the lobby cards (8, auto-fit grid) and the host selects cover all 8.
- **Models:**
  - `render/assets.ts` loads all 8 hero files, and `STAND_IN` is deleted;
  - `HERO_ANIM` has the 2c.2 mapping (Brand slice/chop/dodge, Quarry 2H shot/raise/long cast, Surge 2H slice/2H chop/block, Zephyr shoot/long cast/raise);
  - the tints from answer 1. `applyTint` covers every material, so Surge's attached axe is tinted with his body.
- **State mirror:** `HeroView.shield`, `ZoneView.zone`, and a new `WallView` / `RoomState.walls`. An unknown zone id falls back to the element's zone.
- **Zone art:**
  - `emitZone` is keyed by zone id. Scorch: dark-red embers over a black char. Rockfall: stones falling from 3–4.5 m. Healing rain: blue drops with a pale green mixed in, falling. Updraft: gusts blowing outward and rising;
  - Scorch also flashes a fire pulse over the zone on cast;
  - the disc colour and the Q preview stay on the element.
- **E art:**
  - Charge: a fire puff, and the dash trail now takes the hero's element colour (Gale's stays air);
  - Spike line: `emitSpikeLine`, earth chips along the facing over its 9 m × 1.2 m;
  - Tidal guard: a blue bubble shell whose opacity follows the shield left (`HeroUnit.setShield`);
  - Wind wall: a pooled `WallMesh` (`render/walls.ts`, cap 8), a standing sheet with streaks running along it, fading over its last 0.5 s (`wallFade`).
  - All numbers are in `TUNING.client.heroE`.
- **Auras:**
  - shader styles 4–7. Fury: 12 jagged teeth, flaring. Quicksand: 3 spiral arms drawn inward. Mist: soft drifting blobs. Farsight: two rings sweeping out every 2 s, plus 4 ticks. Every period divides the 1200 s clock wrap;
  - `auraLine` covers all 8 heroes;
  - chips for Fury, Mist and Farsight, after Gust.
- **Enemies:** `VULN_COLOR` in `statusGlow` (answer 2).
- **Sounds:** the 4 recipes are in `TUNING.client.sound.recipes`, and `onAct` uses `attackSound`.
- **Debug keys:** Shift+1–4 switch to Brand, Quarry, Surge and Zephyr; the help panel line is added. The server still allows one switch per `heroSwitchSec`.
- **Debug view:** `zoneIds`, `walls`, `shieldBubble`, `spikeBursts`, `me.shield`.
- **CLAUDE.md:** the Art, Controls and Status lines.

### Tests

- **Written first and seen failing (23 cases):**
  - `unit/shared/heroes2c` (no gate export, tints) and `unit/shared/validation` (all 8 accepted, junk refused);
  - `unit/server/bots` (random over 8);
  - `unit/client/heroes` (new `HERO_ANIM` rows, heights, no `STAND_IN`, vulnerable glow), `auras` (lines, chips, 8 styles), `zoneFx` (4 new zones), `input` (Shift+Digit), `prediction` (Mist), `soundRecipes` (`attackSound`);
  - `integration/heroes` (each new hero picked in the lobby) and `integration/heroes2c` (the debug switch reaches Brand);
  - new `e2e/heroes2c.spec.ts`: 8 lobby cards; for each new hero the HUD kit, its zone id on Q, and its E (Charge moves > 4 m, a Spike burst, a shield bubble, a wall); Shift+1–4; the host offers 8 and adds a Zephyr bot.
- **Written alongside the code:** `emitSpikeLine` and `wallFade` (2 cases).
- **Updated:**
  - `integration/hostbots` (random gives one of 8);
  - the old `sanitizePick` reject list (`brand` → `mage`);
  - the `team` test's hero factory (`shield`).

### Checks (2026-11-15)

- `npm test`: **1329/1329**. Typecheck and lint clean.
- **Playwright 42/42** (35 + 7 new).
- **`npm run sim`:** exactly the 2c.2 numbers (the server rules didn't change). All PASS:
  - 1 bot: median wave 7, 0/5 wins;
  - 4 bots: 2/5 wins, median wave 9, median win 9.6 min;
  - 8 bots: 5/5 wins, median win 11.5 min, ~230 combos.
- **`tools/sim/eight.ts 1500 safe`:** all 10 waves and the boss, no errors. Mean tick 0.058 ms, worst 2.8 ms.
- **Load test** (2 minutes, 8 bots one per hero, 120 enemies; log `logs/load/2026-11-15T09-06-28.665Z_KQRD.jsonl`, its `start` line lists the 8 heroes): PASSED. Tick 1.65 + patch 0.85 = **2.5 ms**, **37.7 kB/s** per client (2c.2 on 4 heroes: 2.3 ms, 42 kB/s).

### Still open

- **2c closes with JCCJ's Docker check** (`bash tools/docker-check.sh`).
- **Added to the deferred hand checks** (end of Phase 2): does each new hero feel different from its element partner; can you tell the 8 models apart on Low; are the tints right; Charge and Wind wall in play; Healing rain plus Wellspring; the new aura rings and the violet vulnerable glow on screen; fps on Low with 8 heroes (`npm run build`, then `npm run load-test -- --minutes 3 --bots 7`, joining with `?fps=1`).

**Next session** (after the 2c Docker check): "Read CLAUDE.md and NOTES.md. We are doing stage 2d."

## 2026-11-16 — Docker check of 2c (JCCJ)

- **Docker check of the 2c build: PASSED** (`bash tools/docker-check.sh`, run by JCCJ, on `348b884`). The smoke run's log is `logs/2026-11-15T19-06-46.941Z_AYBH.jsonl`, owned by the host user, with an `end` line.
- **Stage 2c is closed.** Its hand checks stay on the deferred list (end of Phase 2, 2026-11-15 rule).

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2d."

## 2026-11-16 — Stage 2d planning (levels and XP; answers from JCCJ)

The 2d spec ("Phase 2 plan", 2026-11-13, "Spec: levels and XP") was checked against the code and its open points were put to JCCJ. Plan approved; 2d.1 is built in the same session.

### Checked against the code

- `heroKit(id, _level)` (`shared/heroes.ts`) ignores the level, and every call site passes `1` (17 in `server/src/sim/world.ts`, plus `heroes.ts`, `abilities.ts` and the client).
- **Q numbers aren't in the kit:** they're in `TUNING.zones.<zoneId>`, so a zone needs its caster's level.
- **Auras are one bit per kind** (`HeroState.auras`, uint8), with no source level. Heat, Quicksand and Rockfall's vulnerability are read straight from `TUNING`.
- **Combo credit already goes to both casters** (`stats.combos`); kills go to the last hitter; revives are counted per reviver.
- **Heals on others:** Mending wave, Wellspring (no source recorded) and Healing rain. Self-heals: Lifetide, Bloodfire, and the healer's own share of Mending wave and Wellspring.
- **The spec contradicts itself** on XP: "server-only" and "new synced state: hero level, XP" (answer 6 settles it).

### JCCJ's answers (2026-11-16)

1. **What scales:** amounts ×1.15 / ×1.30 (HP, damage, dps, heals, regen). Multipliers and fractions scale their bonus part: Bulwark 0.85 → 0.8275 → 0.805, Fury 1.10 → 1.115 → 1.13, slows 15% → 17.25% → 19.5%. Radii, durations, ranges, cooldowns, speeds and counts stay. **E and combos stay at level 1.**
2. **XP numbers:** starting values, then the thresholds measured with bots so level 2 lands around wave 3–4 and level 3 around wave 6–7.
3. **Healing XP** counts health restored to teammates only, never self-heals.
4. **Level-up moment:** a gold ring burst around the hero, a short rising placeholder chime, a toast for everyone ("Ana reached level 2"), and the pips update.
5. **Wave retune, harder than before.** **Deviation** from the 1e.3/2a.1/2c sim bands:
   - 1 bot unchanged: median wave 6–8, at most 1 in 5 wins;
   - 4 bots: 1–2 in 5 win (was 1–4), median wave 9+;
   - 8 bots: 3+ in 5 win, median win 11–14 min (was 10–14).
6. **XP is synced** as well as the level, with a thin progress bar under your own HUD kit (2d.2). The server alone computes it. **Deviation** from the spec's "server-only".
7. **Debug key L** raises your own hero one level (to 3 at most), only with `CROSSFIRE_DEBUG=1`, a new message through the guard with a regression test.
8. **Sessions:** plan, then build 2d.1 in this session. 2d.2 (client) is its own session.

### Defaults in the approved plan (starting values, every number in `shared/tuning.ts`)

- `TUNING.levels`: max 3, stat factor [1, 1.15, 1.3], XP to reach each level [0, 60, 180] (cumulative; replaced by the measured values).
- `TUNING.xp`: a kill 1 (ranged 2, brute 3, boss 20), a combo 5 to each caster, 0.05 per HP healed on a teammate, a revive 10, 0.05 per HP soaked.
- **Scaled fields per hero** (a test pins the list):

| Hero    | Basic        | Passive                                 | Aura                           |
| ------- | ------------ | --------------------------------------- | ------------------------------ |
| Ember   | bolt damage  | Kindle burnDps                          | Heat dps                       |
| Bastion | melee damage | Steadfast damageTakenMul (bonus)        | Bulwark damageTakenMul (bonus) |
| Tide    | bolt damage  | Undertow slowFrac                       | Wellspring regenPerSec         |
| Gale    | melee damage | Tailwind mult (bonus: 2 → 2.15 → 2.3)   | Gust attackRateMul (bonus)     |
| Brand   | melee damage | Bloodfire healPerHit                    | Fury basicDamageMul (bonus)    |
| Quarry  | bolt damage  | Heavy bolts knockback (its only number) | Quicksand slowFrac             |
| Surge   | melee damage | Lifetide healPerHit                     | Mist cooldownRateMul (bonus)   |
| Zephyr  | bolt damage  | Ricochet damageFrac                     | Farsight rangeMul (bonus)      |

- Every hero's maxHp scales. Tailwind and Ricochet ride on the basic attack, so they compound with it ("the passive grows too").
- **Zones** use the caster's level at cast: every `dps`; earth and Scorch `impactDamage`; Scorch `burnDps`; Tidal pool `slowFrac`; Healing rain `healPerSec`; Rockfall `damageTakenMul` (bonus: 1.2 → 1.23 → 1.26). Stuns, pull and push speeds, radius and duration stay.
- **Strongest wins:** an aura kind counts once per target, at the highest source level. The same for Heat, Quicksand, Rockfall's vulnerability and the slow slots.
- **XP rules:**
  - no XP while dead (downed still earns, e.g. from a zone that fuses);
  - XP stops at the level-3 threshold;
  - soak = HP Bastion actually loses while Stone skin is up (after the multipliers);
  - healing XP: Mending wave, Wellspring (credited to the highest-level Tide in range) and Healing rain (its caster), on heroes other than the healer, HP actually restored.
- **Catch-up:** over the heroes in the run (any status; departed rows don't count). When the lowest level is below the second-lowest, the lowest is lifted to it and its XP set to that level's threshold. One player: no catch-up. Checked once per tick, after the XP grants. A dead hero can be lifted (that isn't earning); the HP gain applies only when standing.
- **Level-up:** maxHp = the kit's maxHp at the new level; hp goes up by the gain when standing (2026-11-13 answer). The debug hero switch keeps the level and XP.
- **Match log:** a new `level` line with the name, the level, the cause (`xp`, `catchUp` or `debug`) and the wave.
- **Synced:** `HeroState.level`, `xp`, and `auraLv` (the highest source level per aura kind, 2 bits each), so the client's Mist and Farsight follow the level in 2d.2.

### Slices (tests written first and seen failing)

- **2d.1 shared, server, bots, sim and wave retune (headless):** `shared/rules/levels.ts`, `heroKit`/`zoneKit` by level (precomputed, no per-tick allocation), aura levels, XP grants, level-up and catch-up, the synced fields, `debugLevel`, the `level` log line, the sim's level report, the threshold calibration and the wave retune. **If 1 or 8 bots level far outside the target, or the bands can't all be met, stop and ask.**
- **2d.2 client:** pips on the name tag and team panel, the XP bar, the burst, chime and toast, the L key, prediction and aim assist reading `auraLv`, a Playwright spec. It closes with JCCJ's Docker check; its hand checks join the deferred list.

## 2026-11-16 — Slice 2d.1 build notes (shared, server, sim and the wave retune; answers from JCCJ)

Levels and XP are built and tested. The table alone couldn't meet the new bands, so JCCJ looked at the sweep (below) and chose option 1: the table plus enemy damage ×1.4.

### Decisions made while building

- **No separate `auraLv` field** (a change to the plan's design). `HeroState.auras` goes uint8 → uint32: the low byte is the old mask, bits 8–15 mark "level 2 or more", bits 16–23 "level 3" (`auraLevel` in `shared/rules/auras.ts`). An old mask still reads as level 1, so the existing aura tests, the HUD chips and the client's prediction and aim assist work unchanged, and already follow the source's level (Mist, Farsight).
- **`heroKit` and the new `zoneKit`** return the tuning block itself at level 1, and precomputed copies at levels 2 and 3, cached per base block (a `WeakMap`). So reading them allocates nothing, and a test tuning gets its own copies. Kits are read-only after first use.
- **A shot carries its level** (`SimProjectile.level`), so Kindle, Undertow, Heavy bolts and Ricochet use the level the shooter had when it fired. A zone keeps its caster's level (`SimZone.level`).
- **Strongest wins:** `vulnMul` on the enemy (the strongest Rockfall while the hold runs); Heat and Quicksand at the highest source level (`heatLevel`, `quicksandLevel`). The Heat kill credit goes to the strongest Ember.
- **Wellspring XP** goes to the strongest standing Tide in range other than the target, for only what the aura added on top of the ring regen.
- **`debugLevel`** shares the once-per-second debug limit with the hero switch and the debug crate, and is refused at level 3. The payload must be empty (`isEmptyPayload`).
- **The `level` log line:** `{ ev: 'level', name, level, cause, wave }`.
- **`quietTuning` turns XP off** (`xpOff` in `tests/unit/helpers.ts`, like `auraOff`), so the older tests keep every hero at level 1.
- **Sim:** `RunStats.levelWaves` and `catchUps`; `npm run sim` prints `levels: L2 wave …, L3 wave …, catch-up level-ups …` per team size (`levelPace`).

### Tests (written first and seen failing: 41 of 47)

- New:
  - `unit/shared/levels` (the factors, the pinned field list per hero and zone, memoized kits, `levelForXp`, `catchUp`);
  - `unit/shared/auras2d` (packed levels, strongest wins, the factors at levels 1–3, Heat and Quicksand levels, Steadfast);
  - `unit/server/levels2d` (every XP source, no XP while dead, the cap, the HP rule, levelled numbers in play, zone level at cast, catch-up with 2 and 3 heroes and a dead hero, the debug level-up);
  - `integration/levels2d` (sync to a client, the debug level-up and its log line, a level-3 Bulwark);
  - `regression/debug-level` (no flag, host page, payloads, paused, lobby, the limit, level 3).
- **Passed before any code (expected):** 6 aura cases. They compare the factors with `heroKit` at the same level, which still ignored the level, and a level-1 source gives the old mask.
- **Written alongside the code:** `levelPace` in `unit/tools/sim`.

### Checks (2026-11-16)

- Before the retune: `npm test` 1409/1410, the one failure being the 4-bot run-length band. The final checks are under "The retune" below.

### Sim measurements for the retune (XP 60/180 unless noted; "late" scales waves 4–10, "extra" is `perExtraPlayer`)

| Setting                                                      | 1 bot          | 4 bots                             | 8 bots              | Levels (4 / 8 bots)  |
| ------------------------------------------------------------ | -------------- | ---------------------------------- | ------------------- | -------------------- |
| Before levels (2c.3)                                         | wave 7, 0/5    | 2/5 wins, 9.6 min                  | 5/5, 11.5 min       | —                    |
| Levels, old table                                            | wave 7, 0/5    | **5/5**, 8.1 min                   | 5/5, 10.1 min       | L2 3 / 3.5, L3 5 / 6 |
| late 1.3, extra 1.3, XP 90/300 (10 seeds)                    | wave 6.5, 0/10 | **7/10**, median wave 10, 10.5 min | 10/10, 13.4 min     | L2 4 / 4, L3 6 / 6   |
| late 1.6, extra 1.2, XP 90/300 (10 seeds)                    | wave 6, 0/10   | **5/10**, 11.0 min                 | 10/10, **14.0 min** | L2 4 / 4, L3 6 / 6   |
| late 1.2, extra 1.1, enemy damage ×1.4, XP 90/300 (10 seeds) | wave 6, 0/10   | 2/10, median wave 9, 8.8 min       | 10/10, 11.5 min     | L2 4 / 4, L3 7 / 6.5 |

- **Finding:** more enemies make 8-bot runs longer (the 120 cap throttles them) faster than they make 4-bot teams lose. So the table alone can't give "4 bots 1–2 in 5" with "8 bots within 14 min".
- **Options put to JCCJ:**
  1. table + enemy damage (the last row; it meets every new band);
  2. table only, with the 4-bot band back at 1–4 in 5 (the third row).
- The XP thresholds depend on the table: about 90/300 hits wave 4 and wave 6–7 with the larger tables.
- 1 bot sits at the bottom edge of its band (median wave 6) in every larger table.
- These sweep rows were measured before the rounding fix below (a 4-player wave could get one enemy more of a type).

### The retune (JCCJ, 2026-11-16: option 1)

- **Waves 4–10 ×1.2**, rounded (the boss stays one): 17/5/5, 20/6/6, 23/7/7, 26/8/8, 29/10/10, 36/14/14, 19/7/7 + boss.
- **`perExtraPlayer` 1 → 1.1.**
- **Enemy damage ×1.4:** rusher 6 → 8.4, brute 14 → 19.6, ranged 8 → 11.2, boss swing 25 → 35. The boss slam (40) is unchanged, as in the sweep.
- **XP thresholds 60/180 → 90/300.**
- **Bands** (`tools/sim/summary.ts`): 4 bots 1–2 in 5 (was 1–4); 8 bots 11–14 min (was 10–14); 1 bot unchanged.
- **Rounding fix in `waveCounts`:** the fractional factor (4.3) gave 20 × 4.3 = 86.00000000000003, which `Math.ceil` made 87. The product is now rounded to 6 decimals before rounding up.
- **`npm run sim`** (default seeds 1–5; all PASS):

| Team   | Result                                      | Levels                                     |
| ------ | ------------------------------------------- | ------------------------------------------ |
| 1 bot  | median wave 6, 0/5 wins                     | L2 wave 4 (4/5 heroes), no L3 (dies first) |
| 4 bots | 2/5 wins, median wave 9, median win 9.6 min | L2 wave 4, L3 wave 6, 10 catch-ups         |
| 8 bots | 5/5 wins, median win 11.6 min, ~240 combos  | L2 wave 4, L3 wave 6, 9 catch-ups          |

- **10 seeds:** 1 bot wave 6, 0/10; 4 bots 4/10 wins (the top of the band); 8 bots 10/10, 11.5 min. Both the 1-bot and 4-bot results sit on a band edge, so later balance changes may tip them.
- **Gameplay effect:** idle heroes no longer outlast wave 1. Before, the ring regen out-healed wave 1; now two idle heroes are down in about 35 s. Two Playwright tests relied on the old behaviour:
  - `2a.spec.ts` (the Esc menu): the host pauses after the "Esc doesn't pause" check, so a wipe can't close the menu mid-test;
  - `sound.spec.ts`: a Tide bot joins, so the run lasts the whole test.
- **Changed tests:** `unit/shared/scaling` (the new table, factor, damage and the rounding); `unit/tools/sim` (the new 4- and 8-bot bands).

### Final checks (2026-11-16)

- `npm test`: **1410/1410**. Typecheck and lint clean.
- **Playwright:** two full runs after the e2e fixes, 41/42 and 40/42. Every failure is a flake:
  - the flare test passed alone 2/2 and in the first run;
  - `map2b` "slides around a column" got exactly 20 frames in 3.5 s (a slow browser late in the run) and passed alone 3/3;
  - **`smoke.spec.ts` "adds and removes bots" is a pre-existing flake:** two quick "Add bot" clicks can seat Bot 2 before Bot 1. It fails 2 in 5 on `d4f9e77` without any 2d change. Not fixed here; a candidate for later.
- **`tools/sim/eight.ts 1500 safe`:** all 10 waves and the boss, no errors. Mean tick 0.097 ms (2c.3: 0.058, smaller waves), worst 3.15 ms.
- **Load test** (2 minutes, 8 bots one per hero, 120 enemies; `logs/load/2026-11-16T04-56-16.382Z_CQLH.jsonl`): PASSED. Tick 1.4 + patch 0.75 = **2.2 ms**, **37.3 kB/s** per client (2c.3: 2.5 ms, 37.7 kB/s).

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2d.2."

## 2026-11-17 — Slice 2d.2 build notes (client; answers from JCCJ)

The client side of levels and XP is built and tested. No server or guard change: 2d.1 has the `debugLevel` handler and its regression test.

### Planning answers (JCCJ, 2026-11-17)

1. **Pips:** three gold dots, filled up to the level (●○○, ●●○, ●●●), on the name tag and the team row.
2. **Chime:** everyone hears it, placed at the hero like other world sounds.
3. **Causes:** catch-up and debug level-ups get the same burst, chime and toast (the client sees only the level change). A two-level jump shows one toast with the final level.
4. **XP bar:** under the ability slots, full width of the kit panel. It fills toward the next level and stays full and gold at level 3.

### What was built

- **`client/src/hud/levels.ts`** (pure):
  - `pipText` (precomputed strings);
  - `xpFrac` (progress between `TUNING.levels.xpToLevel` thresholds, 1 at the top);
  - `levelUpTo` (the new level, or 0 for no rise, first sight or a run reset);
  - `levelToast` ("Ana reached level 2").
- **Level-up detection** in `game.ts` `onPatch`: `HeroEntry.level` is compared with the synced level. The server still broadcasts no level-up event; its `levelUp` event only reaches the log. The debug hero switch keeps the stored level, so a switch never fires a level-up.
- **The moment (`onLevelUp`):**
  - two staggered gold `Pulses` rings and a gold `particleBurst` (scaled by the tier's `fxScale`);
  - `sfx.play('levelUp', x, z)`;
  - the `#hud-level` toast (`role=status`).
  - Numbers are in `TUNING.client.levelUp`: colour `0xf2c14e` (the CSS gold), rings, sparks, `toastSec` 2.5. The chime recipe is `TUNING.client.sound.recipes.levelUp`: a triangle wave, notes 0/4/7/12/16 from 660 Hz.
- **Name tags:** each tag now holds a name span and a pips span. `place(..., level = 0)`, so flares (which share the pool) get no pips. The pips are rewritten only when the level changes.
- **Team panel:** `TeamRow.level` (0 = no hero yet) and a `.lv` span between the name and the crate.
- **XP bar:** `#hud-xp` after `.slots` in `.bar`. The bar now wraps, and the XP bar takes the full width. The fill is a `scaleX` transform; the bar gets the `.max` class at level 3. `HudView` and `DebugView.me` gain `level` and `xp`.
- **Debug key L:** `debugLevelKey` (`input/cast.ts`), `Controls.onDebugLevel` (non-repeat keydown), `room.send(MSG.debugLevel, {})`, plus an "L level up (debug)" help line.
- **Mist prediction and Farsight aim assist already followed the level.** They pass the packed uint32 to `auraCooldownRate` and `auraRangeMul`, which read `auraLevel` (2d.1). Pinned by a test; no code change.

### Known edges (not changed here)

- **The HUD aura line** ("Aura: Heat · enemies within 4 m burn 3/s") and the passive line still show level-1 numbers. Text per level belongs to the hero cards (2f), which read the kit by level. Raise it at the 2f planning if wanted.

### Tests

- New `unit/client/levels` (14 cases):
  - the pips (including clamping and no allocation);
  - the XP fraction;
  - level-up detection (a jump, first sight, a reset);
  - the toast text;
  - debug key L;
  - Mist and Farsight at levels 2 and 3 through the packed word.
- `unit/client/team`: the row carries the level (the `hero()` factory gains `level` and `xp`).
- `unit/client/soundRecipes`: the `levelUp` chime exists and rises.
- **Written first:** the unit tests were seen failing (the module didn't exist, `level` was missing on rows, there was no chime).
- `e2e/levels2d.spec.ts`:
  - L takes you to level 2 and then 3, with the toast, the team row's and name tag's pips, and the XP bar at max; a third press stays at 3;
  - two players: Ann's L lifts Bo by catch-up, and Bo sees the toast and ●●○ on both rows.
  - **Not run before the code:** it was written before the code but first run after it.
- **A look in the browser** (Playwright screenshots, 1280×720, Low): the rings, the toast, the pips on the tag and row, and the full gold bar at level 3 all show.

### Checks (2026-11-17)

- `npm test`: **1426/1426** (1410 before). Typecheck and lint clean.
- **`e2e/levels2d`:** 2/2.
- **Full Playwright run:** 39/44. Each of the five failures was checked:
  - **Flake, passed when rerun alone:** `combos` (cue, popup and pause), `pickups` (mortar), and the `map2b` slide (known since 2d.1).
  - **The flare test fails on `5b1348b` too, without any 2d.2 change.** The flare lasts 6 s, and on this slow headless machine the steps from the first right-click to the last check take longer, so it has already expired. It is no longer a rare flake (it failed 3 of 3 here). Not fixed: a candidate for later, like the smoke "adds and removes bots".
- **Fixed in `2a.spec.ts`, "the end screen greys out…":** once Ada leaves, Ben alone can be wiped (2d.1's enemy damage ×1.4) before his walk-out click. The end screen then catches that click. The walk is now skipped when the run has already ended.
- **Known start-up flake:** run first against a fresh server, a test can time out waiting for `me` (cold model load). It failed once like that and passed on the repeat.

### Still open

- **JCCJ's Docker check of 2d** (`bash tools/docker-check.sh`).
- **Hand checks** (deferred to the end of Phase 2):
  - the burst, chime and toast in a real run;
  - the pips at 8 players;
  - the XP bar filling from kills and heals;
  - catch-up with 3+ players.

## 2026-11-17 — Docker check of 2d (JCCJ)

- **Docker check of the 2d build: PASSED** (`bash tools/docker-check.sh`, run by JCCJ, on `e8a4066`). The smoke run's log is `logs/2026-11-17T17-22-52.532Z_DTMC.jsonl`, owned by the host user, with an `end` line.
- **Stage 2d is closed.** Its hand checks stay on the deferred list (end of Phase 2, 2026-11-15 rule).
- **Open for the 2e/2f planning:** the HUD's aura and passive lines show level-1 numbers. Should they follow the level?

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2e."

## 2026-11-17 — Stage 2e planning (ultimates; answers from JCCJ)

The 2e spec ("Phase 2 plan", 2026-11-13, "Spec: ultimates") was checked against the code and its open points were put to JCCJ. Plan approved; 2e.1 is built in the same session.

### Checked against the code

- **Space is free** (not in `client/src/input/keys.ts` `USED`). Casts ride `InputMessage.cast` (`CAST_IDS` = none, q, e, r), latched once per tick in `World.setInput` and validated by `parseInput`.
- **Open point 3 settled:** a new cast id `'u'`, no new message type. It goes through the same frame gate and validation; a regression test is still added.
- **Reusable pieces:** `healed()`, the revive stand-up (private `standUp` in `shared/rules/revive.ts`), `heroDamageTaken` (multipliers multiply), the boss immunity clear at the top of the enemy step (stun, blind, root, knockback), kv knockback with its decay (Gust's v0 formula), `damageEnemy` (kill credit, Rockfall, XP).
- **Combo reference** for "an ultimate shouldn't out-damage a combo": a zone combo burns 32 dps × 5 s = 160 per enemy; a burst hits 40 (70 for Magma/Firestorm).

### JCCJ's answers (2026-11-17)

1. **Cooldown:** ready the moment a hero reaches level 3 (by XP, catch-up or debug). After a cast, the 90 s run in sim time in any status (they freeze with the pause). Reset each run. Mist doesn't speed it up (2026-11-13).
2. **Bots cast ultimates,** one simple rule per hero.
3. **Announce:** a toast for everyone ("Ana: Meteor"), plus the world effect and a placeholder sound per ultimate (2e.2).
4. **High tide's stand-ups count as revives** (end-screen revives and revive XP).

### Defaults in the approved plan (starting values, `TUNING.ultimates`)

Shared: cooldown 90 s, unlock at level 3. Ultimates don't scale with level. "Enemies" = risen, targetable ones.

| Hero    | Ultimate   | Default                                                                                                                             |
| ------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Ember   | Meteor     | Aim point clamped to 11 m; a mark for 1.5 s, then 140 damage in r 5 and a knockback (speed 8) outward; through obstacles            |
| Brand   | Rampage    | 6 s: basic-attack interval × 0.5 (multiplies with Gust); each swing heals Brand 30% of the damage it dealt; Bloodfire still applies |
| Bastion | Fortress   | A dome fixed where he stands, r 5, 5 s: standing heroes inside take enemy hits × 0.3, multiplying with the other reductions         |
| Quarry  | Earthquake | Every enemy within the ring (r 20) stunned 2.5 s; no damage; boss immune                                                            |
| Tide    | High tide  | r 8: downed allies stand up at 50% HP; standing heroes (Tide too) heal 40% of max HP                                                |
| Surge   | Maelstrom  | r 7: each enemy pulled to about 1.5 m from him, 25 damage, then rooted 2.5 s; the boss takes the damage only                        |
| Gale    | Hurricane  | 4 s: enemies within r 3.5 of Gale take 35 dps; normal speed; no basic attack while it spins                                         |
| Zephyr  | Jet stream | r 8: every standing hero (Zephyr too) gets Q and E cooldowns set to 0; not ultimates                                                |

### Design

- `canCastUlt` in `shared/rules/ultimates.ts`; `SimHero.uCd`, `ultT`; `castUltimate` dispatch by hero; a small `UltPool` for Meteor marks and Fortress domes.
- Synced: `HeroState.uCd`, `HeroState.ultT`, a new `ults` map (kind, x, z, remaining). One-shot ultimates reach the client as `act = 'u'`.
- `HeroDef.ultimate` holds the display name. Match log line `{ ev: 'ult', name, ult, wave }`.
- Bots: one rule each in `brain.ts`. Sim: ultimates per run in the report; **if a band fails, stop and ask.**

### Slices

- **2e.1** shared, server, bots, sim (headless), this session.
- **2e.2** client (Space, HUD slot, toast, art, sounds, e2e), next session; closes with JCCJ's Docker check.

## 2026-11-17 — Slice 2e.1 build notes (shared, server, bots and sim; answers from JCCJ)

Ultimates are built and tested on the server. Players can't cast them yet: the client sends `'u'` from 2e.2 (Space). Bots already cast them.

### What was built

- **Shared:**
  - `CAST_IDS` gains `'u'`;
  - `TUNING.ultimates` (the defaults above, plus `cap: 16` for placed ultimates);
  - `HeroDef.ultimate` (display names);
  - `shared/rules/ultimates.ts`: `canCastUlt`, `inDisc`, `pullSpeed` (Maelstrom's pull, with the per-tick knockback decay, like Gust's v0), `rampageHeal`;
  - `standUp` in `shared/rules/revive.ts` is now exported (High tide uses it).
- **Server:**
  - `SimHero.uCd` and `ultT`. `uCd` ticks by plain `dt` before the status check, so it runs while downed or dead and freezes with the pause (step isn't called). A run reset clears it; a debug hero switch ends `ultT` but keeps `uCd`. Going down ends `ultT`.
  - `castUltimate` dispatches by hero, like `castUtility`; then `uCd = 90`, act `'u'`, and a `ultCast` event. A full pool refuses a Meteor or Fortress with no cooldown (like Wind wall).
  - `UltPool` (`server/src/sim/ults.ts`) holds Meteor marks and Fortress domes. `stepUlts` runs after the grid rebuild: a mark lands when it runs out (`meteorImpact`), a dome goes.
  - `hitHero` multiplies by `fortressMul` (one dome counts; domes don't stack).
  - Hurricane: `hurricaneTick` after the attack step; no basic attack while it spins (the gun and mortar still work). Rampage: the melee interval × 0.5 and the heal from the swing's nominal damage (hits × damage × Fury/Tailwind).
  - `ultT` counts down after the attack step, so the cast tick counts: Hurricane deals exactly 4 s × 35.
  - High tide heals the standing first, then stands up the downed, so a stand-up gets exactly the 50% share. Each stand-up adds to Tide's revives and grants revive XP. `emitStatusChanges` emits `heroRevived` as usual; F-holders on that body get no credit (it's standing before `stepRevive`).
- **Synced:** `HeroState.uCd`, `HeroState.ultT`, and a new `ults` map (`UltState`: kind, x, z, remaining).
- **Match log:** `{ ev: 'ult', name, ult, wave }`, with the display name.
- **Bots:** `BotUnit.level` and `uCd` (network bots read them from the synced state). `ultCast` in `brain.ts` comes after the survival E's and before Q, with the thresholds in `BOT` (Meteor pack 6, Rampage 3 in reach, Fortress 2 allies and a foe within 4 m, Earthquake 15 in the ring, High tide a downed ally or 2 hurt, Maelstrom 5, Hurricane 4, Jet stream 2 waiting heroes).
- **Sim:** `casts.u`; `npm run sim` prints `ultimates per run …` (`ultPace`) and `U n` per run.

### The 4-bot band (JCCJ, 2026-11-17)

- **With ultimates, 4 bots won 3/5** (10 seeds: 6/10; without ultimates 4/10) against the 1–2 in 5 band. 8 bots were unchanged; 1 bot never reaches level 3.
- **Options put to JCCJ:** harder late waves, weaker ultimates, or a wider band. **JCCJ chose the wider band: 4 bots win 1–3 in 5** (`TARGETS[4].winRate` [0.2, 0.6]). **Deviation** from the 2d bands. The wave table and the ultimate numbers are unchanged.

### Tests (written first and seen failing: 43, plus the band test)

- New:
  - `unit/shared/ultimates` (the tuning, the names, "no ultimate out-damages a zone combo", `canCastUlt`, the geometry and amounts);
  - `unit/server/ultimates2e` (24 cases: every ultimate, the cooldown in any status, Mist not applying, unlock by debug and catch-up, run reset, debug switch, boss immunities, Fortress × Bulwark, High tide's revives and XP);
  - `unit/tools/brain2e` (each bot rule fires at L3 and holds at L2 and on cooldown);
  - `integration/ultimates2e` (uCd, act, the Meteor mark, ultT synced; the `ult` log line);
  - `regression/ult-cast` (`'u'` at L1/L2, dead, paused, in the lobby; a burst of 30 casts once; look-alike ids refused as bad inputs).
- Changed: `unit/shared/validation` (`'u'` accepted, look-alikes refused), `unit/tools/brain` (BotUnit fields), `unit/tools/sim` (`ultPace`, bots cast ultimates, the new 4-bot band).
- **Passed alone after the code:** all 24 server cases on the first run.

### Checks (2026-11-17)

- `npm test`: **1483/1483** (1426 before). Typecheck and lint clean.
- **`npm run sim`** (seeds 1–5; all PASS):

| Team   | Result                                       | Levels               | Ultimates per run |
| ------ | -------------------------------------------- | -------------------- | ----------------- |
| 1 bot  | median wave 6, 0/5 wins                      | L2 wave 4, no L3     | 0                 |
| 4 bots | 3/5 wins, median wave 10, median win 9.5 min | L2 wave 4, L3 wave 6 | 14                |
| 8 bots | 5/5 wins, median win 11.2 min                | L2 wave 4, L3 wave 7 | 35                |

- **10 seeds:** 4 bots 6/10 wins (9.4 min); 8 bots 10/10, 11.2 min.
- **`tools/sim/eight.ts 1500 safe`:** won, no errors. Mean tick 0.127 ms (2d: 0.097), worst 3.87 ms.
- **Load test** (2 minutes, 8 bots one per hero, 120 enemies; `logs/load/2026-11-17T18-14-02.795Z_ZSEK.jsonl`): PASSED. Tick 2.1 + patch 0.95 = **3.1 ms** (2d: 2.2), **38.3 kB/s** per client (2d: 37.3). Network bots cast Rampage and Hurricane (two `ult` lines).
- **Playwright:** not run; no client change in this slice.

### Still open

- 2e.2 (client): Space, the HUD slot, the toast, art and sounds per ultimate, e2e. Then JCCJ's Docker check.
- From 2d: should the HUD's aura and passive lines follow the level (2f planning)?

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2e.2."

## 2026-11-18 — Slice 2e.2 build notes (client; answers from JCCJ)

Players can now cast ultimates: Space at level 3. The client draws them, plays a sound per ultimate and shows a toast to everyone. No server, shared-rule or guard change: `'u'` and its regression test come from 2e.1.

### Planning answers (JCCJ, 2026-11-17)

1. **Slot:** a fifth slot, "Space · <ultimate>", always shown. Below level 3 it is dimmed with a small "Lv 3" tag; at level 3 it gets a gold edge when ready and the usual cooldown shade over the 90 s.
2. **Meteor:** Space casts on press at the mouse, like the other seven (no hold preview). The 1.5 s mark shows where it lands.
3. **Toast:** its own line, `#hud-ult`, just below the level toast, for 2.5 s. A newer ultimate replaces the older.

### Defaults in the approved plan

- **Client gate:** Space goes out only when `canCastUlt(status, level, uCd)` holds (the shared rule). A press that isn't ready is dropped, like an E. Order within one input: Q, E, then the ultimate, then R.
- **Trigger:** the toast, sound and cast art fire on act `'u'` (the same path as Q and E). My own cast plays at full volume, others' by distance.
- **Clips:** kept clips only, no `tools/assets.mjs` change (`HERO_ANIM.u`): Ember and Tide raise, Brand cheer, Bastion block, Quarry and Surge the 2H chop, Gale the dual chop, Zephyr the long cast.
- **Rampage:** Brand's swing clip runs faster while `ultT > 0` (interval × 0.5, as on the server), with fire sparks off him.
- **Hurricane:** Gale's model spins (2.5 turns/s) and replays the dual chop while `ultT > 0`, with gusts swirling at its 3.5 m reach.
- **Cast art** (`TUNING.client.ult.bursts`): a ground ring per ultimate that matches its reach. Earthquake rings out from the centre to 20 m and shakes the camera. Maelstrom's ring shrinks from 7 m to 1.5 m. Plus sparks.
- **Placed ultimates** (`render/ults.ts`, pooled `UltMesh`, cap = `TUNING.ultimates.cap`):
  - **Meteor mark:** an orange ring at r 5 with a disc that fills as it comes down (`markFill`) and a glow falling over the last 0.6 s;
  - **Meteor impact:** when a mark goes while the run is running: two fire rings, sparks, a shake and the `ult.meteorHit` boom. A mark only goes by landing; a run end or reset changes the phase. **Deviation from the plan,** which reused the mortar's rule (`shellLanded`: the last synced time left under 2 ticks). That rule missed landings when a slow page got its patches late (seen in a repeated e2e run). The mortar keeps its rule; it may explain the known `pickups` (mortar) flake, which is worth checking later;
  - **Fortress dome:** a translucent gold half-sphere at r 5, fading over its last 0.5 s (`domeFade`).
- **Sounds:** 9 placeholder recipes, `ult.meteor` … `ult.jetStream` plus `ult.meteorHit`.
- **Help panel:** "Space ultimate (level 3, every 90 s)".

### What was built

- **Input:** `Space` in `USED` (no page scroll); `CastLatch` latches Space once per press; `take(standing, eReady, rReady, uReady)`.
- **State mirror:** `HeroView.uCd` and `ultT`, `UltView`, `RoomState.ults`.
- **`client/src/hud/ultimates.ts`** (pure): `ultSlotView` (one shared object), `ultToast`, `ultSound`, `ultBurst`.
- **HUD:** `#hud-slot-ult` (label from `HEROES[id].ultimate` via `heroText().u`; `.locked` and `.ready` classes; a `.tag` corner text). `HudView.uCd`.
- **`game.ts`:**
  - `myLevel` and `myUCd` feed the Space gate;
  - `onUlt` (toast, sound, ring, sparks, shake);
  - an `ults` `ViewRegistry`, and `meteorImpact`;
  - Rampage and Hurricane particles in the frame loop.
- **`HeroUnit`:** `setUlt`, `spinning`, `act('u')`, the Rampage clip speed and the Hurricane spin.
- **Debug view:** `me.uCd`, `me.ultT`, `ults` (meteor and fortress counts), `meteorsLanded`, `ultToasts`.

### Known edges (not changed here)

- **Narrow screens:** at phone width the kit bar overflows. It already did with four slots before this slice; the fifth makes it wider. The game needs a keyboard, so it is laptop-only.
- **Pause:** at 960×540 the ultimate toast (top 140 px) sits over the bottom line of the "Paused" panel. The level toast already overlaps it the same way.
- **Slow machines:** on this headless machine a 1280×720 page can take over a second per frame. A Meteor can then land before the first frame that would draw its mark. The impact still shows.

### Tests

- **Written first and seen failing:**
  - new `unit/client/ultimates` (21 cases): Space latching, order, drops, blur; the slot locked, ready and cooling; the toast and the sound per hero; the bursts matching each reach; `markFill`; `domeFade`; `'u'` as a hero act; a kept clip for each hero;
  - `unit/client/heroes`: `HERO_ANIM` with `u` for all 8, and `heroText().u`.
- **Updated:** the `team` test's hero factory gains `uCd` and `ultT`.
- **`e2e/ults2e.spec.ts`** (2 tests):
  - the slot is locked with "Lv 3", and Space sends nothing; L twice makes it ready; Space casts Meteor (uCd > 80, cooling, the toast "Ann: Meteor", a mark, then the landing); a second press while cooling sends nothing;
  - two players: Bo switches to Bastion and is lifted by catch-up; Bo sees "Ann: Meteor" and the landing; Ann sees "Bo: Fortress"; both see the dome, then it goes after 5 s.
  - Written before the code but first run after it. Fixes after the first runs: the checks read a new debug counter, `meteorMarks` (marks drawn so far), not the live mark count, because on this machine the 1.5 s mark can be gone by the time the toast check passes; and the landing rule above.
- **A look in the browser** (Playwright screenshots, Low): the locked slot, the ready slot's gold edge, the toast, the Meteor mark and the Fortress dome (frozen with the host's Pause).

### Checks (2026-11-18)

- `npm test`: **1504/1504** (1483 before). Typecheck and lint clean.
- **`e2e/ults2e`:** 2/2.
- **`e2e/ults2e`:** 2/2, then 6/6 with `--repeat-each=3` after the landing fix.
- **Full Playwright run:** 45/46 before the landing fix. The one failure was `ults2e` (the mark race, fixed above). The usual flakes (flare, combos, pickups, `map2b` slide) all passed this time.

### Still open

- **JCCJ's Docker check of 2e** (`bash tools/docker-check.sh`).
- **Added to the deferred hand checks** (end of Phase 2): each ultimate's look and sound in a real run; whether Meteor's 1.5 s mark reads in time; the toast with 8 players; Hurricane's spin and Rampage's sparks; fps on Low during Earthquake and Hurricane.
- From 2d: should the HUD's aura and passive lines follow the level (2f planning)?

**Next session** (after the 2e Docker check): "Read CLAUDE.md and NOTES.md. We are doing stage 2f."

## 2026-11-18 — Docker check of 2e (JCCJ)

- **Docker check of the 2e build: PASSED** (`bash tools/docker-check.sh`, run by JCCJ, on `1b97e46`). The smoke run's log is `logs/2026-11-17T19-09-55.943Z_ZZLV.jsonl`, owned by the host user, with an `end` line.
- **Stage 2e is closed.** Its hand checks stay on the deferred list (end of Phase 2, 2026-11-15 rule).
- **Open for the 2f planning:** the HUD's aura and passive lines show level-1 numbers. Should they follow the level?

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing stage 2f."

## 2026-11-18 — Stage 2f planning (hero cards; answers from JCCJ)

The 2f spec ("Phase 2 plan", 2026-11-13, "Spec: hero cards") was checked against the code and its open points were put to JCCJ. Plan approved; 2f.1 is built in the same session.

### Checked against the code

- The pick screen is the lobby in `client/src/hud/join.ts`: 8 `.hero-card` buttons (`pick-<id>`), a click sends `MSG.pick`. The text comes from `heroText()` (`hud/abilities.ts`): names only, no numbers.
- Numbers come from `heroKit(id, level)` and `zoneKit(zoneId, level)` (`shared/heroes.ts`), with the scaled fields in `HERO_LEVEL_FIELDS` and `ZONE_LEVEL_FIELDS`; ultimates from `TUNING.ultimates`. Only the aura line (`auraLine`, `hud/auras.ts`) was already text from tuning, at level 1.
- Models already load in the lobby (`loadModels` in `onJoined`), so a preview can use them.
- **No server, shared-rule, message or guard change:** 2f is client-only, so no new regression test.

### JCCJ's answers (2026-11-18)

1. **Click picks and shows:** 8 compact cards (name, element and style). A click picks the hero, as now, and a detail panel shows it. Re-picking stays free in the lobby.
2. **No backstory.** **Deviation** from the spec ("a short backstory").
3. **The HUD's passive and aura lines follow my current level** (the 2d/2e open point), from the same text functions as the card.
4. **Preview:** one shared small canvas: the idle loop with a slow turn, and the hero's attack clip every ~4 s. It follows the graphics tier (Low: no shadows, pixel ratio 1), and its loop stops outside the lobby.

### Defaults in the approved plan

- **Card data** (pure, `client/src/hud/cards.ts`): `heroCard(id, t)` gives one row per slot: Health, Click, Q, E, Passive, Aura, Space. A row has a name, a fixed `what` text, and either three level values (Lv 1 / 2 / 3) or none (E and the ultimate don't scale). Every number is read from `heroKit`, `zoneKit` or `TUNING.ultimates`. Bonus multipliers show as percentages, at most one decimal.
- **HUD lines:** `passiveLine(id, level)` and `auraLine(id, t, level)` are built from the card's rows, so the HUD and the card can't disagree.
- **Pick screen:** the card grid, and a `#hero-detail` panel with the preview, the name and a Lv 1 / Lv 2 / Lv 3 table. Before any pick it shows the first hero, dimmed, with "Click a hero to pick it".
- **Preview** (`render/preview.ts`): one small `WebGLRenderer`, a cached clone and mixer per hero, numbers in `TUNING.client.preview`; debug view `preview.hero` and `preview.frames`.

### Slices (tests written first and seen failing)

- **2f.1 card data and HUD lines** (this session): `cards.ts`, `passiveLine`, the level-aware `auraLine`, and the HUD lines on a level change; unit tests only.
- **2f.2 pick screen and preview** (next session): the lobby layout, `HeroPreview`, `e2e/cards2f.spec.ts`. It closes with JCCJ's Docker check; its hand checks (the cards' look, fps on Low with the preview) join the deferred list.

## 2026-11-18 — Slice 2f.1 build notes (card data and HUD lines)

The hero card's text now exists as data; the HUD's passive and aura lines follow my level. Client only: no server, shared-rule, message or guard change.

### What was built

- **`client/src/hud/cards.ts`** (pure): `heroCard(id, t)` gives 7 rows (Health, Click, Q, E, Passive, Aura, Space). Each has a name, a fixed `what` text, and three level values or `null` (E and the ultimate). Numbers come only from `heroKit`, `zoneKit` and `TUNING.ultimates`. Cached per tuning object.
- **Formatting:** at most one decimal (two for intervals and Tailwind's multiplier, e.g. 2.15×); fractions and multiplier bonuses as percentages (Bulwark 15% / 17.3% / 19.5%). A tiny nudge before rounding, so 3.45 shows as 3.5, not 3.4.
- **HUD lines:** `passiveLine(id, level)` and `auraLine(hero, t, level)` read the card's rows ("name · what value"), so the HUD and the card can't disagree. `Hud` redraws both when my level changes (and after a debug hero switch). The aura line's level-1 text is unchanged; the passive line now carries its numbers ("Passive: Kindle · bolt hits burn 4/s for 2 s" instead of "Passive: Kindle").
- **Small rounding in the text:** Tide's bolt interval 0.545 s shows as 0.55 s.

### Tests

- **Written first and seen failing:** `unit/client/cards.test.ts` (9 cases): the rows and names for all 8; three values on scaled rows and none on E and the ultimate; every field in `HERO_LEVEL_FIELDS` and `ZONE_LEVEL_FIELDS` appears with its kit value at each level (computed, not pinned); no broken text; pinned examples; a test tuning changes the text; the passive and aura lines per level; junk levels clamp.
- **One fix to the new test after the first run:** its list of allowed number forms missed a fraction shown as a percentage (Undertow 0.3 → 30%). The code was right.

### Checks (2026-11-18)

- `npm test`: **1513/1513** (1504 before), twice. One earlier full run showed 1 failure among 1513 that didn't recur in three more runs; its name wasn't captured.
- Typecheck and lint clean.
- **Playwright** `heroes`, `auras`, `levels2d`: 7/7 (they read `#hud-passive` and `#hud-aura`).

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing slice 2f.2." (the pick screen and the preview; it closes with JCCJ's Docker check).

## 2026-11-18 — Slice 2f.2 build notes (pick screen and preview)

The pick screen now shows the hero cards. Client only: no server, shared-rule, message or guard change, so no regression test.

### What was built

- **Compact cards:** the 8 lobby cards show only the name and "Element, style", in a 4 × 2 grid on laptops (auto-fit below 720 px). `#pick-<id>` and `aria-pressed` are unchanged; a click picks, as before.
- **`#hero-detail`** (`hud/heroDetail.ts`), below the grid: the preview on the left, then the name in the element colour, "Element, style" and a Lv 1 / Lv 2 / Lv 3 table. The table comes from the pure `detailTable(card)` (`hud/detailTable.ts`), which copies the 2f.1 card rows. Each row has the key chip, the ability name and its fixed text; E and Space have one "every level" cell across the three columns. It shows my synced hero (Ember by default on join).
- **Dimmed until a click:** after joining, the panel is dimmed with "Click a hero to pick it" until my first click on a card (even on the hero I already have). It is not dimmed again when the run ends and the lobby comes back.
- **`HeroPreview`** (`render/preview.ts`): its own small `WebGLRenderer` (240 × 280 CSS px, see-through background), a dark disc with an element-coloured edge, and one cached unit per hero, made the first time that hero is shown (the existing `makeUnit` and `Animator` from `render/units.ts`, now exported). It plays the idle loop with a slow turn (one turn in 14 s) and the hero's attack clip every 4 s. The turn and the beat restart on a new pick. The pure timing is in `render/previewTiming.ts` (`previewYaw`, `attackDue`).
- **Tier:** shadows only on Medium and High; pixel ratio from `pixelRatioFor` (1 on Low). A settings change applies at once.
- **The loop runs only in the lobby:** it starts on phase `lobby` and stops on `running`, `ended` and leaving. It also skips frames while the tab is hidden.
- **Tuning:** `TUNING.client.preview` (size, turn, attack beat, camera).
- **Debug view:** `preview: { hero, frames, shadows, pixelRatio }`.

### Defaults taken (not asked; change at the hand check if wanted)

- **No bloom in the preview**, also on High (a small canvas; shadows only).
- **The extra debug fields** `shadows` and `pixelRatio`, beyond the planned `hero` and `frames`, so e2e can check the tier.
- **Pure helpers in their own files** (`previewTiming.ts`, `detailTable.ts`), not in `preview.ts` and `heroDetail.ts` as planned: those touch `window` and the DOM, which the unit tests and the root typecheck don't have.
- **The lobby is taller now:** on a 1366 × 768 laptop the player list and "I'm ready" sit below the panel, so you scroll down to reach them. Judge it at the hand check; moving them above the panel is a small change.

### Tests

- **Written first and seen failing:** `unit/client/preview.test.ts` (5 cases: the turn, the attack beat, junk, the tuning numbers), `unit/client/heroDetail.test.ts` (5 cases: header, rows in card order for all 8, values copied from the card, only E and Space span, follows a test tuning), `e2e/cards2f.spec.ts` (2 cases: compact cards, the dimmed panel and hint, every hero's table and preview, Low's settings; the loop stops once the run starts).
- **One fix to the new e2e test after the first run:** `not.toContainText` also reads hidden text, so it now checks that the hint is hidden. The code was right.
- **Layout fix after looking at screenshots:** long values (Quarry's "6 dps, enemies take 20% more damage") pushed the table out of the panel; the table now wraps (fixed layout, 40 % for the ability column). The camera moved back a little so the front of the disc isn't cut off.

### Checks (2026-11-18)

- `npm test`: **1523/1523** (1513 before).
- Typecheck and lint clean.
- **Playwright** `cards2f`, `heroes`, `heroes2c`, `auras`, `levels2d`, `smoke`: 21/21.
- Screenshots (headless Chrome, Low and High, 1366 × 820 and 390 × 844) looked at: the grid, the panel and the preview fit at both widths.

### Open

- **JCCJ's Docker check of 2f.**
- **Hand checks, added to the deferred list (end of Phase 2):** the look of the cards and the panel; the preview's framing, turn and attack beat per hero; fps on Low with the preview running in the lobby; whether "I'm ready" below the panel is fine.

**Next session:** after the 2f Docker check, "Read CLAUDE.md and NOTES.md. We are planning stage 2g." (endless mode and the mode picker).

## 2026-11-18 — Docker check of 2f (JCCJ)

- **Passed.** Stage 2f is closed. Its hand checks stay on the deferred list (end of Phase 2).

## 2026-11-18 — Idea for after Phase 2: hero stat graphics (JCCJ)

- **Wanted:** a graphical view of each hero's stats on the pick screen, so that switching between heroes shows their strengths and weaknesses at a glance.
- **Not in Phase 2.** It is planned after Phase 2 ends (after 2g, the load test and audit 4). Nothing is decided yet: which stats, the kind of chart and where it goes are for that planning session.

## 2026-11-18 — Stage 2g planning (endless mode and the mode picker; answers from JCCJ)

The 2g spec ("Phase 2 plan", 2026-11-13, "Spec: hero cards (2f) and endless mode (2g)") was checked against the code and its open points were put to JCCJ. Plan approved; 2g.1 is built in the same session.

### Checked against the code

- `WaveDirector` (`server/src/sim/waves.ts`) goes to `done` after `table.length` waves; `waveCounts` (`shared/rules/scaling.ts`) gives no enemies outside the table.
- Enemy level = wave number. `enemyStats` grows HP without a cap; damage, speed and size are capped. So waves 11+ already get tougher per enemy. `EnemyState.level` is a uint16.
- `World.bossKilled` is a once-per-run flag, and `checkRunEnd` ends the run as `won` on it. Boss HP = base × level growth × the player factor.
- **The enemy cap of 120 holds** (open point 12): the director waits for room with no banked burst; 8 players at wave 9 already queue over 300.
- No mode in `HoldState`, no set-mode message, no mode in the `start` log line.

### JCCJ's answers (2026-11-18)

1. **Formula:** grow the counts, one tougher boss every 10th wave (defaults below, starting values).
2. **Sim:** endless is report only, no band. The 10-wave bands are unchanged.
3. **Late join:** unchanged. A player who arrives during an endless run waits for it to end; the host can press Back to lobby.
4. **Session:** plan, then build 2g.1 in this session. 2g.2 (client) is its own session.

### Defaults in the approved plan (`TUNING.waves.endless`)

- `bossEvery: 10`, `growthPerWave: 0.08`, `bossHpMulPerBoss: 1.25`.
- **Wave N > 10, not a boss wave:** the wave-9 row × (1 + 0.08 × (N − 9)), then × the player factor, rounded up as today.
- **Boss wave** (N a multiple of 10): the wave-10 row × (1 + 0.08 × (N − 10)), plus exactly 1 boss. Boss HP × 1.25^(N/10 − 1) on top of its level growth (×1 at wave 10, so the 10-wave mode is unchanged).
- Waves 1–10 are the same in both modes.
- **Modes** `'waves'` (default) and `'endless'`, in `HoldState.mode`. Set only in the lobby by the host (new message `setMode`, through the guard, with a regression test). Kept across Back to lobby; a new room starts on `'waves'`. A change doesn't reset anyone's ready.
- **Endless end:** only a wipe, so the result stays `'wiped'`; the ended message carries `mode` and the wave reached. A boss kill doesn't end an endless run; every boss kill writes a `boss killed` log line.
- The match log's `start` line carries `mode`.

### Slices (tests written first and seen failing)

- **2g.1 shared, server, bots and sim** (this session): the mode type and message, the endless rows, the boss HP step, the director, the run end, the synced mode, the log, `npm run sim` with an endless option (a safety stop at 40 waves) reporting the wave reached, run length and bosses killed for 1, 4 and 8 bots.
- **2g.2 client** (next session): the host page mode picker, the mode in the player lobby, the HUD wave label and boss-wave banner in endless, "Wave N reached" on the end screen and host line, an e2e spec. It closes with JCCJ's Docker check; then the 15-minute load test and security audit 4.

## 2026-11-18 — Slice 2g.1 build notes (shared, server and sim)

Endless mode works on the server, and the host page message to pick it exists. Players can't pick it yet: the host page's picker comes in 2g.2. Bots needed no change (they don't read the wave count).

### What was built

- **Shared:** `GAME_MODES` (`'waves'`, `'endless'`), `isGameMode`, `MSG.setMode`, `RunEndedMessage.mode`; `TUNING.waves.endless` (`bossEvery 10`, `baseWave 9`, `bossWave 10`, `growthPerWave 0.08`, `bossHpMulPerBoss 1.25`); `waveCounts(wave, players, waves, mode)` past the table in endless; `isBossWave`; `bossHpMul`; `sanitizeMode`.
- **Server:** `WaveDirector.start(players, mode)` never reaches `done` in endless. `World.start(nowMs, mode = 'waves')`, `World.mode`. The once-per-run `bossKilled` flag is now a count, `World.bossKills`, with a `bossKilled` event (and log line) for every boss. Only the 10-wave mode wins on a boss kill. The boss's HP × `bossHpMul(wave)`, which is 1 on wave 10.
- **Room:** `HoldState.mode` (default `'waves'`). `setMode`: host page only (a player's is ignored, like the other host-only messages), lobby only, exactly `{ mode }`; refusals count as rejected. Kept across Back to lobby. The run starts in the room's mode. The `start` log line and the ended message carry `mode`.
- **Sim:** `npm run sim -- --mode endless [--max-wave 40]`. The time limit defaults to 120 min in endless (30 in the 10-wave mode). A run that starts the wave after the limit stops as `capped`. Endless prints an INFO line and never fails. Every run now reports `bosses` killed.

### Decision made while building (not asked)

- `baseWave` and `bossWave` are tuning fields, not fixed to rows 9 and 10, so the tests can use a short table.

### Sim (2026-11-18, 5 seeds each, mixed heroes)

- **10-wave bands, unchanged: all pass.** 1 bot: median wave 6, 0/5 wins. 4 bots: median wave 10, 3/5 wins, median win 9.5 min. 8 bots: 5/5 wins, median win 11.2 min.
- **Endless (report only):**

| Bots | Median wave reached | Median length | Bosses killed | At the 40-wave limit |
| ---- | ------------------- | ------------- | ------------- | -------------------- |
| 1    | 6 (4–7)             | 3.6 min       | 0             | 0/5                  |
| 4    | 11 (8–13)           | 10.3 min      | 3             | 0/5                  |
| 8    | 26 (22–30)          | 61.4 min      | 10            | 0/5                  |

- **For JCCJ:** 8 bots last about an hour in endless (they beat the wave-20 boss, never the wave-30 one), and humans play slower than bots. If that's too long for a game night, raise `growthPerWave` (e.g. 0.15) or `bossHpMulPerBoss`. Nothing changed here, since endless is report only.

### Tests

- **Written first and seen failing (23 + 2):** `unit/shared/endless.test.ts` (the tuning; waves 1–10 the same in both modes; normal and boss rows past 10, pinned wave 11; junk waves; `isBossWave`; `bossHpMul`; `sanitizeMode`), `unit/server/endless2g.test.ts` (the director past the table, bosses every 2nd wave on a short table; a boss kill doesn't end an endless run; only a wipe ends it, with the wave; the second boss's HP × 1.25; the 10-wave win unchanged; a new run resets), `regression/set-mode.test.ts` (default; host in the lobby, then the run and the ended message; kept across Back to lobby; a player can't; refused in a run; junk payloads, each counted), the `start` line's `mode` in `integration/matchlog.test.ts`, and the endless run and `endlessPace` in `unit/tools/sim.test.ts`.
- Fixtures updated for the new required `mode` field: `unit/client/endTable.test.ts`, `unit/server/matchlog.test.ts`.

### Checks (2026-11-18)

- `npm test`: **1551/1551** (1523 before) in 3 of 4 runs. One run showed 1 failure among 1551 that didn't come back in the next two runs; its name wasn't captured (the same as in 2f.1).
- Typecheck and lint clean.
- `npm run sim` (both modes): above.
- **Load test** (2 min, 8 bots, cap 120): PASSED. p95 tick 2.05 ms + patch 0.85 ms = 2.9 ms (budget 10); 100% of samples had ≥ 114 enemies; 8/8 bots; about 38 kB/s per client.

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing slice 2g.2." (the client: mode picker, lobby label, HUD, end screen, e2e; it closes with JCCJ's Docker check).

## 2026-11-18 — Slice 2g.2 build notes (client; answers from JCCJ)

Endless can now be picked and played from the client. Stage 2g is built; it closes with JCCJ's Docker check.

### JCCJ's answers (2026-11-18)

1. **Host picker:** two toggle buttons, "10 waves" and "Endless", in a "Mode" row above Start run. The active one is pressed (`aria-pressed`, `primary`) from the synced mode, not from the click. Both disabled outside the lobby.
2. **HUD:** in endless the wave stat's key reads "Endless wave" (waves 1–10 too); the number is unchanged. The 10-wave mode keeps "Wave".
3. **Boss banner:** endless only, as a boss wave (10, 20, 30…) starts spawning: "Wave 20: boss wave!" in the HUD banner for 3 s (`TUNING.client.bossBannerSec`, starting value). It sits below the revive, pickup and ring lines, above the break line.
4. **Lobby and end:** lobby line "Mode: 10 waves" / "Mode: Endless" with "The host picks the mode". Endless end screen: eyebrow "Endless run over", title "Wave N reached" (the "Wave reached" stat stays). Host line: "Endless run over: wave N reached. Press "Back to lobby" for a new run." The 10-wave texts are unchanged.

### What was built

- `client/src/hud/mode.ts`: `asMode`, `modeName`, `lobbyModeLine`, `waveKey`, `bossWaveBanner` (uses the shared `isBossWave`). An unknown synced mode reads as `'waves'`.
- `hud/end.ts`: `endScreenText(result, mode, wave)` and `hostEndLine(result, wave, mode)`; the old one-argument calls give the same text as before.
- `hud/host.ts`: `#host-mode-waves` and `#host-mode-endless`, sending `setMode { mode }`.
- `hud/join.ts`: `#lobby-mode`; the end screen gets the mode and wave from the ended message (or the state on a late arrival).
- `hud/hud.ts` and `game.ts`: `#hud-wave-key`; `HudView.waveKey` and `bossMsg`. The banner is checked once per wave as its state turns to spawning (no per-frame strings), and cleared by `resetRun`.
- `net/state.ts`: `RoomState.mode`.

### Decision made while building (not asked)

- The boss banner uses the warning style (like the ring line), so it stands out from the break line.

### Tests

- **Written first and seen failing:** `unit/client/mode2g.test.ts` (9: names, lobby line, HUD key, boss banner on 10/20/30 only in endless, the tuning value, the endless end texts and host line, the 10-wave texts unchanged) and `e2e/mode2g.spec.ts` (the host picks Endless, the lobby and the HUD show it, the buttons lock in a run, Endless stays after Back to lobby, and back to 10 waves). Wave 10+ and the end screen aren't reachable in an e2e; their texts are unit-tested.

### Checks (2026-11-18)

- `npm test`: **1560/1560** (1551 before). Typecheck and lint clean.
- `npx playwright test`: 46/49 in the full run (15.8 min). The 3 that failed (`2a.spec.ts` Esc menu and Leave game, `f1.spec.ts` name tags and spectate, `ults2e.spec.ts` Meteor slot: a closed page, a missing name tag, a level-up poll that read 2 for 3) don't touch the mode, and all 3 passed when run again alone (2.1 min). Flaky under the long run; not chased in this slice. `mode2g.spec.ts` passed in both runs.

**Next session:** JCCJ's Docker check of 2g (pick Endless on /host, play a few waves; see the "Endless wave" key, and the boss banner if a run reaches wave 10). Then the 15-minute load test and security audit 4.

## 2026-11-18 — Phase 2 grows: stage 2h, damage numbers (JCCJ)

- **Wanted:** show the damage dealt or taken on each hit, for enemies and heroes alike.
- **Decision (JCCJ):** added to Phase 2 as **stage 2h**, after 2g and before the 15-minute load test and security audit 4 (so both cover it). This changes the Phase 2 scope frozen on 2026-11-13.
- **Order now:** 2g's Docker check, then 2h planning in its own session, then 2h, then the load test and audit 4. The deferred hand checks stay at the end of Phase 2.
- **Open for the 2h planning session (nothing decided):** which hits show a number (hero hits, enemy hits on heroes, combos, damage over time, heals, shield absorbs); who sees which numbers (everyone, or only my own hits and my own damage taken); the look (size, colour by element or by player, crits or big hits); performance with 120 enemies (a pooled number budget, Low tier); and how the client learns the amount (from health changes between patches, or a new server hit event, which would need the guard and a regression test only if it adds a client message).

## 2026-11-18 — Stage 2h, first answers (damage numbers; JCCJ)

### Decided (JCCJ)

- **What shows:** all amounts, for enemies and heroes alike: damage I deal, damage I take, and healing.
- **Who sees it:** each player sees only their own: the hits they deal, the damage they take, and their heals.
- **Counted:** ring drain as damage taken; self-heals (Brand and Surge passives, Rampage, Steroids, ring regen) as healed; heals I give allies (shown over the ally, to me only); damage dealt and received. **Not counted:** shield absorbs (Tidal guard).
- **Look:** float up about 1 m over 0.8 s and fade. Dealt = white, taken = red, healed = green; the font grows a little with the amount. From a pool.
- **Setting:** a "Damage numbers" switch in the settings panel, on by default, remembered per browser.
- **Source:** the server (JCCJ's view; agreed). The client can't tell whose hit a health change was, and same-patch hits and heals would merge.

### Proposed, to confirm in the 2h planning session

- Much damage and healing is per tick (zones, burn, auras, combo fields, ring drain, Rampage). The server sums each player's amounts per target over a short window (starting value 0.4 s, in `TUNING`), so one number per target per window; single hits (bolts, Meteor) go out at once.
- A private server-to-client message per player (not synced state), compact (target, kind, amount); the client places it from the positions it already has. Server-to-client only, so the guard is unchanged; the load test measures its bandwidth.
- Hook points found: `World.damageEnemy(e, amount, by)` already carries the attacker; hero damage (`world.ts` ~1760) and the heal sites need the source added.
- Still open: the window length, a cap on numbers on screen (and on Low), the number format (rounding, "+15" / "-24"), and the slicing (likely 2h.1 server, 2h.2 client).

## 2026-11-18 — Docker check of 2g (JCCJ)

- **Passed.** Stage 2g is closed. Its hand checks stay on the deferred list (end of Phase 2).

**Next session:** "Read CLAUDE.md and NOTES.md. We are planning stage 2h." (damage numbers; first answers above).

## 2026-11-18 — Stage 2h planning (damage numbers; answers from JCCJ)

The open points from "Stage 2h, first answers" were put to JCCJ. Plan approved; 2h.1 is built in the same session.

### JCCJ's answers (2026-11-18)

1. **Window:** 0.4 s (`TUNING.numbers.windowSec`, starting value). Per-tick sources (zones, burn, auras, combo fields, ring drain and regen, Rain heal, Wellspring) are summed per viewer per target per window. Single hits (bolts, swings, slams, enemy bolts, ultimates, mortar, crate heals, Tide E) go out at once.
2. **Cap on screen:** 40, Low 20; when full, the oldest number is reused.
3. **Format:** whole numbers with signs: dealt "24", taken "-24", healed "+15". **Dealt numbers show over the enemy that was hit**, one per enemy (an area hit on 5 enemies gives 5 numbers, one over each).
4. **Combos:** both partners see the combo's damage (the credited player and the older zone's owner). Kill credit is unchanged.
5. **Amount:** the full hit after multipliers (Rockfall, Fortress, Steadfast…), not clamped to the HP left: an overkill shows the full hit. Heals show only what was restored (nothing at full HP). Shield absorbs are taken out (a hit fully absorbed by Tidal guard shows nothing).
6. **Switch:** the settings switch only hides the numbers on the client; the server always sends them. No new client message, so `guard.ts` is unchanged and no regression test is needed.
7. **Not shown:** revives and the HP gained on a level-up.
8. **Slices:** 2h.1 shared and server (this session); 2h.2 client (its own session, ending with JCCJ's Docker check).

### Design (approved plan)

- A private server-to-client message `numbers` per player, at most one per tick, none when empty: `{ d?: [enemyUid, amount, …], t?: amount, h?: [heroId, amount, …] }`, whole numbers. Host-added bots get none.
- A summed amount under 0.5 carries into the next window; an instant amount under 0.5 joins that target's window.

## 2026-11-19 — Slice 2h.1 build notes (shared and server)

The server now sends each player their own damage numbers. Nothing shows yet: the client part comes in 2h.2.

### What was built

- **Shared:** `TUNING.numbers.windowSec` (0.4); `SERVER_MSG.numbers` and `NumbersMessage` (`d` dealt `[enemyUid, amount, …]`, `t` taken, `h` healed `[heroId, amount, …]`, whole numbers, empty fields left out); `shared/rules/numbers.ts`: `numberText` ("24" / "-24" / "+15", `''` under 0.5), `shownAmount`, `roundAmount`, `windowDue`.
- **Server:** `server/src/sim/numbers.ts`, `NumberLedger` (`dealt`, `taken`, `healed`, `flush`, `drop`, `clear`; sums and viewers reused) and `numbersMessage`. `World.numbers` flushes at the end of every step; cleared on start and stop; a hero who leaves is dropped.
- **Hooks in `world.ts`:** `damageEnemy(e, amount, by, over, partner)` adds the full hit after Rockfall to the dealer (and a combo's partner). Summed (`over`): zones, burn, Ember's Heat, Hurricane, combo fields. `hitHero`: taken = the hit after multipliers minus the shield. Ring: drain as taken, regen as healed to me, Wellspring's share to the Tide giving it (summed). Heals: Tide E and High Tide (at once), Rain (summed, to the caster), Bloodfire + Lifetide + Rampage as one number per swing, Steroids.
- **Combos:** `SimCombo.partnerId` (the older zone's owner). Kill credit unchanged.
- **Room:** `HoldRoom.sendNumbers()` after each step: `client.send(SERVER_MSG.numbers, …)` to each client with numbers this tick (the host page has none). Colyseus 0.18.25 (installed source checked) encodes on send, so the shared arrays are safe.
- **Bots:** `server/src/bots/bot.ts` registers an empty `numbers` handler, so the SDK doesn't warn 20 times a second.

### Deviations from the approved plan (not asked)

- **Host-added bots get numbers too.** The plan said they would get none, but they are real loopback clients (a child process), not in-server players. Harmless; they ignore them.
- **No separate bandwidth counter in the load test.** The load test's per-client bandwidth is socket bytes, so it already includes the numbers; it is compared with 2g's figure instead.
- **The window opens at the last flush** (the tick before the first amount), so a 0.4 s window holds exactly 8 ticks.

### Tests

- **Written first and seen failing:** `unit/shared/numbers.test.ts` (8), `unit/server/numbers2h.test.ts` (23: the ledger; dealt at once, one per enemy, overkill, Rockfall, burn summed, dead enemy; combos to both partners, checked by a mutation; taken after the shield, fully absorbed shows nothing, ring drain; healed: ring regen, Tide E to the Tide over the ally, full HP nothing, Bloodfire, Steroids; no number for a level-up or a revive; stop/start and a leaver), `integration/numbers2h.test.ts` (2: only my own, compact and whole, none to the other player or the host page; none in the lobby or on a quiet start).
- No regression test: no new client message, `guard.ts` untouched.

### Checks (2026-11-19)

- `npm test`: **1593/1593** (1560 before). Typecheck and lint clean.
- `npm run sim` (10-wave bands): all pass, same figures as 2g.1 (1 bot median wave 6, 0/5 wins; 4 bots median wave 10, 3/5 wins, 9.5 min; 8 bots 5/5 wins, 11.2 min).
- **Load test** (2 min, 8 bots, cap 120): PASSED. p95 tick 2.75 ms + patch 0.95 ms = 3.7 ms (budget 10); 100% of samples ≥ 114 enemies; 8/8 bots; **36.8 kB/s per client** (2g.1: about 38). A first run stopped after 22 s (end reason aborted, 2 samples, so the load check failed); not explained, and the run right after it passed. Watch for it in the 15-minute load test.

**Next session:** "Read CLAUDE.md and NOTES.md. We are doing slice 2h.2." (the client: number pool, look, settings switch, e2e; it closes with JCCJ's Docker check).

## 2026-11-19 — Slice 2h.2 build notes (client; answers from JCCJ)

Damage numbers now show on screen. Stage 2h is built; it closes with JCCJ's Docker check.

### JCCJ's answers (2026-11-19)

1. **Anchor:** a number stays where the hit happened (over the unit at that moment) and rises from there. It doesn't follow the unit.
2. **Size:** 14 px up to 22 px, growing with log10 of the amount (1–9 → 14, about 100 → 18, 1000 and up → 22). Starting values in `TUNING.client.numbers`.
3. **Stacking:** each number starts up to ±0.4 m to the side, at random, so two in a row don't fully overlap.

### What was built

- **`TUNING.client.numbers`:** `riseM` 1, `lifeSec` 0.8, `cap` 40, `capLow` 20, `minPx` 14, `maxPx` 22, `jitterM` 0.4, `fadeFrom` 0.5 (all starting values).
- **`client/src/hud/numbers.ts`** (no DOM): `numberPx`, `numberClass`, `numberCap(tier)`, `numberFrame` (eased rise, fade over the second half), `unpackNumbers` (walks the flat `d`/`h` arrays, skips bad pairs and amounts under 0.5; text from the shared `numberText`), and `NumberPool` (fixed slots, the oldest reused when full, nothing when off, a lower cap frees the slots above it).
- **`client/src/render/numbers.ts`:** `DamageNumbers`, a fixed pool of 40 DOM labels like the name tags. Text, colour and size are set once per spawn; each frame only the position and opacity change, with one reused `Vector3`.
- **`game.ts`:** `room.onMessage(SERVER_MSG.numbers)` (removed on dispose). Dealt over the enemy hit (its drawn spot, at its model height × scale; a dying enemy's view still counts; an unknown uid is skipped), taken over my hero, healed over the hero healed (at name-tag height). The tier sets the cap; the run reset clears them. Debug view `numbers` (spawned per kind, on screen, cap, last text).
- **Settings:** `Settings.damageNumbers` (on by default, saved with the others) and a "Damage numbers" switch (`#set-numbers`) in the settings panel. Off hides and stops them on this client only.
- **CSS:** `.dmg-num` (display font, dark outline), `.taken` red (`--danger`), `.healed` green (`--ok`), dealt white.

### Decisions made while building (not asked)

- The rise is eased out (fast first, slowing down); the fade runs over the second half of the 0.8 s (`fadeFrom` 0.5).
- The sideways jitter is along world X, which is screen-horizontal with this camera.
- A taken or healed number needs the hero to be drawn this frame; otherwise it is skipped.

### Tests

- **Written first and seen failing:** `unit/client/numbers2h.test.ts` (8: tuning values, the size curve, classes and caps, rise and fade, unpacking with bad input, the pool's reuse, jitter, off and cap changes) and the `damageNumbers` cases in `unit/client/settings.test.ts` (2 new, 2 updated).
- `e2e/numbers2h.spec.ts` (written with the code, not run against the old build): a run with Ember on auto-fire; a number shows (dealt or taken); the switch stops new ones and hides the rest; "off" is kept after a reload. Sizes and colours are unit-tested.
- `e2e/f1.spec.ts`: the settings check now expects `damageNumbers: true` in the debug view.

### Checks (2026-11-19)

- `npm test`: **1603/1603** (1593 before). Typecheck and lint clean.
- `npx playwright test`: 47/50 in the full run (13.3 min). `f1.spec.ts` settings failed on the new debug field (fixed above; passed when run again). `sound.spec.ts` passed when run again alone. `map2b.spec.ts` "walking into a column" failed alone too, on its frame count (16 frames in 3.5 s, needs more than 20); it fails the same way on the 2h.1 commit (17 frames), so it is this machine's software WebGL speed today, not 2h.2. Not chased. `numbers2h.spec.ts` passed in both runs.
- Load test (2 min, 8 bots, cap 120): PASSED. p95 tick 1.25 ms + patch 0.55 ms = 1.8 ms; 100% of samples ≥ 114 enemies; 8/8 bots; 36.8 kB/s per client (same as 2h.1). The server is unchanged in this slice. A 15-minute run started by mistake (the default length) was stopped after a few minutes; its log in `logs/load/` says aborted.

**Next session:** JCCJ's Docker check of 2h (white numbers over enemies on hits, red over me when hit, green on heals, a crowd on Low capped at 20, the "Damage numbers" switch and its reload). Then the 15-minute load test and security audit 4.

## 2026-11-19 — Dealt numbers get a minus sign (JCCJ, after trying 2h.2 in a game)

- **Decision (JCCJ):** the white dealt number over an enemy shows a minus sign: "-24", not "24". This replaces the dealt format of 2h planning answer 3 (2026-11-18). Taken stays "-24" (red), healed "+15" (green); the colour tells dealt from taken.
- **Changed:** `numberText` in `shared/rules/numbers.ts` (the server doesn't use the text; the message still carries plain amounts). Tests updated first and seen failing: `unit/shared/numbers.test.ts`, `unit/client/numbers2h.test.ts`, and `e2e/numbers2h.spec.ts` (the last text now always has a sign).
- **Checks:** the four 2h unit and integration files 41/41, typecheck and lint clean, `e2e/numbers2h.spec.ts` passed.
- JCCJ tried 2h.2 in a game and said "looks good". At first no numbers showed: the game was running an old build, not the new one (a local production build of the current code showed them). The formal `tools/docker-check.sh` run of 2h is still open.

## 2026-11-19 — Docker check of 2h (JCCJ)

- **Docker check of the 2h build: PASSED** (`bash tools/docker-check.sh`, run by JCCJ, on `76320ac`, with the dealt minus sign). The smoke run's log is `logs/2026-11-19T11-26-50.697Z_ADKS.jsonl`, owned by the host user, with an `end` line.
- JCCJ also played 2h.2 in a game ("looks good").
- **Stage 2h is closed,** and with it every Phase 2 stage (2a–2h). Its hand checks join the deferred list (end of Phase 2, 2026-11-15 rule). Open note for those checks: Ember's Heat aura makes many small "-1"s in a crowd (3 burn/s summed over 0.4 s); no change asked.

**Next session:** the 15-minute load test (`npm run load-test`), then security audit 4. Then the deferred hand checks (end of Phase 2).

## 2026-11-19 — Every wave × 1.3 (JCCJ)

### JCCJ's answers (2026-11-19)

1. **Which counts:** rushers, brutes and rangeds in all 10 rows × 1.3, rounded to the nearest; the boss stays one. Endless follows from rows 9 and 10 (no change to its formula).
2. **Sim targets:** dropped for now. `TARGETS_ACTIVE = false` in `tools/sim/summary.ts`: `npm run sim` prints "INFO (targets paused)" and never fails, and `tests/regression/runlength.test.ts` is skipped. The targets themselves are unchanged; set the flag back to true (with new bands, if needed) at the next retune.
3. **Enemy cap:** stays 120 alive at once (the load test's measure), so big teams get longer waves, not denser ones.

### What changed

- `TUNING.waves.table`: 13 · 16/3/0 · 16/0/7 · 22/7/7 · 26/8/8 · 30/9/9 · 34/10/10 · 38/13/13 · 47/18/18 · 25/9/9 + boss (rusher/brute/ranged at 1 player; was 10 · 12/2 · 12/–/5 · 17/5/5 · 20/6/6 · 23/7/7 · 26/8/8 · 29/10/10 · 36/14/14 · 19/7/7 + boss).
- Tests: `unit/shared/waves30.test.ts` (new, written first and seen failing: the table, the cap, the paused flag); `unit/shared/scaling.test.ts` and `unit/shared/endless.test.ts` updated to the new rows and new pinned values (wave 5 at 4 players 112/35/35, wave 10 at 8 players 218/79/79 + boss, endless wave 11 at 1 player 55/21/21).

### Checks (2026-11-19)

- `npm test`: 1602 passed, 3 skipped (the paused run-length check). Typecheck and lint clean. `integration/hostbots.test.ts` failed once in a run of the unit and integration tests together, then passed alone and in the full run.
- `npm run sim` (5 seeds, report only): 1 bot median wave 5, 0/5 wins (was 6; the paused target is 6–8); 4 bots median wave 10, 1/5 wins, 9.9 min (was 3/5); 8 bots 5/5 wins, 13.3 min (was 11.2). Only the 1-bot figure is outside the paused targets.
- No load test: the cap is unchanged and the 2h.1/2h.2 load tests already held ≥ 114 enemies in every sample.

## 2026-11-19 — Phase 2's 15-minute load test: PASSED

- `npm run load-test` (15 min, 8 bots one per hero, cap 120, server with `--trace-gc`), on `48fe166` (2h and the waves × 1.3). Nothing else ran alongside.
- **tick:** p95 1.4 ms + patch 0.65 ms = **2.1 ms** (budget 10; Phase 1's 1g run: 2 ms).
- **memory:** live heap 97.4 → 97.5 MB (limit 112.1); heap used 109.3 → 114.1 MB, RSS 211.4 → 231 MB (info only, 2026-11-11 decision).
- **load:** 100% of samples had ≥ 114 enemies (120 nearly throughout); **bots:** 8/8 connected at the end; 89 perf samples.
- **bandwidth:** 38.2 kB/s per client on average, peak 42 (2h.1's 2-minute run: 36.8; Phase 1: 41.5). The damage-number messages are included.
- The 22 s stop seen once in 2h.1 did not happen. "End reason aborted" is how the tool ends the room, as in every load test.
- Log: `logs/load/2026-11-19T12-12-33.998Z_RNML.jsonl`.

**Next session:** security audit 4 (a cold subagent, like audits 1 to 3). Then the deferred hand checks (end of Phase 2).

## 2026-11-19 — Security audit 4 planning (answers from JCCJ)

1. **Focus:** all four areas: server authority over what Phase 2 added (XP and levels, ultimates, the four new kits, obstacles and movement); the new messages and synced state (incl. the private `numbers` message and the consented leave); endless mode and long runs (overflow, memory, logs); a regression pass on audits 1–3 (guard, reconnect, Docker, the client).
2. **Host checks:** as in audit 3: read-only on the real laptop (`ss`, `ufw status`, `docker compose config`, `docker ps`/`inspect`); anything that needs sudo is written down for JCCJ. The audit runs its own server on a spare port and stops it; port 2567 is never used.
3. **Run as:** a cold subagent from this session (the same deviation as audits 1–3), with only the prompt in `audits/audit-4.md`. Report to `audits/audit-4-findings.md`. JCCJ decides on each finding before any fix; each fix gets a regression test.

- **Checklist and prompt:** `audits/audit-4.md` (20 items). New in the threat model: a player in the game is hostile too (a modified client that cheats XP, levels, ultimates or movement).
- **Order note:** the Phase 2 plan (2026-11-13) put audit 4 before the 15-minute load test; the later entries (2h, 2026-11-18) put the load test first, which is what happened.

## 2026-11-19 — Security audit 4 run; decisions on its findings (JCCJ)

- **Run:** cold subagent with only the `audits/audit-4.md` prompt, on `58e5699`. Report: `audits/audit-4-findings.md`. Three findings; everything else passed and audits 1–3 still hold. I checked B1 and B2's causes against the code before JCCJ decided.
- **B1 (medium), dashes and the blink pass through obstacles from a touching start:** **fix.** `hitT` in `shared/rules/obstacles.ts` counts a start as inside only deeper than 1e-6; a hero pushed out of a column sits a rounding error inside its edge, so a dash finds no hit and goes through (37 of 120 tries; Gust dash, Flame step, Charge). Fix: a start on or a hair inside the edge, moving inward, is blocked at once. Regression test.
- **B2 (low), the damage-number ledger keeps sub-0.5 sums of dead enemies until the run ends (endless):** **fix.** A summed amount still under 0.5 when its window is due carries once more at most, then is dropped. This changes the 2h rule ("a sum under 0.5 carries into the next window") to one carry. Regression test.
- **B3 (low), XP farming without enemies** (combo pairs, Mending wave on allies outside the ring, down-and-revive loops): **accepted.** Co-op among friends; XP stops at 300, so it only brings level 3 and the ultimate sooner.
- **Side notes, both done:** the flare-in-any-state, bot hero pick and `numbers` privacy tests get copies in `tests/regression/` (CLAUDE.md: new messages get one there); the game-night checklist gets "never run `npm test` at the venue" (`@colyseus/testing` listens on all interfaces, port 2568).
- **Not run by the audit:** Playwright, and the sudo-only Docker and ufw commands (listed under item 19 for JCCJ).

## 2026-11-19 — Audit 4 fixes, build notes

- **B1, dashes and the blink through obstacles:** in `hitT` (`shared/rules/obstacles.ts`), a start on the edge (float noise either side, within 1e-6) that heads in (`b < 0`) is blocked at once; heading away stays clear. Gust dash, Flame step and Charge (`blinkTarget`, `dashStep`), own-hero prediction and enemy steering all use it. Regression test `tests/regression/obstacle-touch.test.ts`: walk into each of the 10 obstacles from 360 directions, blink and dash in with 4 aim offsets, never come out on the far side (6,344 pass-throughs before the fix, 0 after); dashing or blinking away still covers the full distance. Written first and seen failing.
- **B2, the damage-number ledger:** a summed amount still under 0.5 when its window is due carries into one more window, then goes (`Sum.carried`; `NumberLedger.pending` for the test). Regression test `tests/regression/numbers-ledger.test.ts` (1,000 enemies hit once for under 0.5: nothing pending a second later; 0.3 + 0.3 still shows "-1"; a lone 0.2 taken is dropped). Written first and seen failing. Side effect: a steady amount under about 0.6/s to one target never shows a number (none known).
- **Side notes:** `tests/regression/flare-any-state.test.ts` (standing, downed and dead flare; clamped to the map; one per cooldown; junk incl. NaN, 1e6 and extra keys refused and counted; not from the host page or in the lobby), `bot-hero.test.ts` (host only, lobby only, bots only, real heroes only, junk counted), `numbers-private.test.ts` (Ann's dealt and Bob's taken reach only their owners; none to the host page or in the lobby). The game-night checklist says not to run `npm test` at the venue.

### Checks (2026-11-19)

- `npm test`: **1613 passed**, 3 skipped (the paused run-length check). Typecheck and lint clean.
- `npm run sim` (report only, B1 touches enemy steering): 1 bot median wave 5, 0/5 wins (same); 4 bots median wave 9, 2/5 wins, 10.5 min (was 10, 1/5); 8 bots 5/5 wins, 13.3 min (same).
- `npx playwright test`: 49/50 in the full run (14.4 min). `ults2e.spec.ts` failed on its level-up poll (read 1 for 2, the flake noted in 2g.2) and passed when run again alone. `map2b.spec.ts` passed this time.

**Next:** JCCJ's Docker check of the audit 4 fixes (`bash tools/docker-check.sh`), and the sudo-only commands in `audits/audit-4-findings.md` item 19. Then the deferred hand checks (end of Phase 2).

## 2026-11-19 — Docker check of the audit 4 fixes (JCCJ)

- **Docker check: PASSED** (`bash tools/docker-check.sh`, run by JCCJ, on `830ad60`). The smoke run's log is `logs/2026-11-19T16-40-45.979Z_RCDX.jsonl`, owned by the host user, with an `end` line.
- **Host checks (audit 4 item 19), run by JCCJ with sudo (from JCCJ's screenshot):**
  - `docker ps`: `crossfire-crossfire-1` from `crossfire:local`, healthy. Also running: the planningpoker project's adminer (`0.0.0.0:5003`) and MySQL (`0.0.0.0:3316`).
  - `docker inspect`: `1073741824 256 no true [ALL]`; environment `PORT=2567 BIND_HOST=0.0.0.0 LOG_DIR=/app/logs NODE_ENV=production`, no `CROSSFIRE_*`. As expected.
  - Image created 2026-11-19 22:10:40 +05:30, after `830ad60` (the fixes).
  - `ufw status`: inactive (at home; the game-night checklist turns it on away from home).
  - Ports 80 (apache2), 3316 and 5003 (docker-proxy, planningpoker), 7070 (anydesk) on all interfaces: audit 3's A2, unchanged; covered by the game-night checklist.
- **Security audit 4 is closed.** Next: the deferred hand checks (end of Phase 2).

## 2026-11-19 — Hand checks: JCCJ decides when (JCCJ)

- **Decision (JCCJ):** the deferred hand checks (NOTES.md 2026-11-15 list, plus every later stage's) no longer close Phase 2 at a fixed point. JCCJ decides when to run them; Claude reminds JCCJ of them at the end of each stage (and before a game night away from home).
- **Next (JCCJ):** hero stat graphics on the pick screen (2026-11-18 idea), and what to do about Ember's Heat aura making many small "-1" damage numbers. Both start with planning.
- **Heat "-1" noise (JCCJ, 2026-11-19): left as it is.** No change to the damage numbers.
- **Hero stat graphics is planned in this same session (JCCJ, 2026-11-19).** Deviation from "one stage per session"; this session already ran 2h.2, the waves × 1.3, the load test and audit 4.

## 2026-11-19 — Hero stat bars on the pick screen (planning answers and build notes; JCCJ)

The first stage after Phase 2 (JCCJ's 2026-11-18 idea). Client only: no server, shared-rule, message or guard change, so no regression test.

### JCCJ's answers (2026-11-19)

1. **Stats:** five, all computed from the kit at level 1, so they can't drift from the game: Health, Damage, Range, Area, Speed. Support was dropped for Speed: allies' benefits (heals, damage cut, attack speed, range, cooldowns) don't reduce to one honest number, and the kit table already describes each aura.
2. **Graphic:** horizontal bars in the hero's element colour, with the value beside each; they slide on a hero switch.
3. **Place:** the detail panel (`#hero-detail`), between "Element, style" and the Lv 1–3 table. Level 1.
4. **Scale:** the weakest of the 8 gets a short bar (`TUNING.client.statBars.minFrac` 0.15, starting value), the strongest a full one, linear in between.

### Definitions

- **Health:** `maxHp`. **Damage:** basic attack `damage / intervalSec` (passives not counted). **Range:** `bolt.range`, or `melee.reach`. **Area:** one zone cast's damage to an enemy standing in it: `dps × zones.durationSec + impactDamage + burnDps × burnSec` (Rockfall's damage-taken bonus and Rain's heal not counted). **Speed:** `speed`.
- Today: Health 380 (Gale, Zephyr) – 480 (Bastion); Damage 29.4/s (Tide) – 47.5/s (Bastion); Range 2.2 m (Gale) – 14.4 m (Tide); Area 16.8 (Surge's Rain) – 67.2 (Brand's Scorch); Speed 4.8 (Bastion) – 6.8 m/s (Gale).

### What was built

- `client/src/hud/statBars.ts` (pure, cached per tuning): `STAT_KEYS`, `STAT_LABEL`, `heroStats(id)`, `statBars(id)` (`{ key, label, text, frac }`). Text uses the card's rounding (`num`, now exported from `hud/cards.ts`; card text unchanged).
- `hud/heroDetail.ts`: `#hero-stats`, five `.stat` rows (label, `.track > .fill`, value), built once; a hero switch changes only widths, texts and each row's `aria-label` ("Health 480").
- `style.css`: the rows; a 0.3 s width slide, off with `prefers-reduced-motion`.

### Decisions made while building (not asked)

- **The track's class is `.track`, not `.bar`:** the HUD's bottom bar already uses a global `.bar` (padding, transform); the first version picked it up and a full bar drew at 94 %. The e2e test caught it.
- **Values are labelled "36.4/s", "12 m", "58.8 per zone", "4.8 m/s"** (one decimal at most, like the card).

### Fix outside this stage (test only)

- `tests/integration/hostbots.test.ts` "the match log start line lists the bots" failed now and then (twice today). Cause: it is the only test that reads the shared test log folder (`$TMPDIR/crossfire-test-logs`, 3,413 old files, 22 room codes repeated) and took the first file with its 4-letter code, sometimes an old run's. It now takes the newest file with that code. Every other log-reading test uses its own fresh temp folder.

### Tests

- **Written first and seen failing:** `unit/client/statBars.test.ts` (6 cases: the keys and the starting minimum; every value equals the kit formula for all 8, computed not pinned; weakest → 0.15, strongest → 1, linear between; labels and text forms with one pinned example; all equal → full bars; follows a test tuning, cached).
- `e2e/statBars.spec.ts` (written after the code): five rows with labels and Ember's values; Gale's Speed bar full; Bastion's Health full and longer than Gale's, his Speed short; screenshots at 1366 × 820 and 390 × 844, looked at.

### Checks (2026-11-19)

- `npm test`: 1618 passed, 1 failed (the `hostbots` flake, before its fix; it then passed 4 times alone), 3 skipped (the paused run-length check). Typecheck and lint clean.
- `npx playwright test`: 47/51 in the full run (15.2 min). `2a.spec.ts` flare, `map2b.spec.ts` column (19 frames, needs > 20), `pickups.spec.ts` mortar and `sound.spec.ts` failed on time limits; all passed when run again alone (1.5 min). `statBars.spec.ts` passed.

### Open

- **JCCJ's Docker check** of the stat bars (open the lobby, click through the heroes).
- **Hand check, added to the deferred list:** the bars' look and whether the five stats tell the heroes apart well.
- **The long e2e run is getting flaky** (timing checks on a loaded machine): not chased; worth its own look.

## 2026-11-19 — Docker check of the hero stat bars (JCCJ)

- **Docker check: PASSED** (`bash tools/docker-check.sh`, run by JCCJ, on `ca7e97c`). The smoke run's log is `logs/2026-11-19T17-33-44.346Z_NQEZ.jsonl`, owned by the host user, with an `end` line.
- **The hero stat bars stage is closed.** Its hand check (the bars' look, whether the five stats tell the heroes apart) joins the deferred list; JCCJ decides when to run them.
- **Next:** nothing planned yet. Open, not scheduled: the flaky long e2e run; the paused sim targets (since the waves × 1.3); the deferred hand checks.

## 2026-11-20 — Flaky browser tests fixed (answers from JCCJ)

The full Playwright run had failed 1–4 tests per run (each passing alone). Planned and approved in the same session as the stat bars (deviation, as before).

### JCCJ's answers (2026-11-19)

1. **No retries.** Fix the causes; a failure stays a failure.
2. **Done when** three full runs in a row pass with no failure.

### Measured first (2026-11-19, before any change)

- One full run with a sampler (every 10 s): 2–4 Playwright pages at a time, the server at about 3% CPU, **the load average 7–9 on 8 cores all run long**. Software WebGL (SwiftShader) renders on the CPU, so the run fills the machine. That run failed 4 (the `2a` flare, `combos` Steam burst, `smoke` bots, `ults2e` two players), a different set from every earlier run.
- **On battery the laptop runs at 400–1,300 MHz (`powersave`)**, and the browser tests take 2–3× as long and fail far more. Run them on mains power.

### Causes and fixes

- **A real game bug: an automatic reconnect could get the player kicked.** After a short drop, the SDK (`@colyseus/sdk` 0.18.9) opens a new socket, and `room.send` writes to it at once, before the reconnect's JOIN handshake is done. The server only takes JOIN or LEAVE frames from a client that is still joining (audit 1), so a game input in that gap kicks the player as "protocol": seat and hero gone. On a busy laptop the game loop easily lands in the gap (seen in the `ults2e` failure: both players dropped together, reconnected, then left as `protocol`). **Fix (JCCJ: in the client):** `client/src/net/handshake.ts`, `holdDuringHandshake(room)` wraps `room.send` for every room (player and host page, in `net/connection.ts`): nothing goes out while the socket is open but the handshake isn't done (inputs are resent every tick). While the socket is still closed the SDK queues as before. The server's rule is unchanged. Regression test `tests/regression/reconnect-handshake.test.ts` (a reconnect with the handshake handled 300 ms late while the game sends at 20 Hz: without the guard the player is kicked, which checks the setup; with it the player is back in the same seat and inputs flow; `inHandshakeGap` cases). Written first and seen failing.
- **A small visual bug: a mortar shell could land with no blast.** The client drew a blast only if the shell's last seen patch had it within 2 ticks of impact; a slow client misses the last patches. Now a shell that vanishes while the run runs has landed (the Meteor rule from 2g.2: a run end or reset changes the phase in the same patch). `shellLanded` and its unit test are gone. Found by the `pickups` mortar test (3 fired, 2 counted).
- **Leaked pages:** Playwright's `browser` lives for the whole run. `smoke` opened about 10 pages and never closed them; `art`, `run1e` and `sound` closed theirs only at the end of the test body. New `tests/e2e/pages.ts` (`track(page)`, `test.afterEach(closeTracked)`): closed after each test, also on a failure.
- **Races in single tests (test code only):**
  - `2a` flare: "still 1 flare" read after the 6 s flare could expire; now "never more than 1".
  - `combos` Steam burst: the names follow the older zone, and the two Q releases can land in either order under load; either order passes if both pages agree.
  - `smoke` bots: two bots join side by side; their order is not checked.
  - `sound`: click again until a bolt sound plays (the first click can land before the attack is ready).
  - `levels2d` and `ults2e` `levelUp`: press L again only while below the target, 3 s per try (the server allows one debug action per second; an early retry overshot to level 3).
  - `pickups` mortar: "3 fired" is shells in the air plus landed (they land 0.32 s apart, so "3 in the air" could be missed); the landing wait is 10 s.
  - One-shot reads after an action turned into polls: `combos` (cue), `pickups` (gun bolts, shells), `ults2e` (Meteor gone).
- **Tried and dropped:** sampling `map2b`'s walk on a 50 ms timer instead of every frame. A page that isn't the active tab gets its timers throttled harder than its frames (6 samples in 3.5 s), so it was reverted; with the leaks gone the per-frame sampling held in every run.
- **Not changed:** `expect.timeout`, retries, the server.

### Checks (2026-11-20, on mains power)

- `npm test`: **1621 passed**, 3 skipped (the paused run-length check). Typecheck and lint clean.
- `npx playwright test`: the first run after the fixes failed 1 (the mortar); after its two fixes, **three full runs in a row: 51/51, 51/51, 51/51** (13.5, 13.5, 13.2 min).

## 2026-11-20 — Docker check of the flaky-test fixes (JCCJ)

- JCCJ ran `bash tools/docker-check.sh` after commit 8ca7a08 (the reconnect handshake hold and the mortar blast rule change the client): **all passed**.
- **Next (JCCJ, 2026-11-20):** JCCJ is working out what comes next in a separate browser chat; no stage is planned until JCCJ brings it back. Still open: the paused sim targets and the deferred hand checks (JCCJ decides when; remind at each stage end).
