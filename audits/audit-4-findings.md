# Security audit 4: findings

**Scope:** the end of Phase 2 (stages 2a–2h and the waves × 1.3 retune), at commit `58e5699`. Focus (audits/audit-4.md): server authority over XP, levels, ultimates, the four new kits and the obstacles; the new messages and synced state; endless mode and long runs; a regression pass on audits 1–3.
**Method:** a cold read of the code and config, then scripts against the real `World` and a live production server. The server ran as `NODE_ENV=production PORT=2690 LOG_DIR=<scratch>/logs/server node --import tsx server/src/index.ts`, from a copy of the repo in the scratch folder. The test suite also ran in that copy, with the test port moved to 2691 and bound to 127.0.0.1 (see item 16).
**Scratch folder:** `/tmp/claude-1000/-home-joey-Documents-Projects-crossfire/9c888135-901f-4147-b195-19bebb84da35/scratchpad/audit4/`. The repo copy is `repo/`. Scripts: `repo/tools/sim/clip-repro.ts`, `blink-probe2.ts`, `ledger-probe.ts`, `xp-farm.ts`, `move-fuzz.ts`, `repo/tools/probe-live.mts`, `repo/tools/probe-numbers.mts`. Outputs: `vitest-all.out`, `vitest-reg.out`, `probe-live.out`, `server.out`, `logs/`.
**Not changed:** nothing in the repo except this file. Nothing was committed. No `git stash` or `checkout`. The client was built only in the copy. Port 2567 was never used, and the running game container (pid 3215230, up since before the audit) was only read through `/proc`. No sudo was used. The audit server and every test process were stopped; afterwards `ss -tlnp | grep -E ':269[0-9]|:2568'` came back empty.
**Not run:** Playwright (`npx playwright test` builds into the repo's `client/dist` and starts its own server with `CROSSFIRE_DEBUG=1` outside the allowed ports). Docker commands that need the socket (`docker ps`, `docker inspect`): the socket is root-only. They are listed under item 19 for JCCJ.
**Versions:** `@colyseus/core` 0.18.25, `@colyseus/ws-transport` 0.18.4, `@colyseus/schema` 5.0.43, `ws` 8.22.1, `express` 5.3.0, `tsx` 4.23.15, Node 22.21.0 locally and `node:22.23.4-bookworm-slim@sha256:5ec2…6d` in the image, Docker 29.8.0 (snap).

## Summary

| #   | Finding                                                                                                                                                                            | Severity   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| B1  | Gust dash, Flame step and Charge go **through** a column or rock when the hero stands against it (37 of 120 tries). Any unmodified client can do it: walk into the column, press E | **MEDIUM** |
| B2  | Endless: the damage-number ledger keeps every leftover sum under 0.5 for dead enemies until the run ends: about 3,600 more entries per hour at 8 players, each walked every tick   | **LOW**    |
| B3  | XP can be farmed with no enemy involved: combo pairs (60 XP/min each), allies stepping out of the ring for Mending wave (97 XP/min) and down-and-revive loops (50 XP/min)          | **LOW**    |

Everything else passed. Audits 1–3 still hold (items 16–20). The host laptop's own exposure from audit 3, A2, is still there today at home (item 19); the game-night checklist covers it.

---

## B1: dashes and the blink pass through obstacles from a touching start (MEDIUM)

**Checklist:** 4 (fails), 5 (positions stay valid).

**Where.** `shared/rules/obstacles.ts:73-85`, `hitT`, used by `segmentBlocked`. That serves `blinkTarget` (`shared/rules/abilities.ts:42`) and `dashStep` (`abilities.ts:66`), so Flame step, Gust dash and Brand's Charge.

```ts
const c = fx * fx + fz * fz - R * R;
if (c < -INSIDE_EPS) return 0;      // only "clearly inside" is blocked
...
const disc = b * b - a * c;
const t = (-b - Math.sqrt(disc)) / a;
return t < 0 || t > 1 ? -1 : t;     // -1 = clear
```

A hero who walks into a column is left by `pushOutOfObstacles` (`obstacles.ts:80-105`) at exactly `o.r + radius` from its centre. With float rounding, `c` comes out a hair either side of 0, about ±1e-15. When it is slightly negative, `disc > b²`, so `t < 0`. The segment then counts as clear even though it heads straight into the obstacle. The comment says "a start resting on the edge that moves away is clear", but moving _in_ is clear too.

**Reproduction.**

- `repo/tools/sim/clip-repro.ts` uses the real `World`, with an empty wave table so no enemies interfere. A Gale, an Ember and a Brand each hold W into column 6 at (2.72, 10.14) from 3 m south for 2 s, then press E aimed north through it. 40 tries per hero, with the start shifted 1 cm each time:
  ```
  gale 2 touching gap -4.44e-16 z before 9.040 after 16.840 THROUGH
  ember 0 touching gap -4.44e-16 z before 9.040 after 15.040 THROUGH
  { stopped: 83, through: 37 }
  ```
- `repo/tools/sim/blink-probe2.ts` runs the pure functions over all 10 obstacles, 360 approach angles and 4 aim offsets. With gap 0 (exactly touching), the blink crosses columns 871 times in 1,440 and rocks 607 times in 1,440. Every pass-through needs gap 0, and gaps of 1e-9 or more never pass.
- A hostile client needs nothing special. The messages are ordinary inputs: `{moveX:0, moveZ:1, …}` for about 2 s toward the column, then one input with `cast:'e'` and the aim behind it. A miss is just tried again after the cooldown.

**Impact.** Map v2's obstacles are meant to be solid to heroes (NOTES 2026-11-14). Any player can get through a column or rock about one time in three. They can escape through cover, or reach the far side of a rock in one move. No crash, no NaN and no position inside an obstacle: `move-fuzz.ts` ran 275,661 crafted inputs with 0 bad positions (item 5). It also breaks the open 2b hand check ("Flame step and Gust dash stopping"). Own-hero prediction runs the same function on slightly different floats, so a client can predict "stopped" while the server says "through". The result is a visible snap.

**Proposed fix.** In `hitT`, treat a start on the edge that moves inward as blocked at once:

```ts
if (c < -INSIDE_EPS) return 0;
const b = fx * dx + fz * dz;
if (c <= INSIDE_EPS && b < 0) return 0; // touching (float noise either side) and heading in
```

Moving away (`b >= 0`) stays clear, as the comment intends. Enemy steering (`steerAround`) uses `hitT` too. With the fix, a touching enemy steers instead of walking in and being pushed out, which is also fine.

**Regression test** (`tests/regression/obstacle-touch.test.ts`):

- (a) Pure: for every obstacle and 360 angles, walk a hero circle into it with `stepHero` until it rests. Then `blinkTarget` and `dashStep` toward the centre (offsets 0, 0.3, 0.6, 1.0 m) must end on the near side.
- (b) The `World` scenario above: Gale, Ember and Brand, 40 tries each, 0 pass-throughs.
- (c) A hero resting on the edge that dashes _away_ still moves the full distance.

---

## B2: the damage-number ledger grows through an endless run (LOW)

**Checklist:** 12, 13 (fails, slowly).

**Where.** `server/src/sim/numbers.ts:69-103,122-126`. A per-tick sum (zones, burns, Heat, Hurricane, combo fields) that is still under 0.5 when its window closes is kept, and a new window opens (`due()` sets `s.start = nowSec`). When its enemy dies, nothing more ever adds to it. So the entry stays in `viewer.dealt` and `flush` walks it every tick until `clear()` at the end of the run. The ledger is never told an enemy is gone: `removeDeadEnemies` (`world.ts:2047-2058`) releases the enemy only.

**Reproduction** (`repo/tools/sim/ledger-probe.ts`): the real `World`, endless mode, 8 bot heroes (one of each), seed 1, stepped headless with the bot brain:

```
min   5 wave   7 kills   1599 enemies 120 pendingSums 227 forDeadEnemies 218
min  30 wave  16 kills   9617 enemies   8 pendingSums 1577 forDeadEnemies 1570
min  60 wave  23 kills  17573 enemies 120 pendingSums 3234 forDeadEnemies 3214
min  90 wave  29 kills  27120 enemies 120 pendingSums 5514 forDeadEnemies 5425
END phase ended result wiped wave 29 kills 27452 pendingSums 5571 forDeadEnemies 5532
```

No client action is needed: normal play produces it. A player can speed it up only by dealing more small ticking damage.

**Impact.** The growth is linear, about 60 entries per sim minute at 8 players. Each entry is a `Map` slot plus a small object, so it stays well under 1 MB per hour. The tick pays one more map step per entry, about 110,000 a second after 90 minutes. Endless runs end on a wipe (about 90 minutes for 8 bots), so this is slow growth, not an outage. It breaks the "no steady growth" rule only in endless. The leftover numbers are also never shown, which is harmless.

**Proposed fix.** Give the ledger a `forgetEnemy(uid)` that removes that uid from every viewer's `dealt` (back to `free`), and call it from `removeDeadEnemies` before `release`. A leftover of 0.5 or more could still go out at once, if JCCJ wants the last tick shown.

**Regression test** (`tests/regression/numbers-ledger-bound.test.ts`):

- (a) Unit: `dealt('a', 7, 0.3, false)`, flush past several windows with enemy 7 forgotten, and the ledger holds no sum for 7.
- (b) The endless sim above for 30 sim minutes: at every 5-minute sample, the pending dealt sums are at most players × live enemies. Today it is 1,577 at minute 30, with 8 enemies alive.

---

## B3: XP can be farmed without enemies (LOW)

**Checklist:** 1 (authority holds; the farming loops asked about all exist).

**Where.**

- **Combo XP:** each fuse gives both casters `xp.combo` (5) at the moment of fusing (`world.ts:942-948`), whether or not the combo touches an enemy.
- **Heal XP** (`xp.perHealHp`, 0.05 per HP restored to a teammate): Mending wave (`:1000`), High tide (`:1097`), Healing rain (`:1441`) and Wellspring (`:834`). It counts HP lost to the ring's drain too.
- **Revive XP:** 10 per stand-up (`:2076`), also for a teammate who walked out of the ring on purpose.

**Reproduction** (`repo/tools/sim/xp-farm.ts`): the real `World`, with an empty wave table (no enemy ever spawns, 0 kills):

```
combo pair, 60 s, enemies alive 0, kills 0: combos 12, XP A 60 (L1) B 60 (L1)
Mending wave + 7 allies out of the ring, 60 s: Tide XP 97.1 (L2); kills 0
revive loop, 120 s: revives 10, XP B 100 (L2), A 90 (L2, catch-up), kills 0
```

In a real run, the messages are ordinary inputs:

- Ember and Tide both send `cast:'q'` with the same aim point whenever their Q is ready.
- Allies hold `moveX:1` until they are past 20 m, and walk back when they are low.
- Player A stands at 20.6 m until downed. Player B stands next to A with `revive:true`.

**Impact.**

- No modified client is needed. Two cooperating players do it with the normal game. The server never takes XP or level from the client.
- XP stops at 300 (level 3), so the most a pair gains is reaching level 3 and the ultimate sooner. That is about 5 minutes of combo farming. The 8-bot sim reaches wave 7 (around level 3) in 5 minutes anyway (`ledger-probe.ts`).
- Nobody else is harmed, and it doesn't fit the brief's idea of XP from fighting.
- In a lobby, while dead or while paused, nothing is earned (`grantXp` `:681`, and `step` doesn't run). Kills go to the last hitter, or for Heat to the strongest Ember in range, by design.

**Proposed fix (JCCJ to decide; accepting it is reasonable):**

1. Give combo XP only when the combo damages at least one enemy (once per combo, on its first hit).
2. Optionally, count heal XP only for HP a teammate lost to enemies, not to the ring. That needs a per-hero "enemy damage since last full HP" counter; it is probably not worth it.
3. Revive loops need a teammate to give up 50% of their HP and 3 s each time. Accept them.

**Regression test** (for fix 1, in `tests/regression/xp-farm.test.ts`): two heroes in an empty-wave `World` who fuse 12 combos in 60 s gain 0 XP. A combo that hits one rusher gives each caster 5 XP once.

---

## Checklist results

### Server authority over Phase 2

1. **PASS for authority; FINDING B3 for farming.**
   - XP and level are computed only in `World` (`grantXp` `world.ts:680-687`, `levelUp` `:700-707`, `stepCatchUp` `:713-722`). Nothing in any message sets them.
   - Dead heroes earn nothing (`:681`). In a lobby or while paused, `step` doesn't run (`HoldRoom.ts:919`).
   - Self-heals give no XP (`grantHealXp` `:690-692`).
   - Soak XP needs real enemy hits taken under Stone skin (`hitHero` `:1801`).
   - Kills go to `e.lastHitBy` (`:665-673`). A departed hero's zones and bolts credit nobody (`heroes.get` → undefined).
   - The heal, ring-damage and revive loops all work (B3).
2. **PASS.**
   - The cap is 3: `levelUp` returns at `levels.max` (`:701`), XP is capped at `xpCap` (`:682-684`), and catch-up lifts only to the second-lowest level (`shared/rules/levels.ts:378-385`).
   - `debugLevel` needs `HoldRoom.debugHeroSwitch` (`HoldRoom.ts:1115-1122`). Only `index.ts:17` sets it, from `CROSSFIRE_DEBUG === '1'`.
   - Neither `docker compose config` nor the `Dockerfile` CMD nor `npm run server` (`tsx src/index.ts`) sets `CROSSFIRE_DEBUG`. The running container's environment (`/proc/3215230/environ`) has `NODE_ENV=production`, `PORT=2567`, `LOG_DIR`, `BIND_HOST` and no `CROSSFIRE_*`.
   - Live (`probe-live.out`): 10 `debugLevel` messages (no payload and `{}`), plus `debugHero` and `debugCrate`, from a player mid-run → `level 1 hero ember crate ""`, no crates.
   - `tests/regression/debug-level.test.ts` passes.
3. **PASS.**
   - `canCastUlt` (`shared/rules/ultimates.ts`) needs a standing hero at level 3 or more with `uCd` run out. A down clears `pendingCast` (`world.ts:781`). Inputs while paused or outside a run are dropped (`HoldRoom.ts:314`).
   - `uCd` runs in sim time in every status (`:776`), so it freezes in a pause.
   - A reconnect keeps the hero and its cooldown. Back to lobby resets level and `uCd` together (`heroes.ts:225-227`).
   - Meteor goes at the aim, clamped to the 11 m cast range (`:1069`), with the aim already clamped to the 40 m map (`validation.ts:51-55`). Fortress goes where Bastion stands. Both are capped by a 16-slot pool; when it is full, no cooldown is spent.
   - The damage and heals use `TUNING.ultimates` as they are. Rampage's heal is 30% of the swing's nominal damage, capped at max HP (`:1356`).
   - Live: 10 `'u'` casts at level 1 → `uCd 0`, no ult. `tests/regression/ult-cast.test.ts` passes.
4. **FINDING (B1)** for dashes and the blink. The rest passes:
   - E cooldowns go through `canCast` (`world.ts:799-800`).
   - The Spike line, Wind wall and Charge have fixed lengths. A Wind wall is capped at 8 alive (`tuning.ts` `zephyr.utility.cap`; when the pool is full, no cooldown, `:1052`).
   - Tidal guard sets the shield rather than adding to it (`:1038`), so it never stacks.
   - Every self-heal is capped at max HP: Bloodfire, Lifetide, Rampage (`:1349-1356`), Steroids, Rain (`:1440`) and the ring with Wellspring (`ring.ts:28`). A level-up adds only the max-HP gain (`:705`).
   - Aura levels come from the heroes' server-side levels.
   - Nobody leaves the map: `constrainToArena` (`movement.ts:37-57`).
5. **PASS.**
   - `sanitizeInput` refuses non-finite numbers and anything beyond ±1e4, clamps the move vector to length 1 and the aim to 40 m, and needs an increasing `seq` (`validation.ts:28-57`, `world.ts:417`).
   - `move-fuzz.ts` sent 288,000 inputs, 3 per tick per hero. They mixed NaN, ±Infinity, -0, 5e-324 and ±1e4 with aims at obstacle edges, while all 8 heroes spammed E every tick and 'u' at random. 275,661 were accepted and 12,339 refused. Result: 0 NaN or off-map positions and 0 heroes or bolts inside an obstacle.
   - Bolts at an edge: `segmentBlocked` with pad 0 is exact. A bolt starts at the hero's centre, at least 0.5 m off any obstacle, so B1's touching case can't happen to bolts.
6. **PASS.**
   - `MSG.settings` (`HoldRoom.ts:448-456`) takes exactly `{assist: boolean}` and changes only this player's own aim snapping. It is on by default for everyone, so turning it off gains nothing.
   - The only other things taken from the client are its input (`revive`, `attack`, aim and move, all checked as above; `qHeld` is stored and never read, `world.ts:426`) and the perf report (log only, audit 3 item 18).

### Messages and synced state

7. **PASS, with three test gaps.**
   - Every message goes through the frame gate (`HoldRoom.ts:218-222,692-707`) and the token bucket, and then:
     - `setMode`: host only, lobby only, own `mode` key only, prototype checked (`:419-425`, `validation.ts:72-79`).
     - `'u'`: a `CAST_IDS` member (`validation.ts:40`).
     - flare: exactly `{x,z}`, finite, within ±1e4, clamped to the map, 10 s cooldown, refused while paused (`:459-468`, `world.ts:297-310`, `players.ts:23-39`).
     - `debugLevel`: the debug flag and an empty payload (`:361-367`).
     - `botHero`: host only, lobby only, bots only (`:409-416`).
     - the consented leave: Colyseus' `LEAVE_ROOM` frame, allowed by the gate (`:95-96`).
   - Live: a player's `setMode` and `botHero` in the lobby, the host's `setMode` mid-run and a player's `pick` mid-run were all refused (`probe-live.out`).
   - **No `tests/regression/` file for:** the flare in any state (covered in `tests/unit/server/flare.test.ts` and `tests/integration/players1f.test.ts`), `botHero` and the host's hero picks (`tests/integration/hostbots.test.ts`), and the privacy of `numbers` (`tests/integration/numbers2h.test.ts`). Each is tested, but not where the brief says.
8. **PASS.**
   - The ledger takes amounts only for heroes in the run (`world.ts:661-663`). `sendNumbers` sends each player only their own entry (`HoldRoom.ts:936-943`), and the host page gets nothing.
   - By design (NOTES 2026-11-18), a combo partner gets the combo's damage, and a healer gets the target's id and amount (HP and ids are synced state already).
   - Live (`probe-numbers.mts`): a Tide got heal numbers for Bob and herself; a Gale got only her own `h` and `t`; the host page got none.
   - Size: at most one message per tick per player, with one `d` pair per enemy hit. The largest seen was 31 pairs (8-bot sim) and 10 live. A client can only make its own messages bigger.
   - Bandwidth: 38.2 kB/s per client at 8 bots and 120 enemies, numbers included (NOTES 2026-11-19 load test).
9. **PASS.**
   - New fields: `level`, `xp`, `uCd`, `ultT`, `shield` and the packed `auras` (`state.ts:57-65`); `mode`; `walls`; `ults`.
   - None of them holds a seed, a wave's contents or a token. The run's seed stays in `HoldRoom.seed` and the log only.
   - Session ids appear in `ZoneState.owner` and in `numbers.h`. They were already public as the keys of `players` since Phase 1, and reconnection tokens are separate values (`@colyseus/core` `Room.mjs:1039`, `generateId()`).
10. **PASS.**
    - A consented leave goes straight to `onLeave` with reason `quit` (`HoldRoom.ts:593-601`). It frees the seat and removes the hero, with its XP, for the rest of the run.
    - A rejoin mid-run is refused (`onAuth` `:496`; live: `409 Run in progress`). So leave-and-rejoin loops exist only in the lobby, where no XP exists, no log line is written, and the per-address reservation limit (2 per 5 s) applies.
    - When the pauser leaves, the pause stays and the host resumes (`:614`). When the last host page leaves, the bots go (`:615-618`).
    - `tests/regression/leave-quit.test.ts` passes.
11. **PASS.**
    - The cooldown is 10 s per hero in sim time (`world.ts:772`), refused while paused. The point is clamped to 40 m. The pool holds 8, and each flare lasts 6 s, under the cooldown. One log line per accepted flare.
    - Live: 100 flares at `(1e4, -1e4)` in 0.3 s → one flare at (28.3, -28.3) and one `flare` log line.

### Endless and long runs

12. **PASS, apart from B2.**
    - Wave sizes grow linearly (`scaling.ts:46`: 1 + 0.08 per wave), not by powers.
    - Boss HP is ×1.25^k. Even at wave 100 that is about 2.9 M HP at 8 players, within float32. It would overflow only after about 390 bosses (wave 3,900).
    - `wave` and `EnemyState.level` are `uint16` (`state.ts:78,229`). They would wrap only after 65,535 waves; the 8-bot sim reached wave 29 in 90 minutes.
    - `actSeq` wraps at 256 on purpose. `lastSeq` is `uint32` and `seq` is at most 2^31−1. Entity uids are JS numbers.
    - `simSec` adds 0.05 per tick in float64, which drifts by about 1e-10 over 10 hours; the ledger's windows allow 1e-6.
13. **FINDING (B2)**; everything else is bounded.
    - Server pools are fixed size (`world.ts:214-224`).
    - `departed` holds at most 8 rows per run, since there are no joins mid-run.
    - Every per-player map in `HoldRoom` is emptied in `onLeave` (`:602-612`). The guard's maps forget closed sockets and idle addresses.
    - The heap in the 90-minute 8-bot sim moved between 15 and 53 MB with no trend, apart from the ledger.
    - The client's damage numbers come from a pool capped at 40 (`client/src/render/numbers.ts`, `TUNING.client.numbers.cap`).
14. **PASS.**
    - The 15-minute 8-bot load log is 43.7 KB, so about 175 KB per hour (`logs/load/…RNML.jsonl`; most of it is the perf line every 10 s).
    - Lines a client can trigger are bounded: `flare` once per 10 s per player (at most about 130 KB/h for 8), `ult` once per 90 s, `level` at most twice per run, `left` once, `paused` bounded by the host's resume, and drop/reconnect cycles as in audit 3 (about 170 KB/h per address).
    - A run that never ends keeps one write stream open. It closes on a wipe, Back to lobby, the last player leaving, or room disposal (`HoldRoom.ts:630,641,883`).
15. **PASS.**
    - The spawn queue holds exactly one wave's enemies and is reused (`waves.ts:46-62`). Spawns stop at the cap, with no banked burst (`:76-83`).
    - Telegraphs are pooled enemies under the same 120 cap. Boss summons stop when the pool is full (`world.ts:1847`).
    - Nothing else queues.

### Regression pass on audits 1–3

16. **PASS.**
    - In the copy, `npx vitest run tests/regression tests/integration/run1e.test.ts` → `Test Files 21 passed | 1 skipped (22), Tests 124 passed | 3 skipped`. `runlength.test.ts` is skipped on purpose (`TARGETS_ACTIVE = false`, NOTES 2026-11-19).
    - The full suite, minus the `docker-check.sh` cases that start a port-0 listener on 0.0.0.0, gave `1599 passed, 1 failed, 5 skipped`. The failure was `run1e.test.ts` "sawEnemyBolt" while my live probes loaded the machine; it passed on the rerun above. `npm run lint` in the repo is clean.
    - What the regression files cover:
      - `host-spoof`, `matchmake-gate`, `matchmake-lan`: audit 1 F1 and F2;
      - `frame-flood`, `half-join`, `slow-reader`: F3, F4, R1 and O1;
      - `seat-squat`: R2;
      - `name-*`: R3 and F5;
      - `zero-hp-grab`, `seed-unpredictable`: audit 2;
      - `cross-origin`, `reconnect-replay`, `kicked-reserve`, `connection-cap`, `lan-list`: audit 3 A1, A3, A4, A6 and A7;
      - `debug-level`, `set-mode`, `ult-cast`, `leave-quit`: Phase 2;
      - `runlength`: the sim band.
    - No Phase 2 path goes around a guarded one: every new message is a room message behind the same gate, and Phase 2 added no HTTP route (`app.ts:272-293`).
    - **Note:** `npm test` listens on **all interfaces**. `@colyseus/testing`'s `boot()` ignores its port argument for a `Server` instance and calls `listen(2568)` with no host (`node_modules/@colyseus/testing/build/index.mjs:7-10`). While tests run, the test rooms (`hold_quick`, `hold_boss`, …) are reachable from the LAN. `npm run lan-check` caught it during this audit (`*:2568`). That's fine at home, where the checklist runs them. To make it explicit, the checklist could add "never `npm test` at the venue", or the helpers could pass a `BIND_HOST` of 127.0.0.1.
17. **PASS.**
    - Live, from the LAN address 192.168.1.141 and loopback:
      - `/api/lan` from the LAN → 403, from loopback → 200 (`{"addresses":["192.168.1.141"]}`);
      - `create` from the LAN → 403;
      - `Host: evil.example` → 421;
      - a foreign `Origin` on `create` → 403;
      - `/host` has `X-Frame-Options: DENY` and `frame-ancestors 'none'`, and no `Access-Control-Allow-Origin` without an Origin.
    - The guard code is unchanged since audit 3 (`guard.ts`), and its regression files pass.
18. **PASS.**
    - The A3 wrapper is still in place (`HoldRoom.ts:226-231,552-559`), and `reconnect-replay.test.ts` passes.
    - A consented leave has no reconnection, by Colyseus design.
    - A mode change is room state, so it survives Back to lobby (`set-mode.test.ts`). A player still dropped at Back to lobby keeps their seat for the 30 s window. The next start waits for them, since `ready` is reset (`:908`).
    - Kicked addresses are refused at the HTTP gate (`kicked-reserve.test.ts`).
19. **PASS for Docker and the image; audit 3 A2 still open on the laptop.**
    - `docker compose config`: `cap_drop: [ALL]`, `read_only: true`, `tmpfs: /tmp`, `mem_limit: 1073741824`, `pids_limit: 256`, `cpus: 2`, `logging: json-file max-size 10m max-file 3`, `restart: 'no'`, `network_mode: host`, and the environment has only `BIND_HOST`, `LOG_DIR` and `PORT`.
    - The `Dockerfile` pins both stages by digest, runs `npm ci --omit=dev` and `USER node`, and copies only `shared/`, `server/`, the package files and `client/dist`. `.dockerignore` leaves out `.git`, `.claude`, `logs`, `node_modules` and `assets/kaykit`.
    - `npm audit --omit=dev` → `found 0 vulnerabilities`.
    - Host, read-only:
      - `ss -tlnp` shows 0.0.0.0:2567 (the game container), and still 0.0.0.0:3316, 0.0.0.0:5003, 0.0.0.0:7070 and \*:80;
      - `ss -ulnp` shows mDNS and the browser's UDP only;
      - `/etc/ufw/ufw.conf` says `ENABLED=no`.
      - `npm run lan-check` works and reports exactly these: FAIL, ufw off.
      - So audit 3's A2 host state is unchanged at home. The game-night checklist (NOTES "Game-night host checklist") is still right for Phase 2. Nothing in Phase 2 adds a port, a service or an environment switch.
    - **Commands for JCCJ (need sudo):**
      ```
      sudo docker ps --format '{{.Names}} {{.Image}} {{.Status}} {{.Ports}}'
      sudo docker inspect crossfire-crossfire-1 --format '{{.HostConfig.Memory}} {{.HostConfig.PidsLimit}} {{.HostConfig.RestartPolicy.Name}} {{.HostConfig.ReadonlyRootfs}} {{.HostConfig.CapDrop}} {{.Config.Env}}'
      sudo docker image inspect crossfire:local --format '{{.Created}}'   # is the image newer than 58e5699?
      sudo ufw status verbose
      sudo ss -tlnp | grep -E ':(80|3316|5003|7070) '
      ```
20. **PASS.**
    - `client/src`, `client/index.html`: no `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, `DOMParser` or `srcdoc` (grep clean).
    - Phase 2 text is all set as text:
      - the level and ultimate toasts ("Ana: Meteor") use `setText` (`game.ts:1195,1227`);
      - the team panel uses `setText` (`hud/teamPanel.ts:87-92`);
      - the host page bot list and hero picks use `el(…, {text})`, and the name in `aria-label` is set through `setAttribute` (`hud/host.ts:180-205`);
      - the cards are built from kit data;
      - damage numbers use `textContent` (`render/numbers.ts:57`);
      - flare tags use `setText` (`render/tags.ts:65`).
    - `localStorage`: `loadSettings` takes only booleans, a finite volume clamped to 0..1 and a known tier, and catches errors (`settings.ts:42-62`, `render/tiers.ts:31-41`).
    - The production build (in the copy): one JS and one CSS file, no source maps. `window.__crossfire` is still a plain object of display state (`debug.ts`). Its Phase 2 additions (level, XP, uCd, ultimate counters, numbers counters, preview) are all things the server already sends this player, and it has no functions or tokens.

## Suggested fix order

1. **B1** (treat a touching, inward start as blocked in `hitT`). It also unblocks the open 2b hand check. It is a one-line rule in shared code, so prediction and the server change together.
2. **B2** (`forgetEnemy` on enemy removal), before long endless nights.
3. **B3**: JCCJ decides. The cheapest useful change is combo XP only for a combo that hits an enemy. Accepting the heal and revive loops is reasonable.
4. Optional housekeeping: move the flare, `botHero` and `numbers`-privacy checks into `tests/regression/` (item 7). Bind the test server to 127.0.0.1, or add "no `npm test` at the venue" to the host checklist (item 16).

Each fix gets the regression test named in its section, written first and seen failing.
