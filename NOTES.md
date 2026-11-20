# Crossfire: decisions and deviations

## How to use this file

- New dated entries go at the end, as before: every answer to an open question and every deviation from BRIEF.md.
- `NOTES-archive.md` holds the full history of Phases 1 and 2 (2026-11-02 to 2026-11-20), word for word. Read it only when a past decision needs its detail. Each standing decision below names the archive entry it came from (date · heading).
- A later dated decision by JCCJ replaces an earlier one, and the brief's text, on that point.

## Standing decisions

Rules decided in the notes that still apply and change or add to BRIEF.md or CLAUDE.md. Every number is a starting value in `shared/tuning.ts`.

### Play

- **Full death:** a bled-out hero stays dead until every standing player stands within the revive radius and holds F together for 5 s (letting go pauses the timer, it doesn't reset it). The hero comes back at 50% HP. When nobody is standing, the run ends. This replaces the brief's "the dead spectate and return at the intermission". _(2026-11-02 · Stage 1a planning › Deviation from the brief: full death)_
- **Downed:** one teammate holds F for 3 s and the hero comes back at 50% HP. Enemies ignore downed heroes. The bleed-out keeps running during a revive, and if both finish in the same tick the revive wins. A reviver works on the nearest body. _(2026-11-02 · Stage 1a planning › Game rules; Slice 1a.1 build notes › Implementation choices)_
- **Joining:** players can only join a room the host page has opened. A run starts when every player is ready. Late joiners wait until the run ends, in endless too. _(2026-11-02 · Stage 1a planning › Defaults; Slice 1a.1 build notes; 2026-11-18 · Stage 2g planning › JCCJ's answers 3)_
- **Host:** the host is a loopback connection, with no tokens. The host page is a control screen, and the host plays from a second tab. _(2026-11-02 · Stage 1a planning › Lobby and host)_
- **Pause:** Esc opens a menu (Pause for everyone / Leave game / Back). A pause freezes everything, and only the host page resumes. A player can pause again 10 s after their own last pause was resumed; the host page has no cooldown. Bots never pause. _(2026-11-10 · Pause added as slice 1b.3; Slice 1b.3 planning; 2026-11-13 · Phase 2 planning session › JCCJ's answers)_
- **Leave game:** the seat is freed at once (no 30 s hold) and the hero is removed. The end-screen row stays, greyed and marked "(left)". The log reason is `quit`. _(2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-14 · Slice 2a.1 build notes)_
- **Reconnect:** within 30 s of wall-clock time, after a Wi-Fi drop or a reload on the same laptop, during a run or on the end screen. The hero is kept (the brief's "and passives" no longer applies). Bots and host pages never reconnect. A token that replaces a live socket counts as a drop. _(2026-11-12 · Stage 1f planning; Slice 1f.1 build notes; 2026-11-13 · Security audit 3 run › A3)_
- **Auras replace the passive picks, and there is no intermission.** Every hero keeps its passive and gets a fixed aura. This supersedes the brief's 1d passive picks and intermission. _(2026-11-10 · Hero auras replace the passive picks; 2026-11-11 · Slice 1d.3 planning)_
- **Auras:** each kind counts once per target, at the strongest source's level. Only standing heroes give or get one, and the owner counts as an ally. Heat adds to Kindle. Gust and Fury affect basic attacks only (never the gun or mortar), and they multiply together. Mist speeds up Q and E only. Farsight is reach for melee heroes and never affects the gun. _(2026-11-11 · Slice 1d.3 planning; 2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-16 · Stage 2d planning › Defaults)_
- **Damage reductions multiply** (Bulwark, Steadfast, Stone skin, flak, Fortress). They apply to enemy hits only, never to the ring drain. _(2026-11-10 · Stage 1d planning › More answers 2; 2026-11-11 · Slice 1d.3 planning 6; 2026-11-17 · Stage 2e planning › Defaults)_
- **Duplicate heroes stack:** zones each apply, the strongest slow wins, the latest taunt wins, and heals each apply up to the cap. _(2026-11-09 · Stage 1b planning › Defaults 5)_
- **Basic attacks carry their leftover time,** so each attack averages its exact interval. _(2026-11-11 · Slice 1d.3 planning › Defaults 5)_
- **Crates:** one slot, used with R. Flak frees the slot at once, a second flak resets it to 8 s, and it cuts enemy hits only. Going down loses the slot, an armed gun or mortar and a running flak (shells already marked still land). Downed and dead heroes can't pick up. In a tie the nearer hero wins, then the earlier joiner. Crates drop during breaks. Bots ignore them. _(2026-11-10 · Stage 1d planning; 2026-11-11 · Security audit 2 run › Flak refresh; Slice 1e.3 planning)_
- **A hero on 0 HP goes down straight after the hero step.** There is no same-tick save. _(2026-11-11 · Security audit 2 run › F2)_
- **Flare:** a ping with no gameplay effect. Right-click in any state, every 10 s per player (sim time), refused while paused. _(2026-11-12 · Stage 1f planning 1; 2026-11-13 · Phase 2 plan › Spec: polish bundle; 2026-11-14 · Slice 2a.1 build notes)_
- **Wave break: 2 s,** and the next wave's telegraphs show during it. _(2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-14 · Slice 2a.1 build notes)_
- **Spawn rate scales with team size:** the gap between spawns is divided by the player factor. _(2026-11-11 · Slice 1e.3 planning › Spawn rate scales with players)_
- **Every wave ×1.3** (rows 1–10, rounded; still one boss). **The enemy cap stays at 120 alive,** so bigger teams get longer waves, not denser ones. The earlier retunes (waves 4–10 ×1.2, `perExtraPlayer` 1.1, enemy damage ×1.4) are already in `shared/tuning.ts`. _(2026-11-19 · Every wave × 1.3; 2026-11-16 · Slice 2d.1 build notes › The retune)_
- **Winning:** in the 10-wave mode, killing the boss wins even with escorts still alive. A boss kill and a wipe in the same tick count as a win. _(2026-11-11 · Stage 1e planning)_
- **Enemies:** ranged = Skeleton Mage, with a slow bolt you can dodge (it counts as an enemy hit and is blocked by obstacles and Wind wall). The boss is the "Bone King": a swing, a telegraphed slam, and summons at 66% and 33% HP; immune to stun, blind, root and knockback. Each enemy keeps a speed of ±10% for life. Enemy level = the wave number. A 2 s spawn telegraph. _(2026-11-10 · Enemy speed variation; 2026-11-11 · Stage 1e planning; Slice 1e.2 planning)_
- **Combos keep their rule for all 8 heroes** (different elements and different owners; the two styles set the shape). A player disconnecting changes nothing. _(2026-11-10 · Stage 1c planning › Answers 3; 2026-11-13 · Phase 2 plan › Spec: the four new heroes)_
- **Map v2:** a 20 m ring, spawns at 27–32 m, and 6 columns plus 4 rocks, placed by hand. Obstacles block movement, hero bolts, gun shots and enemy bolts. Melee hits, the slam, mortar shells, zones, combos and Spike line pass through. Dashes and blinks stop at an obstacle. Aim assist needs a clear line of sight. _(2026-11-14 · Stage 2b planning; 2026-11-15 · Stage 2c planning › JCCJ's answers 6)_
- **Wind wall** blocks enemy bolts only, not melee hits or the slam. _(2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-15 · Stage 2c planning)_
- **Spectate:** a dead player follows a standing teammate (click or Tab cycles). Downed players keep their own view. _(2026-11-12 · Stage 1f planning 5)_
- **Credit:** a kill goes to the last hero who hit the enemy. A combo counts for both casters. A revive counts for each helper, and High tide's stand-ups count as revives. _(2026-11-12 · Stage 1f planning; 2026-11-17 · Stage 2e planning › JCCJ's answers 4)_

### Phase 2 systems

- **XP:** from kills, combos (both casters), healing teammates (health actually restored, never self-heals), revives, and damage soaked under Stone skin. None while dead. It stops at the level-3 threshold. The server computes it; the level and XP are synced. _(2026-11-13 · Phase 2 plan › JCCJ's answers; 2026-11-16 · Stage 2d planning › JCCJ's answers 3, 6, Defaults)_
- **Catch-up:** when the lowest level is below the second-lowest, the lowest is lifted to it. Bots count. A one-player run has no catch-up. _(2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-16 · Stage 2d planning › Defaults)_
- **Levels 1–3:** amounts ×1.15 and ×1.30, and multipliers scale only their bonus part. Radii, durations, ranges, cooldowns, speeds and counts stay the same, and so do E and combos (level 1). A level-up raises HP by the max-HP gain, not a full heal. _(2026-11-16 · Stage 2d planning › JCCJ's answers 1; 2026-11-13 · Phase 2 planning session)_
- **Ultimates:** Space at level 3, ready the moment level 3 is reached. A 90 s cooldown in sim time, in any status (it freezes with the pause), reset each run. No element, they never fuse, and they don't scale with level. Mist doesn't speed them up and Jet stream doesn't reset them. High tide revives downed heroes only, so the full-death rule stands. The boss keeps its immunities. Bots cast ultimates too. _(2026-11-13 · Phase 2 plan › Spec: ultimates; Phase 2 planning session; 2026-11-17 · Stage 2e planning)_
- **Endless mode:** the host picks "10 waves" or "Endless", in the lobby only. Past wave 10 a formula takes over: the wave-9 or wave-10 row +8% per wave, a boss every 10th wave, boss HP ×1.25 for each earlier boss. Only a wipe ends it. The sim reports on endless but never fails it. _(2026-11-18 · Stage 2g planning)_
- **Damage numbers:** the server sends each player a private message with only their own numbers: dealt (one per enemy), taken, healed. Per-tick amounts are summed over 0.4 s; single hits go out at once. A hit shows in full after the multipliers; a heal shows only what it restored; shield absorbs and the HP from a revive or a level-up don't show. Dealt is white "-24", taken red "-24", healed green "+15". A pool of 40 (20 on Low). A settings switch, on by default, only hides them on this client. A sum still under 0.5 carries over once, then is dropped. Ember's Heat "-1"s stay as they are. _(2026-11-18 · Stage 2h, first answers; Stage 2h planning; 2026-11-19 · Dealt numbers get a minus sign; Security audit 4 run › B2; Hand checks: JCCJ decides when)_
- **Hero cards:** compact cards plus a detail panel with a Lv 1–3 table read from the kit data, and a model preview that runs only in the lobby and follows the graphics tier. The HUD's passive and aura lines follow my level. **No backstory.** _(2026-11-18 · Stage 2f planning)_
- **Hero stat bars:** Health, Damage, Range, Area and Speed at level 1, computed from the kit. The weakest hero gets 15% of the bar, the strongest a full bar. _(2026-11-19 · Hero stat bars on the pick screen)_

### Look, sound and settings

- **Ember holds only the staff.** **Tide's teal-green tint stays.** _(2026-11-02 · Body-part merge; 2026-11-10 · 1b hands-on review)_
- **Player identity:** each player gets their own ring colour, and my own hero also has a thin gold outer ring. Each player's aura motif sits on top of the element colour. _(2026-11-10 · Name and health tags, per-player auras; 2026-11-12 · Stage 1f planning 7; Stage 1g planning)_
- **No web fonts,** because a game-night LAN may have no internet. _(2026-11-02 · Slice 1a.2 build notes › Implementation choices 4)_
- **Sound:** synthesized with Web Audio, no sound files. My own sounds at full volume, others fading with distance; team cues always play. Volume 70% by default; M mutes. _(2026-11-12 · Slice 1g.2 planning)_
- **Settings panel:** graphics tier, aim assist (the server needs it), auto-fire (the trackpad workaround), camera shake, volume, mute and damage numbers. Saved per browser. _(2026-11-12 · Stage 1f planning 4; Slice 1g.2 planning; 2026-11-18 · Stage 2h, first answers)_
- **Game-night tip:** after an update, players reload the page. _(2026-11-10 · After slice 1b.2)_

### Operations and security

- **Docker:** run with sudo (no `docker` group, not rootless), with `network_mode: host`. No `no-new-privileges` (it breaks under snap's AppArmor); `cap_drop: ALL`. `restart: 'no'`, 1 GB memory, 256 processes, 2 CPUs. The base image is pinned by digest. _(2026-11-02 · Slice 1a.3 planning 3; Slice 1a.3 build notes 9–10; 2026-11-13 · Security audit 3 run › A5)_
- **Per-address limits:** one seat per LAN laptop; a kicked laptop waits 60 s; at most 2 joins per address per 5 s; at most 16 open connections per address. The host laptop (loopback) is exempt. _(2026-11-07 · Security audit 1 › Fix decisions; 2026-11-08 · Audit 1 fixes, round 2 › Decisions; 2026-11-13 · Security audit 3 run › A4, A6)_
- **Look-alike names:** i, I, l, 1 and | count as one letter, as do 0/o, rn/m and vv/w. The second player with such a name gets " 2"; nobody is refused. _(2026-11-09 · Audit 1, N1 fix)_
- **Accepted risks:** XP farming without enemies (audit 4 B3); emoji tag characters in names (audit 3 A8); plain HTTP and WS, so play only on a trusted Wi-Fi; one device with dozens of addresses; a run seed from sfc32, which isn't a cryptographic generator; a stack trace logged for each malformed frame (P6). _(2026-11-09 · Audit 1, N1 fix; 2026-11-11 · Audit 2 fixes; 2026-11-13 · Security audit 3 run; 2026-11-19 · Security audit 4 run)_
- **Security audits** run as cold subagents with only the `audits/audit-N.md` prompt. This differs from the brief's "fresh session". _(2026-11-07 · Security audit 1)_
- **Load-test memory rule:** memory is judged on the live heap after a full GC. It passes when the late median ≤ the early median × 1.1 + 5 MB. Heap-used and RSS are printed as information only. _(2026-11-11 · Load-test memory rule: the live heap after GC)_

### Process and testing

- **Hand checks:** JCCJ decides when to run them. Claude reminds JCCJ at the end of each stage and before a game night away from home. _(2026-11-19 · Hand checks: JCCJ decides when)_
- **Sim targets paused:** `TARGETS_ACTIVE = false` in `tools/sim/summary.ts`, so `npm run sim` never fails and `tests/regression/runlength.test.ts` is skipped. Set it back to true, with new bands if needed, at the next retune. _(2026-11-19 · Every wave × 1.3 › JCCJ's answers 2)_
- **Testing:** no Playwright retries: fix the causes. Run the browser tests on mains power. Never run `npm test` at the venue: its test rooms listen on all interfaces (port 2568). _(2026-11-20 · Flaky browser tests fixed; 2026-11-19 · Security audit 4 run › Side notes)_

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

## Open items

### Deferred hand checks (JCCJ decides when)

- **1f** (opened 2026-11-12):
  - the 30 s QR join with a first-time player;
  - the trackpad with auto-fire (the trackpad question has been open since 2026-11-02);
  - a reload mid-run with real players (retest after the A3 fix, 2026-11-13);
  - an 8-player 10-minute run with no visible desync (from 1a, 2026-11-09);
  - the 8-player game-night playtest (the 1a milestone; the 1c playtest was deferred on 2026-11-10);
  - the client fps check: Low ≥ 60 fps and Medium ≥ 45 at 120 enemies, High ≥ 30 at 80, the host on Low serving 8 clients ≥ 60 (open since 2026-11-09; steps in the archive's 2026-11-12 slice 1e.3 notes);
  - the player colours on screen;
  - a tab in the background for about 20 s still leaves the client's report in the next `perf` line (2026-11-09).
- **1g.1** (2026-11-12): side by side with the look test, "nothing looks worse"; are the aura motifs readable with several players?
- **1g.2** (2026-11-12): the sound mix in a real game, the 70% default, and M.
- **2a** (2026-11-14): a flare while standing and while downed, and the "Flare in N s" toast; the team panel's % and crate with 4+ players; the controls toggle being remembered; the host page's hero column.
- **2b** (2026-11-14): sliding around columns; Flame step and Gust dash stopping cleanly; cover against skeleton mages; combos on the bigger field (bots went from 21 to 16 combos a minute); fps on Low; do the obstacles' drawn size match where heroes stop; is the 13 m dirt disc right?
- **2c** (2026-11-15): does each new hero feel different from its element partner; can you tell the 8 models apart on Low, and are the tints right; Charge and Wind wall in play; Healing rain plus Wellspring; the new aura rings and the violet vulnerable glow; fps on Low with 8 heroes (`npm run build`, then `npm run load-test -- --minutes 3 --bots 7`, joining with `?fps=1`).
- **2d** (2026-11-17): the burst, chime and toast in a real run; the pips with 8 players; the XP bar filling from kills and heals; catch-up with 3+ players.
- **2e** (2026-11-18): each ultimate's look and sound; whether Meteor's 1.5 s mark reads in time; the toast with 8 players; Hurricane's spin and Rampage's sparks; fps on Low during Earthquake and Hurricane.
- **2f** (2026-11-18): the look of the cards and the panel; the preview's framing, turn and attack beat per hero; fps on Low with the preview running in the lobby; whether "I'm ready" below the panel is fine at 1366 × 768.
- **2g** (2026-11-18): is endless too long for a game night? 8 bots last about 61 min in the sim; the knobs are `growthPerWave` and `bossHpMulPerBoss`. The boss-wave banner in a real run.
- **2h** (2026-11-19): a crowd of numbers on Low (cap 20). It was named for the Docker check but never recorded as checked by hand.
- **Hero stat bars** (2026-11-19): the bars' look, and whether the five stats tell the heroes apart.

### Other open items

- **Paused sim targets** (2026-11-19): after every wave ×1.3, 1 bot reaches a median wave of 5 against its target of 6–8 (0/5 wins, inside its band). 4 bots (2/5 wins, median wave 9) and 8 bots (5/5, 13.3 min) are inside theirs.
- **The bandwidth ceiling was never set** (BRIEF.md, "a ceiling set after the first measurement", 2026-11-02). Measured: 38.2 kB/s per client on average in Phase 2's 15-minute load test (2026-11-19).
- **Version upgrades not taken:** TypeScript 7, waiting for typescript-eslint support (2026-11-02); newer patch releases of `@colyseus/core`, `@colyseus/schema`, `@colyseus/sdk`, Playwright and Vite (2026-11-12).
- **Occasional Vitest flakes:** `integration/run1e` waits on the wall clock and failed now and then under load (2026-11-14). Seen again on 2026-11-21, during the notes clean-up: once in a full run and once in 3 runs alone; the next full run passed (1621 passed, 3 skipped). Two single failures in full runs had no name captured (2026-11-18).
- **Known edges, no change asked:** at phone width the kit bar overflows (the game is laptop-only); at 960 × 540 the level and ultimate toasts overlap the Paused panel (2026-11-18).
- **Parked** (the Phase 2 out-of-scope list, 2026-11-13, and the ideas for later, 2026-11-11): Citadel mode and its abilities; new maps and a map picker; the magnet or lasso crate (what it pulls is undecided); better sounds; anything that carries over between runs; the follow and overview cameras. BRIEF.md's parked list still holds too.

## Phase 3

Being planned with JCCJ on claude.ai (2026-11-20); scope not frozen.
