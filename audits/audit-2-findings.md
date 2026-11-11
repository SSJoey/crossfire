# Security audit 2: findings (2026-11-11)

A cold audit of `master` at `8d16251` (stage 1d.3 and its follow-up) against `audits/audit-2.md` and the
"Security guardrails and audits" section of BRIEF.md. Every client is treated as untrusted. No project
source or test file was changed.

**How it was checked.**

- I read the server simulation, the room, the shared rules and tuning, and the client code that shows
  synced strings. Every checklist item is answered below with file:line evidence.
- **Fuzzing the World directly.** `fuzz.ts` runs 4 heroes (one of each kit) for up to 40,000 ticks per
  seed, with real waves. Each hero gets:
  - 0 to 6 hostile inputs per tick, through `sanitizeInput`: random attack toggles, random
    `q`/`e`/`r` casts, out-of-order seqs and ±1e4 aim points;
  - random debug switches and debug crates;
  - crates handed out often, so the gun, mortar, steroids and flak paths all run.

  `basicAttack`, `castZone`, `castUtility`, `useSlot`, `fireGun` and `markMortar` are wrapped to check
  the cooldown, carry, ammo and mark rules. HP, position, timers and NaN are checked every tick. Four
  seeds, about 97,000 ticks in all: no invariant broke.

- **Live.** I ran a production-mode server (`NODE_ENV=production`, no `CROSSFIRE_DEBUG`) on
  127.0.0.1:2733, with logs going to the scratch folder (`live.mts`). A player sent:
  - `choosePassive`, `debugIntermission`, `debugHero` and four `debugCrate`;
  - 3 s of 100 inputs/s that cycle `q`/`e`/`r`/`none` and toggle `attack`.

  The result: no hero change, no crate, one Q, one E, about 3.3 attacks/s (Gale with Gust: 2.44/s, plus
  the cast acts). The match log held only `start`, `waveStarted`, `left` and `end`. The server was stopped
  afterwards.

- `npm test` passed (66 files, 800 tests) and `npm run lint` was clean.
- The scratch scripts are in
  `/tmp/claude-1000/-home-joey-Documents-Projects-crossfire/4d89fac0-5c38-441a-8d02-dd0b504f3355/scratchpad/audit2/`
  (`fuzz.ts`, `seed.ts`, `zero-hp-grab.ts`, `live.mts`).

## Summary

| #   | Finding                                                                                                                                                                                     | Severity | Checklist |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------- |
| F1  | The room seed is `Date.now() >>> 0`. Any client recovers it in about 25 ms from the first enemy or crate it is sent, then predicts every crate (time, place, kind) and every enemy spawn.   | **low**  | 19        |
| F2  | A hero drained to 0 HP by the ring is still `standing` when crates are grabbed in the same tick. It takes the crate, goes down at the end of that tick, and the crate is lost for the team. | **low**  | 6, 10     |

There are no high or medium findings. Nothing that audit 1 fixed has been broken by stages 1b to 1d (see
"Audit 1 rechecked" at the end). Observations O1 to O5 are not findings.

## Checklist

### Cooldowns and casts

**1. Q, E and R refused on cooldown, while not standing, while paused and with stale input; no extra casts. PASS.**

- **The gates:**
  - Q and E: `canCast(status, cd)` (`shared/rules/abilities.ts:7-9`);
  - R: `canUseSlot` (`shared/rules/pickups.ts:71-73`);
  - all three are checked once per tick in `stepHeroes` (`server/src/sim/world.ts:524-528`);
  - cooldowns tick down only in `step()`, at a fixed dt (`world.ts:505-506`).
- **A refused cast costs nothing.** The cooldown is set only after a successful cast
  (`world.ts:591, 642/656/667/677`). A Q refused because the zone pool is full returns before the
  cooldown (`world.ts:579`). R empties the slot only inside `useSlot`, after `canUseSlot` passed
  (`world.ts:336`).
- **Paused:** inputs are dropped while paused (`server/src/rooms/HoldRoom.ts:241`) and the tick does not
  run (`HoldRoom.ts:708`).
- **Stale input:** it clears `pendingCast` (`world.ts:491-499`). After a pause longer than 250 ms every
  hero is stale on the first tick, so a cast latched before the pause is dropped.
- **Sequence numbers:** must strictly increase (`world.ts:262`, `validation.ts:108-110`), so a replayed
  or older seq cannot latch another cast.
- **Tested:** the fuzz checked that no Q came less than 5 s after the last one and no E less than the
  cooldown it set. The live probe sent 300 cast inputs in 3 s and got one Q and one E.

**2. The latched cast can't queue several casts or cast after going down. PASS.**

- A cast is latched only into an empty latch (`world.ts:274`), so one per tick at most. The latch is
  cleared every tick, used or not (`world.ts:525`).
- It is also cleared when not standing (`world.ts:512`), on stale input (`:497`), on a hero switch
  (`server/src/sim/heroes.ts:106`) and on a new run (`heroes.ts:178`).

**3. Cast targets clamped; Flame step and Gust dash bounded. PASS.**

- **The aim point** is clamped to `mapRadius` in `sanitizeInput` (`shared/rules/validation.ts:47-53`).
- **The Q zone** is pulled back to `castRange` along the line from the hero to the aim
  (`abilities.ts:12-23`, `world.ts:566`). The hero and the aim are both inside the map disc, so the zone
  is too.
- **Flame step** is `clampCast` to its 6 m range, then `constrainToArena` (`abilities.ts:26-37`,
  `world.ts:639`).
- **Gust dash:**
  - it moves at `distance / durationSec` for exactly `durationSec` (5 ticks of 1.4 m = 7 m), and each
    step is constrained to the arena (`abilities.ts:40-51`, `world.ts:685-691`);
  - its direction is the server's unit aim vector (`world.ts:550-561, 672-674`);
  - the timer snaps to 0 (`world.ts:691`);
  - a switch or going down ends it (`heroes.ts:104`, `world.ts:514`).
- **Pause:** neither moves anything while paused (no step).

**4. Basic attack rate and the 1d.3 carry. PASS.**

- **The carry is bounded.** A cooldown goes below 0 only when it was above 0 at the start of the tick
  (`world.ts:504`), so the most it can carry is one dt. If no attack happens that tick, it is reset to 0
  (`world.ts:541`). So:
  - idle time cannot build credit;
  - an armed gun or mortar takes the click, so the `else if` at `world.ts:539` is skipped and the carry
    resets at `:541`;
  - going down resets it (`world.ts:516`);
  - the debug switch does not touch `attackCd`.
- **At most one basic attack per tick.** After an attack, `attackCd ≥ interval − dt > 0`. The shortest
  interval is Gale under Gust: 0.45 / 1.1 = 0.409 s.
- **The latch:** `attackTap` (`world.ts:276, 500-501`) adds at most one press per tick.
- **Tested:** the fuzz checked on every attack that `attackCd ∈ [−dt, 1e-9]` beforehand and that there
  was never a second attack in one tick. No violation.
- **Decided on the server:**
  - melee reach, arc and knockback (`abilities.ts:111-138`, `world.ts:758-800`);
  - bolt range and speed from the kit (`world.ts:744-755`);
  - aim assist (`world.ts:721-737, 760-777`).

**5. Debug hero switch keeps cooldowns and HP fraction, and is off without the flag. PASS.**

- `switchHero` (`world.ts:192-202`):
  - is refused unless the run is running and the hero is standing, off its switch cooldown, and
    switching to a different hero;
  - keeps `qCd`, `eCd` and `attackCd`;
  - sets `hp = frac × newMax` with `frac ≤ 1`, so it never heals beyond the fraction;
  - ends the kit's own effects (`heroes.ts:102-107`).
- The flag: `HoldRoom.debugHeroSwitch` is set only from `process.env.CROSSFIRE_DEBUG === '1'`
  (`server/src/index.ts:17`, `server/src/app.ts:34`). The room checks it first (`HoldRoom.ts:859-865`).
  Live, without the flag, `debugHero` and `debugCrate` changed nothing.

### Pickups

**6. Crates: standing, within grabRadius, empty slot, one taker, server-made. FINDING F2 (low).**

What passes:

- `resolveGrab` (`pickups.ts:50-68`) takes the nearest standing hero with a free slot, centre to centre
  within `grabRadius + 1e-9`. A tie goes to the lower index.
- One crate per hero per tick: the slot is set before the next crate is checked (`world.ts:320-328`).
- A crate is released once, and the loop runs downward, so the swap-release never visits a crate twice.
- **Positions and kinds come only from the server's seeded generator** (`world.ts:312-319`) or the
  gated `debugCrate` (`world.ts:209-219`). No message carries a crate position or kind except
  `debugCrate`'s validated `kind` (`validation.ts:67-73`).

What fails: "standing" means `status === 'standing'`, and a hero drained to 0 HP in `stepHeroes` is still
standing until `downDepletedHeroes` runs after the enemies (`world.ts:301`). See F2.

**7. R: refusals, steroids cap, flak. PASS.**

- **Refusals:** `canUseSlot` refuses an empty slot, an armed gun or mortar, and a hero not standing
  (`pickups.ts:71-73`).
- **Steroids** is `min(maxHp, hp + 0.4·maxHp)` (`pickups.ts:94-96`).
- **Flak:**
  - it sets `flakT = durationSec` and never adds to it (`world.ts:342`);
  - its multiplier is a fixed ×0.4 whenever `flakT > 0` (`pickups.ts:99-101`);
  - it is used only in `heroDamageTaken`, which only the enemy swing calls (`world.ts:1036-1044`). The
    ring drain uses `ringHealth`, without it (`world.ts:543`).

  See O2: a second flak resets the timer to 8 s, and no rule for that is recorded.

**8. Gun: shots, rate, numbers, no refill, no keeping it through a down, no Gust. PASS.**

- `ammo = shots` is set only in `useSlot` (`world.ts:346`), and R is refused while armed. Each shot
  takes 1 ammo (`world.ts:418`). At 0 the gun disarms (`world.ts:368-372`).
- The rate is `gunCd += intervalSec` per shot. The carry is under one dt while the click is held, and is
  clamped at 0 when it is released (`world.ts:360-376`).
- Damage, range, speed and hit radius come from tuning (`world.ts:405-417`). Gun bolts skip Kindle and
  Undertow (`world.ts:1163`).
- Gust is applied only in `basicAttack` (`world.ts:756, 800`), never in `stepGun`.
- Going down runs `clearPickups` (`world.ts:510`, `heroes.ts:92-99`).
- **Tested:** in the fuzz, no shot went past 30 per crate and none came faster than the interval.

**9. Mortar: one mark per crate, clamped, 3 shells, tuned numbers, no friendly fire. PASS.**

- `markMortar` disarms at once (`world.ts:432`), so attack edges, however fast, cannot mark twice. The
  fuzz checked one mark per crate.
- The mark is clamped to the 40 m edge (`pickups.ts:82-91`). The scatter is ±1.6 m from the server's RNG
  (`world.ts:428-429`).
- Shells land at `firstImpactSec + k·shellGapSec` (`pickups.ts:76-79`).
- `shellImpact` damages enemies only (`world.ts:447-465`). See O3 for the shell cap.

**10. Going down clears the slot, the armed gun or mortar, and the flak. PASS** (with F2's edge).

- `clearPickups` runs on the first tick a hero is not standing (`world.ts:508-511`). Shells already
  marked still land, as NOTES.md 2026-11-10 (item 8) allows.
- The crate a 0-HP hero picks up in the tick it goes down is cleared too, but it is lost (F2).

### Auras

**11. Auras worked out on the server only, standing to standing, once per kind. PASS.**

- `auraMask` (`shared/rules/auras.ts:162-173`) is computed at the start of `stepHeroes` from server
  positions and statuses (`world.ts:488`):
  - a target that is not standing gets 0;
  - a source that is not standing is skipped;
  - each bit is set at most once;
  - the radius comes from tuning.
- **Heat** is in `stepBurns` (`world.ts:1122-1142`): standing Embers only, and `break` after the first,
  so it counts once.
- **Nothing a client sends** reaches these functions except through the hero's own clamped movement.
  `HeroState.auras` is written only by the server (`HoldRoom.ts:896`).

**12. Bulwark, Wellspring, Gust and Heat limits. PASS.**

- **Bulwark** multiplies only in `heroDamageTaken` (`pickups.ts:107-116`). The lowest it reaches is
  0.85 × 0.4 × 0.4 × 0.85 ≈ 0.116, never 0. The ring drain does not use it (`ring.ts:14-29`).
- **Wellspring** adds a fixed 3 HP/s through `ringHealth`. The heal is capped at max HP (`health.ts`
  `applyHeal`), and downed or dead heroes get none (`ring.ts:24`, and their mask is 0).
- **Gust** appears only in `auraAttackInterval` in `basicAttack` (`world.ts:756, 800`).
- **Heat:**
  - it hits only targetable enemies with HP above 0 (`world.ts:1128`);
  - it hits each enemy once (`world.ts:1129-1136`);
  - spawning enemies are untargetable (`world.ts:994-998`).

**13. `choosePassive` and `debugIntermission` are unknown types. PASS.**

- Neither is in `MSG` (`shared/types.ts:76-98`) and the server has no handler for either. They reach the
  catch-all `*` handler, which counts them as unknown (`HoldRoom.ts:351-354`).
- Grep: no `intermission` or passive-pick code is left in `server/src`, `shared` or `client/src`, and the
  synced schema has no such field (`server/src/rooms/state.ts`).
- Covered by `tests/integration/auras.test.ts:72-89`. Live, both messages changed nothing and the client
  stayed connected.

### Damage and health

**14. Hero damage comes only from enemies and the ring; heals only by the rules. PASS.**

- Every write to a hero's HP (grep for `.hp =`):
  - the enemy swing (`world.ts:1044`) and the ring (`world.ts:543`);
  - steroids (`:339`), Mending wave (`:665`), the switch fraction (`:198`), revive (`revive.ts:100`) and
    the reset (`heroes.ts:168`).
- No input field names a hero or an amount.

**15. Enemy damage comes only from server attacks; no client target or amount; effects apply once. PASS.**

- `damageEnemy` is called only from:
  - the melee swing, bolts and gun bolts, zones and the earth impact;
  - combos (with `hitOnce` for bursts, `server/src/sim/combos.ts:92-96`);
  - burns, Heat and shells.
- Kindle sets `burnT` and does not add to it (`world.ts:1165-1166`).
- The input carries only a move vector, an aim point, buttons and a cast id (`types.ts:35-55`). Aim
  assist picks the target on the server.

**16. HP stays within 0..max; no NaN or Infinity. PASS.**

- `applyDamage` and `applyHeal` ignore non-finite or negative amounts and clamp the result (`health.ts`).
- Every division guards its divisor:
  - `len > 1e-6` (`world.ts:402, 553, 741`);
  - `d > 1e-6` (`world.ts:460, 840, 795`);
  - `maxHp > 0` (`world.ts:196`);
  - `d > range` (`abilities.ts:16`);
  - `d > mapRadius` (`pickups.ts:84`);
  - `len > 1e-6` (`movement.ts:259`);
  - `d < 1e-6` in `constrainToArena` (`movement.ts:274`).
- Every client number is finite and within ±1e4 before clamping (`validation.ts:17-19, 35-36`).
- **Tested:** the fuzz checked HP, position and all hero timers for finiteness and range on every tick,
  and enemy position and HP too. No violation.

### Debug commands

**17. Gates on `debugHero` and `debugCrate`. PASS.**

- `debugAllowed` (`HoldRoom.ts:859-866`) requires all of:
  - the flag;
  - a player seat (host pages are never in `players`, `HoldRoom.ts:383-388`);
  - `phase === 'running'`;
  - not paused.
- Both commands share the `switchCd` of `heroSwitchSec` (`world.ts:195, 200, 213, 217`).
- **Production never sets the flag:**
  - `npm run server` → `tsx src/index.ts` (`package.json:19`, `server/package.json:7`);
  - `Dockerfile:16, 31`;
  - `docker-compose.yml:24-27`, which sets only PORT, BIND_HOST and LOG_DIR.

  Only `npm run dev` (`package.json:21`) and Playwright set it (O1).

**18. With the flag on: no crash, crate pool capped, wave machine intact, no aura abuse. PASS.**

- `debugCrate`:
  - checks `crates.count < maxCrates + 2`, the pool's real capacity (`world.ts:140, 214`);
  - takes only a validated `kind`;
  - does not touch the wave director.
- The switch never changes another hero's state.
- Auras are recomputed from `heroId` at the start of every tick (`world.ts:488`), and the switch runs
  between ticks. So a Gust bit cannot outlive a switch away from Gale into a basic attack.
- `debugCrate` empties `world.events` (`world.ts:210`). That is safe: the room handles a tick's events
  synchronously, within the same `tick()` (`HoldRoom.ts:710-711`).
- **Tested:** the fuzz ran random switches and debug crates every few ticks.

### Synced state, logs and the DOM

**19. Synced state has nothing a cheater can use; synced strings are checked before they become text. FINDING F1 (low).**

What passes:

- **No seed, RNG state or other players' inputs** are in the schema (`state.ts`).
- **Every synced string shown as text** is checked against a fixed table:
  - crate kinds: `isPickupId` in `crateTagText`, `pickupBanner` and `crateSlotView`
    (`client/src/hud/crate.ts:20-49`), and in `render/powerups.ts:116`;
  - acts: `isHeroAct` (`client/src/game.ts:506, 692`);
  - combos: `isComboId`/`isComboShape` (`game.ts:585`);
  - aura chips: built from fixed names by bit (`client/src/hud/auras.ts:51-55`).
- **Zone elements** only pick a colour; they are never text.
- **Text goes in through `textContent` only** (`client/src/dom.ts:20, 30-31`). There is no
  `innerHTML`, `outerHTML` or `insertAdjacentHTML` anywhere in `client/src`.

What fails: the seed itself is not synced, but it is the wall clock in ms, and synced enemy and crate
positions reveal it at once (F1).

**20. The `crate`, `pickup` and `used` log lines. PASS.**

- These lines come only from World events (`HoldRoom.ts:739-748`). Each holds a server-chosen
  `PickupId` and a name looked up from the server's own hero (`world.heroes.get(ev.id)?.name`).
- The rate is the game's own: a crate every 9 to 13 s, and one `pickup` and one `used` per crate.
- With the debug flag, at most one debug crate per second per player.

**21. Pools stay bounded. PASS.**

- Every pool has a fixed size and refuses when full:
  - crates: 4 (`world.ts:140`);
  - shells: 32;
  - zones: 32;
  - combos: 16, with `hits` of size `enemyCap` (`combos.ts:63, 94`);
  - projectiles: 256 (`world.ts:89`);
  - enemies: 120.
- **The fuzz maximums:** 9 projectiles, 3 shells, 4 zones and 2 combos. The live probe showed nothing
  unusual.
- Per-client maps are deleted on leave (`HoldRoom.ts:411-421`). The state mirrors are pruned every tick
  (`HoldRoom.ts:924-1045`).

## Findings

### F1 (low): the run's random numbers are predictable from what every client sees

**Where.** `HoldRoom.ts:235`: `this.seed = Date.now() >>> 0`. `world.ts:138-139` seeds:

- `rng`, the enemy spawns, with that value;
- `lootRng`, the crates and mortar scatter, with `seed ^ 0x9e3779b9`.

Both are mulberry32 (`server/src/sim/rng.ts`), a generator with 32 bits of state. The World is made once
per room and never reseeded, so later runs continue the same streams.

**Reproduction.** Any LAN player joins, which needs no client changes. Then it runs `seed.ts` against the
float32 values it is sent:

1. Take the position of the first enemy or the first crate (at 4 s).
2. Try every millisecond of the last 30 minutes: `new Rng(ms ^ 0x9e3779b9)`, then
   `crateDistance` / `crateKind`, comparing with `Math.fround`.

The result (`seed.ts`) was "recovered 3373016088 = real seed, in 25 ms". From the seed it predicted:

- crate 2's kind, exact position and spawn delay (9.48 s);
- the first three enemy spawn points, bit for bit.

The live server's `start` log line had `seed: 3373635775`, which is the wall clock. Mortar marks draw from
`lootRng`, but the shells are synced, so a cheater can keep count. Even a seed from `crypto` leaves
2^32 states, which takes minutes to search natively.

**Impact.** It only affects fairness, which is the threat model's "cheating player":

- a modified client knows where and what every crate will be before it lands, so it can be first to it;
- it knows where each enemy will rise, and in what order.

It cannot crash the room or harm other players directly.

**Proposed fix.**

1. Seed both generators from `crypto.getRandomValues`, never the clock.
2. Use a generator with at least 128 bits of state (for example sfc32 or xoshiro128\*\*, 4 × 32-bit
   words) for `rng` and `lootRng`.
3. Keep writing the seed words to the `start` log line, so runs stay replayable. That log stays on the
   host.

If JCCJ judges this not worth it in a co-op game, record the accepted risk in NOTES.md instead.

**Regression test.** `tests/regression/seed-unpredictable.test.ts`:

- Two rooms created with `Date.now` mocked to the same value get different seeds, and neither equals
  `Date.now() >>> 0`.
- Starting a run in a test room, then running the `seed.ts` search over ±1 h of the clock against the
  first enemy's synced position, finds no match.
- A unit test on the new Rng: its state is 4 words, and the same seed words give the same sequence.

### F2 (low): a hero drained to 0 HP still grabs a crate, and the crate is lost

**Where.** `World.step` order (`world.ts:289-301`): the ring drain is applied in `stepHeroes` (`:543`).
`stepCrates` runs next (`:293`), and `resolveGrab` checks only `status === 'standing'`
(`pickups.ts:60`). The hero goes down only at `downDepletedHeroes` (`:301`). On the next tick
`clearPickups` empties the slot (`:510`), so the crate is gone. Crates land 1.8 to 4.2 m outside the
ring, where the drain is, so honest low-HP players will hit this.

A related effect of the same window: a hero later in `heroList` can cast Mending wave in the same tick
and lift the 0-HP hero, who is "standing", back up without going down (`world.ts:663-666`).

**Reproduction.** `zero-hp-grab.ts` sets up an Ember at (17, 0) with 0.5 HP and a flak crate at
(17.5, 0). After one step:

- tick 1: `status: 'downed'`, `slot: 'flak'`, 0 crates left; events `pickedUp`, `heroDowned`;
- tick 2: `slot: ''`, 0 crates left.

A LAN player does it with ordinary inputs: walk out of the ring to a crate with under 1.3 HP. A griefer
can use it to delete crates by going down on them on purpose, although holding a crate and never using
it does about as much harm.

**Impact.** A crate disappears from the team, and the log shows a `pickup` from a hero who went down in
the same tick. There is no crash and no gain for the cheater.

**Proposed fix.** In `resolveGrab`, treat `hp <= 0` like "not standing": add `hp` to `Grabber` and skip
`h.hp <= 0`. Or call `downDepletedHeroes()` right after `stepHeroes`, which also closes the Mending-wave
window. The second is a rule change, so it needs JCCJ's OK and a NOTES.md line.

**Regression test.** `tests/regression/zero-hp-grab.test.ts`, a World unit test as in the script: after
the step the hero is downed, the crate is still on the ground (`crates.count === 1`) and the slot is
`''`. A second hero then walks onto it and takes it. With the second fix, add a case where a Tide
casting Mending wave in the same tick does not save a hero drained to 0.

## Observations (not findings)

- **O1:** `npm run dev` sets `CROSSFIRE_DEBUG=1` (`package.json:21`). That is correct for development,
  but on a game night the server must be started with `npm run server` or Docker, never `dev`. Worth a
  line in the game-night checklist.
- **O2:** using a second flak vest while one runs resets `flakT` to 8 s (`world.ts:342`). It does not add
  to it, and the multiplier is unchanged. NOTES.md 2026-11-10 records that flak frees the slot at once,
  but not what a second vest does. Per CLAUDE.md ("never assume"), record the rule.
- **O3:** `shellCap` is 32. Naturally at most 2 crates exist at once, so the cap is unreachable. With
  `CROSSFIRE_DEBUG=1`, 8 players marking a debug mortar every second could fill it, and later shells are
  then dropped silently (`world.ts:430`). Debug only, and bounded.
- **O4:** every client receives every hero's `lastSeq`, `crate`, `armed`, `ammo` and `flakT`, and each
  zone's `owner` session id. None of these gives an advantage: session ids are already the keys of
  `state.heroes`, and the room has no reconnection by session id.
- **O5:** the match log's `start` line holds the seed (`HoldRoom.ts:782`). It stays on the host, as
  BRIEF.md says. With F1 fixed, it should hold the new seed words.

## Audit 1 rechecked (what stages 1b to 1d could have broken)

Nothing was broken:

- **New handlers.** Every one added since audit 1 validates its payload or ignores it, and every frame
  still passes `gateFrame` and the token bucket (`HoldRoom.ts:161-163, 492-519`):
  - `pick`: `sanitizePick`, lobby only;
  - `debugHero`: `sanitizePick` and `debugAllowed`;
  - `debugCrate`: `sanitizeDebugCrate` and `debugAllowed`;
  - `pause`/`resume`: role and cooldown in `canPause`/`canResume`.
- **The input check is still strict.** `sanitizeInput` requires exactly the 9 keys, which now include
  `qHeld` (`validation.ts:14, 26-55`), and `cast` must be one of `CAST_IDS` (`:38`).
- **Names from synced state still reach the DOM as text only:**
  - combo popups (`hud.ts:313-314`);
  - the pause banner (`client/src/hud/pause.ts`);
  - name tags.
- **Host-only commands** still require `isHost`, and the test-only rooms are not registered by
  `server/src/index.ts:21`.

## Fixes (2026-11-11)

- **F1 (low), predictable seed: fixed.** Runs take 128 bits from `crypto.getRandomValues` into a 128-bit generator (sfc32); the log writes the seed as 32 hex characters. Regression test: `tests/regression/seed-unpredictable.test.ts`. sfc32 is not cryptographic; that limit is accepted (NOTES.md 2026-11-11).
- **F2 (low), 0-HP hero grabs a crate: fixed.** Depleted heroes go down straight after `stepHeroes`, and Mending wave skips heroes on 0 HP. Regression test: `tests/regression/zero-hp-grab.test.ts`.
- **Flak refresh:** kept as a reset to the full duration (JCCJ), pinned in `tests/unit/server/pickups.test.ts`.
- **Game nights:** start with `npm run server` or Docker, never `npm run dev` (it sets `CROSSFIRE_DEBUG=1`).
