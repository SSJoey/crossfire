# Security audit 5: findings

**Scope:** the end of Phase 3 (stages 3a-3l, with the Coil rounds and "The Coil with Citadel off") and Phase 4's stages H1 and H2, at commit `0e22afe` (`git diff 58e5699..HEAD`, 245 files). Checklist: `audits/audit-5.md`.
**Method:** a cold read of the code and config, then scripts against the real `World` (headless, 8 heroes, all three maps, Citadel on and off), a live production server, the full test suite and a 3-minute load test, all from a copy of the repo.
**Scratch folder:** `/tmp/claude-1000/-home-joey-Documents-Projects-crossfire/21359a9f-478d-4613-968e-ae9925550dab/scratchpad/audit5/`. The repo copy is `repo/`. Probe scripts: `repo/tools/probe/move-fuzz.ts`, `b1.ts`, `worst.ts`, `enemy-inside.ts`, `live.mts`, `pong.mts`, `pong2.mts`. Outputs: `vitest-all.out`, `server.out`, `logs/`.
**Run as:** `NODE_ENV=production PORT=2692 LOG_DIR=<scratch>/logs/server node --import tsx server/src/index.ts` (no `CROSSFIRE_DEBUG`, no `CROSSFIRE_LOAD_ROOM`). The load test used port 2693. The vitest run used port 2691 (see the method note below). Port 2567 was never touched.
**Not changed:** nothing in the repo except this file. No commit, stash or checkout. No sudo. The client was built only in the copy. Every process I started was stopped; at the end `ss -tlnp | grep -E ':269[0-9]|:2568|:2597'` was empty.
**Not run:** Playwright (it builds into the repo's `client/dist` and starts its own server with `CROSSFIRE_DEBUG=1`). `docker ps` and `docker inspect` (the socket is root-only), `ufw status` (needs root). They are listed under item 19 for JCCJ.
**Versions:** `@colyseus/core` and `ws-transport` as in the lock file (unchanged since audit 4), `ws` 8.22.1, Node 22.21.0 locally.

**Method note (for the next audit).** The copy needs its own `node_modules`. A symlink to the real one made the workspace links `@crossfire/*` resolve into the real repo, and `@colyseus/testing`'s `boot(createApp(...))` always listens on its own default port 2568, whatever port you pass (it ignores the second argument when given a `Server`). In the copy I changed that default to 2691 inside the copied `node_modules` and moved `static.test.ts` and `loadroom.test.ts` (which call `boot` without a port) to 2691. With that, the suite runs fully off the host's ports.

## Summary

| #   | Finding                                                                                                                                                                                | Severity           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| C1  | `ws` 8.22.1 has a high advisory (GHSA-37g9-w4hg-h9qr, unbounded automatic pong replies; fixed in 8.23.0). `npm audit --omit=dev` fails. Bounded in practice by the stalled-reader drop | **LOW**            |
| C2  | The audit-4 B1 regression test only covers Open field with no citadel. B1 holds on all six map/citadel combinations today, but nothing would catch a regression there                  | **LOW** (test gap) |

Everything else passed: no medium or high finding. No Phase 3 or Phase 4 change broke audits 1-4. All 2,383 tests pass (item 16).

---

## C1: `ws` 8.22.1 advisory GHSA-37g9-w4hg-h9qr (LOW)

**Checklist:** 19 (dependencies, `npm audit --omit=dev`).

**Where.** `package.json:50` (`"ws": "^8.22.1"`), `package-lock.json` (`node_modules/ws` 8.22.1, unchanged since audit 4). `npm audit --omit=dev`:

```
ws: Memory exhaustion DoS via unbounded automatic pong responses - https://github.com/advisories/GHSA-37g9-w4hg-h9qr
range >=8.0.0 <8.23.0, severity high (CVSS 7.5), fixAvailable: true
1 high severity vulnerability
```

The advisory is new (published after audit 4; the lock file did not change in `58e5699..HEAD`). `@colyseus/ws-transport` asks for `ws ^8.19.0`, so 8.23.0 satisfies it.

**Reproduction** (`repo/tools/probe/pong.mts`, `pong2.mts`): a host-role socket joined to a production server on 2692 stops reading its TCP socket (`ws._socket.pause()`) and sends masked WebSocket ping control frames (125-byte payloads) in a loop. Control frames are not Colyseus messages, so `maxMessagesPerSecond` and the token bucket never see them.

```
rss start MB 114
round 4  pings sent 100000 server rss MB 132
round 9  pings sent 200000 server rss MB 150
round 14 pings sent 300000 server rss MB 150   (then the socket closed, code 1006)
6 sockets at once: 150 -> 210 MB, all 6 dropped after about 16 rounds
```

The server's own stalled-reader drop (`HoldRoom.ts:747`, `bufferedAmount`) then cuts the socket, so memory stops at about +10 to +36 MB per socket. With the per-address cap of 16 sockets (`TUNING.net.maxConnectionsPerIp`) that is a few hundred MB at most against the container's 1 GB `mem_limit`. A longer or smarter sender (one that keeps the backlog just under the drop threshold) was not tried.

**Impact.** A hostile device on the LAN can push the server's memory up and stall the tick while pongs are queued; in the worst case Docker kills the container (`restart: 'no'`, so the game ends until the host restarts it). The attack needs a seat reservation first, which the per-address limits throttle. LAN only.

**Proposed fix.** Update `ws` to 8.23.0 or later (`npm update ws`, check the lock file, rebuild the image). Add `npm audit --omit=dev --audit-level=high` to `tools/docker-check.sh` so the game-night check fails on it.

**Regression test** (config test in `tests/unit/tools/`, like the Docker ones): read `package-lock.json` and fail if `node_modules/ws` is below 8.23.0 (or any `--omit=dev` high advisory is open). Optionally `tests/regression/ping-flood.test.ts`: a joined raw socket with a paused reader sends 200,000 ping frames; the server drops it and its RSS growth stays under 50 MB.

---

## C2: B1's regression test does not cover the new maps (LOW, test gap)

**Checklist:** 7, 16.

`tests/regression/obstacle-touch.test.ts` walks heroes into `TUNING.arena.obstacles` only (Open field, citadel off), and calls `blinkTarget` and `dashStep` with their default obstacle list. Stage 3 added the Three gates wall (171 solids), The Coil (360), and the citadel platform in all three (+7 to +103), none of them in that test.

I re-ran the audit-4 B1 probe on every combination (`repo/tools/probe/b1.ts`): for each solid, every 2 degrees around it, a hero is walked into it until it rests, then Flame step and Gust/Charge dash are aimed through it (4 sideways offsets, ranges 8 and 16 m):

```
field citadel false solids 10  rested 1800  through 0 outside 0 insideAfter 0
field citadel true  solids 17  rested 3008  through 0 outside 0 insideAfter 0
gates citadel false solids 171 rested 5323  through 0 outside 0 insideAfter 0
gates citadel true  solids 274 rested 8214  through 0 outside 0 insideAfter 0
coil  citadel false solids 360 rested 19304 through 0 outside 0 insideAfter 0
coil  citadel true  solids 361 rested 19484 through 0 outside 0 insideAfter 0
```

So B1's fix (`hitT`, `obstacles.ts:65-85`) holds everywhere today.

**Proposed fix:** extend the test, written first: loop over `mapLayout(id, TUNING, citadel)` for the three maps and both flags, use `obstaclesFor(citadel, TUNING, layout)` and `layout.ring` as the arguments of `stepHero`, `blinkTarget` and `dashStep`, and assert `through === 0` (a sample of angles is enough to stay fast).

---

## Checklist results

### Server authority over Phase 3

1. **Overcharge (`'g'`): PASS.**
   - `tryOvercharge` (`world.ts:2334-2369`) asks `canOvercharge` (`shared/rules/citadel.ts:152-166`): citadel on and standing, hero standing, element cooldown run out, `surfaceDist <= overcharge.range` (3 m). The position is the server's, never the client's.
   - Down or dead heroes never reach it: `stepHeroes` skips them (`world.ts:1401-1418`) and clears `pendingCast`. In the lobby, while paused and when the run is over, `step` does not run and `MSG.input` returns early (`HoldRoom.ts:318`).
   - The cooldown is per element for the room (45 s, `ocCd[i]`), in sim time (frozen by a pause), kept across reconnect (it lives in the World), reset in `start()` (`world.ts:610`), so Back to lobby clears it. Repeated casts in one tick: `pendingCast` is a single latched slot and one cast is used per tick (`world.ts:685`).
   - Water repair is capped at max HP (`world.ts:2354`).
   - Live (`live.mts`, production server): `cast:'g'` in the lobby is dropped; at the spawn (3.6 m from the centre, inside the range) it fires once: `ocCdFire 44.85`, count 1.
   - Test: `tests/regression/overcharge-cast.test.ts`.
2. **`setMode`: PASS.**
   - `sanitizeMode` (`validation.ts:72-100`): a plain object, 1 to 3 keys, only `mode`, `citadel`, `map`; real booleans; known map and mode ids; the prototype checked. `HoldRoom.ts:425-440`: host only, lobby only.
   - Live: a player's `setMode` in the lobby changed nothing; the host's payloads with an unknown map, `citadel:'true'`, an extra key, an own `__proto__` key, an array map, `null`, `5` and `"coil"` were all refused (state stayed `endless coil false`); `{mode:'endless', map:'coil', citadel:false}` was accepted (The Coil with the citadel off is allowed since 2026-12-02); mid-run `setMode` from the host and from a player changed nothing.
   - Tests: `set-mode.test.ts`, `set-mode-citadel.test.ts`, `set-mode-map.test.ts`, `set-mode-coil.test.ts`.
3. **Magnet target: PASS.**
   - `magnetTarget` (`shared/rules/pickups.ts:220-280`) reads the aim from the server's stored input (already clamped to the map by `sanitizeInput`), refuses non-finite values, and only picks things within `magnet.range` and `clickRadius`. It never takes the boss, an enemy already pulled, a hero who is not downed, or the puller itself.
   - A pull has one target per hero, `pullBusy` stops two pullers on one target, and `pullStep` moves at 14 m/s and stops at a solid (the dash rule; B1 holds on all maps, C2). The pull ends when the target is gone, the puller is down, or the pulled hero stands up (`world.ts:1060-1127`). `pullKind`, `pullUid`, `pullHero` are single fields per hero: nothing grows. `removeHero` ends the pull (`world.ts:486-488`).
   - Test: `tests/regression/magnet-target.test.ts`.
   - Design note (not a finding): a teammate can magnet a downed ally toward themselves, wherever they stand. That is the feature; it does not let a client set a position.
4. **Crates: PASS.**
   - Pick-up is resolved by the server in the crate step (`world.ts:755-770`, `resolveGrab`), one crate to one hero in loop order, so two players cannot both get it. The crate cap and pool are fixed (`crateCap`, `world.ts:411,628`). `R` is `canUseSlot` plus an empty-after-use slot (`world.ts:782-786`): one crate, one use.
   - Turrets: `TurretPool` of `turret.cap` = 8 (`tuning.ts:387`), one per owner (a new one replaces the old, `pickups.ts:84-95`), placed at the owner's own server position (never inside a solid), 15 s life, cleared when the owner leaves (`world.ts:486`) and at `start`/`stop`. If the pool were full the crate would still be spent, but with 8 heroes and one turret each it cannot fill.
   - Amphetamines: `ampT` is set (not added) to 8 s (`world.ts:809-811`), speed x1.3 on walking only. Rockets and gun: `ammo` is set, `ammo` is `uint8` (max 30). `clearPickups` ends everything on going down, on a hero switch and at a run's start.
   - Test: `tests/regression/turret-cap.test.ts`.
5. **The citadel: PASS.**
   - `citadelHp` changes in four places, all in the sim: the start (`world.ts:601`), the water overcharge (`:2354`), the spring tier (`:2404`), the wave-end repair (`:3525`), and `hitCitadel` (`:2476-2490`, enemy hits only: swings, boss slam, enemy bolts). No message carries a number toward it.
   - The hold platform joins `obstacles` through `obstaclesFor` (`citadel.ts:55-61`); the platform edge is also `ring.holdRadius` in `constrainToArena`. `move-fuzz.ts` (below, item 7) found 0 heroes inside any solid, citadel included.
   - When it falls the run ends with `result: 'fell'` (`HoldRoom.ts:972-985`). `canOvercharge` needs `citadelHp > 0`.
6. **Enemy sim abuse: PASS.**
   - Corpses: a fixed pool (`corpses.ts`, `corpseCap` 64), the oldest overwritten when full. Raising and summons stop at the enemy cap (`enemies.spawn` returns null at the cap, `world.ts:3047-3056`, summon `break`). Enemy bolts are pooled (`EnemyBoltPool`). The spawn queue is one wave's worth.
   - Worst case (`worst.ts`): 8 bots, all 8 heroes, endless, citadel on, 8 turrets placed every second, 20 sim minutes per map. Enemies reached the cap of 120 and corpses 64. Tick time (the sim step only) on The Coil: p50 0.89 ms, p95 1.63 ms, p99 2.49 ms, one outlier of 13.6 ms (JIT or GC); Three gates: p95 1.61 ms, max 4.4 ms. Heap about 12 to 13 MB at the 10-minute mark. The 3-minute load test (item 15) measured 7.5 ms p95 tick plus 0.85 ms patch.
   - Enemies in solids (`enemy-inside.ts`, 12 sim minutes, 8 bots, about 1M enemy samples per combination, all three maps, citadel on and off): 0 enemies inside a solid by more than 0.15 m and 0 off the map, except 6 samples of a collapsed revenant overlapping a Coil rock by about 0.2 m with the citadel off (`revenant/collapsed (14.1, 2.3)` against a rock at (13.0, 2.9), r 0.9). It is a standing corpse; it stays put and moves out when it rises. Cosmetic, not a finding.
   - Assassin dashes and archer bolts against obstacles: `shotList`/`shotSolids` are used for every bolt and the assassin dash is a segment test (`world.ts:3207,3375`), so audit 4's B1 class is covered by the same code that C2 re-tested.
7. **Movement and geometry on the new maps: PASS.**
   - `move-fuzz.ts`: the real `World`, 8 heroes (one of each), 3 inputs per tick per hero for 3 sim minutes, on every map and citadel flag. Inputs mixed 0, -0, 5e-324, 1e-9, +-0.5, +-1, +-1e4 and random values, aims at obstacle centres and at weird values, casts `none/q/e/r/u/g` at random, 40% of the moves aimed into a solid. Result for all six combinations: `bad 0 offmap 0 inside 0` (NaN or Infinity positions, heroes beyond the map radius, heroes inside any current solid). Max step 4.5 ms.
   - `sanitizeInput` is unchanged: finite numbers only, within +-1e4, move vector clamped to length 1, aim clamped to this run's ring (`HoldRoom.ts:320-323`: the Citadel maps' x1.5 radius).
   - B1: see C2 (holds on all six).
8. **Phase 4 (H1, H2): PASS.**
   - The aura mask is rebuilt server-side every tick from the heroes' positions and levels (`world.ts:1376`, `auraMask`) and synced read-only (`HoldRoom.ts:1218`). No message carries it; `sanitizeInput` has no aura key.
   - Retribution (`hitHero`, `world.ts:3110-3118`): reflection goes through `damageEnemy(..., true)`, which never reflects, so no recursion; it needs a live attacker (`attacker.hp > 0`); credit goes to the Bastion; the share is `reflectFrac` of the hit, once per enemy hit.
   - Shred state (`h.shred`, `world.ts:1400`) is cleared by `clearKitEffects` on a hero switch and at run start; per-hero, nothing grows. Sapping (`e.sapT`, `e.sapMul`) lives on the enemy. Kindling and Kindled fury read `h.auras` and the enemy's own `burnT` (no slot array). Piercing winds sets `shot.pierce` per projectile from the pool.
   - Prospector: `auraXpMul` is applied only to kill XP (`world.ts:1251`), not to combo or heal XP, so it does not extend audit 4's B3 farming. XP is still capped at `xpCap`; levels cap at 3.
   - Level-scaled fields: `heroKit(id, level)` reads `h.level` (server, 1 to 3; `uint8` in the schema). `debugLevel` is the only way to change it outside play and it is closed (item 21).
9. **Client-reported values: PASS.** The client sends only `input`, `ready`, `pick`, `settings` (exactly `{assist: boolean}`: `validation.ts:143-149`), `perf`, `flare`, `pause`, and the host's commands (`grep 'send(' client/src`). Camera mode, minimap, sound and graphics settings never leave the client. Live: `settings {assist:false, camera:'overview'}` and `{assist:'no'}` were refused.

### Messages and synced state

10. **Every message since audit 4: PASS.**
    - `git diff 58e5699..HEAD -- shared/types.ts` adds no message type. It adds the cast id `'g'` (in `CAST_IDS`, checked by `sanitizeInput`), the `citadel` and `map` keys of `setMode` (checked by `sanitizeMode`), `ARMED_IDS`, `PULL_KINDS`, `MAP_IDS`, enemy kinds and states. Every message still goes through `gateFrame` and the token bucket (`HoldRoom.ts:218-224`, unchanged); `guard.ts` was not changed in the range (`git diff --stat` shows nothing for it).
    - Regression tests present: `overcharge-cast`, `magnet-target`, `turret-cap`, `set-mode`, `set-mode-citadel`, `set-mode-map`, `set-mode-coil`, `debug-level`. No test is missing for something added in Phases 3 and 4.
11. **Synced state: PASS.**
    - New fields (`state.ts`): the citadel and overcharge fields, `map`, `TurretState`, `pullKind/pullX/pullZ`, `ampT`, `EnemyBoltState`, `WallState`, `UltState`, enemy `kind` (uint8). Corpses are not synced. Nothing holds a seed, a reconnection token or an upcoming wave. `TurretState.owner` and `ZoneState.owner` are session ids, already public as the keys of `players` (audit 4, item 9).
    - Wrap checks: `citadelHits`, `galePulses` and the `ocCount*` fields are `uint16` and wrap on purpose with `& 0xffff` (`world.ts:2432,2492,2366`); the client only compares them for change (`game.ts:1171`). `ammo` max 30 fits `uint8`; `wave` and enemy `level` are `uint16`; `level` is capped at 3.
    - Bandwidth (load test, 8 bots, The Coil, Citadel, 8 turrets, 114+ enemies): average 43.1 kB/s, max 45 kB/s per client, patch 0.85 ms.
12. **The `numbers` message: PASS.** `tests/regression/numbers-private.test.ts` and `numbers-ledger.test.ts` pass. New sources credit the owner id given to `damageEnemy` (Retribution: the Bastion; turrets and rockets: their owner), and `sendNumbers` still sends each player only their own entry. Audit 4's B2 is fixed (a leftover sum carries once, then goes: `numbers.ts:17-36`).

### Long runs and load

13. **Memory and pools: PASS.** Pools are fixed size (enemies, bolts, enemy bolts, corpses 64, turrets 8, crates). `worst.ts`: heap 12 to 13 MB at the 10-minute mark in a 20-minute endless run; the load test's memory check says "run too short to judge" (3 min), the 15-minute run passed on 2026-12-02 per NOTES. Per-player maps in `HoldRoom` are cleared in `onLeave` (unchanged since audit 4).
14. **Logs: PASS.** The 3-minute load run wrote 11 KB (about 220 KB per hour, mostly perf lines). Lines a client can trigger: `overcharge` (once per element per 45 s), `used` and `pickup` (bounded by crates), `ult` (90 s), `flare` (10 s), `level`; all take names only (`HoldRoom.ts:1009-1052`). A run that never ends keeps one stream open and closes it on a wipe, a fall, Back to lobby or room disposal, as before.
15. **Load: PASS.** `npm run load-test -- --minutes 3 --citadel --turrets --map coil --port 2693`: `PASS tick p95 7.5 ms + patch 0.85 ms = 8.4 ms (budget 10)`, `100% of samples had >= 114 enemies`, `8 of 8 bots connected`, `bandwidth avg 43.1 kB/s, max 45 kB/s`, `Load test PASSED`. Nothing queued without bound.

### Regression pass on audits 1-4

16. **Tests: PASS.** In the copy, with the test port moved to 2691: `Test Files 210 passed | 1 skipped (211)`, `Tests 2383 passed | 3 skipped | 1 todo` (`vitest-all.out`). `tests/regression/` covers: bot hero and enemy-kind, connection cap, cross-origin, debug level, enemy indices, flare in any state, frame flood, half-join, host spoof, kicked reserve, LAN list, leave/quit, magnet target, matchmake gate and LAN, name lookalikes and separators, numbers ledger and privacy, obstacle touch (B1; see C2), overcharge cast, reconnect handshake and replay, run length (skipped, targets paused), seat squat, seed unpredictable, set-mode x4, slow reader, turret cap, ult cast, zero-HP grab. I found no Phase 3 or 4 path that bypasses a guarded one.
    - Accepted, unchanged (NOTES.md Standing decisions): `npm test` boots its test rooms on all interfaces at port 2568 (and `static.test.ts` and `loadroom.test.ts` use that default). Never run it at the venue.
17. **The LAN boundary: PASS.**
    - `guard.ts` is unchanged. `app.ts` has the same routes: `GET /api/lan`, `GET / and /host`, `express.static(clientDir, { index: false })`, and Colyseus' matchmaking.
    - Live, production server on 2692, from the host's LAN address (not loopback): `/api/lan` 403; `/` 200; `Host: evil.example` 421; `Origin: http://evil.example` on a matchmake POST 403; `joinOrCreate` as a player 403 (matchmaking gate); `create` with `role:host` 403 `The host page only works on the host laptop.`
    - Static serving, `curl --path-as-is`: `/sounds/`, `/assets/`, `/logs/`, `/.env`, `/../NOTES.md`, `/%2e%2e/NOTES.md`, `/models/../../package.json`, `/%2e%2e%2f%2e%2e%2fpackage.json` all 404. `client/public/sounds` does not exist in the repo (empty manifest). The image copies only `shared`, `server`, `client/dist` (no `assets/`).
    - Per-address limits and kicked addresses: covered by `connection-cap`, `kicked-reserve`, `matchmake-gate`, `seat-squat`, all passing.
18. **Reconnect and seats: PASS.** `reconnect-handshake`, `reconnect-replay`, `seat-squat`, `kicked-reserve`, `leave-quit`, `reconnect-edge` and the citadel integration tests pass. In the World the overcharge cooldown and turrets belong to the room and the hero, so a reconnect keeps them; a consented leave removes the hero and its turret.
19. **Docker and the host: FINDING C1; the rest PASS.**
    - `docker compose config` (no sudo): `restart: "no"`, `cap_drop: [ALL]`, `read_only: true`, `tmpfs: /tmp`, `mem_limit` 1 GiB, `pids_limit` 256, `cpus` 2, `logging` json-file 10m x 3, `network_mode: host`, one bind mount `./logs:/app/logs`, `PORT=2567`.
    - `Dockerfile`: base image pinned by digest, `npm ci --omit=dev` in the runtime stage, `USER node`, healthcheck on `/api/lan`. `.dockerignore` now also lists `assets/kenney`.
    - Dependencies since audit 4: `package.json` adds only the `sounds` script; `package-lock.json` is unchanged. `npm audit --omit=dev`: 1 high (ws, C1).
    - `ss -tlnp` and `npm run lan-check` on the real laptop (game not running, my server on 2692 included): non-loopback listeners are `0.0.0.0:3316`, `0.0.0.0:5003`, `0.0.0.0:7070`, `*:80` and the IPv6 twins; `ufw` is off (`lan-check` WARN). This is audit 3's A2, unchanged; the game-night checklist in NOTES.md (stop apache2/anydesk, the two compose projects, ufw rule) is still right and `lan-check` still works (it exits 1 until those are stopped).
    - For JCCJ, needs root or the docker group (not run): `sudo ufw status verbose`, `sudo docker ps`, `sudo docker inspect <container> --format '{{json .HostConfig}}'`, `sudo ss -tlnp` (to see owners).
20. **The client: PASS.** `grep -rn "innerHTML|outerHTML|insertAdjacentHTML|document.write|eval(|new Function" client/src` finds nothing. Names are text (unchanged). `localStorage` is used only for settings (`hud/join.ts`, `render/tiers.ts`) with parsing helpers that fall back to defaults (existing unit tests). `window.__crossfire` (`client/src/debug.ts`) is a client-side view of state the server already sends (hero, level, xp, crate, ampT, pullKind, citadel fraction); it controls nothing. The sound manifest is empty, so no file is fetched.
21. **Debug gates: PASS.** `debugHero`, `debugCrate` and `debugLevel` all go through `debugAllowed` (`HoldRoom.ts:346-373,1163`), which needs `HoldRoom.debugHeroSwitch`, set only by `CROSSFIRE_DEBUG=1` in `index.ts`. The compose file and `CMD` do not set it. Live (production server, no env flags): a player in a running game sent `debugLevel` (with `{}` and with no payload), `debugHero {hero:'gale'}`, `debugCrate {kind:'magnet'}` and `{kind:'turret'}`; afterwards `level 1 hero ember crate "" armed ""`. `CROSSFIRE_LOAD_ROOM` unset: the `hold_load` room does not exist (`index.ts:8-11`; `loadroom.test.ts` covers it).

## Other observations (no action needed)

- A player can send a flare while alive (`flares while alive 1`). That matches CLAUDE.md ("right-click flare, any state, every 10 s") and `flare-any-state.test.ts`.
- `ocCd` (the overcharge cooldown) is per element for the whole room, not per player; stricter than "per player", matching CLAUDE.md ("every 45 s per element").
- Audit 4's B3 (XP farming) is still an accepted risk; Phase 3 and 4 add no new XP source (Prospector multiplies kill XP only; raised enemies grant kill XP like any other, within the level 3 cap).
- `docker`-less items I could not run are listed under item 19.

## Fix list for JCCJ to decide

1. C1: update `ws` to 8.23.0 or later, add the lock-file config test and the `npm audit` line in `tools/docker-check.sh`.
2. C2: extend `tests/regression/obstacle-touch.test.ts` to the three maps and both citadel flags.
