# Crossfire: decisions and deviations

## How to use this file

- New dated entries go at the end, as before: every answer to an open question and every deviation from BRIEF.md.
- `NOTES-archive.md` holds the full history of Phases 1 and 2 (2026-11-02 to 2026-11-20), word for word. Read it only when a past decision needs its detail. Each standing decision below names the archive entry it came from (date · heading).
- A later dated decision by JCCJ replaces an earlier one, and the brief's text, on that point.

## Standing decisions

Rules decided in the notes that still apply and change or add to BRIEF.md or CLAUDE.md. Every number is a starting value in `shared/tuning.ts`.

### Play

- **Full death:** a bled-out hero stays dead until every standing player stands within the revive radius together for 5 s (since P1a by standing, no key; stepping out pauses the timer, it doesn't reset it). The hero comes back at 50% HP. When nobody is standing, the run ends. This replaces the brief's "the dead spectate and return at the intermission". _(2026-11-02 · Stage 1a planning › Deviation from the brief: full death; 2026-12-07 · Stage P1a build notes)_
- **Downed:** one teammate stands within 2 m for 3 s (since P1a, no key) and the hero comes back at 50% HP. **Progress resets when nobody is near** (JCCJ 2026-12-08; unlike a full death). Enemies never damage downed heroes; since stage 3g they hunt them (a reviver first, else they stand over the body; 8 m). The bleed-out keeps running during a revive, and if both finish in the same tick the revive wins. A reviver works on the nearest body. _(2026-11-02 · Stage 1a planning › Game rules; Slice 1a.1 build notes › Implementation choices; 2026-11-29 · Stage 3g planning; 2026-12-07 · Stage P1a build notes; 2026-12-08 · Stage V1b planning and build notes)_
- **Joining:** players can only join a room the host page has opened. A run starts when every player is ready. **Since 2026-12-05 people can join a running game** (paused too, not on the end screen): they pick a hero and appear at once at the team's lowest level; a new highest hero count raises citadel health and the crate cap; leaving and rejoining has no rule. _(2026-11-02 · Stage 1a planning › Defaults; Slice 1a.1 build notes; 2026-12-05 · Joining a run in progress)_
- **Host:** the host is a loopback connection, with no tokens. The host page is a control screen, and the host plays from a second tab. _(2026-11-02 · Stage 1a planning › Lobby and host)_
- **Pause:** Esc opens a menu (Pause for everyone / Leave game / Back). A pause freezes everything, and only the host page resumes. A player can pause again 10 s after their own last pause was resumed; the host page has no cooldown. Bots never pause. _(2026-11-10 · Pause added as slice 1b.3; Slice 1b.3 planning; 2026-11-13 · Phase 2 planning session › JCCJ's answers)_
- **Leave game:** the seat is freed at once (no 30 s hold) and the hero is removed. The end-screen row stays, greyed and marked "(left)". The log reason is `quit`. _(2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-14 · Slice 2a.1 build notes)_
- **Reconnect:** within 30 s of wall-clock time, after a Wi-Fi drop or a reload on the same laptop, during a run or on the end screen. The hero is kept (the brief's "and passives" no longer applies). Bots and host pages never reconnect. A token that replaces a live socket counts as a drop. _(2026-11-12 · Stage 1f planning; Slice 1f.1 build notes; 2026-11-13 · Security audit 3 run › A3)_
- **Auras replace the passive picks, and there is no intermission.** Every hero keeps its passive and gets a fixed aura. This supersedes the brief's 1d passive picks and intermission. _(2026-11-10 · Hero auras replace the passive picks; 2026-11-11 · Slice 1d.3 planning)_
- **Auras:** each kind counts once per target, at the strongest source's level. Only standing heroes give or get one, and the owner counts as an ally, **except Bulwark, Kindling and Kindled fury, which are for allies only (H2)**. Gust, Kindled fury, Kindling and Piercing winds affect basic attacks only (never the gun or mortar). Mist speeds up Q and E only, and a Q never goes below its zone's 4.2 s (H2). Heat, Fury, Quicksand and Farsight are gone (H2: Kindling, Kindled fury, Prospector, Piercing winds). Since 2026-12-04 Ember's aura also damages enemies again (3/s within 5 m, scaled by level), alongside Kindling. _(2026-11-11 · Slice 1d.3 planning; 2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-16 · Stage 2d planning › Defaults; 2026-12-02 · Stage H2 build notes)_
- **Damage reductions multiply** (Bulwark, Stone skin, flak, Fortress; Steadfast is gone since H2). **Team damage bonuses add** (Kindled fury, Rockfall; H2, rule 3), with the level factor and Shred multiplying outside the sum. They apply to enemy hits only, never to the ring drain. _(2026-11-10 · Stage 1d planning › More answers 2; 2026-11-11 · Slice 1d.3 planning 6; 2026-11-17 · Stage 2e planning › Defaults)_
- **Duplicate heroes stack:** zones each apply, the strongest slow wins, the latest taunt wins, and heals each apply up to the cap. _(2026-11-09 · Stage 1b planning › Defaults 5)_
- **Basic attacks carry their leftover time,** so each attack averages its exact interval. _(2026-11-11 · Slice 1d.3 planning › Defaults 5)_
- **Crates:** one slot, used with R. Flak frees the slot at once, a second flak resets it to 8 s, and it cuts enemy hits only. Going down loses the slot, an armed gun or mortar and a running flak (shells already marked still land). Downed and dead heroes can't pick up. In a tie the nearer hero wins, then the earlier joiner. Crates drop during breaks. Bots ignore them. _(2026-11-10 · Stage 1d planning; 2026-11-11 · Security audit 2 run › Flak refresh; Slice 1e.3 planning)_
- **A hero on 0 HP goes down straight after the hero step.** There is no same-tick save. _(2026-11-11 · Security audit 2 run › F2)_
- **Flare:** a ping with no gameplay effect. Right-click in any state, every 10 s per player (sim time), refused while paused. _(2026-11-12 · Stage 1f planning 1; 2026-11-13 · Phase 2 plan › Spec: polish bundle; 2026-11-14 · Slice 2a.1 build notes)_
- **Wave break: 2 s,** and the next wave's telegraphs show during it. _(2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-14 · Slice 2a.1 build notes)_
- **Spawn rate scales with team size:** the gap between spawns is divided by the player factor. _(2026-11-11 · Slice 1e.3 planning › Spawn rate scales with players)_
- **Enemy HP ×1.3 instead of more enemies:** rusher 55, brute 195, ranged 39 (rounded); the boss stays 3500. The wave rows are back to before the waves ×1.3 of 2026-11-19 (10 · 12/2 · … · 19/7/7 + boss). **The enemy cap stays at 120 alive,** so bigger teams get longer waves, not denser ones. The earlier retunes (waves 4–10 ×1.2, `perExtraPlayer` 1.1, enemy damage ×1.4) are already in `shared/tuning.ts`. _(2026-11-29 · Enemy HP × 1.3 instead of waves × 1.3; 2026-11-19 · Every wave × 1.3; 2026-11-16 · Slice 2d.1 build notes › The retune)_
- **Winning:** in the 10-wave mode, killing the boss wins even with escorts still alive. A boss kill and a wipe in the same tick count as a win. _(2026-11-11 · Stage 1e planning)_
- **Enemies:** ranged = Skeleton Mage, with a slow bolt you can dodge (it counts as an enemy hit and is blocked by obstacles and Wind wall). The boss is the "Bone King": a swing, a telegraphed slam, and summons at 66% and 33% HP; immune to stun, blind, root and knockback. Each enemy keeps a speed of ±10% for life. Enemy level = the wave number. A 2 s spawn telegraph. _(2026-11-10 · Enemy speed variation; 2026-11-11 · Stage 1e planning; Slice 1e.2 planning)_
- **Combos are element-based (C1, 2026-12-07):** any two zones of different owners fuse, the same element twice included (a signature); the element pair picks the combo and its fixed shape (Steam burst a burst, Squall a line, the other eight 5 s zones), never the heroes' styles. A player disconnecting changes nothing. _(2026-12-03 · Combos by element; 2026-12-07 · Stage C1 build notes; replaces 2026-11-10 · Stage 1c planning › Answers 3)_
- **Map v2:** a 20 m ring, spawns at 27–32 m, and 6 columns plus 4 rocks, placed by hand. Obstacles block movement, hero bolts, gun shots and enemy bolts. Melee hits, the slam, mortar shells, zones, combos and Spike line pass through. Dashes and blinks stop at an obstacle. Aim assist needs a clear line of sight. _(2026-11-14 · Stage 2b planning; 2026-11-15 · Stage 2c planning › JCCJ's answers 6)_
- **Wind wall** blocks enemy bolts only, not melee hits or the slam. _(2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-15 · Stage 2c planning)_
- **Spectate:** a dead player follows a standing teammate (click or Tab cycles). Downed players keep their own view. _(2026-11-12 · Stage 1f planning 5)_
- **Credit:** a kill goes to the last hero who hit the enemy. A combo counts for both casters. A revive counts for each helper, and High tide's stand-ups count as revives. _(2026-11-12 · Stage 1f planning; 2026-11-17 · Stage 2e planning › JCCJ's answers 4)_

### Phase 2 systems

- **XP:** from kills, combos (both casters), healing teammates (health actually restored, never self-heals), revives, and damage soaked under Stone skin. None while dead. It stops at the level-3 threshold. The server computes it; the level and XP are synced. _(2026-11-13 · Phase 2 plan › JCCJ's answers; 2026-11-16 · Stage 2d planning › JCCJ's answers 3, 6, Defaults)_
- **Catch-up:** when the lowest level is below the second-lowest, the lowest is lifted to it. Bots count. A one-player run has no catch-up. _(2026-11-13 · Phase 2 planning session › JCCJ's answers; 2026-11-16 · Stage 2d planning › Defaults)_
- **Levels 1–3:** amounts ×1.15 and ×1.30, and multipliers scale only their bonus part. Radii, durations, ranges, cooldowns, speeds and counts stay the same, and so do E and combos (level 1). A level-up raises HP by the max-HP gain, not a full heal. _(2026-11-16 · Stage 2d planning › JCCJ's answers 1; 2026-11-13 · Phase 2 planning session)_
- **Ultimates:** Space at level 3, ready the moment level 3 is reached. A 105 s cooldown (H4a; was 90) in sim time, in any status (it freezes with the pause), reset each run. No element, they never fuse, and they don't scale with level. Mist doesn't speed them up and Jet stream doesn't reset them. At most 280 value per enemy (H4a). High tide revives downed heroes only, so the full-death rule stands. The boss keeps its immunities, except that an ultimate's freeze works on it for half the time, then not again for 10 s after it ends (H4a). **Burns (all of them): the strongest wins** (H4a). Bots cast ultimates too. **Rampart** (Quarry, H4b) is a solid wall of six pillars for 10 s that may seal gates, lanes and gaps; enemies, the boss too, walk round an open end. **Flurry** (Gale, H4b) is a 5 s cutscene: untouchable, no actions but the flare, never through an outer wall; Gale's Close camera holds on the cast point. _(2026-12-04 · Stage H4b planning; 2026-11-13 · Phase 2 plan › Spec: ultimates; Phase 2 planning session; 2026-11-17 · Stage 2e planning; 2026-12-04 · Stage H4a build notes)_
- **Endless mode:** the host picks "10 waves" or "Endless", in the lobby only. Past wave 10 a formula takes over: the wave-9 or wave-10 row +8% per wave, a boss every 10th wave, boss HP ×1.25 for each earlier boss. Only a wipe ends it. The sim reports on endless but never fails it. _(2026-11-18 · Stage 2g planning)_
- **Damage numbers:** the server sends each player a private message with only their own numbers: dealt (one per enemy), taken, healed. Per-tick amounts are summed over 0.4 s; single hits go out at once. A hit shows in full after the multipliers; a heal shows only what it restored; shield absorbs and the HP from a revive or a level-up don't show. Dealt is white "-24", taken red "-24", healed green "+15". A pool of 40 (20 on Low). A settings switch, on by default, only hides them on this client. A sum still under 0.5 carries over once, then is dropped. Ember's Heat "-1"s stay as they are. _(2026-11-18 · Stage 2h, first answers; Stage 2h planning; 2026-11-19 · Dealt numbers get a minus sign; Security audit 4 run › B2; Hand checks: JCCJ decides when)_
- **Hero cards:** compact cards plus a detail panel with a Lv 1–3 table read from the kit data, and a model preview that runs only in the lobby and follows the graphics tier. The HUD's passive and aura lines follow my level. **No backstory.** _(2026-11-18 · Stage 2f planning)_
- **Hero stat bars:** Health, Damage, Range, Area and Speed at level 1, computed from the kit. The weakest hero gets 15% of the bar, the strongest a full bar. _(2026-11-19 · Hero stat bars on the pick screen)_

### Phase 3 systems

- **Citadel mode (3a):** a host-page toggle beside "10 waves / Endless", sent in `setMode` as `{ mode, citadel }` (lobby only; `{ mode }` alone keeps it). The hold platform (2.6 m) is the citadel: 2,000 HP at 1 player, +400 per extra player, fixed for the run (3j: +10% of max at each wave's end). With it on, it blocks shots, aim assist, dashes and blinks like a column; with it off, nothing changes. Enemies: taunt > aggro (a counted hit, never per-tick damage; 6 s, renewed; leash 14 m in 3j, 10 m since 3l; since 3l it also ends after 3 s outside the 3 m zone, see below) > the threat radius (3j; it replaced "in the way") > the citadel. Reach to it is measured to its surface. Bolts and the boss slam hit it. The run ends `fell` when it falls; a boss kill in the same tick wins. The look: KayKit Medieval Hexagon castle (green), the ruin after a fall. _(2026-11-21 · Phase 3 planning session; Stage 3a build notes)_
- **Citadel fixes (3j):** in Citadel mode only, both maps are ×1.5 (ring 30 m, map 60 m, spawns, props, the Three gates wall at 39 m with 36 sides; the platform, the hero starts, the gates and bodies keep their size). Enemies walk a winding road per side (3 on Open field at 90/210/330°, one inside each gate), stored as a network for 3k, and leave it for a hero; when aggro ends they rejoin the nearest road. **Threat radius:** a skeleton within a 5 m (3l: 3 m) edge gap of a standing hero, in any direction, takes aggro on the nearest (6 s, renewed while in range); the bone priest is exempt. **3l, every Citadel map:** the leash is 10 m; more than 3 s outside the 3 m zone of the hero holding its aggro sends a skeleton back to the citadel, even while that hero keeps hitting it; a hit that takes aggro (none held, or another hero) starts the 3 s afresh, so each hit after it went back pulls it again; the zone stops at The Coil's rock rows. **Repair:** +10% of max health at each wave's end (capped); **5% since 2026-12-01** (JCCJ). **Break:** 6 s (normal mode 2 s). Normal mode is unchanged, except the gate-jam fix (no ranged formation in a gate's passage or across the wall), which JCCJ chose for both modes. _(2026-11-30 · Citadel fixes planned; Stage 3j build notes)_
- **The Coil (3k, lanes since 3l):** a third map. **Since 2026-12-02 it works with the citadel on or off** (3k had it Citadel-only). With the citadel off, skeletons walk the lanes with the citadel's targeting (the 3 m zone, aggro, 3 s out of it) and go for the nearest hero at their road's end; everything else is normal mode. **Since 3l round 2 (the smaller Coil):** three two-way lanes at 25.8, 20.8 and 15.8 m between rock rows at 23.3, 18.3 and 13.3 m (r 0.9 circles, touching; 4 m gaps: 6, 6 and 2, every 60°, 60° and 180°, each row's 30° from the next row's; they block movement, not shots), half a lane (0.8 m) clear either side of each 1.6 m lane; a radial through each gap; open ground inside the inner row with three columns at 8.4 m; the wall (27 sides) on the outer lane, each gate opening onto it; the drain at its outer edge (26.6 m), spawns 32–37 m, the map edge 41 m; routes ≈56–72 m, ≈105 m at most with the loopback. (3l first had the wall at 55 m, lanes at 44/34/24 m, 6 inner gaps and routes of 103 m.) Enemies choose at junctions: inward always, outward (a walk that gains less than half its length; on a lane, carrying on past a gap) once, no U-turns, leaning to the emptier link (1 / (1 + 0.5 × enemies)); they rejoin a road in their own lane; ×1.3 speed in 3k and 3l, ×1.0 since 3l round 2; no formation while a ranged walks its road; chasers and bots go round a row through a gap. Crates in four zones at equal odds (split at the rows). Drawn: lanes 1.6 m wide (lane 34 dark, lane 24 light), the rows as low rocks. _(2026-11-30 · Stage 3k map design, The Coil; Stage 3k planning; Stage 3k build notes; 2026-12-01 · Stage 3l planning; Stage 3l build notes; The Coil made smaller; 2026-12-02 · The Coil with Citadel off)_
- **Enemy behaviour (3g):** each wave comes from 2 or 3 sides at least 90° apart (Three gates: 2 or 3 gates), spawns taking turns. A ranged with a brute within 8 m holds beyond it from their target, at least 9 m out. Enemies within 8 m of a downed hero go for a reviver first (not the boss), else rushers and brutes stand over the body without swinging; this ranks right after the taunt. **No fleeing** (built, then undone by JCCJ the same day). _(2026-11-29 · Stage 3g planning; Stage 3g build notes; Fleeing undone)_

### Look, sound and settings

- **Ember holds only the staff.** **Tide's teal-green tint stays.** _(2026-11-02 · Body-part merge; 2026-11-10 · 1b hands-on review)_
- **Player identity:** each player gets their own ring colour, and my own hero also has a thin gold outer ring. Each player's aura motif sits on top of the element colour. _(2026-11-10 · Name and health tags, per-player auras; 2026-11-12 · Stage 1f planning 7; Stage 1g planning)_
- **No web fonts,** because a game-night LAN may have no internet. _(2026-11-02 · Slice 1a.2 build notes › Implementation choices 4)_
- **Sound:** synthesized with Web Audio. **Since 2026-11-26 no sound plays from a file;** JCCJ names each sound to bring back from the Kenney CC0 packs, one at a time. The stage 3e machinery stays: files load when the lobby shows, and synthesis is the fallback for any file that fails. My own sounds play at full volume, others fade with distance, and team cues always play. Volume 70% by default; M mutes. _(2026-11-12 · Slice 1g.2 planning; 2026-11-22 · Stage 3e planning; 2026-11-26 · Synthesized sounds only)_
- **Settings panel:** graphics tier, camera (Close / Overview; V in game), aim assist (the server needs it), auto-fire (the trackpad workaround), camera shake, damage numbers, the minimap (3l), volume and mute. Saved per browser. _(2026-11-12 · Stage 1f planning 4; Slice 1g.2 planning; 2026-11-18 · Stage 2h, first answers; 2026-11-25 · Stage 3f planning)_
- **Camera (3f):** Close (today's) or Overview: it looks at the hold point, fits the ring + 2 m (or the farthest drawn hero + 2 m, up to 42 m) in the band above the kit bar, zooming out fast and back in slowly. Sounds and spectate use my followed hero in both. Client only. **Since 2026-12-01 Overview fits 75% of the ring plus its margin** (about 25% closer, every map; a farther hero still widens it). **3l, Overview only:** the flare ×3, hero colour rings ×2 and glowing, a red dot under each enemy; the camera's far plane moves back with it. **3l, both modes:** a 180 px minimap in the bottom right, above the controls list (or its tab): wall, rows, roads, citadel, heroes (white edge; mine larger, gold edge), enemies (red) and flares, turned like the screen, about 10 updates a second; a Settings switch, on by default. _(2026-11-25 · Stage 3f planning; Stage 3f build notes; 2026-12-01 · Stage 3l planning; Stage 3l build notes)_
- **V1a looks (2026-12-08):** the four ranged heroes' basic bolts are bold (white core, element glow, pulsing halo, denser trail; Quarry's a stone); the citadel's Firebolts keep the old small look, and enemy bolts stay as they were. Heals show green rising plus signs (`0x4dff6e`) for **Healing rain, Wellspring, Mending wave, High tide and Deluge only**, over a hero only while it gains health (rain and Deluge also scatter them). Spike line's spikes rise at once, with no warning lane. _(2026-12-08 · Stage V1a planning and build notes)_
- **V1b looks (2026-12-08):** over a downed hero, a ring of 24 green dots (the revive) inside a solid red arc (the bleed-out) with the seconds, at one on-screen size above the name tag in both cameras; a green 2 m circle on the ground (it replaces the red ring and the gold arc); a pillar of light in the player's colour. A full death keeps the dots, the circle and a dimmer pillar. A hit on the citadel glows red on that side. None of these hide with H. _(2026-12-08 · Stage V1b planning and build notes)_
- **V1c combo looks (2026-12-08):** each of the ten combos has its own look, with its edge on the real hit area (5.2 m disc, 13 × 3.2 m lane, Steam's growing ring); the four signatures have an extra halo, and Conflagration and Hurricane stand far taller. Statuses show on units (white = blinded, brown ring = rooted, amber weak point = Landslide's +30%, blue drag = slowed in Deluge, green ring = hero in Deluge); no "+30%" text. Landslide's bonus now sets the synced `vulnerable` bit. None of it hides with H. _(2026-12-08 · Stage V1c planning and build notes)_
- **Plateau (6a, 2026-12-09):** a fourth map, citadel on or off. One-way cliffs: shots, zones, combos, auras and heals cross them; melee, revives, crate pick-ups, body contact, the 3 m pull and downed hunting don't. Enemies fall only when pushed or pulled (3 s stun; never the boss) and walk back to a ramp; heroes may drop off, dashes and blinks included; nothing climbs but by a ramp. _(2026-12-08 · Plateau planning; 2026-12-09 · Stage 6a build notes)_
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
- **2e** (2026-11-18): each ultimate's look and sound; whether Meteor's 1.5 s mark reads in time; the toast with 8 players. (Its Hurricane, Rampage and Earthquake checks lapsed with those ultimates; see H4b below.)
- **H4b** (2026-12-04): Rampart's look and rise, the pathing round it and sealing (gates, Coil lanes) in a real run; whether the boss gets round before it falls; Flurry's streaks and return ring; Flurry's camera when strikes happen at the bottom edge of the screen; both on all three maps by eye; fps on Low with several walls up.
- **H4v** (2026-12-05): each of the eight ultimates at High, Medium and Low, on all three maps; the Meteor flash at 0.5; the edge of each says where it works; frozen skeletons (and the boss's frost) read; Freeze's frost strength and Inferno's flames; the Meteor's light column at the game camera; Rampart's sink; the Jet stream slot pulse; two and four effects at once; fps on the host laptop.
- **V1a** (2026-12-08): the four bold bolts in a real fight, beside the lab (Quarry's stone covers most of its own glow and its tan halo is faint on the brown ground); the trails with 8 players; Firebolts told apart from Ember's; the green pluses (readable on grass, not too many with Wellspring on a whole team); Spike line's look, sinking and my own small shake; fps on Low with 8 players firing (not measured).
- **V1b** (2026-12-08): the ring, circle and pillar in a real fight with several heroes down (do rings overlap; is the ring's size right on your laptops); the pillar in Overview and across The Coil; dead against downed told apart; the dots filling during a revive and dimming on a paused full death; the citadel's red glow under a crowd and in Overview; all of it on Low and Medium; fps on Low with 8 players firing (not measured).
- **6a** (2026-12-09; the flat placeholder look): a run on the Plateau with the citadel on and off: do the cliff line and ramps read while flat; dropping off and walking back; pushing skeletons off (is 3 s right); the crowd on a 3.6 m ramp; skeletons near a ramp's foot (the sims jammed there before the fix); ranged skeletons shooting from below; do bots look sensible at the edges.
- **V1c** (2026-12-08): all ten combo looks on your laptops, in Close and Overview; Steam's burst and Hurricane's throw (ring, burst, shake) in motion; Squall's lane (faint in screenshots); brightness on High, above all Conflagration and Landslide with a crowd; units still readable inside a combo; two or three combos at once; fps on Low (not measured).
- **P1a** (2026-12-07): reviving by standing in a real fight (is the 2 m too easy to trigger by accident?); the bigger numbers at Small / Medium / Large on Low; the HUD switches and H; the role labels on the lobby and host pages; the XP text in the thinner HUD band.
- **P1b** (2026-12-07): the horn's feel and the three horns; the bar's flash and shake; the heartbeat for the downed player and for teammates at 8 to 30 m, and the toll; the grey screen; edge markers with several downed; the red cross and gold crate squares at 180 px, and the ping.
- **Mid-run join and the kick fix** (2026-12-05): join mid-wave from a second laptop, with the citadel on and off; the hero pick card; a Wi-Fi off and on during a run (no kick).
- **2f** (2026-11-18): the look of the cards and the panel; the preview's framing, turn and attack beat per hero; fps on Low with the preview running in the lobby; whether "I'm ready" below the panel is fine at 1366 × 768.
- **2g** (2026-11-18): is endless too long for a game night? 8 bots last about 61 min in the sim; the knobs are `growthPerWave` and `bossHpMulPerBoss`. The boss-wave banner in a real run.
- **2h** (2026-11-19): a crowd of numbers on Low (cap 20). It was named for the Docker check but never recorded as checked by hand.
- **Hero stat bars** (2026-11-19): the bars' look, and whether the five stats tell the heroes apart.
- **3a** (2026-11-21): the castle's size and look on the platform (scale 1.4: does it hide heroes behind it?), the damaged sparks and the ruin; the bar and the boss bar together on wave 10; the under-attack arrow (placement and angle); the feel of the targeting (do enemies peel off to heroes in the way often enough?); fps on Low in Citadel mode.
- **3b** (2026-11-21): the power chips' look and readability; the "G: <power>" cue's place above the kit bar; each overcharge's look and sound, and the Gale pulse's whoosh; do Firebolts read as the citadel's (not a hero's); the lobby and host-page power summary; the power balance in a real run (the sim: 8 bots now win easily, small teams still fall).
- **3c** (2026-11-21): the Three gates wall's look (height, the reddish walkway top, the towers at scale 2.7) and whether it hides units behind it; the choke at the gates in a real run; do 3 random gates feel fair; fps on Low on Three gates; the host page's Map row and the lobby's map line.
- **3d** (2026-11-21): each new crate's look and feel (the crossbow turret and its ring, rocket trails and bursts, the magnet line, a crate flying in); the 1.5 m magnet click on a trackpad; dragging a downed teammate; do 8 turrets read in a fight; fps on Low with 8 turrets; the crate rate with 4–8 players.
- **3e** (2026-11-22): the sound mix in a real run (files against the recipes, the 70% default); does each pick fit its event; the variants; the jingles on won, lost and wave clear; Safari falls back cleanly.
- **3f** (2026-11-25): fps on Low in Overview (the brief's hand check); can you read Overview with 8 heroes and 120 enemies (units are about a third of their Close size); the zoom out and back in when a hero leaves the ring; the 62° pitch; the HUD band on your laptop's screen; the "Camera: … (V)" banner.
- **3g** (2026-11-29): do the sides, the formations and the guarding of a body read in a real run; is hunting the reviver fair (8 m); does the run feel easier, as the sim says? (Listed here on 2026-11-29, during 3h; it was only in the 3g build notes.)
- **3h** (2026-11-29): the three models (the Minion's large shield, the archer's 1H aim with this crossbow, the assassin's tint); the archer's aim line and the assassin's tell, readable in time; the block spark; strafing round a shieldbearer at 45°/s; is the assassin fair (40% HP, 7 m dash, 22 damage); fps on Low with the new kinds; the 3.1 MB model download on join.
- **3i** (2026-11-30): the two models and tints; does the revenant's collapse read as "finish me", and is 4 s enough; the rise clip's timing; the priest's ring, and do players spot priests as the priority target; is a lone priest at the end of a wave a chore; fps on Low with the new kinds.
- **3j** (2026-11-30): does the road read (on Low, and in Overview); do enemies peel off at 5 m, and does it feel fair; the ×1.5 field's size on the Overview camera; the "Citadel repaired +10%" toast; the 6 s break; fps on Low on Three gates in Citadel mode.
- **3l** (2026-12-01; round 2 the same day; Citadel off 2026-12-02): The Coil with the citadel off (do the lanes play well with no citadel to defend; skeletons turning on a hero at the inner gap); The Coil's lanes and rock rows (round 2: are the 3.2 m corridors wide enough to fight in; the wall on the outer lane; the 2 inner roads; do enemies stay on a lane for a segment; do the gaps read; is the low-rock look right on Low and in Overview; is 1.6 m wide enough to read); the 3 m pull and the 3 s return in a real run (does the back-and-forth from steady fire from range feel right); the walk's length (≈103 m, the sim's run lengths below); in Overview, the red dots, the ×2 glowing rings and the ×3 flare; the minimap's place above the controls list on your screen, its colours, and whether 10 updates a second is smooth enough; fps on Low on The Coil.
- **3k** (2026-11-30): The Coil's look (the two road shades, can a team call "the dark road"; the forks and connectors on Low and in Overview; the 21 m dirt disc; loose rocks on roads); the walk's length in a real run (is +30% enough?); do the junctions and the loopback read; crates across all three rings (is stepping onto a road for one good bait?); the cover rocks; fps on Low on The Coil; the host page's greyed-out button.
- **7** (2026-12-12), **8** (2026-12-13), **9** (2026-12-13): listed in full under "Stage 7 build notes", "Stage 8 build notes" and "Stage 9 build notes" (Holdout's ramp, clock and end screens; The Spiral's walls, road and 90 s limit; the moving hold point's marker, toast, walking time, roads to the old spot, Overview fit, minimap ring and fps on Low). Stages 6b1, 6b2, C1, C2, M1, M2, H3, H3v and H4a also have open checks in their own notes.

### Other open items

- **Tick above 10 ms in windows of a real game** (4 Dec, the same log): 9 of 51 ten-second windows had p95 tick + patch above 10 ms, mostly at 110 to 120 enemies; the worst was 15.4 ms (at 451 s). The whole run was 8.8 ms and no ticks were missed. Whether the 2026-11-30 levers apply is JCCJ's call. Joey's client (High, 1920 × 965) had median 35 to 56 fps in the team games. **2026-12-07: collision work cut (see "Tick budget"); JCCJ's target is every 10 s window under 10 ms. Re-check with a real game's log, and with the host's browser closed.**
- **New players struggle** (same game night):
  - Ashwini (first time) was downed 5 times and fully died 4 times in the first game (Tide; 41 kills against 708 and 495), and was downed 4 times and died 3 times in the second (Brand, 90 kills). She left with "Leave game" at 6.7 min.
  - The game was before 3g. Whether to make the game easier for a newcomer (a gentler start, a hint, a handicap) is JCCJ's call.
- **One 124 ms tick** (27 Nov, Joey + 3 bots, Three gates, Citadel, `logs/2026-11-27T10-24-24.294Z_WCCC.jsonl`): at 40 s, with 30 enemies; the p95 was 6.8 ms and it didn't recur. Likely a garbage-collection pause; watch for it in the 15-minute load test. _(2026-12-02: three 15-minute runs, no spike above 19.4 ms; see "2026-12-02: the full Playwright suite and the 15-minute load test again".)_
- **Runs with no end line** (30 Nov and 1 Dec, four logs): each was paused, then its connection dropped, and nothing more was written. That fits the dev server being stopped mid-run, so no result was logged. Harmless.

- **Paused sim targets** (2026-11-19; re-measured 2026-11-29 after enemy HP ×1.3 replaced the waves ×1.3): 1 bot median wave 6, 0/5 wins (target 6–8, at most 1 in 5: inside); 4 bots median wave 8, 1/5 wins (target 9+, 1–3 in 5: the median is one wave short); 8 bots 5/5, 12.3 min (inside). Still paused; turning them back on is JCCJ's call.
- **The bandwidth ceiling was never set** (BRIEF.md, "a ceiling set after the first measurement", 2026-11-02). Measured: 38.2 kB/s per client on average in Phase 2's 15-minute load test (2026-11-19); in Phase 3's (2026-11-26), 37.5 kB/s on the plain Open field and 40 kB/s (peak 42.8) on the worst case (Three gates, Citadel mode, 8 turrets).
- **Version upgrades not taken:** TypeScript 7, waiting for typescript-eslint support (2026-11-02); newer patch releases of `@colyseus/core`, `@colyseus/schema`, `@colyseus/sdk`, Playwright and Vite (2026-11-12).
- **Occasional Vitest flakes:** `integration/run1e` waits on the wall clock and failed now and then under load (2026-11-14). Seen again on 2026-11-21, during the notes clean-up: once in a full run and once in 3 runs alone; the next full run passed (1621 passed, 3 skipped). Two single failures in full runs had no name captured (2026-11-18). **Cause found (2026-11-21, stage 3a):** in the test-only `BossHoldRoom` the boss has 1 HP and speed 6, and Ember's Heat (3 dps within 4 m) kills it when it reaches her; the test only shoots after it has seen an enemy bolt, so when the boss outruns the ranged skeleton's first cast the run ends with no bolt seen (`sawEnemyBolt` false). Rates measured alone: 1 in 5 on the code before 3a, 3 in 8 with 3a (no 3a code is involved). The likely fix is one line (Heat off in that room); **JCCJ chose to leave it for now** (2026-11-21).
- **Fixed 2026-12-09 (see "The two failing browser tests"):** the `map2b` column walk and the outside-the-ring banner, and `ultLooks` Meteor and Freeze on High. _Original note:_ Playwright flakes seen on 2026-12-01 (3l round 2), Open field normal mode, not touched by 3l: `map2b`'s column walk (1 in 7 runs alone; also seen in 3j) and its outside-the-ring banner (once in a full run, 3 of 3 alone). Both are frame-timed. Not fixed: they are outside 3l, and the rule is to fix causes, not retry.
- **Known edges, no change asked:** at phone width the kit bar overflows (the game is laptop-only); at 960 × 540 the level and ultimate toasts overlap the Paused panel (2026-11-18).
- **Parked** (tidied 2026-11-30; built since being parked: Citadel mode and its powers, new maps and the map pick, the magnet, sound files, the Overview camera, the Phase 2 heroes, in-run levels, the rocket launcher and adrenaline as amphetamines): hero-specific combo flavours; a distinct Tide model (paid KayKit tier); the bombing run and element orb crates; a citadel zone that fuses with heroes' zones; citadel upgrades between waves; anything that carries over between runs; music; the enemies not picked on 2026-11-29 (element-warded skeleton, bomber, sapper, zone-dodging, bone thrower, warcaller); mobile and touch, internet play, PvP, more than 8 players. BRIEF.md's parked list still holds for anything not built.

## Phase 3

## 2026-11-20: Phase 3 plan (worked out by JCCJ with Claude on claude.ai, outside this repo)

Append this entry at the end of NOTES.md **after** the notes clean-up (`cleanup-prompt.md`) has run, so it isn't archived with Phases 1 and 2. Then replace NOTES.md's one-line Phase 3 marker with: "Phase 3: see the entry '2026-11-20: Phase 3 plan'. Not frozen."

### Where the planning stands

- **Approved by JCCJ:** the Phase 3 scope (7 must-haves and the out-of-scope list) and the spec below.
- **Done the Phase 2 way (JCCJ, 2026-11-20):** the scope and spec were settled on claude.ai; the critique, the scope freeze, the test plan and `BRIEF-3.md` happen in the repo.
- **So the first Phase 3 session is a planning session** (plan mode, no code):
  - read this entry and check it against the code and `shared/tuning.ts`;
  - critique it (risky assumptions, silent failures, tick cost, bad inputs, the new message types);
  - ask JCCJ about the open points at the end, one group at a time, and record the answers here;
  - freeze the scope, write `BRIEF-3.md` (goal, out of scope, stages with acceptance criteria and tests, audit 5) and get JCCJ's approval;
  - then plan stage 3a with its tests.
- **Nothing here was checked against the code.** Every number is a starting value; none is in `shared/tuning.ts` yet.
- **The game night is deferred (JCCJ, 2026-11-20):** it will happen ad hoc and does not block the freeze. When one happens, its match logs feed in; a bug becomes a regression test first, and a design change follows the freeze rule (adding means removing something of equal size).

### Phase 3 must-haves (7), in build order

| #   | Item                                                    | Priority      |
| --- | ------------------------------------------------------- | ------------- |
| 1   | **Citadel mode**                                        | a             |
| 2   | **Citadel powers** (one per element)                    | a             |
| 3   | **One new map** (3 gates) and a map picker              | a             |
| 4   | **Magnet crate**                                        | b             |
| 5   | **Sentry turret, rocket launcher, amphetamines** crates | b             |
| 6   | **Better sounds**                                       | c (cut first) |
| 7   | **Camera option** (Close or Overview)                   | c (cut first) |

JCCJ's priority: a) new ways to play, b) more tools within a run, c) feel and polish.

### Out of scope for Phase 3

- More than 2 maps; a map editor.
- More heroes.
- Any mode beyond the four below (10 waves, Endless, Citadel, Endless citadel). **Endless citadel is JCCJ's exception (2026-11-20).**
- Crates beyond the four new ones.
- A citadel zone that fuses with heroes' zones (parked follow-up: combos assume two hero owners today).
- Citadel upgrades between waves (a picking screen, like the removed passive picks).
- Anything that carries over between runs.
- Mobile and touch, internet play, PvP, more than 8 players.
- **Rule, unchanged:** adding to Phase 3 means removing something of equal size.

### JCCJ's answers (2026-11-20)

1. Phase 3 = everything in the pool: Citadel mode and its powers, a new map and map picker, the magnet crate, more crates, better sounds, a camera option.
2. **New maps: one.**
3. **Magnet:** pulls whatever is clicked: a crate, an enemy or a downed teammate. **Pulling crates freely is fine** (no range limit to protect the ring-edge bait).
4. **Crates:** sentry turret, rocket launcher (off the parked list), amphetamines (the parked adrenaline, renamed).
5. **Citadel targeting:** enemies attack both the citadel and heroes: they head for the citadel, and turn on a hero who is in the way or who attacks them.
6. **Citadel powers come from the heroes picked, one per element** (not one per hero).
7. **Power strength depends on the standing heroes of that element:** none standing = off, one = tier 1, two or more = tier 2.
8. **Trigger: both.** Each power runs passively; a hero of that element can also overcharge it.
9. **Only heroes of that element can overcharge its power.**
10. **The four powers (table below) are approved as starting points.**
11. **New map: enemies come through 3 gates.**
12. **Citadel works in 10-wave and endless runs.**
13. **Build in the repo the Phase 2 way;** the game night is deferred and ad hoc.

### Spec: Citadel mode (3a)

- **The citadel replaces the brazier at the hold point:** a solid round obstacle about 2.5 m in radius (in `TUNING`'s obstacle data, so steering, bolts, dashes and aim assist treat it like a column).
- **Health:** about 2,000 + 400 per player (starting values). Shown as a bar at the top centre.
- **Lost** when the citadel falls, even with heroes standing. A hero wipe still ends the run, as today.
- **Won:** 10-wave Citadel ends on the boss's death, as today. Endless citadel ends only when the citadel falls or on a wipe.
- **Targeting:**
  - Every enemy's default target is the citadel.
  - An enemy switches to a hero who **blocks its path** (within about 2 m ahead) or **damages it**, and keeps that hero for about 6 s, renewed by every hit.
  - It goes back to the citadel when that hero is downed, dead or more than 10 m away.
  - Ranged enemies shoot the citadel from about 9 m. The boss follows the same rule.
- **Unchanged:** the ring and its drain, crates, XP, levels, ultimates, the full-death rule.
- **HUD:** the citadel bar with the four power icons (lit by tier); an "under attack" marker at the screen edge pointing to where it is hit.
- **End screen:** "Citadel fell on wave N" or the win screen.
- **Match log:** citadel damage taken (summed, like other per-tick amounts) and a `citadelFell` line.
- **Mode picker:** suggested as two host-page toggles, "10 waves / Endless" × "Citadel on / off", rather than four buttons. Host only, lobby only, synced, in the `start` log line.

### Spec: Citadel powers (3b)

- **One power per element**, active while at least one hero of that element is standing:

| Element           | Passive, tier 1 (one standing)                                | Passive, tier 2 (two or more) | Overcharge (G)                                            |
| ----------------- | ------------------------------------------------------------- | ----------------------------- | --------------------------------------------------------- |
| Fire: Firebolts   | shoots an enemy attacking it once a second; the hit burns     | twice a second, or 2 targets  | a ring of fire around the citadel for 5 s                 |
| Earth: Stone ward | 20% less damage to the citadel; enemies hitting it are slowed | 35% less damage               | spikes root every enemy within 6 m for 2 s                |
| Water: Spring     | slowly repairs itself; heals heroes within 4 m                | double repair and heal        | repairs 15% of its health at once and heals heroes nearby |
| Air: Gale pulse   | knocks back nearby enemies every 20 s                         | every 12 s                    | a big 8 m pulse at once                                   |

- **Overcharge:** a standing hero of that element within 3 m of the citadel presses **G** (free today). Cooldown 45 s **per element**, shared by that element's heroes.
- **No element for fusing:** powers and overcharges never combo. The boss keeps its immunities (stun, blind, root, knockback).
- **Bots** count like players for tiers. Whether bots overcharge is an open point.
- **HUD:** a "G: <power>" cue when I'm in range, of that element, and it's ready.
- **Hero cards:** a "Citadel: <power>" line; the lobby shows which powers the current team gives.
- **Match log:** an `overcharge` line (element, name).

### Spec: the new map and map picker (3c)

- **Gates:** a wall around the field with **3 gates**; enemies spawn outside and come in only through them. Walls are chains of circles, so the physics doesn't change.
- **Map data in `shared/`:** ring radius, obstacles, walls, gates and spawn areas, crate spawn rules, prop layout seed. The current arena becomes map 1 in the same format.
- **Art:** KayKit packs only (dungeon or nature candidates). Check that each is free and CC0 before use; nothing paid without asking JCCJ.
- **Map picker:** on the host page, host only, lobby only; synced; in the `start` log line. **Every mode works on both maps.**

### Spec: crates (3d)

All four use the existing slot and R. Every crate type at even odds (8 types).

- **Magnet:** R arms it; the next left click within 15 m picks the target under the cursor, in this order: downed teammate, crate, enemy.
  - Crate: flies to you and goes into your slot (freed by the magnet).
  - Enemy: pulled to you and stunned 1 s. The boss is immune.
  - Downed teammate: dragged to you, ready to revive.
  - One use. A pull stops at an obstacle (the dash rule, incl. audit 4's B1 fix).
- **Sentry turret:** R places it at your feet; it shoots the nearest enemy within 10 m for 15 s. It can't be attacked. At most one per player.
- **Rocket launcher:** 3 shots, 60 damage in a 3 m splash with knockback. No friendly fire.
- **Amphetamines:** +30% move speed for 8 s, self only. Own-hero prediction reads it (as with flak).

### Spec: sounds (3e) and camera (3f)

- **Sounds:** CC0 sound files (Kenney's packs are the usual source) replace the synthesized sounds for hits, casts, ultimates, crates, the citadel and the HUD. About 3 MB in all, loaded after the lobby. Synthesis stays as the fallback. The 70% default and M to mute stay. Licence files go into the repo. This changes the 1g.2 decision ("synthesized, no sound files").
- **Camera:** a per-player setting, remembered per browser: **Close** (today's) or **Overview** (higher and wider, the whole ring in view, centred on the hold point or citadel). Aim still projects onto the ground.

### Stages (to confirm in BRIEF-3.md)

3a Citadel mode · 3b Citadel powers · 3c new map and map picker · 3d the four crates · 3e sounds · 3f camera. Then the 15-minute load test and **security audit 5**. 3e and 3f are cut first if the phase drags. Each stage: a server slice and a client slice, tests first, a Docker check at the end, and a reminder of the deferred hand checks.

### Data, security and messages

- **New synced state:** citadel health and power tiers, overcharge cooldowns, map id, the citadel flag, sentry turrets, magnet pulls.
- **New messages (each through the frame gate and validation, each with a regression test in `tests/regression/`):** overcharge (G), the host's map pick and citadel toggle. The magnet click should reuse the attack input with its aim point, resolved on the server, not a new message.
- **Audit 5 threat model** adds: a modified client faking overcharges, magnet targets or map picks.

### Open points for the planning session (ask JCCJ; nothing here is decided)

1. **Targeting cost:** the switch rule (blocking, aggro timer, return) for 120 enemies; measure tick time.
2. **The citadel as an obstacle:** steering jams when 120 enemies converge on one point; ranged enemies keeping 9 m from it; the boss's radius.
3. **Citadel numbers:** health and its scaling, endless scaling, every power value, overcharge cooldowns.
4. **Mode picker form:** two toggles or four buttons.
5. **Bots:** do they overcharge, use the magnet, place turrets?
6. **Downed and dead heroes and the tiers:** confirm "standing" means not downed and not dead (as for auras).
7. **The gate map:** wall layout, gate width, where crates spawn, the ring radius, props and their licences.
8. **Magnet click resolution:** what "under the cursor" means on the server (radius around the aim point), what happens when the target dies or is revived mid-pull, pulls of downed teammates through enemies.
9. **Sentry turret:** a pool, targeting, and its cost in the load test.
10. **Sound licences and size;** the camera's fps on Low.
11. **The sim:** its targets are paused since the waves × 1.3; 2 maps × 4 modes × 1–8 players needs either new targets or a decision to keep them paused.
12. **Still open from Phases 1 and 2:** the deferred hand checks (JCCJ decides when).

## 2026-11-21: Phase 3 planning session

The first Phase 3 session (plan mode, no code). The 2026-11-20 entry was checked against the code and `shared/tuning.ts`, critiqued, and its open points settled with JCCJ. **The Phase 3 scope is frozen today; `BRIEF-3.md` is the Phase 3 brief** (approved by JCCJ, 2026-11-21).

### Critique (the entry against the code)

1. The hold point is already solid: `ring.holdRadius` 2.6 m, clamped in `constrainToArena` (shared/rules/movement.ts) and in `stepEnemies` (server/src/sim/world.ts). It is not in `TUNING.arena.obstacles`, so shots, aim assist and dashes ignore it today.
2. Silent failure: `steerAround` turns a unit along the tangent of the nearest obstacle ahead. With the citadel in the obstacle list, enemies walking at it would slide off and circle it. Steering must skip the enemy's target.
3. Silent failure: melee reach is centre to centre (`attackReach` 1.35 × scale). An enemy held off a 2.6 m platform is never "in reach", so the citadel would never take a melee hit. Reach to the citadel is measured to its surface (ranged `keepDist` / `attackReach` too).
4. Enemy bolts only hit heroes; an obstacle just deletes them. A bolt touching the citadel needs to damage it.
5. "Damages it" taken literally (zone ticks, burns, Heat, Quicksand) would turn whole crowds off the citadel.
6. Stone skin's taunt already exists (`tauntId`), so the targets need an order.
7. Tick cost: the "in the way" test fits the existing per-enemy loop over heroes (120 × 8). Still measured in the load test.
8. Crowding: about 20 rushers fit the first row around the platform; 120 alive reach about 7 m out, where heroes stand.
9. Scaling: waves grow ×8.7 from 1 to 8 players (player factor), the citadel's 2,000 + 400/player ×2.4. With nobody defending, wave-9 contact damage (about 150 dps) takes 2,000 HP in about 14 s.
10. The overcharge needs no new message (a cast id); the citadel toggle and the map pick fit `setMode`.
11. The 3a HUD's power icons are 3b work; the under-attack marker needs a synced hit direction.

### JCCJ's answers (2026-11-21)

Citadel body

1. **The citadel is today's hold platform,** radius `ring.holdRadius` 2.6 m (not a new 2.5 m body).
2. **With the citadel on, it blocks shots like a column:** hero bolts, gun shots, enemy bolts and the aim-assist line of sight. Melee, zones, combos, mortar shells and Spike line pass, as with columns. An enemy bolt that touches it damages it. **With the citadel off, the platform stays as today** (shots pass over it).
3. **Look:** a KayKit model if a free CC0 pack has a fitting tower (checked at the start of 3a); otherwise built from three.js shapes on the platform.
4. **The boss slam hits the citadel** (same damage) when the citadel is within the slam radius.

Targeting 5. **Aggro: any hero damage except auras and damage over time.** Counts: basic attacks, bolts, the gun, E, Q impacts, combo impacts, mortar shells, ultimates. Doesn't count: zone ticks, burns, Heat, Quicksand, a combo's lingering ticks. A combo aggroes on the nearer of its two casters (default; JCCJ approved the plan with it). 6. **"In the way":** a standing hero whose edge is within 2 m of the enemy's edge and within 60° of the enemy's heading to the citadel; the nearest such hero wins. 7. **Priority:** taunt > aggro (the latest counted hit wins) > a hero in the way > the citadel. Aggro lasts 6 s, renewed by every counted hit, and ends early when the hero is downed, dead or more than 10 m away.

Numbers and endings 8. **Health: 2,000 + 400 per player** at run start (bots count), as the starting value; 3a's sim reports citadel runs for a retune. 9. **No repair** between waves (only 3b's Spring repairs). 10. **Tie:** the boss dying and the citadel falling in the same tick is a **win**. 11. **Endless citadel:** max health is fixed for the whole run.

Mode picker and 3a scope 12. **Two host-page toggles** ("10 waves / Endless", "Citadel off / on"), one message: `setMode` gets an optional `citadel` boolean (3c adds the map the same way). Host only, lobby only, synced, kept across Back to lobby, in the `start` log line. 13. **The power icons come in 3b;** 3a's bar shows health only. 14. **Under-attack marker:** when the citadel was hit in the last 1.5 s and is off screen, an arrow at the screen edge points at it; on screen, the hit side flashes. Synced: the latest hit's angle and a hit counter (no new message). 15. **Sim:** citadel runs are reported only; `TARGETS_ACTIVE` stays false.

Later stages 16. **The details of 3b–3f are settled at each stage's planning session.** `BRIEF-3.md` freezes what each stage delivers and how it is accepted. 17. **Bots overcharge** when in range and ready; they keep ignoring crates (no magnet, no turret). 18. **The overcharge is a cast id `'g'`** in the input message, not a new message; a regression test covers faked ones. 19. **Power tiers count standing heroes only** (not downed, not dead), as auras do.

Defaults taken (JCCJ approved the plan with them)

- The citadel bar sits top centre; on boss waves the boss bar sits just below it.
- Log: a `citadelDamage` total on each `waveCleared` line and on `runEnded`, plus a `citadelFell` line (wave, time).
- `RunResult` gains `'fell'`; the end screen says "Citadel fell on wave N".
- With the citadel on, Stone skin's taunt also pulls enemies off the citadel (taunt is top priority).
- Security audit 5 runs after the 15-minute load test, after 3d (or after 3f if 3e and 3f are kept).

### Stage 3a tests (to write before the code)

- **Unit, shared** (`tests/unit/shared/citadel3a.test.ts`): max HP at 1, 4, 8 players; the priority (taunt beats aggro, aggro beats in the way, the latest hit wins); in the way at exactly 2 m, behind, at the 60° edge; surface distance; the tie is a win; `obstaclesFor` with the citadel on and off; `steerAround` skipping the target; aggro sources (a bolt yes; a zone tick, burn, Heat, Quicksand no; a combo impact to the nearer caster).
- **Unit, server** (`tests/unit/server/citadel3a.test.ts`): a rusher walks in and its swing lands on the citadel; enemies don't circle it (they reach it within a set time); a ranged skeleton stops about 9 m from the surface and its bolt damages it; a hero in a bolt's line is hit first; the boss slam hits it; aggro for 6 s, renewed by hits, ended by the leash, downed and dead; the run ends `'fell'` with heroes standing; a wipe still ends it; endless citadel never wins; the citadel blocks hero bolts and aim assist only when on; HP never below 0.
- **Edge:** hits after it fell; the boss dying and the citadel falling in one tick; 120 enemies converging (none inside the platform, none stuck without swinging for more than a set time); a pause freezes it.
- **Integration** (`tests/integration/citadel3a.test.ts`): the toggle syncs, survives Back to lobby and appears in the `start` line; `citadelFell` and `citadelDamage` in the log; the `ended` message.
- **Regression** (`tests/regression/set-mode-citadel.test.ts`): non-host, mid-run, `citadel: "yes"`, 1, null, extra keys and oversized payloads rejected; the old `{ mode }` payload still works.
- **Client unit:** the bar's fraction and text; the arrow's angle and the off-screen rule over 1.5 s; the end-screen text; the host toggles.
- **E2E** (`tests/e2e/citadel3a.spec.ts`): the host toggles Citadel, the run starts, the bar and the model show; with the citadel off the brazier stays.
- **Load:** the 15-minute load test in Citadel mode within the tick budget (p95 ≤ 10 ms); the existing load test unchanged.

### Stage 3a outline (for the 3a session, which starts in plan mode)

- First: check the current three.js and Colyseus docs for what 3a touches; look through KayKit's free CC0 packs for a tower and record the pick and its licence here.
- Shared: `TUNING.citadel` (baseHp 2000, hpPerPlayer 400, aggroSec 6, aggroLeash 10, blockAhead 2, blockConeDeg 60, rangedKeepDist 9, hitMarkerSec 1.5; the radius stays `ring.holdRadius`); `RunResult` + `'fell'`; `setMode` `{ mode, citadel? }`; a new `shared/rules/citadel.ts` (max HP, in the way, the target pick, surface distance, the outcome, `obstaclesFor`, aggro sources); `steerAround` with an obstacle to skip; `sanitizeMode`.
- Server: citadel state and `hitCitadel` in world.ts, enemy aggro fields, surface reach, bolts and the slam, run end `'fell'`, synced fields (`citadel`, `citadelHp`, `citadelMaxHp`, `citadelHitAngle`, `citadelHits`), `setMode`, log lines, a `--citadel` sim flag.
- Client: the host toggle, the citadel look (`render/citadel.ts`), the bar and arrow (`hud/citadelBar.ts`), the end-screen text, `obstaclesFor` in aim and prediction.
- Hand checks still deferred (JCCJ decides when): see Open items.

## 2026-11-21: Stage 3a build notes

Stage 3a (Citadel mode) is built in the same session as the Phase 3 planning, with JCCJ's go-ahead on the plan.

### JCCJ's answers during the build

1. **The model:** KayKit Medieval Hexagon `building_castle` with **green** banners (green reads as none of the element colours or my gold ring), and **`building_destroyed`** (the ruin) after a fall.
2. **run1e flake:** leave it, note it (see Open items, "Occasional Vitest flakes").

### Implementation choices and deviations

1. **Health:** "2,000 + 400 per player" is read as 2,000 at 1 player and +400 for each extra one: 2,000 / 3,200 at 4 / 4,800 at 8 (the ×2.4 shown to JCCJ in the critique).
2. **Reach:** an enemy attacking the citadel uses `citadelReachDist` (distance to the surface + a hero's radius), so every enemy keeps its own `attackReach`/`hitReach`. Melee enemies stop at their reach, as they do in front of a hero (a rusher stands about 0.4 m off the stone). Ranged skeletons keep their `keepDist` 9 the same way, about 8.5 m from the surface. The planned `rangedKeepDist` tuning was not needed and is not in `TUNING.citadel`.
3. **Aggro uses the existing per-tick flag** of the World's damage call: everything dealt per tick (zone ticks, combo ticks, burns, Heat, Hurricane) never takes aggro; single hits (bolts, the gun, melee, E, Q impacts, combo bursts, mortar shells, Meteor, Earthquake) do. Hurricane is per-tick damage, so it doesn't aggro.
4. **The citadel is not an arena obstacle.** The physics helpers take any solid circle (`Solid`); `obstaclesFor(citadel)` returns the arena list (the same array) or that list plus the citadel. Enemies are still pushed out of the arena list only; the hold-platform clamp keeps them off the citadel, and their steering skips it when it is their target.
5. **The log's run-end line is `end`** (there is no `runEnded` line): `citadelDamage` goes on `end` and `waveCleared` (citadel on only), the end reason can be `fell`, and `start` carries `citadel`.
6. **One earlier test changed:** `tests/unit/shared/endless.test.ts` asserted that `sanitizeMode` returns the bare mode; it now returns `{ mode, citadel }` (the `setMode` contract changed with JCCJ's answer 12). Its old `setMode` regression test passes unchanged.
7. **Damage looks:** the particles are additive, so the damaged castle throws sparks rather than grey smoke; a hit throws a short burst on its side.
8. **Assets:** the pack is fetched from KayKit's GitHub at a pinned commit (`tools/fetch-assets.mjs`; no browser download), CC0 (its LICENSE.txt checked). `tools/assets.mjs` gained a `static` job: castle 329 KB → 103 KB, ruin 74 KB → 36 KB.
9. **The load room** sets `citadel.damageTakenMul` to 0, so a `--citadel` load run never ends on a fall while every hit is still computed.

### Results

- **Tests:** Vitest 1684 passed, 3 skipped, plus the known `run1e` flake; the 3a files: 21 shared, 19 server, 5 integration, 4 regression, 13 client and 2 asset tests (64); the 3a browser test passes. Lint and both typechecks are clean.
- **Load test, Citadel mode, 15 min, 8 bots, 120 enemies:** tick p95 1.9 ms + patch 0.75 ms = 2.7 ms (budget 10); live heap 98.1 → 97.5 MB; 100% of samples with ≥ 114 enemies; 8/8 bots; 35.4 kB/s per client.
- **Sim, Citadel mode (report only), 5 seeds each:** 1 bot: fell 5/5, median wave 4; 4 bots: fell 5/5, median wave 4; 8 bots: fell 5/5, median wave 6 (waves 6–7). No hero went down in any run (enemies attack the citadel). **For JCCJ:** with these starting values Citadel mode isn't winnable by bots, partly because the bots don't defend the citadel (they fight the nearest enemy in the ring). The knobs are `citadel.baseHp` / `hpPerPlayer`, the aggro rule's numbers, and (3b) the powers. No retune without JCCJ.

- **Docker check (JCCJ, 2026-11-21):** `bash tools/docker-check.sh` passed ("all tests passed"). Stage 3a is closed; the 3a hand checks wait with the others (Open items).

### Found on the way (not changed)

- **The lose sound never plays:** `client/src/game.ts` plays `'lost'` when `state.result === 'lost'`, but the server sends `'wiped'` (and now `'fell'`). Pre-existing; left for JCCJ to decide.

## 2026-11-21: Stage 3b planning

Stage 3b (Citadel powers) planning session, plan mode. The plan was approved by JCCJ with the answers and defaults below.

### JCCJ's answers (2026-11-21)

1. **Firebolts at tier 2: 2 targets, once a second** (not twice a second).
2. **Firebolts are real bolts** fired from the citadel's wall (the hero bolt pool: synced, blocked by columns, they can miss).
3. **Credit: nobody.** Powers and overcharges belong to the citadel. Their kills count for the team total, but give no kill credit, XP, damage or heal numbers, and no aggro on a hero.
4. **Bots overcharge only when already in range** (no change to bot movement).
5. **Starting values** (distances from the citadel's surface):
   - Fire, Firebolts: range 10 m; a bolt of 20 damage that burns 4 dps for 2 s; tier 1 one target a second, tier 2 two targets a second. Overcharge: a ring of fire 0–3 m off the wall for 5 s, 15 dps.
   - Earth, Stone ward: citadel damage ×0.80 (tier 1) / ×0.65 (tier 2); an enemy whose hit lands on the citadel is slowed 30% for 1.5 s. Overcharge: every enemy within 6 m rooted for 2 s.
   - Water, Spring: repairs 4 / 8 HP/s; standing heroes within 4 m healed 4 / 8 HP/s. Overcharge: repairs 15% of its max health at once (capped at max); heroes within 4 m healed 25% of their max HP.
   - Air, Gale pulse: every 20 s (tier 1) / 12 s (tier 2), enemies within 4 m are knocked back 4 m, no damage. Overcharge: an 8 m pulse, 6 m knockback.
   - Overcharge: within 3 m of the wall; 45 s per element, ready at run start, in sim time (it freezes with the pause).
6. **Firebolt targets:** enemies whose current target is the citadel, within 10 m of the wall, nearest first; none means no shot.
7. **Gale pulse runs on a fixed schedule** while air is armed, even on empty ground; an overcharge doesn't touch its timer.
8. **Icons:** four element-coloured chips under the citadel bar (a short name and two pips; dim when off, pips lit by tier, a ring while its overcharge is ready).
9. **Sounds:** a synthesized team cue for each overcharge (one per element) and a soft whoosh for the passive Gale pulse; nothing else (3e may replace them).

### Defaults taken (JCCJ approved the plan with them)

- "Within N m" means the centre within N m of the citadel's surface.
- Tiers are computed after the revives and the last down check of the tick, so they change in the tick a hero goes down or stands up. Synced as one byte (2 bits per element).
- A passive timer (Firebolts 1 s, Gale 20/12 s) runs only while its element is armed; when it goes off it resets, so re-arming starts a fresh interval. A change between tiers keeps the time left, capped at the new interval.
- The overcharge cooldown runs in any state, even with no hero of that element standing.
- Stone ward's slow is a fourth slot in the strongest-slow rule. The boss is slowed like any enemy (slow isn't one of its immunities).
- Spring heals standing heroes only, never above max; the ring's regen still applies.
- The ring of fire is not a zone (it can never fuse) and, as per-tick damage, never aggroes.
- Gale pulse pushes outward from the citadel's centre with the usual knockback decay; the boss ignores it.
- A refused overcharge is dropped, as other refused casts.
- The lobby summary counts every picked hero as standing; it shows on the pick screen and the host page while Citadel is on.
- Log: `{ ev: 'overcharge', element, name }`.
- Citadel off: no power runs, every `'g'` is refused, and the new synced fields stay 0.

## 2026-11-21: Stage 3b build notes

Stage 3b (Citadel powers) is built in the session of its planning, with JCCJ's go-ahead on the plan.

### Implementation choices and deviations

1. **Docs check:** 3b adds Colyseus schema fields of the types already in use (`t.uint8`, `t.uint16`, `t.float32`) and three.js particles through the existing emitter, so no new library API is used.
2. **Order in the tick:** the powers run before the enemies move (after the combos), so a hit that fells the citadel in this tick is final: Spring never lifts it back. The tiers are counted again at the end of the tick, after the revives, so a down or a stand-up shows in that tick's synced byte.
3. **Firebolts hold ready:** when the interval is up and no enemy is attacking the citadel, the volley waits and fires the moment one is (it never banks shots). A bolt starts just outside the wall, so the citadel itself never stops it; a full bolt pool fires nothing.
4. **Credit:** a power's damage is credited to nobody (no XP, numbers or aggro). A kill by a power still goes to the last hero who hit that enemy, by the standing credit rule ("a kill goes to the last hero who hit the enemy"); an enemy only the citadel hit gives nobody the kill. It counts for the team total either way.
5. **Stone ward's slow** also catches a skeleton mage whose bolt lands on the citadel: enemy bolts now carry their shooter's uid (looked up only when a bolt hits the citadel).
6. **Synced fields:** `citadelTiers` (uint8), `ocCdFire/Earth/Water/Air` (float32), `ocCountFire/Earth/Water/Air` and `galePulses` (uint16 counters, the client's effect cue, like `citadelHits`), `fireRingT` (float32).
7. **"Citadel: <power>" sits in the detail panel,** not on the compact pick cards: the 2f test fixes the compact cards at two lines (name; element and style), and 2f's "hero cards" are the compact cards plus that panel.
8. **The 3a server tests switch the powers off** (`citadelPowersOff` in `tests/unit/helpers.ts`, as `auraOff` did for auras): their parked Bastion now arms Stone ward (a swing of 10 lands as 8) and their Ember arms Firebolts. Their 3a assertions are unchanged.
9. **The G cue and the client's G** use the server's own `canOvercharge` on my synced position; G goes out only when the cue shows (like Space).
10. **Looks:** particles only, through the existing emitter: flames over the ring of fire while it burns, a spike or splash burst for earth and water, a ring rolling outward for air (the passive pulse is the smaller one). Counts are in `TUNING.client.citadel`.

### Results

- **Tests:** Vitest 1759 passed, 3 skipped (the `run1e` flake passed this run); the 3b files: 27 shared, 25 server, 10 client, 3 bot-brain, 7 regression and 2 integration tests (74), plus the 3b browser test. The full browser suite passed (53, after the detail-panel change above). Lint and both typechecks are clean.
- **Load test, Citadel mode, 15 min, 8 bots, 120 enemies:** tick p95 1.95 ms + patch 0.75 ms = 2.7 ms (budget 10); live heap 98.6 → 97.8 MB; 100% of samples with ≥ 114 enemies; 8/8 bots; 35.8 kB/s per client.
- **Sim, Citadel mode (report only), 5 seeds each:** 1 bot: fell 5/5, median wave 4 (3a: 4), 3 overcharges a run; 4 bots: fell 5/5, median wave 5 (3a: 4), 15 overcharges; 8 bots: **won 5/5** in about 12 min, the citadel never below 62% (3a: fell 5/5 at waves 6–7), 64 overcharges. **For JCCJ:** at 8 every element is at tier 2, and the powers flip Citadel mode from unwinnable to comfortable; small teams still lose early. The knobs: `citadel.powers` and `citadel.overcharge` (tier-2 values above all), `citadel.baseHp` / `hpPerPlayer`. No retune without JCCJ.

- **Docker check (JCCJ, 2026-11-21):** `bash tools/docker-check.sh` passed ("all tests passed"). Stage 3b is closed; the 3b hand checks wait with the others (Open items).

## 2026-11-21: Stage 3c planning

Stage 3c (the gate map and the map picker) planning session, plan mode. The plan was approved by JCCJ with the answers and defaults below.

### Found in the code

- The arena's data is spread over `TUNING.arena`, `TUNING.ring`, `TUNING.waves.spawnRadius*`, `TUNING.pickups.spawnPastEdge*` and `TUNING.client.env`. Several places read `TUNING.arena.obstacles` directly rather than the World's list (enemy push-out, summons, the crate check, the bot brain, the client's prediction default, `env.ts`, `scene.ts`).
- There is no pathfinding: enemies head straight for their target and only turn along the tangent of the nearest circle ahead, so an enemy outside a wall would grind against it.
- Knockback (enemy `kv`, the boss slam's 4 m) and the one-pass push-out don't sweep, so they could carry a unit through a thin wall.

### JCCJ's answers (2026-11-21)

1. **The wall stands at about 26 m.** The ring stays 20 m; crates still drop between the ring and the wall; enemies spawn outside the wall, in front of the gates.
2. **Gates: 3, 4 m wide, 120° apart.**
3. **Heroes may walk out through a gate;** the drain applies past 20 m as usual.
4. **Inside the wall: a new hand-placed set** (about 3 columns and 3 rocks), cover on the lines from each gate to the centre.
5. **Art: KayKit Medieval Hexagon** `wall_straight`, `wall_straight_gate` and a tower beside each gate (the pack pinned in 3a, CC0).
6. **Names: "Open field" (id `field`, the default) and "Three gates" (id `gates`).**
7. **Spawns: a random gate per enemy** (the run seed), the boss too.
8. **An enemy outside the wall heads for the nearest gate** (no stored state).

### Defaults taken (JCCJ approved the plan with them)

- The wall is a regular polygon of straight pieces, apothem 26 m, gates at 90°, 210° and 330°. Its colliders are circles along each piece (r 0.9, centres ≤ 0.9 m apart: no gap), plus a tower circle on each side of each gate. All in `TUNING.maps.gates`.
- Walls are ordinary solids in the map's obstacle list, so they block what columns block (movement, bolts, gun shots, enemy bolts, aim assist, dashes, blinks); melee, zones, combos, mortar shells and Spike line pass. The tick cost is measured in the load test.
- Routing (`gateRoute`, pure, in `shared/rules/maps.ts`): only on a walled map, only when an enemy and its target are on opposite sides of the wall; the heading goes to the nearest gate's outer mouth (wall + 2.5 m), then its inner mouth (wall − 2.5 m), then the target. A ranged skeleton stops to shoot only on its target's side. Targeting is unchanged.
- On walled maps only: enemy knockback and the slam's hero knockback are swept against the solids, and the push-out runs 2 passes. Map 1 is untouched.
- Spawns: a gate, then within ±12° of it at 30–34 m, re-rolled off solids. Crates: the same 21.8–24.2 m rule, checked against the map's solids. Hero starts and `TUNING.ring` unchanged on both maps.
- Bots get the map's obstacle list; a bot outside the wall heads home through a gate.
- The citadel works on both maps, at the centre.
- `setMode` becomes `{ mode, citadel?, map? }` (`map` a string id); `state.map`, the `start` log line and the ended message carry it; it's kept across Back to lobby.

## 2026-11-21: Stage 3c build notes

Stage 3c (the gate map and the map picker) is built in the session of its planning, with JCCJ's go-ahead on the plan.

### Implementation choices and deviations

1. **Docs check:** 3c adds a Colyseus schema `t.string()` field of the kind already in use, and three.js merged geometry through `mergeGeometries`, as `env.ts` already does. No new library API.
2. **Where the map data lives:** `MAP_IDS` / `isMapId` sit in `shared/types.ts` next to `GAME_MODES`, and the layouts and rules in `shared/rules/maps.ts`. There is no separate `shared/maps.ts` (the plan named one). The map names are client texts in `hud/mode.ts`.
3. **Open field is today's arena by identity:** `mapLayout('field')` returns `TUNING.arena.obstacles` itself, so the World, the citadel list and every earlier test see the same array. No earlier test changed. `obstaclesFor(citadel, t, map?)` defaults to Open field. The citadel's solid is now cached per tuning, and its list per map list.
4. **No gate model:** the wall uses `wall_straight` and `building_tower_A_green` only. A `wall_straight_gate` arch would have narrowed the 4 m opening drawn on screen below what the colliders allow, so each gate is the open gap between two towers.
5. **Keeping enemies on their side:** on a walled map, a step that changes sides outside a gate is undone, together with its knockback (`inGateSpan`). This replaces the planned sweep of each knockback and covers crowd pushes as well; the push-out runs a second pass. The boss slam's hero knockback is swept against the wall (`segmentBlocked`). A summon that would rise across the wall from the boss rises on the boss.
6. **Routing never attacks:** while `gateRoute` routes an enemy (enemy and target on opposite sides of the wall), its distance to the target reads as infinite, so no swing, cast or slam reaches through the wall.
7. **The quantized models:** the slimmed GLBs store positions as normalized 16-bit integers. Baking the wall's placements into them clamped every vertex to ±1, which collapsed the whole wall to the centre. `mapWalls.ts` converts each attribute to floats first.
8. **Names:** the wall code is `client/src/render/mapWalls.ts`, because `render/walls.ts` is Zephyr's Wind wall. The debug view reports `arena: { map, wallPieces }`.
9. **Props:** Three gates has its own seed (`TUNING.client.gatesEnv`). Pebbles stay inside the wall. Outer rocks and trees start at 36 m. Nothing goes in the wall band or in front of a gate, and a torch stands just inside each tower.
10. **Assets:** `wall_straight` and `building_tower_A_green` come from the pinned Medieval Hexagon commit (CC0). The slimmed files are `Wall.glb` (49 → 26 KB) and `Wall_Tower.glb` (131 → 51 KB).
11. **Tools:** `npm run sim` and `npm run load-test` take `--map field|gates`. `simulateRun` takes `map` and a test-only `onTick`.

### Results

- **Tests:** Vitest 1825 passed, 3 skipped. The 3c files: 22 shared, 20 server, 6 bot, 5 regression, 3 integration, 10 client and 2 asset tests, plus the 3c browser test. Lint and both typechecks are clean.
- **Browser suite:** the first full run failed 1 test, `map2b.spec.ts` "walking into a column slides around it" (Open field). Its error text was not captured, so the cause is unknown. It passed 3 of 3 runs alone, and the next full run passed 54/54 (on mains, with nothing else running). Logged here, not retried away. **Watch it.**
- **Load test, Three gates, Citadel mode, 15 min, 8 bots, 120 enemies:** tick p95 3.75 ms + patch 0.7 ms = 4.5 ms (budget 10; Open field Citadel 2.7 ms, so the wall costs about 1.8 ms). Live heap 99.1 → 97.9 MB. 100% of samples had ≥ 114 enemies. 8/8 bots. 37.8 kB/s per client.
- **Sim, Three gates (report only), 5 seeds each:**
  - Waves: 1 bot median wave 6, 0/5 wins (Open field: 5); 4 bots 4/5 wins (Open field: 2/5); 8 bots 5/5 wins in 11.6 min (Open field: 13.3).
  - Citadel: 1 bot fell 5/5, median wave 5 (Open field: 4); 4 bots 2/5 won, 3 fell (Open field: fell 5/5); 8 bots won 5/5 with the citadel never below 98%.
  - **For JCCJ:** the gates' choke points make Three gates clearly easier than Open field for bots. The knobs are `maps.gates.gateWidth`, the spawn arc and the wall radius. No retune without JCCJ.

- **Docker check (JCCJ, 2026-11-21):** `bash tools/docker-check.sh` passed. Stage 3c is closed; the 3c hand checks wait with the others (Open items).

### Still open

- Hand checks (JCCJ decides when): the wall's look (its height, the reddish walkway top, the towers' size at scale 2.7); does the wall hide heroes or skeletons behind it; the choke at the gates in a real run; do 3 random gates feel fair; fps on Low on Three gates; the host page's Map row and the lobby's map line.

## 2026-11-21: Stage 3d planning

Stage 3d (four new crates) planning session, plan mode. The plan was approved by JCCJ with the answers and defaults below.

### JCCJ's answers (2026-11-21)

1. **Magnet click:** a target counts when its centre is within 1.5 m of the aim point and within 15 m of the hero. The order is downed teammate, crate, enemy; within a class the one nearest the click wins.
2. **A missed magnet click** (nothing caught) leaves it armed. The slot stays full until a pull starts or the hero goes down.
3. **Mid-pull: the pull ends, nothing refunded,** when the enemy dies, the teammate stands up or bleeds out (they stay where they are), or the puller goes down (a flying crate drops where it is). 14 m/s for all three. A pull stops at touching distance and at an obstacle (the dash rule, incl. audit 4's B1).
4. **The drag passes through enemies;** only solids stop it (columns, rocks, the wall, the citadel when on).
5. **Turret fire:** 8-damage bolts, 5 a second, from the hero bolt pool (blocked like hero bolts, they can miss), at the nearest enemy within 10 m in line of sight.
6. **Turret credit: the owner, with aggro.** Kills, XP and damage numbers go to the owner; each hit aggroes the enemy onto the owner (a counted single hit).
7. **Turret lifecycle:** a new one replaces my old one; it keeps shooting while I'm downed or dead until its 15 s are up; it's removed when I leave. Not solid, can't be attacked.
8. **Rockets:** armed like the gun, 3 shots. A click fires toward the aim (aim assist as for the gun), 20 m/s, 0.5 s apart, hold repeats. A rocket bursts on the first enemy, obstacle or the citadel's wall, or at 18 m.
9. **Rocket splash:** the full 60 to every enemy centre within 3 m, knockback 9 m/s (the mortar's). The boss takes the damage, ignores the knockback. No friendly fire; the citadel takes nothing.
10. **Amphetamines like flak:** the slot frees at once, a second use resets to 8 s, going down ends it. ×1.3 on walking only (not dashes, blinks or Charge). Synced `ampT`; my prediction reads it.
11. **More crates with more heroes** (JCCJ: "minimum 2 on the ground, the more heroes the more crates"), counted at run start, bots count (as the citadel's HP): the cap is 2 + floor((n − 1) / 2) (2, 2, 3, 3, 4, 4, 5, 5 for 1–8); the 9–13 s gap is divided by 1 + 0.25 × (n − 1) (8 heroes: one every 3.3–4.7 s). Solo runs unchanged.
12. **Turret look:** KayKit Adventurers' `crossbow_2handed` (CC0, the pinned pack) on a post built from shapes, turning to its target, with a ring in the owner's colour running down its 15 s. No KayKit pack has a real turret: Medieval Hexagon has only a catapult tower; Space Base, Dungeon and Prototype have none.

### Defaults taken (JCCJ approved the plan with them)

- The boss is never a magnet target (it's immune): a click on it catches nothing and the magnet stays armed.
- A pulled enemy is stunned during the pull and 1 s after it.
- A crate in flight can't be grabbed by anyone else; the puller's slot stays reserved for it.
- Only a standing hero uses the magnet. A dragged teammate's bleed-out keeps running; the ring's drain applies as usual. One pull per hero at a time (pool of 8).
- The turret aims at the enemy's current position and re-picks every shot; bolts 30 m/s, 11 m range. Pool of 8. Turrets never fuse and don't scale with level (no crate does).
- Rockets use `ammo` and `armed = 'rockets'` with `armWait`, as the gun does; they are hero-pool projectiles with a burst flag. Each enemy in the splash takes aggro.
- Debug keys: Shift+5 to 8 drop magnet, turret, rockets and amphetamines (same gates as 5 to 8).
- Bots keep ignoring crates. The load room gives each bot a turret whenever it has none (test only), for "the load test with 8 turrets".
- Synced: hero `ampT` (float32) and `pullKind` (uint8: 0 none, 1 hero, 2 crate, 3 enemy); `armed` gains `'magnet' | 'rockets'`; a `turrets` map (owner, x, z, facing, t); crates in flight update their x/z.
- Log: the existing crate and use lines carry the new kinds; no new lines.
- HUD: "Magnet: click a target", "Rockets, N left", "Amphetamines N s"; boxes MAGNET, TURRET, ROCKETS, AMPS.
- Sounds: synthesized cues (rocket launch and blast, a soft turret tick, a magnet hum); 3e may replace them.
- Earlier tests that change: `crateKind`'s bins in `tests/unit/shared/pickups.test.ts` (8 kinds) and its `maxCrates` constant.

## 2026-11-21: Stage 3d build notes

Stage 3d (four new crates) is built in the session of its planning, with JCCJ's go-ahead on the plan.

### Implementation choices and deviations

1. **Docs check:** Colyseus 0.18 / schema 5's docs still define state with `schema({...})`, `t.*` builders and `t.map(Child)`; a schema holds at most 63 fields (HeroState has 27, HoldState 37 before 3d). three.js r187's `Line` (in the installed source; the docs page didn't load for the fetcher) is the class `render/effects.ts` already uses. No new library API.
2. **Tests first, two slips:** the shared rules (`shared/rules/pickups.ts`) were written before their tests; I parked them, restored the file, wrote `tests/unit/shared/crates3d.test.ts`, saw it fail (16 of 21) and put the rules back. The two regression files (`magnet-target`, `turret-cap`) and the model test (`sentryAssets`) were written after the code they check (the model test failed first, until the file was registered). Every World behaviour had its failing test first (`tests/unit/server/crates3d.test.ts`, 25 of 27 failing).
3. **Pulls live on the puller's hero record** (`pullKind`, `pullUid`, `pullHero`), not in a separate pool: one per hero, so bounded by the seats. `stepPulls` runs after the revives, so a stand-up or a bleed-out ends a pull in that tick.
4. **One synced pair more than planned:** hero `pullX` / `pullZ` (where the pulled target is), for the client's magnet line. HeroState now has 31 fields, HoldState 38 (limit 63).
5. **Bolts gain a `look`** (0 bolt or gun, 1 rocket, 2 turret; `BOLT_LOOKS`). A rocket's burst is drawn on the client when a rocket bolt disappears during a run, at its last synced place (no new synced field), as the shells and Meteors do.
6. **A rocket bursts where it is when it touches an enemy** (about the enemy's edge), not at the enemy's centre; the 3 m splash is measured from there.
7. **The magnet click:** holding the button retries each tick until something is caught (a held click counts as repeated clicks). A crate is pulled to the puller's edge (`stopAt` = the hero's radius, the crate a point); heroes and enemies stop touching.
8. **Turret bolts are gun-type shots** (no passive, no Kindle or Undertow) credited to the owner, so kills, XP, damage numbers and aggro follow from the existing `damageEnemy`.
9. **The load test:** `npm run load-test -- --turrets` makes the load room keep a sentry turret by every standing bot (`WorldOptions.loadTurrets`, test only); `tests/integration/loadroom.test.ts` checks it.
10. **HUD:** amphetamines share the flak vest's line ("Flak vest 5 s · Amphetamines 3 s"); the Click slot reads "Magnet" or "Rocket" while armed; the reticle's assist range is the rockets' 18 m while they're armed.
11. **Looks:** the turret is the crossbow at scale 1.2 on a 0.8 m post, turning to its aim, with a ring in the owner's colour running down; rockets are a pale core with a grey smoke trail and burst as a smaller shell blast with a light shake; turret bolts are small and ice blue; the magnet line is pale cyan. Numbers in `TUNING.client.pickups`.
12. **Sounds:** `rocket`, `rocketBlast`, `turret` (at most one tick every 90 ms for all turrets together) and `magnet`, synthesized.
13. **Debug view:** `me.ampT`, `me.pullKind`, `turrets`, `rocketBursts` and `meScreen` (my hero on the canvas, for the browser test's click on my own feet).
14. **Assets:** `crossbow_2handed.gltf/.bin` and `rogue_texture.png` from the pinned Adventurers commit (CC0); `Sentry_Crossbow.glb` 53 → 32 KB.
15. **Earlier tests that changed:** `tests/unit/shared/pickups.test.ts` (`crateKind`'s bins are eighths now) and `tests/integration/pickups.test.ts` (the seeded first crate may be any of the 8 kinds; with this seed it is now a turret); `tests/unit/client/team.test.ts`'s hero fixture gained the new fields.

### Results

- **Tests:** Vitest 1897 passed, 3 skipped, plus the known `run1e` flake (below). The 3d files: 21 shared, 28 server, 4 integration (+1 in `loadroom`), 8 regression, 10 client and 1 asset test (73). Lint and both typechecks are clean.
- **Browser suite:** 58 of 58 passed on mains (14.3 min), including the 4 tests of `crates3d.spec.ts`.
- **Load test, 15 min, 8 bots with 8 turrets, Citadel mode, 120 enemies:**
  - Three gates: tick p95 3.9 ms + patch 0.75 ms = 4.7 ms (budget 10; 3c without turrets: 4.5). Live heap 98.9 → 98.2 MB. 100% of samples had ≥ 114 enemies. 8/8 bots. 39.9 kB/s per client (3c: 37.8).
  - Open field: tick p95 2.1 ms + patch 0.75 ms = 2.9 ms (3b without turrets: 2.7). Live heap 98.1 → 98.0 MB. 100% ≥ 114 enemies. 8/8 bots. 38.6 kB/s per client (3b: 35.8).
- **Sim (report only):** unchanged, as bots ignore crates: 1 bot median wave 5, 0/5 wins; 4 bots median wave 9, 2/5 wins, 10.5 min; 8 bots 5/5 wins, 13.3 min.
- **`run1e` flake:** it failed in 2 of 3 full Vitest runs this session, both times with the recorded cause (`sawEnemyBolt` false), and passed 11 of 11 runs alone. Its test room has no crates or turrets, so no 3d code runs in it; the extra test files only add load. JCCJ's 2026-11-21 choice (leave it) stands; the one-line fix (Heat off in `BossHoldRoom`) is still there to take.

- **Docker check (JCCJ, recorded 2026-11-22):** `bash tools/docker-check.sh` passed. Stage 3d is closed; the 3d hand checks wait with the others (Open items).

### Still open

- Hand checks (JCCJ decides when): each new crate's look and feel (the crossbow turret and its ring, rocket trails and bursts, the magnet line, the crate flying in); the 1.5 m magnet click on a trackpad; dragging a downed teammate; whether 8 turrets read in a fight; fps on Low with 8 turrets; the "Amphetamines N s" text on the flak line; the crate rate with 4–8 players (more crates, a third of a solo player's share each).

## 2026-11-22: Stage 3e planning

Stage 3e (sound files) planning session, plan mode. The plan was approved by JCCJ with the answers and defaults below.

### JCCJ's answers (2026-11-22)

1. **JCCJ downloads the packs by hand:** Kenney's Download button opens a donation prompt, and there is no direct zip link, so no script can fetch them. They go unzipped into `assets/kenney/<pack>/` (git-ignored, like `assets/kaykit/`). The pages are https://kenney.nl/assets/impact-sounds, /rpg-audio, /interface-sounds and /music-jingles.
2. **Packs:** Impact Sounds, RPG Audio, Interface Sounds and Music Jingles. Their pages all say CC0.
3. **The .ogg files ship as they are** (this laptop has no ffmpeg). A browser that can't decode a file falls back to synthesis for that sound.
4. **Claude picks** the file for each sound, by name and length. JCCJ judges the mix as a hand check, and a swap is one line in the table.
5. **Frequent sounds take 2–3 files in turn** (no randomness). Rare ones get one file.
6. **Fix the lose sound** (found in 3a): the client checks for `'lost'`, but the server sends `'wiped'` or `'fell'`.
7. **Synthesis stays only where no file fits.** Those sounds are listed in the build notes.

### Defaults taken (JCCJ approved the plan with them)

- **Loading:** a `SoundBank` starts fetching when the lobby shows (`JoinFlow.onJoined`, with the models), never before. It keeps the raw bytes until the AudioContext exists (the first gesture), then decodes them. Until a sound's file is decoded, or if its fetch or decode fails, that sound plays its recipe. There is no retry and no error text.
- **Playing a file:** `BufferSource → gain (file gain × distance gain) → panner → master`. It goes through the same `Voices` cap and gap, with the buffer's length as its duration. Mute, volume, pause and the hidden tab work as before.
- **Manifest:** `TUNING.client.sound.files` (sound name → `{ files, gain }`, with paths like `impact-sounds/<file>.ogg`), and `TUNING.client.sound.filesBudgetBytes` 3,000,000.
- **Served from** `client/public/sounds/<pack>/`, committed like the models, with each pack's `License.txt` beside its files.
- **`npm run sounds`** (`tools/sounds.ts`) copies the manifest's files from `assets/kenney/`, checks the Ogg header, copies the licences, removes strays, and prints lengths and the total. It fails over budget. `--list <pack>` lists a pack's files with their lengths.
- **Debug view:** `sound.bank` (`loaded`, `failed`) and `sound.fromFile` (counts by name).
- **No server slice:** 3e is client and tools only. This differs from BRIEF-3's "a server slice, then a client slice".
- No new setting, and no change to the recipes.

## 2026-11-22: Stage 3e build notes

Stage 3e (sound files) is built in the session of its planning, with JCCJ's go-ahead on the plan.

### Implementation choices and deviations

1. **Docs check:** MDN's `decodeAudioData` (the promise form) and `AudioBufferSourceNode` (one-shot: a new node per play, the buffer reused); Vite copies `public/` to the root of `dist/`. The Web Audio spec detaches the bytes passed to `decodeAudioData`, so the bank lets them go once decoded.
2. **The packs' layout:** each zip has `Audio/` (Music Jingles has five sub-folders) and `License.txt`, which says CC0. `npm run sounds` finds a file by its name anywhere under its pack, and writes every pack flat to `client/public/sounds/<pack>/`.
3. **What these packs hold:** impacts, foley, UI sounds and jingles, but nothing elemental (no fire whoosh, splash or wind). The magic sounds stay synthesized (answer 7).
4. **Size:** 45 files, 0.45 MB in all (the budget is 3 MB). The brief's "about 3 MB" was an upper estimate.
5. **The browser test plays Quarry's crossbow** (`attack.earth.ranged`), not Ember's bolt, because Ember's bolt stays synthesized.
6. **Playing a file:** one gain node (`gain` × the distance gain) and one buffer source, with the pan as before. The voice slot lasts the file's length, so a long file holds its slot longer than its recipe did.
7. **The lose sound:** `endSound(result)` in `sound/recipes.ts`; a `wiped` or a `fell` now plays `lost`.

### The picks (`TUNING.client.sound.files`; a swap is one line)

- **From files (41 sounds have one):**
  - Melee and crossbow: Bastion (`attack.earth`): plate impacts ×3. Brand: chop and a knife draw. Surge: knife draws ×2. Quarry: a metal latch.
  - Enemies: `enemyHit` medium punches ×3; `enemyDeath` light wood (bones) ×3; `spawn` creaks ×2; `bossSlam` a heavy punch; `heroHurt` soft heavy ×3.
  - Crates: `mortar`, `rocketBlast` (×2) mining impacts; `turret` tin taps ×2; `crate` coins.
  - Team: `fuse` a small bell; `downed` an error tone; `revived` a confirmation; `levelUp` an 8-bit jingle.
  - Ultimates: `ult.meteorHit`, `ult.earthquake` mining; `ult.fortress` a bell; `ult.rampage` heavy metal.
  - Citadel: `oc.earth` a heavy plate.
  - HUD and the run: `waveStart` a hit jingle; `waveClear` a steel-drum jingle; `boss` a heavy bell; `flare` a question ping; `won` a steel-drum jingle; `lost` a pizzicato jingle.
- **Synthesized still (no fitting file):** `attack.fire`, `attack.water`, `attack.air`, `attack.air.ranged`, `gun`, `q.fire`, `q.water`, `q.earth`, `q.air`, `e`, `rocket`, `magnet`, `ult.meteor`, `ult.highTide`, `ult.maelstrom`, `ult.hurricane`, `ult.jetStream`, `oc.fire`, `oc.water`, `oc.air`, `galePulse`.

### Results

- **Tests:** Vitest 1913 passed, 3 skipped (`run1e` passed this run). The 3e files: 8 bank tests, 1 lose-sound test and 6 sound-file tests, plus 2 browser tests (`sound3e.spec.ts`, which also passes with every file answering 404). Lint and both typechecks are clean.
- **Browser suite:** 60 of 60 passed on mains (14.6 min), including the 2 tests of `sound3e.spec.ts`.

- **Docker check (JCCJ, 2026-11-22):** `bash tools/docker-check.sh` passed, run on the uncommitted 3e working tree. Stage 3e is closed; the 3e hand checks wait with the others (Open items).

### Still open

- Hand checks (JCCJ decides when): the mix in a real run (files against the recipes, the 70% default); does each pick fit its event; the variants; the jingles on won, lost and wave clear; Safari, if a laptop uses it (it should fall back cleanly).

## 2026-11-25: Stage 3f planning

Stage 3f (camera option) planning session, plan mode. The plan was approved by JCCJ with the answers and defaults below.

### JCCJ's answers (2026-11-25)

1. **Frame:** Overview shows the ring plus a small margin by default, and **every hero stays in view**: it zooms out as far as needed to fit them all.
2. **Switching:** a Camera row in the settings panel, plus a **V** key in game (a new control: the controls list and CLAUDE.md get it).
3. **Sound:** in Overview, sounds are heard from my hero (or the teammate I spectate), not from the camera centre.

### Defaults taken (JCCJ approved the plan with them)

- **Overview pose:** it looks at (0, 0), the hold point and citadel, steeper than Close (`pitchDeg` 62 against Close's ≈ 54°), with the same FOV and no yaw (W still goes up the screen).
- **Fit radius:** max(ring 20 m + `ringMargin` 2, the farthest drawn hero from (0, 0) + `heroMargin` 2), capped at `maxFitRadius` 42. Drawn heroes count: standing, downed and dead bodies (a revive means walking to them).
- **Distance:** a pure function fits a ground disc of that radius in the frustum at the current aspect and FOV (circle samples, bisection), cached by the radius rounded to 0.25 m.
- **Zoom easing:** out fast (0.25 s), in slowly (1 s), so the view doesn't pump at the edge. A Close↔Overview switch eases; the run start snaps.
- **Fog** shifts with the camera distance; **the shadow frustum** grows to the fit radius + 4 m in Overview (one 2048 map, softer shadows).
- **Dead:** the camera stays on Overview; spectate still picks a teammate and the listener follows them.
- **V:** no repeat; works in any state, paused too; not while the settings panel or Esc menu is open; saved like the panel.
- **Default Close**, so the existing browser tests run unchanged. Tuning under `TUNING.client.camera` (`close` takes today's `cameraOffset` and `cameraFov`). Debug view: `camera: { mode, fitRadius, dist }`.
- **No server slice:** 3f is client only (the server never sees the camera), like 3e. This differs from BRIEF-3's "a server slice, then a client slice".

## 2026-11-25: Stage 3f build notes

Stage 3f (camera option) is built in the session of its planning, with JCCJ's go-ahead on the plan.

### Implementation choices and deviations

1. **Docs check:** three.js 0.187.0 as installed: `Raycaster.setFromCamera` reads `camera.matrixWorld` and unprojects through `projectionMatrixInverse`; `PerspectiveCamera.setViewOffset(fullWidth, fullHeight, x, y, w, h)` sets the aspect to fullWidth / fullHeight and moves the frustum's top by `y · height / fullHeight`. The aim path (`rayToGround`) is unchanged and works in both cameras.
2. **The fit is exact, not a bisection** (the plan said "samples and bisects, cached"): in the camera's frame a ground point's depth is d − z·cos p, so the disc fits when d ≥ r·max(cos p + sin p / (tan h·(1 − q)), √(cos² p + 1 / (tan h·aspect)²)). There is no cache, because the formula costs a few multiplications.
3. **Deviation: the HUD band.** The first screenshots showed the kit bar and the controls list covering the ring's near edge, and my hero once they walked south. Overview therefore lifts the projection's centre with `setViewOffset` and fits the ring in the band above the kit bar. The game measures the bar's top every 0.5 s (one layout read; the bar's height changes with the hero), keeps 8 px above it, and uses 290 px until the first measurement. The band is at most 45% of the height. So the hold point sits at the centre of the free band, not the centre of the canvas. Close keeps today's projection (no lift).
4. **Known edge:** at 960 × 540 the kit bar (about 280 px) is more than the 45% cap, so the ring's near edge sits under it. The browser test runs at 1366 × 768, the laptop baseline. Like the other 960 × 540 edges (Open items), no change was asked.
5. **The focus and the look point are separate.** The rig (`client/src/render/camera.ts`, `CameraRig`) keeps the followed point (`focusX/Z`: sounds, spectate's nearest pick) and the look point (my hero in Close, the hold point in Overview). A switch blends position and look point over `switchSec` 0.3 s.
6. **Moved to tuning:** the follow rate (8/s) and Close's shadow half-width (24 m), both hard-coded before, now sit beside the camera numbers in `TUNING.client.camera` (`close` holds the former `cameraOffset` and `cameraFov`).
7. **Fog and shadows:** the fog moves back by (distance − Close's 21.1 m). Overview's shadow frustum is the fit radius + 4 m (its far plane grows with it), and it is only rebuilt on a change of more than 0.5 m.
8. **V** shows "Camera: Overview (V)" or "Camera: Close (V)" in the sound banner's place. The controls list gets "V camera: close or the whole ring", and the panel's row is "Camera (V)".

### Results

- **Tests:** the last full Vitest run: 1944 passed, 1 failed, 3 skipped. The failure was `integration/run1e` (the known flake, Open items), which then passed 3 of 3 alone; 3f touches no server code. The 3f files: 32 unit tests in `camera3f.test.ts` (aim round trips in both cameras, the ring fit at 4 aspects and 3 bands, the fit radius, zoom easing, the switch, the listener, V, the saved setting), plus the camera field in `settings.test.ts`. Lint and both typechecks are clean.
- **Browser suite:** 61 of 61 passed (16.1 min), including `camera3f.spec.ts` (Overview from the panel survives a reload; the hold point sits at the band's centre ±2 px; the kit bar is below the band; aim lands on the hold point and on my hero; V flips the camera and saves it).
- **Docker check (JCCJ, 2026-11-25):** `bash tools/docker-check.sh` passed, run on the uncommitted 3f working tree. Stage 3f is closed; JCCJ started the hand checks the same day.

## 2026-11-25: Sound changes after the 3e hand check

JCCJ, playing the 3e hand checks: "not a fan of the sounds chosen".

1. **Ember's bolt and the gun trade sounds, both ways** (JCCJ's answer). Ember's `attack.fire` now plays the gun's square-wave zap, and the gun plays the old fire whoosh. Only the sound's shape moves (wave, sweep, length, attack, gain). Each keeps its own `cap` and `gap`, because the gun fires every 0.11 s and the whoosh's 60 ms gap would drop gun shots. Both stay synthesized.
2. **Enemy hits go back to the synthesized tick** (JCCJ's answer). The three `impactPunch_medium` files are out of `TUNING.client.sound.files`, and `npm run sounds` removed them from `client/public/sounds/` (now 42 files, 0.42 MB).
3. **Test:** `tests/unit/client/soundSwap.test.ts` (2 tests, red before the change). Lint, typechecks, unit tests (1635) and the two sound browser specs pass.

## 2026-11-26: Phase 3's 15-minute load test: PASSED

- On `e6fad3b` (3a–3f and the sound swap; no server code has changed since 3d). The server ran with `--trace-gc`. The two runs ran one after the other, with nothing else alongside. Each had 15 min, 8 bots (one per hero) and an enemy cap of 120.
- **Worst case:** `npm run load-test -- --map gates --citadel --turrets` (the wall, the citadel's targeting, 8 turrets):
  - **tick:** p95 3.7 ms + patch 0.75 ms = **4.5 ms** (budget 10; 3d's run: 4.7);
  - **memory:** live heap 98.8 → 98.2 MB (limit 113.7); heap used 119.5 → 116 MB, RSS 248.9 → 249.6 MB (info only);
  - **load:** 100% of samples ≥ 114 enemies (120 throughout); **bots:** 8/8 at the end; 89 perf samples;
  - **bandwidth:** 40 kB/s per client on average, peak 42.8;
  - log: `logs/load/2026-11-26T14-12-38.427Z_CGGT.jsonl`.
- **Baseline:** `npm run load-test` (Open field, no citadel, no turrets):
  - **tick:** p95 1.65 ms + patch 0.75 ms = **2.4 ms** (Phase 2: 2.1);
  - **memory:** live heap 97.6 → 97.9 MB (limit 112.4); heap used 110.1 → 114.2 MB, RSS 219.6 → 235 MB (info only);
  - **load:** 100% ≥ 114 enemies; **bots:** 8/8; 89 perf samples;
  - **bandwidth:** 37.5 kB/s per client on average, peak 40.4;
  - log: `logs/load/2026-11-26T14-27-46.831Z_CFWX.jsonl`.

**Next:** security audit 5 (BRIEF-3.md), planned in plan mode: `audits/audit-5.md` for a cold subagent.

## 2026-11-26: Synthesized sounds only (JCCJ)

JCCJ: "remove all sounds from the downloaded pack and use synthesised sounds only. I will individually instruct you to add each needed sound."

- **`TUNING.client.sound.files` is empty.** Every sound plays its recipe, including the swapped Ember bolt and gun recipes (2026-11-25). `npm run sounds` removed all 38 served files and the 4 licences from `client/public/sounds/`.
- **What stays:** the `SoundBank`, `npm run sounds` (`--list <pack>` still lists a pack) and the hand-downloaded packs in `assets/kenney/` (git-ignored, untouched). Bringing a sound back means one line in the manifest plus `npm run sounds`. The 3e picks are listed in "2026-11-22: Stage 3e build notes".
- **This changes BRIEF-3's 3e** ("CC0 sound files … replace the synthesized sounds"). Its test "the licence files are present" now applies only to packs in use. With an empty manifest no file is served, so no licence is needed.
- **Tests:**
  - `soundSwap.test.ts` pins the list of sounds that play from files (now none); each sound JCCJ brings back gets added to it.
  - `soundFiles.test.ts` accepts an empty manifest (the 3e coverage test is gone), and a licence counts as stray once its pack is unused.
  - `sound3e.spec.ts` follows the manifest: with none, nothing under `/sounds/` is fetched at all, and the attack plays synthesized.
  - Lint, typechecks, the unit tests (1635) and both sound browser specs pass.

## 2026-11-29: Enemy HP × 1.3 instead of waves × 1.3 (JCCJ)

JCCJ: "reduce the number of enemies in each wave by 30%. lets increase enemy health by 30% instead."

### JCCJ's answers (2026-11-29)

1. **Counts:** undo the waves × 1.3 of 2026-11-19 exactly (not × 0.7 of today, which would have gone below the older rows). `TUNING.waves.table` is back to 10 · 12/2 · 12/–/5 · 17/5/5 · 20/6/6 · 23/7/7 · 26/8/8 · 29/10/10 · 36/14/14 · 19/7/7 + boss. Endless follows from rows 9 and 10.
2. **HP:** base HP × 1.3, rounded to the nearest, for the rusher (42 → 55), brute (150 → 195) and ranged (30 → 39). **The boss stays 3500,** since its count never went up. Boss summons are rushers, so they get the new HP. The +12% per level is unchanged and grows from the new base.

### What changed

- `shared/tuning.ts`: the table and the three base HPs.
- Tests: `unit/shared/waves30.test.ts` became `unit/shared/hp30.test.ts` (written first and seen failing: the table, the HPs, the boss at 3500, the cap at 120, the paused flag). `unit/shared/scaling.test.ts` and `unit/shared/endless.test.ts` are back to the pre-× 1.3 pins (wave 5 at 4 players 86/26/26, wave 10 at 8 players 166/61/61 + boss, endless wave 11 at 1 player 42/17/17) and the new HPs. `unit/server/map3c.test.ts` now expects at least the 10 spawns of wave 1 (it expected more than 10).
- Ember's bolt (20) still kills a level-1 rusher in 3 hits (55 / 20 = 2.75).
- Unchanged: the enemy cap (120), the player factor, enemy damage and speed, the sim targets (still paused).

### Checks (2026-11-29)

- `npm test`: 1948 passed, 3 skipped (the paused run-length check). Typecheck and lint clean.
- `npm run sim` (5 seeds, report only): 1 bot median wave 6, 0/5 wins (was 5 after the × 1.3); 4 bots median wave 8, 1/5 wins, 9.1 min (was median 9–10, 1–2/5); 8 bots 5/5 wins, 12.3 min (was 13.3). All but the 4-bot median are inside the paused targets.
- No load test: fewer enemies spawn per wave, the cap is unchanged, and HP is a number on each enemy (no new work per tick).

## 2026-11-29: New enemies and enemy behaviour (JCCJ)

Phase 3's scope is frozen (BRIEF-3.md); the decisions below change its order (see JCCJ's answers).

### JCCJ's picks

- **New enemy types:**
  - **Shieldbearer:** blocks bolts from the front; players flank it or use zones.
  - **Bone priest:** hangs back and heals or raises nearby skeletons; a priority target.
  - **Assassin:** goes for an isolated or low-HP hero and dashes in.
  - **Skeleton archer** (added 2026-11-29): a fast, straight crossbow shot, unlike the mage's slow bolt you can dodge. It needs `Skeleton_Crossbow` from the upstream pack (not downloaded yet). It may share the Rogue body with the assassin, told apart by a tint.
  - **Revenant** (added 2026-11-29): when killed, it collapses (`Death_C_Skeletons`) and gets back up once a few seconds later (`Death_C_Skeletons_Resurrect`) unless it is finished while down.
- **Smarter behaviour:**
  - **Flanking:** groups split and come from 2 or 3 sides (on Three gates, a different gate).
  - **Formations:** rangeds hold behind brutes.
  - **Hunting the downed:** enemies go for a downed hero or the player reviving them.
  - **Fleeing:** low-HP rushers back off.
- **Not picked:** the element-warded skeleton, the bomber, the sapper, dodging zones, the bone thrower and the warcaller.

### Models on hand (checked 2026-11-29)

- **Downloaded but unused:** `Skeleton_Rogue.glb`. Every skeleton file carries the same 95 clips, and the game uses 10 of them. Unused clips include `Block`/`Blocking`/`Block_Hit`, `Dodge_*`, `Running_A–C`, `Walking_Backwards`, `Spellcast_Raise`, `Death_C_Skeletons` with `Death_C_Skeletons_Resurrect`, `Throw` and `Taunt`.
- **In the upstream packs, not downloaded:**
  - Skeletons 1.0: `Skeleton_Crossbow`, `Skeleton_Arrow` (plus its broken and half versions), `Skeleton_Quiver`, `Skeleton_Shield_Large_B` and `Skeleton_Shield_Small_B`.
  - Adventurers 1.0: more weapons and shields (dagger, 1H crossbow, sword, round and square shields, smokebomb, staff).

### JCCJ's answers (2026-11-29)

1. **Timing: before security audit 5.** This changes BRIEF-3.md's order ("the 15-minute load test, then security audit 5"). The load test passed on 2026-11-26. Audit 5 now runs after these stages, so it covers their new messages and code too. The next game night away from home still waits for audit 5.
2. **The crossbow: fetched by Claude** from the upstream pack, at the same commit as `assets/kaykit/skeletons/SOURCE.txt` (`15b62b9`), path `addons/kaykit_character_pack_skeletons/Assets/gltf/`: `Skeleton_Crossbow`, `Skeleton_Arrow`, `Skeleton_Shield_Large_B` and `Skeleton_Shield_Small_B` (.gltf + .bin each), into `assets/kaykit/skeletons/weapons/`. They use the `skeleton_texture.png` already there, and each loads with gltf-transform (1 mesh, 1 texture). `assets/kaykit/` is gitignored, so on a new machine they are fetched again from that path.
3. **Three stages, in this order** (the names 3g to 3i are proposed and can change; each is planned in its own session, in plan mode, with tests first):
   - **3g, the behaviour:** flanking, formations, hunting the downed and fleeing, on today's enemies. No new art.
   - **3h, three new enemies:** shieldbearer, archer and assassin.
   - **3i, two new enemies:** revenant and bone priest, together because the priest can raise revenants and both change how deaths work.
   - Then the load test again, if the enemy work per tick has grown, followed by security audit 5.

## 2026-11-29: Stage 3g planning

Stage 3g: smarter behaviour for today's enemies (flanking, formations, hunting the downed, fleeing). No new art, no new messages. Planned in plan mode; JCCJ approved the plan with the defaults below.

### JCCJ's answers (2026-11-29)

1. **Flanking = spawn sides.** Each wave picks 2 or 3 sides at least 90° apart (Three gates: 2 or 3 different gates), and its spawns take turns among them. Walking stays as today.
2. **Hunting the downed = hit the reviver, guard the body.** Enemies within 8 m of a downed hero go for a standing teammate reviving them; with nobody reviving, they walk to the body and stand over it. Downed heroes still take no damage. (This changes the standing "enemies ignore downed heroes".)
3. **Fleeing = once, then return.** Below 30% HP a rusher runs from its target for 3 s, once per life, then rejoins the fight. Boss summons (rushers) included; no other type flees.
4. **Formation = behind the nearest brute.** A ranged with a risen brute within 8 m stands on the far side of that brute from their target, about 9 m out. With no brute near, today's keep-distance.

### Defaults taken (JCCJ approved the plan with them)

- **Flank sides:** 2 or 3 (seeded, even odds); the first side at a random angle, the others at 360/k ± 15° (so at least 90° apart); each spawn within ±20° of its side, at today's radii. The sides are picked when the wave's queue is prepared, so the telegraphs during the break already use them. The boss (first in the queue) takes the first side; summons still rise around the boss.
- **Hunt priority:** taunt > hunt (a reviver first, then a body) > today's rules (citadel on: aggro > in the way > the citadel; off: the nearest standing hero). Rushers and brutes hunt revivers and bodies; rangeds hunt revivers only (a bolt can't hit a body); the boss never hunts. A reviver is a standing hero holding F whose nearest body within the revive radius is downed (the revive rule's own pick). An enemy over a body stops at its attack reach and never swings at it. No line of sight needed; on Three gates the gate route still applies.
- **Fleeing:** away from its current target (a hero, or the citadel's centre), steered around obstacles, kept in the map as today. It stays targetable; a wind-up in progress is cancelled; a stun or root still holds it, and the 3 s keep running. A taunt doesn't stop a flight.
- **Formation spot:** on the line from the target through the brute, at the larger of `keepDist` (to the citadel: measured to its surface) and the brute's distance + 2 m. The ranged walks there (stops within 1 m) and casts whenever its target is within its 12 m reach, so it waits behind a brute that is still far out. Several rangeds may share a brute (separation spreads them). Not while it walks a gate route.
- **No client change:** no new enemy state; a fleeing rusher plays the walk clip, facing away (facing comes from the server).
- Every number in `TUNING.enemies.behaviour`.

## 2026-11-29: Stage 3g build notes

### Implementation choices and deviations

- **Rules:** `shared/rules/behaviour.ts` (pure, allocation-free): `pickFlankSides`, `pickFlankGates`, `flankAngle`, `shouldFlee`, `formationSpot`, `huntTarget`. Numbers in `TUNING.enemies.behaviour`.
- **Flanking:** `WaveDirector` takes an `onPrepare` hook (the World picks the wave's sides there) and passes each spawn its place in the queue; spawn i comes from side i mod k. `spawnSpot` takes an optional gate. The World exposes `flankCount`, `flankSides` and `flankGates` for the tests. The rng now draws the sides too, so a seed gives a different run than before 3g.
- **Hunting:** in `targetFor`, right after the taunt, asked only in ticks with a downed hero. An enemy whose target is a downed body starts no wind-up. The reviver test follows the revive rule's own pick (the nearest body within reach, so holding F nearer a dead body is not reviving the downed one).
- **Fleeing:** `fleeT` and `fled` on `SimEnemy`. The flight is its own branch of the enemy step (after the wind-up, cast and slam branches), so a fleeing rusher starts nothing.
- **Formation:** the nearest risen brute within 8 m, found with the enemy grid (already built that tick). Skipped while the ranged walks a gate route.
- **A test changed:** `integration/loadroom.test.ts` shot in a fixed direction (aim 10, 5) and expected a kill within 9 s; with waves from 2 or 3 sides, a random room seed could keep every enemy out of that line. Its heroes now aim at the nearest risen enemy. Nothing else needed a change.

### Results

- Tests written first: `unit/shared/behaviour3g.test.ts` (26) and `unit/server/enemies3g.test.ts` (18; 12 failed before the code, the 6 others pin what must stay as today). One test fixed before the code: "the boss never hunts" had the reviver as the boss's nearest hero too, so it couldn't fail.
- `npm test`: 1986 passed, 3 skipped (the paused run-length check). Typecheck and lint clean. Playwright: 61 passed (on mains power).
- **Load (3 minutes, the worst case: Three gates, Citadel, 8 turrets):** tick p95 4.75 ms + patch 0.8 = **5.6 ms** (budget 10; the 15-minute run on 2026-11-26: 4.5). 100% of samples ≥ 114 enemies, 8/8 bots, 40.6 kB/s per client. Too short to judge memory. Log: `logs/load/2026-11-29T08-29-16.319Z_LHTW.jsonl`.
- **`npm run sim` (5 seeds, report only; targets still paused), against this morning's numbers:** 1 bot median wave 7, 0/5 wins (was 6, 0/5); **4 bots median wave 10, 4/5 wins, 9.5 min (was 8, 1/5: now above the paused 1–3 in 5 target)**; 8 bots 5/5, 11.1 min (was 12.3; the paused band is 11–14). Runs got easier: waves from 2 or 3 sides bunch the enemies into the bots' zones and combos, and fleeing rushers stop swinging. No retune made; that's JCCJ's call.

### Still open

- **Hand check (3g):** do the sides, the formations, the guarding of a body and the fleeing read in a real run; is hunting the reviver fair (8 m); does the run feel easier, as the sim says?

## 2026-11-29: Fleeing undone (JCCJ)

JCCJ, after the 3g build: "undo the fleeing behaviour."

- Removed: `shouldFlee` (`shared/rules/behaviour.ts`), `TUNING.enemies.behaviour.flee`, the `fleeT`/`fled` fields on `SimEnemy`, the flight branch of the enemy step, and the fleeing tests (3 in `behaviour3g.test.ts`, 5 in `enemies3g.test.ts`). Rushers fight to the death as before 3g.
- This replaces answer 3 of "Stage 3g planning" and the fleeing lines of its defaults and build notes. Flanking, formations and hunting the downed stay.
- BRIEF-3 and the 2026-11-29 "New enemies and enemy behaviour" pick list named fleeing; it is now out.
- Checks after the undo: `npm test` 1978 passed, 3 skipped; typecheck and lint clean. Docker check (`bash tools/docker-check.sh`): passed, run by JCCJ (it needs sudo).

## 2026-11-29: Stage 3h planning

Stage 3h: three new enemies (shieldbearer, archer, assassin). No new messages or routes (`guard.ts` unchanged). Planned in plan mode; JCCJ approved the plan with the defaults below.

### JCCJ's answers (2026-11-29)

1. **Waves: swapped in from wave 2**, each row keeping its 1-player total (rusher/brute/shield/ranged/archer/assassin): 1: 10 · 2: 11/1/1/–/–/1 · 3: 11/–/–/4/1/1 · 4: 15/4/1/4/1/2 · 5: 18/5/1/5/1/2 · 6: 20/5/2/5/2/3 · 7: 23/6/2/6/2/3 · 8: 25/7/3/7/3/4 · 9: 31/10/4/10/4/5 · 10: 16/5/2/5/2/3 + boss. Endless follows rows 9 and 10.
2. **Shield:** projectiles within ±60° of its facing (hero bolts, gun shots, turret bolts, citadel Firebolts) are stopped with no damage and no passive. A rocket still bursts there (the burst hurts it). Melee, zones, combos, mortar, ultimates, Heat and burns hit as normal. It walks and swings like a brute.
3. **Assassin:** the lowest standing hero below 40% HP, else the hero farthest from any teammate; picks again every 3 s. Within 7 m: a 0.4 s tell, then a dash of up to 7 m that hits on contact; 5 s cooldown, plain swings between. A taunt still wins; it ignores hunting, aggro and the citadel.
4. **Archer:** a 0.8 s aim with a thin red line toward its target, then a straight bolt at 26 m/s, range 16 m, blocked by obstacles and Wind wall. It holds behind anchors like the mage, at 12 m.
5. **Models:** shieldbearer = Skeleton Minion with `Skeleton_Shield_Large_B` + blade, scale 1.15; archer = Skeleton Rogue with `Skeleton_Crossbow`; assassin = Skeleton Rogue with two blades, tinted dark red, dashing with `Dodge_Forward`.
6. **Formation:** mages and archers hold behind the nearest brute **or shieldbearer** within 8 m.

### Defaults taken (JCCJ approved the plan with them)

- **Kinds:** `ENEMY_KINDS` = rusher, brute, ranged, boss, shield, archer, assassin (new ones at the end, so synced indices don't change).
- **Shieldbearer:** 160 HP, 14 damage, speed 1.45, radius 0.55, swing 1.8 s with a 0.5 s wind-up. Hunts revivers and bodies like a brute; with the citadel on, today's rules. A block sets `ENEMY_FX.blocked` for 0.2 s (a spark on the client); a blocked hit shows no number and gives no aggro.
- **Archer:** 36 HP, 14 damage, speed 1.75, radius 0.45, aim 0.8 s, interval 3.2 s, reach 15 m, keeps 12 m, backs off inside 8 m, hit radius 0.25. New state `aiming`; its facing locks when the aim starts, so the shot goes along the drawn line and a sidestep dodges it. The bolt shares the enemy-bolt pool with a synced `look` (0 orb, 1 arrow). Hunts revivers only. Stun and blind cancel the aim.
- **Assassin:** 70 HP, a 10-damage swing (rusher-like), a 22-damage dash hit, walk speed 2.6. Dash: 7 m, 0.4 s tell (state `lunging`), 18 m/s (state `dashing`), 5 s cooldown. The dash hits only its target, once, then ends; it stops at obstacles. Stun and blind cancel the tell; a root stops the dash. Boss summons stay rushers.
- **Player factor:** each kind rounds up on its own (as today), so with 2+ players a row can be up to 3 enemies larger than before. The cap stays 120.
- **Bots:** unchanged, except Zephyr's Wind wall also aims at archers.
- **Sim targets:** still paused; the sim is reported, any retune is JCCJ's call.

## 2026-11-29: Stage 3h build notes

### JCCJ's answers during the build

- **Model budget 3 MB → 3.5 MB** (the 2c.2 limit in `tests/unit/tools/assets.test.ts`). The three new skeletons add 395 KB and the 5 new clips 150 KB; the set the client loads is 3.10 MB.
- **The shieldbearer turns at 45°/s** (`TUNING.enemies.shield.turnDegPerSec`). Found in the sim: with an instant turn, a lone ranged hero could never reach its side. JCCJ first chose 90°/s; Claude then corrected its own claim (a hero runs about 5.4 m/s, so at 90°/s strafing only gets round within about 3.4 m), and JCCJ chose 45°/s: strafing gets round within about 7 m.
- **Bots learn two things** (this replaces the plan's "bots unchanged, except Zephyr's wall"): they chase archers out of the ring the way they chase mages, and a ranged bot whose nearest foe is a shieldbearer facing it strafes sideways to reach its side (the bot view gets the enemy's facing). Found in the sim: 3 of 15 runs timed out (a solo Tide on a shieldbearer at 154 HP for 30 min; a 1-HP archer at 19.5 m that no melee bot went out to).
- **A pre-existing bot bug, fixed:** the network bot client (`server/src/bots/bot.ts`, used by `npm run load-test` and the host's bots) copied the synced enemy kind, an index into `ENEMY_KINDS`, into a field typed as a kind name. So since 1e every kind rule failed for network bots: stepping out of a slam, chasing a mage, Zephyr's wall, and now 3h's strafe. The headless sim reads the World directly and was never affected. `syncedKind` in `brain.ts` maps the index; test `tests/regression/bot-enemy-kind.test.ts`.

### Implementation choices and deviations

- **Rules:** `shared/rules/enemies3h.ts` (pure, no allocation): `shieldBlocks`, `assassinPick`, `turnToward`, `dashDamage` (the dash × the swing's level step), `alongSegment`, `isAnchor` (brute, shield), `isShooter` (ranged, archer). The hunt kinds are in `behaviour.ts`. Numbers are in `TUNING.enemies.shield/archer/assassin`.
- **Shield:** the block check runs in `stepProjectiles` before the damage. A blocked projectile is used up (no damage, no passive, no aggro, no number); a rocket still bursts. Its facing turns at most `turnDegPerSec` × dt a tick. Every enemy's wanted facing is now worked out once and applied once a tick (the gate route used to overwrite it).
- **Archer:** `aiming` locks its facing (like the boss's `slamming`); the arrow leaves along that facing. It uses the enemy-bolt pool with `look` 1, synced as `EnemyBoltState.look`, so obstacles, Wind wall, the citadel and Stone ward treat it like the mage's bolt.
- **Assassin:** it picks in `targetFor`, right after the taunt, and keeps the pick for `repickSec` while that hero stands. The dash line locks when the tell starts; the cooldown starts there too. A stun or blind cancels the tell or the dash, and a root stops the dash. The dash skips the obstacle steering and stops at the first obstacle on its line.
- **XP for kills** (a default taken during the build): shieldbearer 3 (as a brute), archer and assassin 2 (as a mage).
- **Load room mix:** rushers 3 : 1 of every other kind (`shared/rules/loadtest.ts`); every kind's damage and the dash are 0 there.
- **Client:** three new skeleton files and `Skeleton_Arrow.glb` (`tools/assets.mjs`). The anims gain `1H_Ranged_Aiming`, `1H_Ranged_Shoot`, `Block` (the assassin's tell), `Dodge_Forward` (the dash) and `Block_Hit` (a shield block). The Rogue skeletons are 3 draw calls (the hood and cape have their own material), the others 2. Drawn in code: the archer's red aim line (it brightens over the aim), the assassin's pulsing tell strip, and a pale spark on a block. The assassin is tinted `0x8a2a2a`. Eye glows: shield steel blue, archer amber, assassin blood red.
- **Bots:** Zephyr's wall goes up against archers too. Melee bots chase archers out to ring + 12 m (mages: + 8). A ranged bot whose nearest foe is a shieldbearer facing it strafes sideways (one way per bot, by seed). The bot view now carries the enemy's facing.
- **Tests changed:**
  - `integration/loadroom.test.ts` waits up to 12 s more for the first kill: the new mix walks in slower, and 2 runs in 7 had no kill in the old 9 s window. Its test timeout is now 35 s.
  - The wave pins in `scaling`, `endless` and `hp30` follow the new rows (`hp30` now pins the 1-player totals).
  - `enemies1e`'s unknown index is 7, not 4.

### Results

- Tests written first and seen failing: `unit/shared/enemies3h.test.ts` (20), `unit/server/enemies3h.test.ts` (26), `unit/client/enemies3h.test.ts` (4), `unit/tools/brain3h.test.ts` (5), `regression/enemy-indices.test.ts` (2), `regression/bot-enemy-kind.test.ts` (2), plus the load-mix test in `unit/shared/loadtest.test.ts`.
- `npm test`: 2038 passed, 3 skipped (the paused run-length check). Typecheck and lint clean. Playwright (on mains power): 61 passed after the last change; an earlier run had one `map2b` miss (20 frames sampled where it needs more than 20, a frame-rate dip mid-suite), which passed 3 of 3 alone. Three earlier full runs each tripped one wall-clock test that passed alone every time (`run1e`, the known flake; `reconnect-edge`; `loadroom`, fixed above).
- **Load (3 minutes, worst case: Three gates, Citadel, 8 turrets):** tick p95 5.8 ms + patch 0.85 = **6.7 ms** (budget 10; 3g: 5.6). 100% of samples ≥ 114 enemies, 8/8 bots, 42.4 kB/s per client (peak 45.1). Too short to judge memory. Log: `logs/load/2026-11-29T19-11-25.795Z_YSFK.jsonl`.
- **`npm run sim` (5 seeds, report only; targets still paused):** 1 bot median wave 6, 0/5 wins; 4 bots median wave 10, 3/5 wins, 9.1 min; 8 bots 5/5, 11.1 min. All are inside the paused bands (3g's run: 4 bots 4/5, above them). Before the bot fixes, 3 of 15 runs timed out.

### Still open

- **Hand check (3h):**
  - the three models (does the Minion's large shield read; the archer's 1H aim clip with this crossbow; the assassin's tint);
  - the aim line and the dash tell: readable in time?
  - the block spark;
  - can you strafe round a shieldbearer at 45°/s;
  - is the assassin fair (40% HP, 7 m dash, 22 damage);
  - fps on Low with the three new kinds;
  - the 3.1 MB model download on join.
- **The full-run load test (15 minutes):** the tick cost grew (3-minute p95 6.7 ms against 3g's 5.6). BRIEF-3's order is to run it after 3i, before audit 5.

## 2026-11-30: Stage 3i planning

Stage 3i: two new enemies (revenant, bone priest). No new messages or routes (`guard.ts` unchanged); on the wire only the kind indices 7 and 8, the enemy state `collapsed` and `ENEMY_FX.channel` (128) are new. Planned in plan mode; JCCJ approved the plan with the defaults below.

### JCCJ's answers (2026-11-30)

1. **Revenant: remains HP.** At 0 HP it collapses for 4 s, still targetable, with "remains" of 25% of its max HP; dealing that finishes it. Unfinished, it rises once at 50% HP. The kill and its XP count only when it is finished for good.
2. **Priest: heal and raise the dead.** Every 4 s a pulse heals skeletons within 6 m by 15% of their max HP (never the boss). Every 8 s it raises one skeleton that died within 6 m in the last 6 s (any kind but the boss) at 50% HP. A collapsed revenant in range gets up at once. Raised skeletons give kill XP again.
3. **Models:** revenant = Skeleton Warrior with one blade, no shield, tinted ghostly green (`Death_C_Skeletons` and `Death_C_Skeletons_Resurrect`); priest = Skeleton Mage with the staff, tinted pale violet (`Spellcast_Raise`, a heal ring drawn in code).
4. **Waves:** revenants from wave 3 (in rushers' places), priests from wave 5 (in mages' places), each row keeping its 1-player total.

### Defaults taken (JCCJ approved the plan with them)

- **Kinds:** `ENEMY_KINDS` appends `revenant` (7) and `priest` (8).
- **Rows** (rusher/brute/shield/ranged/archer/assassin/revenant/priest): 3: 10/–/–/4/1/1/1 · 4: 14/4/1/4/1/2/1 · 5: 17/5/1/4/1/2/1/1 · 6: 18/5/2/4/2/3/2/1 · 7: 21/6/2/5/2/3/2/1 · 8: 22/7/3/5/3/4/3/2 · 9: 28/10/4/8/4/5/3/2 · 10: 14/5/2/3/2/3/2/2 + boss. Waves 1 and 2 unchanged; endless follows rows 9 and 10.
- **Revenant:** 110 HP, 14 damage, speed 1.6, radius 0.5, scale 1.1, swing 1.8 s with a 0.5 s wind-up; hunts, aggros and targets like a brute; XP 3 on the final kill. The collapse (state `collapsed`) uses up the rest of the killing hit, so the remains always start at 25%. Collapsed it doesn't move, swing, get knocked back or pushed; burns and Heat still run (and can finish it); it is no hunt target and no anchor; it counts as alive (the wave waits) and is not a corpse. It rises after 4 s, or at once with a priest within 6 m, at 50% HP in `moving`; its next death is final; a taunt or aggro from before is cleared.
- **Priest:** 60 HP, speed 1.6, radius 0.45, no attack (damage 0). Moves like a mage: keeps 10 m, backs off inside 7 m, holds behind brutes and shieldbearers. Never hunts, never hits the citadel, never heals itself (other priests yes); heals cap at max HP; XP 3. The pulse fires only when someone in range is hurt (else it waits and fires as soon as someone is). A raise takes the youngest corpse in range and uses it up; the raised skeleton is a fresh one of its kind at its old level with a new speed roll, rising in `spawning`, within the enemy cap; a raised revenant has its own rise; it leaves a corpse again when it dies. Corpses: a fixed pool of 64 (the oldest dropped when full), cleared each run. `ENEMY_FX.channel` shows for 0.6 s after a pulse or a raise.
- **Kill counting:** the run's kill count and hero stats count raised enemies again, as the XP does.
- **Bots:** melee bots chase priests out of the ring like mages; ranged bots shoot a priest within their range ahead of the nearest foe.
- **Load room mix:** both join the 3 : 1 mix, damage 0 there; the priest still heals and raises.
- **Client:** the revenant plays `Death_C_Skeletons` and holds it, then `Death_C_Skeletons_Resurrect` with one clip's length left of the 4 s (or at once when it leaves `collapsed` early); finished while collapsed, it sinks with no second death clip. The priest plays `Spellcast_Raise` and a violet ring grows to 6 m while `channel` is set. Eye glows: revenant green, priest violet.
- Every number in `TUNING.enemies.revenant`, `TUNING.enemies.priest` and `TUNING.xp.kill`.

## 2026-11-30: Stage 3i build notes

### Implementation choices and deviations

- **Rules:** `shared/rules/enemies3i.ts` (pure, no allocation): `lethalOutcome` (none, collapse or final), `keepsDistance` (the shooters and the priest), `priestHeals` (every kind but the boss), `priestHeal` (+15%, capped), `pickCorpse` (the youngest in reach and window, never a boss). Hunt kinds in `behaviour.ts`: the revenant hunts revivers and bodies, the priest never hunts. Numbers in `TUNING.enemies.revenant/priest`.
- **Revenant:** the collapse is decided in `damageEnemy`, so every damage source (bolts, zones, combos, burns, Heat, ultimates) goes through it. A collapsed revenant is skipped by the enemy step until its timer ends (it then rises and acts from the next tick). `rose` on `SimEnemy`.
- **Priest:** `stepPriests` runs at the end of the enemy step, over the enemies alive at its start (the newly raised act from the next tick). Corpses are recorded in `removeDeadEnemies`, so a priest raises them from the next tick. A corpse waits while the pool is full (the cap). `CorpsePool` (`server/src/sim/corpses.ts`, 64, the oldest overwritten when full). A mark that never rose leaves no corpse.
- **A default taken during the build:** a stunned or blinded priest neither pulses nor raises (its cooldowns still run). A priest-raised revenant's early rise does not use the 8 s raise.
- **Bots:** ranged bots shoot a priest within their attack range ahead of the nearest foe; melee bots chase priests out to ring + 12 m (as archers; the plan said ring + 8). **Found in the sim:** 8 bots, seed 1, timed out on wave 5. A lone priest held 10 m from the nearest bot, at 28 m from the centre, just past the ring + 8 m leash.
- **Load room mix:** rushers 3 : 1 of every other kind, the two new ones included (`waveBase / 10`).
- **Client:**
  - `Skeleton_Revenant.glb` (Warrior + one blade) and `Skeleton_Priest.glb` (Mage + staff); 3 new clips in `skeleton-anims.glb`. Tints are in `TUNING.client.enemies.tints` (the assassin's moved there from `assassinTint`): revenant `0x8fd8a8`, priest `0xc8b4e8`. Eye glows: revenant `0x6cff9a`, priest `0xd08cff`.
  - The revenant holds `Death_C_Skeletons` and starts `Death_C_Skeletons_Resurrect` with the clip's length left of the 4 s, or plays it in 0.6 s when raised early. Finished while lying down, it skips the death clip and sinks.
  - The priest plays `Spellcast_Raise`, and a violet ring grows from 30% to 100% of 6 m over the 0.6 s of `channel`.
  - The debug kind counter in `game.ts` has the two new kinds.
- **The model budget is nearly used up:** the set the client loads is **3.49 MB of the 3.5 MB limit** (the two skeletons add 258 KB and the clips about 140 KB). The next model needs a decision from JCCJ: a higher limit, or a smaller set.
- **Tests changed:**
  - The wave pins in `scaling`, `endless` and `enemies3h` follow the new rows. `enemies3h`'s kinds test checks only the first 7.
  - `loadtest`'s mix test now expects the two new kinds at 1/10 each.
  - The unknown kind index is 9 in `enemies1e`, `regression/enemy-indices` and `regression/bot-enemy-kind`.
  - `helpers.ts`' `xpOff` covers the new kinds.
  - `assets` pins the two new models.

### Results

- **Tests written first and seen failing:** `unit/shared/enemies3i.test.ts` (17; the file didn't load), `unit/server/enemies3i.test.ts` (22), `unit/client/enemies3i.test.ts` (4) and `unit/tools/brain3i.test.ts` (2 of 3, plus the chase-range test added after the sim stall).
- `npm test`: 2085 passed, 3 skipped (the paused run-length check), after the bot fix. One earlier full run failed `integration/run1e`, the known flake (`sawEnemyBolt`; NOTES "Other open items"); alone it failed 1 run in 6, the same as before 3i. Typecheck and lint clean. Playwright (on mains power): 61 passed.
- **Load (3 minutes, worst case: Three gates, Citadel, 8 turrets):** tick p95 6.35 ms + patch 0.85 = **7.2 ms** (budget 10; 3h: 6.7). 100% of samples had at least 114 enemies, 8/8 bots, 44.2 kB/s per client (peak 47.7). Too short to judge memory. Log: `logs/load/2026-11-29T21-39-27.332Z_CWMG.jsonl`.
- **`npm run sim` (5 seeds, report only; targets still paused), after the bot fix:**
  - 1 bot: median wave 6, 0/5 wins.
  - 4 bots: median wave 10, 3/5 wins, 9.3 min.
  - 8 bots: 5/5 wins, 11.8 min.
  - All inside the paused bands.
  - With 15 seeds: no timeouts; 4 bots 7/15 wins, 8 bots 15/15.
  - Citadel mode (5 seeds): 1 and 4 bots fell 5/5 (median waves 5 and 7); 8 bots won 5/5.

### Still open

- **Hand check (3i):**
  - the two models and tints (the revenant's green, the priest's violet);
  - does the collapse read as "finish me", and is 4 s enough to finish it;
  - the rise clip's timing;
  - does the priest's ring read, and do players spot priests as the priority target;
  - is a lone priest at the end of a wave a chore (it holds 10 m out and never attacks);
  - fps on Low with the two new kinds.
- **The 15-minute load test, then security audit 5** (BRIEF-3's order, NOTES 2026-11-29 answer 1): the tick cost grew again (3-minute p95 7.2 ms against 3h's 6.7).

## 2026-11-30: Citadel fixes planned (stages 3j and 3k, JCCJ)

JCCJ (small teams only): in Citadel mode the skeletons reach the citadel too easily, and the heroes get overwhelmed. Planned in plan mode on 2026-11-30, after 3i was committed. These two stages are added to the frozen BRIEF-3 scope by JCCJ's decision, before the 15-minute load test and audit 5. **3j** comes first, in its own session and in plan mode. **3k**, a map built for Citadel (it can be built around a single long road), comes after 3j, also in its own session.

**The sim agrees** (`npm run sim -- --citadel --seeds 5`, after 3i):

- 1 bot fell 5/5 (median wave 5);
- 4 bots fell 5/5 (median wave 7);
- 8 bots won 5/5 (lowest health 86%).

**Causes:**

- Every skeleton heads straight for the citadel. A hero only pulls one off by hitting it, or by standing within a 2 m gap and 60° of its heading.
- Waves come from 2 or 3 sides, 27–32 m out, with a 2 s break.
- There is no repair.

### JCCJ's answers (2026-11-30)

1. **Levers:**
   - pull enemies to heroes;
   - a tougher citadel (repair in wave breaks and longer breaks; its HP stays);
   - a bigger map;
   - a fixed, winding path for enemies, which they leave to attack a hero who pulls aggro.
2. **The aim:** the same bands as normal mode. 1 player: median wave 6–8, at most 1 in 5 wins. 4 players: 1–3 in 5 win. 8 players: 3+ in 5 win, median win 11–14 min. The targets stay paused (report only).
3. **Paths:**
   - 3j: one path per side on both maps, 3 on Open field and one inside each gate on Three gates.
   - 3k: a new Citadel map.
4. **The path:** a road drawn on the ground with open sides. Enemies follow its waypoints; heroes and aggroed enemies cross it freely. A few rocks at the bends.
5. **Rejoining:** an enemy whose aggro ends walks to the nearest point on its path and carries on from there.
6. **A bigger map, in Citadel mode only, ×1.5:**
   - map radius 40 → 60 m;
   - spawns 27–32 → 42–48 m;
   - ring 20 → 30 m;
   - Three gates wall 26 → 39 m.

   Normal mode doesn't change.

7. **The citadel:** 10% of max health is repaired at each wave's end; the break is 2 → 6 s in Citadel mode. HP stays 2,000 + 400 per player. This changes 3a's "no repair" decision.
8. **Threat radius 5 m:** a skeleton within a 5 m edge gap of a standing hero turns on the nearest one. This replaces "in the way". It counts as aggro (6 s), and the leash goes from 10 to 14 m.

### Build defaults proposed (to confirm at the 3j session)

- **Layout per (map, citadel):** `mapLayout(id, citadel, t)`.
  - In Citadel mode, `layout.ring` (radius, mapRadius, spawn radii), the props' positions and the wall's apothem are ×1.5. `holdRadius`, `heroStartRadius` and body sizes are not.
  - Three gates gets 24 → 36 sides, so each wall piece keeps its length; the gates stay at 90/210/330°.
  - No new wire state: the client builds the same layout from the synced map and citadel flag.
- **The layout's ring everywhere:** the `TUNING.ring` reads of radius, mapRadius and spawns (about 36 sites) go through the layout's ring.
  - On the server: world, crates, validation, players and the bots.
  - On the client: the prediction clamp, scene, env, the Overview camera and the ring drawing.
- **Paths:**
  - **The template:** one, in `TUNING.citadel.paths`, as polar waypoints relative to the side's angle. An S-curve about 1.6× the straight distance, e.g. r 45/0° → 36/+25° → 27/−25° → 18/+20° → 9/−10° → the citadel's surface.
  - **Open field:** the template at 90/210/330°. The flank picks 2–3 of those sides, and spawns sit at a path's mouth (±2 m).
  - **Three gates:** the gate route outside, then the template's inner part from the inner mouth.
  - **Clearance:** every segment keeps 1 m clear of every solid (tested).
  - **Rocks:** 2 per path at the outer bends (props: they collide and block shots).
- **Following a path:** `SimEnemy` gets `path` and `wp`.
  - An unaggroed enemy on the citadel heads for waypoint `wp` and advances within 1.5 m.
  - After aggro it resumes from the nearest segment.
  - The boss follows a path too.
  - Ranged kinds still stop about 9 m from the surface.
- **Threat:**
  - `inThreat` replaces `inTheWay`, and `blockAhead` and `blockConeDeg` go.
  - A skeleton with no aggro within the 5 m gap takes aggro on the nearest standing hero, renewed while in range.
  - Taunts still win.
  - The priest is exempt; the boss isn't.
- **Repair and break:**
  - At wave clear, +10% of max health (capped), with a "+10%" toast and `citadelRepair` on the `waveCleared` log line.
  - `TUNING.citadel.breakSec` 6 replaces `waves.breakSec` when the citadel is on.
- **Client:** the road is a dusty ground ribbon along each path, built once per layout (`TUNING.client.citadel.road`). The ground and env follow the layout's mapRadius; the Overview camera fits the bigger ring.
- **Bots:** they read the layout's ring (their leashes grow with it). Nothing else changes unless the sim stalls.
- **Verification:**
  - the Citadel sim against the bands above, and the normal sim unchanged;
  - a 3-minute worst-case load test (about 1.5× more wall circles and longer-lived enemies; budget 10 ms, 3i's 7.2).
- **Hand checks (3j):**
  - does the road read;
  - do enemies peel off at 5 m;
  - the field's size on the Overview camera;
  - the repair toast;
  - fps on Low.

## 2026-11-30: Stage 3k map design, "The Coil" (worked out by JCCJ with Claude on claude.ai)

It settles the design of stage 3k ("a map built for Citadel", NOTES 2026-11-30 "Citadel fixes planned") and adds two rules for 3j. **3j is unchanged in scope and still comes first**, in its own session. 3k is planned in its own session after 3j, in plan mode; every number below is a starting value, nothing here was checked against the code.

### For the 3j session (JCCJ, 2026-11-30)

1. **Store paths as a network** (points and the roads between them), even though 3j's paths are simple chains. 3k needs junctions, shortcuts and loopbacks; a network from the start avoids rewriting 3j's path follower.
2. **Measure the tick at the end of 3j and of 3k** (a 3-minute load test is enough), not only in the 15-minute load test after 3k. Today: p95 7.2 ms against the 10 ms budget (end of Phase 2: 2.1 ms).
3. **If the tick goes over 10 ms (p95), apply these levers in this order:**
   1. **Enemies think less often:** each skeleton re-decides its target and route every 2nd or 3rd tick, staggered so a share of the horde decides each tick; movement still runs every tick.
   2. **A host graphics mode:** the host's own window drops to Low (and, if needed, a 30 fps cap) automatically.
   3. **Only then: fewer, stronger, faster enemies** (a lower alive cap with more health per enemy).

### Options considered and not chosen

- A single spiral, switchbacks, or a single road that forks (one mouth, about 130 m): replaced by The Coil.
- A late second gate on the long road: not taken.

### JCCJ's decisions (2026-11-30)

1. **Layout: three concentric rings**, named outer ring, middle ring, inner ring.
2. **Outer ring:** enemies enter through **3 gates** in a wall (as on Three gates). A loop road joins the gates; its junctions let enemies split and loop back and join either spiral.
3. **Middle ring: two interleaved spirals**, each going once fully around. Because they interleave, one spiral runs about 10 m inside the other at any angle.
4. **Connectors between the spirals** are short radial roads. Taken inward, a connector is a shortcut (it skips about half a turn); taken outward, it is a loopback. **Inward is always allowed; outward at most once per enemy**, so no enemy walks in circles.
5. **Junctions: random, leaning toward the emptier road** (the next segment with fewer enemies on it). Traffic is counted once per tick per road segment, not per enemy. This rule applies at every junction: the loop road, the connectors and the inner split.
6. **Inner ring:** open ground around the citadel, with short, straighter paths from the two spiral ends; one of them splits once.
7. **Enemy speed +30% on The Coil only** (every enemy kind, the boss included), to offset the long walk. Tuned with the sim.
8. **Drain ring moved out:** it covers at most the outer half of the outer ring. Everything inside it (the inner half of the outer ring, the middle ring, the inner ring) is safe.
9. **Crates on The Coil only: anywhere across all three rings.** Defaults (Claude, JCCJ didn't object):
   - equal chance per ring, not per square metre (otherwise the big outer ring gets most);
   - never inside walls or obstacles, and at least about 5 m from the citadel;
   - roads allowed: stepping into the horde's road for a crate is the new bait.
     Open field and Three gates keep the ring-edge rule.
10. **Modes: Citadel and Endless citadel only.** The host page offers The Coil only with the citadel on.
11. **Name: The Coil.**

### Starting values (Claude's proposal, to settle in the 3k planning session)

- **Scale:** Citadel scale (3j's ×1.5), map radius about 60 m or a little more if the spawns outside the wall need room.
- **Rings:** outer about 40–55 m (the wall at about 55 m, the gates at 90/210/330° as on Three gates), middle about 20–40 m, inner about 0–20 m.
- **Drain ring:** the middle of the outer ring, about 47.5 m.
- **Loop road:** in the inner, safe half of the outer ring (about 44 m), with a spoke from each gate and a spoke to each spiral's start (the two starts 180° apart).
- **Spirals:** each from the outer edge of the middle ring to its inner edge over one full turn (about 20 m inward per turn, so the arms sit about 10 m apart). About 210 m per full spiral; with the connectors, an enemy's walk through the middle ring is between about half and one turn.
- **Connectors:** 4 per pair of arms (every 90°) to start.
- **Junction lean:** weight = 1 / (1 + k × enemies on that segment), k tuned in play.
- **Waves from 2 or 3 sides (3g):** waves pick 2 or 3 of the 3 gates, as on Three gates.
- **Rejoining after aggro (3j's rule):** an enemy walks to the nearest point on the network and carries on, still under the inward rule.
- **Look:** the two spirals in two shades of road so a team can call "the dark road"; junctions drawn as visible forks; the inner ring as open dirt; the wall, gates and towers reuse 3c's art (`wall_straight`, `building_tower_A_green`). Readable in Overview.

### Open points for the 3k planning session (ask JCCJ; nothing here is decided)

1. The exact radii, the wall's place against the map radius and the spawns outside the gates.
2. Road width and steering on narrow connectors; every segment keeps 1 m clear of every solid (as 3j).
3. Ranged enemies stopping about 9 m from the citadel on a curved inner path; the boss's radius on the spirals.
4. How "the inward rule" is defined on the network (for example each point carries its distance to the citadel along the roads, and a step outward counts as the one allowed loopback).
5. The tick cost of the network, the traffic counts and the +30% speed with 120 enemies (see the levers above).
6. The Overview camera fitting the whole map; readability of two spirals and their junctions on Low.
7. Bots: reading the network for leashes, crates anywhere on the map.
8. The sim: bands for The Coil at 1, 4 and 8 players (the targets are still paused, report only); run length with the long walk.
9. Whether crates across all rings changes the crate rate.

## 2026-11-30: Stage 3j build notes

Planned in plan mode the same day; JCCJ approved the plan with the build defaults of "Citadel fixes planned" and the two additions marked below.

### JCCJ's answers during the build

1. **The gate jam fix applies to both modes** (2026-11-30). Found in the sim: on Three gates in Citadel mode, 3 of 5 runs with 4 bots, and 3 of 5 with 8 bots, stalled until the 30-minute limit. Rangeds in a gate's passage held their 3g formation spot "beyond" a brute that was still outside the wall. They blocked the brute, and the gate, for good. Before 3j the bots cleared such a jam at the 26 m wall; the 39 m wall is past their chase range. The fix: no formation while a ranged is in a gate's passage, nor with a brute on the other side of the wall. It changes normal Three gates runs slightly; normal Open field stays identical.

### Implementation choices and deviations

- **Layouts:**
  - `mapLayout(id, t, citadel)`: the citadel flag is the **third** argument, not the second as proposed, so every existing `mapLayout(id, t)` call stays as it is.
  - Normal mode returns the same objects as before. A Citadel layout is cached per tuning: the ring copied with radius and map edge ×1.5, the props moved ×1.5, the wall's apothem ×1.5 and its sides `round(24 × 1.5)` = 36. Roads, road rocks, `spawnMin`/`spawnMax` and Open field's `sides` are added.
  - The wall rules (`gateRoute`, `inGateSpan`, `spawnSpot`) read the layout's wall and spawn radii instead of `TUNING.maps.gates`.
- **The road template changed from NOTES' example.** The example (bends at ±25/20/10°) wound 2.0× on Open field and 2.4× on Three gates. Scaled ×1.5, Open field's rock at (−21, −5.6) and Three gates' rock at (−2.9, 20.8) also sat on a road.
  - Per the plan, the template's angles moved and the props did not. A search over the bends picked r 45/0° → 36/+13° → 27/−15° → 18/+8° → 9/−8°, then the surface.
  - Every road keeps at least 1.1 m clear of every solid on both maps.
  - It winds **1.39× (≈59 m) on Open field and 1.61× (≈54 m) on Three gates**. The walks are about the same length, because Open field's road starts at 45 m and Three gates' at the inner mouth (36.5 m).
  - No single template reached 1.6× on both maps while staying clear. The test band is 1.35–1.9×.
  - The road rocks sit at 36/+21° and 27/−23° (radius 1.4).
- **The network** (`shared/rules/paths.ts`): points and one-way roads toward the citadel, with `entries` per side or gate.
  - A road's last point is at the citadel's surface. It is drawn, but an enemy never heads for it: from the last bend it walks straight in with the code of before 3j.
  - `nextNode` draws a random number only at a junction (3k), so 3j's chains never change the run's random sequence.
  - `nearestOnNetwork` gives the point after the nearest point on any road. That is the whole network, not only the enemy's own road, as in 3k's rule; 3j's roads are 120° apart.
- **Following a road:**
  - An enemy follows its road only while it is out of attack reach of the citadel: for a melee kind its swing reach, for a ranged kind the larger of its stop distance and its shot reach. Inside that, it uses today's straight code, so bolts, the archer's locked aim and facing all point at the citadel. Rangeds still stop about 9 m from the surface (tested).
  - On Three gates, the gate route comes first while the enemy is outside the wall.
  - The rejoin runs once, in the tick an enemy's target goes from a hero back to the citadel.
  - Enemies placed by hand (tests, summons, the load room) have no road (node −1) and walk straight in as before 3j.
- **Threat:** `inThreat` replaced `inTheWay` (`blockAhead` and `blockConeDeg` are gone). With no aggro, the nearest standing hero within the 5 m gap takes it, and the holder's aggro is renewed while it is within the gap. The priest is skipped by the threat but still takes aggro from hits.
- **Spawns:**
  - Open field in Citadel mode picks 2 or 3 of the 3 sides with the gates' picker. `flankGates` then holds side indices.
  - Each spawn sits within 2 m of its road's mouth.
  - Three gates spawns use the layout's radii (45–51 m) and the nearest gate's road.
- **Repair and break:**
  - `citadelRepair(hp, max)` gives back 10% of max, capped, and nothing at 0 HP. It goes on `waveCleared` and on the log line (`citadelRepair`).
  - `WaveDirector.start` takes the break length (6 s with the citadel on).
- **The ring everywhere:** the world, crates (`crateDistance` takes the ring), flares, the drain, dashes, the clamps, `sanitizeInput` in `HoldRoom` (the run's layout ring) and the bots (`ringOf`) read the layout's ring. The spatial grid is rebuilt at a run's start only when the map size changes, so normal runs keep their grid.
- **Client:**
  - `game.ts` has one `applyLayout`, used for both map and citadel changes. The scene scales the ground, the dirt, the ring edge and the outside tint with the ring (the ground's texture keeps its density). `envLayout` takes a scale.
  - The roads are one quad per road, `TUNING.client.citadel.road` (2.6 m, dusty, 85%), one mesh per layout.
  - **Default added in the plan:** Overview's fit cap is ×1.5 in Citadel mode (63 m).
  - **The repair toast** ("Citadel repaired +10%", 2.5 s, green, under the ultimate toast): the client gets no `waveCleared`, so it shows when the citadel's health rose in the snapshot where the wave turns to its break. No new wire state.
- **Tests changed (each from a 3j rule):**
  - `shared/citadel3a`: "a hero in the way" was removed; the threat's tests are in `citadel3j`.
  - `server/citadel3a`: a hero just behind now pulls; the leash test's name says 14 m; in the damage-over-time test Ember stands out of the threat, because Heat (4 m) is always inside the 5 m threat radius.
  - `server/citadel3b`: no wave-end repair in that world (an empty wave table clears at once); enemies moved north of the wall, or the heroes further south, out of the 5 m threat radius.
  - `server/map3c`, `integration/map3c`: the Citadel run uses the ×1.5 layout; the foes start at 46–47 m and the hero stands off their way.
  - `normal3j`: fingerprints of normal runs taken before 3j (commit 230fb28). Three gates' hash was taken again after the jam fix (wave and kills unchanged).

### Results

- **Tests written first and seen failing:** `unit/shared/maps3j` (the module's new fields), `unit/shared/paths3j` (the file didn't load), `unit/shared/citadel3j`, `unit/server/citadel3j` (27 failed in the first four files together), `unit/client/citadel3j` (the files didn't load) and `unit/tools/brain3j`. The gate-jam test was added after the sim stall, and was seen failing with the fix taken out.
- `npm test`: 2160 passed, 3 skipped. One full run failed `integration/run1e` on `sawEnemyBolt`, the known flake (normal mode, which 3j doesn't touch; 2 failures in 16 runs alone). Typecheck clean. Lint clean except the untracked `3k-the-coil.md` (its text is already in this file; delete it). Playwright (on mains power): 61 passed. A first full run failed `map2b`'s column walk with 20 samples against "more than 20" (it samples once per frame); it passed alone and in a second full run.
- **Normal mode:** `normal3j` pins the enemy positions tick by tick. `npm run sim` on Open field gives the same runs as before 3j: 4 bots won 3/5 (9.3 min); 8 bots won 5/5 (11.8 min).
- **Normal Three gates, with the jam fix** (5 seeds):
  - 1 bot: median wave 6, no wins.
  - 4 bots: 5/5 wins, 9.5 min.
  - 8 bots: 5/5 wins, 11.0 min.
  - Before 3j: 1 bot median wave 5 with **one 30-minute stall** (seed 3, the same jam); 4 bots 5/5 wins (10.9 min); 8 bots 5/5 (12.0 min).
- **Load (3 minutes, 8 bots, cap 120, each run alone):**
  - Worst case (Three gates, Citadel, 8 turrets): tick p95 8.7 ms + patch 0.85 = **9.5 ms** (budget 10; 3i: 7.2). 100% of samples had at least 114 enemies, 8/8 bots, 42.5 kB/s per client. Log: `logs/load/2026-11-30T10-13-55.083Z_GLNV.jsonl`.
  - Open field in Citadel mode: tick p95 3.8 ms + patch 0.85 = **4.6 ms**, 40.3 kB/s. Log: `logs/load/2026-11-30T10-16-57.720Z_AXGF.jsonl`.
  - Under 10 ms, so none of JCCJ's tick levers applies yet. The margin is thin, though. The likely cost is the 36-sided wall (about 1.5× the wall circles), which every enemy's steering and push-out read every tick, plus enemies living longer on the longer walk. **3k's wall at about 55 m will cost more**, so it should be measured early in 3k.
- **Citadel sim** (`npm run sim -- --citadel [--map gates] --seeds 5`, report only; targets still paused; before 3j on Open field: 1 and 4 bots fell 5/5, 8 bots won 5/5):

  | Bots | Open field                                | Three gates (with the jam fix)            | Band                        |
  | ---- | ----------------------------------------- | ----------------------------------------- | --------------------------- |
  | 1    | fell 4/5, median wave 5.5, 0 wins         | fell 4/5 (1 wiped), median wave 6, 0 wins | median wave 6–8, ≤ 1/5 wins |
  | 4    | **4/5 wins** (fell 1), 12.2 min           | 3/5 wins (fell 2), 14.1 min               | 1–3/5 wins                  |
  | 8    | 5/5 wins, **16.4 min**, lowest health 98% | 5/5 wins, **17.8 min**                    | 3+/5 wins, 11–14 min        |
  - Small teams hold much longer. On Open field, 4 bots win a little too often.
  - Wins take longer than the band, from the longer walk and the 6 s breaks.
  - 1 bot sits just under the band on Open field.
  - A retune is JCCJ's call. The knobs are `citadel.repairFrac`, `citadel.breakSec`, `citadel.threatGap` and the road template.

### Still open

- **Hand check (3j):** listed under "Deferred hand checks".
- **The tick margin** (9.5 ms against 10) before 3k's bigger wall.
- **The sim bands** in Citadel mode (above), for JCCJ.

## 2026-11-30: Stage 3k planning

Planned in plan mode on 2026-11-30, after 3j was committed. JCCJ approved the plan with the defaults below. It settles the open points of "Stage 3k map design, The Coil".

### JCCJ's answers (2026-11-30)

1. **Sizes (starting values):** wall apothem 55 m with 51 sides (each piece keeps 3c's length; gates at 90/210/330°), spawns 59–64 m, map edge 68 m, drain ring 47.5 m, loop road 44 m, spirals 40 → 20 m over one turn each (arms 10 m apart) starting at 0° and 180°, inner ring 0–20 m, connectors every 90°.
2. **Cover:** about 6–8 hand-placed rocks and columns between the spiral arms and in the inner ring, off the roads (1 m clear, tested).
3. **Tick:** if the p95 passes 10 ms, first a static-solid grid (enemies check only the solids near them; behaviour identical, proven by fingerprints), then JCCJ's levers in their order.
4. **Citadel off with The Coil picked:** the map switches to Three gates. The Coil's button is greyed out while Citadel is off; the server refuses `coil` without the citadel.

### Defaults taken (JCCJ approved the plan with them)

- **Network:** the loop road and the connectors are two-way; spirals, spokes and inner paths one-way. Each point carries `d`, its road distance to the citadel. A link is a run of roads between junctions; taking one is outward when its end junction's `d` is not below its start's. Inward always; outward at most once per enemy; no U-turns. Chain points never draw a random number (3j's runs stay identical).
- **Junction lean:** weight 1 / (1 + k × enemies on that link), k = 0.5; traffic counted once per tick per link.
- **Rejoin:** the nearest inward road on the whole network; it doesn't use up the loopback.
- **Inner ring:** spiral A's end → one bend → the citadel; spiral B's end → one bend that splits in two (±20°) → the citadel.
- **Rangeds and the boss:** 3j's rule (leave the road inside reach of the citadel).
- **Speed +30%** on The Coil, every kind, set at spawn.
- **Crates on The Coil:** a ring at equal odds (inner from 5 m off the citadel's surface, middle, outer up to 1.5 m inside the wall), then uniform by area; roads allowed; the rate unchanged (the sim reports it).
- **Look:** the two spirals in two road shades; the other roads in 3j's colour; 3c's wall art.
- **Bots:** no change unless the sim stalls. **Sim and load test:** `--map coil` needs `--citadel`.

## 2026-11-30: Stage 3k build notes

Built in the same session as the planning, after JCCJ approved the plan.

### Implementation choices and deviations

- **The map:** `mapLayout('coil', t, citadel)` gives the same layout whatever the flag (Citadel-only). 3c's wall builder was factored out of Three gates (`buildWall`) and reused: apothem 55, 51 sides, gates at 90/210/330°, towers and gate rules unchanged (`gateRoute`, `inGateSpan`, `spawnSpot` read the layout). `World.start` turns the citadel on for The Coil whatever it is passed.
- **The network** (`paths.ts`): roads carry a class (plain, spiral A, spiral B, connector), each point its road distance `d` to the citadel, each road a link id (shared with its reverse; runs through two-neighbour points) for the traffic.
  - **"Outward" changed during the build.** The planned rule (the end junction no nearer) let enemies walk the loop the long way round: the two inner paths differ by 0.34 m, so 138 m from 0° to 180° counted as inward. A road is now **inward when the walk along it, to the next real choice, brings the citadel nearer by at least half its length** (`maps.coil.inwardFrac` 0.5). The spirals score about 0.7, a gate to its nearest spoke about 1.0, the long way round the loop and a connector taken outward are the loopback. 3j's chains score 1.
  - **A forced road is not a choice:** with one road on (the road back excluded), an enemy takes it without a random number, and it neither checks nor uses up the loopback. At a real choice with the loopback used, outward roads are left out (unless every road on is outward); the road back only when nothing else is left.
  - **Rejoining** (`nearestRoad`) takes the nearest road whose end is nearer the citadel than its start, and sets `prev` to its start (no U-turn). 3j's `nearestOnNetwork` is now a wrapper; its answers are unchanged.
- **Traffic:** counted once per tick at the start of the enemy step, from each enemy's `prev` → `node`, for enemies not chasing a hero.
- **Speed:** ×1.3 on The Coil at spawn (`enemy.speed`, not its `speedVar`). **Default added in the build:** on The Coil, a boss summon or a priest's raise gets the speed too and joins the nearest inward road (elsewhere they walk straight in, as before).
- **Crates:** `coilCrateSpot` (a ring at equal odds, uniform by area, inner from 7.6 m, outer up to 53.5 m); the World's re-roll near solids as on the other maps; three loot draws per try on The Coil only.
- **Found in the sim: the 3g formation on The Coil.** The first Coil sim timed out at 4 and 8 bots. Two jams, both from "a ranged holds 2 m beyond the nearest brute, measured from the citadel's centre":
  - a brute walking the loop the other way dragged rangeds past their own road point (2 m off it, so they never reached it) for minutes;
  - a brute just behind rangeds at a gate's inner mouth sent them back out "beyond" it into the gate's passage, where formation stops (3j's jam fix), so they shuffled at the passage's edge for good and the brute behind them couldn't pass.

  **The fix: on The Coil, a ranged walking its road holds no formation;** on the last straight (off the road, within reach of the citadel) it does, as in 3g. Open field and Three gates are unchanged (fingerprints). Both jams have a test.

- **The tick:** the first 3-minute worst case on The Coil (8 bots, 8 turrets) was **11.8 ms** (p95 tick 10.9 + patch 0.9), over budget. The profile: `steerAround` 21% and `pushOutOfObstacles` 15% of the time, scanning every solid (The Coil's wall is about 400 circles) for every enemy. Per JCCJ answer 3, the speed-up first: `bandSolids` / `solidsNear` (`obstacles.ts`) give a unit whose reach can't touch the wall's band of radii the same list without the wall circles and towers, in the same order. Used for the enemies' steering, dash check and push-outs. Proven: identical answers at 4,000 random points per walled map (test), the 3j fingerprints unchanged, and The Coil's fingerprint the same with and without it.
- **Client:** a third map button ("The Coil", greyed out with Citadel off; Citadel off on The Coil sends Three gates), "Map: The Coil". Roads: one mesh per shade (plain and connectors in 3j's colour, spiral A dark `0x6e5a3e`, spiral B light `0xc4ad84`); a two-way road is drawn once. The floor scales with the ring (×2.375); **the dirt disc covers the inner ring (21 m) on The Coil** rather than ×2.375. Overview's cap is ring-relative, so it already fits.
- **Tests changed:** `normal3j` types its two maps explicitly; `maps3c`'s map list has three ids. New: `citadel3jPin` (3j's Citadel runs pinned before any 3k code, commit 8d570d7, plus The Coil's own fingerprint).

### Results

- **Tests written first and seen failing:** `unit/shared/maps3k`, `paths3k`, `crates3k`, `unit/server/coil3k` (40 failed in the first run), `unit/client/coil3k` (didn't load), `regression/set-mode-coil`; then `unit/shared/solids3k` before the speed-up, and the two formation tests before their fix.
- `npm test`: 2227 passed, 3 skipped. Lint and typecheck clean. Playwright (on mains power, 2026-12-01): 62 passed, the new `coil3k` included.
- **3j unchanged:** `normal3j` and `citadel3jPin` pass (Open field and Three gates, both modes, tick by tick).
- **Load (3 minutes, 8 bots, Citadel, 8 turrets, each run alone):**
  - The Coil: before the speed-up **11.8 ms** (`logs/load/2026-11-30T17-46-11.615Z_CHTJ.jsonl`); after, tick p95 6.8 + patch 0.95 = **7.8 ms**, 41.4 kB/s per client, 100% of samples ≥ 114 enemies (`logs/load/2026-11-30T17-51-40.285Z_ARGT.jsonl`).
  - Three gates (3j's worst case): **8.1 ms** (was 9.5), 42.8 kB/s (`logs/load/2026-11-30T17-54-47.965Z_TBZX.jsonl`).
  - Under 10 ms: none of JCCJ's levers applies.
- **Coil sim** (`npm run sim -- --citadel --map coil --players 1,4,8 --seeds 5`, report only, targets paused; after both formation fixes):

  | Bots | The Coil                                                               | Band                        |
  | ---- | ---------------------------------------------------------------------- | --------------------------- |
  | 1    | fell 3/5, wiped 2/5, median wave 8, 9–25 min                           | median wave 6–8, ≤ 1/5 wins |
  | 4    | **4/5 wins** (median 26.9 min), 1 timeout at wave 10                   | 1–3/5 wins                  |
  | 8    | **0/5: all 30-minute timeouts** at wave 9–10, citadel never below 100% | 3+/5 wins, 11–14 min        |
  - **Runs are about twice as long as the bands.** No enemy is stuck (checked minute by minute: none moved under 5 m in 30 s); each wave takes 2.5–4 min, the walk (about 120–250 m) under the 120-alive cap. 8 bots never let the citadel be touched but can't finish in 30 min.
  - The crate rate is unchanged; crates land in all three rings (tested).
  - A retune is JCCJ's call. The knobs: `maps.coil.enemySpeedMul` (1.3), the spirals' size and `connectorsDeg` (the walk), `leanK`, `inwardFrac`, and the shared ones (`waves.enemyCap`, `citadel.breakSec`).

### Still open

- **The pacing** above, for JCCJ.
- **Hand check (3k):** listed under "Deferred hand checks".

## 2026-12-01: JCCJ's first look at The Coil (hand check, partial)

JCCJ played The Coil (uncommitted 3k build) and reported, in his words:

1. The map needs **more concentric lanes**, plus **obstacles or terrain that force enemies to stay on their lane** for segments.
2. **A lower aggro radius for heroes** (today: the 3j threat radius, a 5 m edge gap).
3. **Enemies go back to attacking the citadel** if they stay outside the aggro zone too long (today: aggro lasts 6 s, renewed by hits or while within the threat gap, and breaks past the 14 m leash).
4. **The right-click flare should be visible in the Overview camera** (today: a 7 m beam, 0.5 m wide, and a 1.4 m ground ring).
5. **Consider a minimap** in a corner of the screen.
6. **Enemies are hard to see in Overview.**
7. **The lanes could be thinner** (today 2.6 m wide).
8. **In Overview, highlight heroes and enemies** for better visibility.

Nothing here is decided yet; the questions that follow and JCCJ's answers are recorded below.

### JCCJ's answers (2026-12-01)

1. **Schedule:** commit 3k as built (after Playwright on mains power). These observations become **stage 3l**, planned in its own session in plan mode, before the 15-minute load test and audit 5.
2. **Aggro** (radius and the time out of range before going back to the citadel): numbers to be decided in the 3l planning session.
3. **Overview visibility, all four:** a bigger flare in Overview; enemy markers in Overview; hero highlights in Overview (bigger, glowing rings in the player colour); and a minimap in a corner (wall, roads, citadel, heroes, enemies, flares; both camera modes; a settings switch).
4. **Lanes:** JCCJ picked all three options: low walls or rock rows between lanes with gaps at the junctions, more concentric lanes, and the exact design settled in the 3l planning session. Point for planning: "more rings, open sides" and "walls between lanes" pull in different directions, so ask JCCJ which lanes get barriers. Thinner lanes (point 7) go with it.

### JCCJ's decisions for 3l (2026-12-01, a discussion after the 3k commit; input for the 3l planning session)

1. **Lanes:** the two spirals give way to **3 concentric rings** (about 44, 34 and 24 m), with **rock-row barriers** between them (solid circles, as today's rocks). Each ring has **3 gaps**, offset **60°** from the next ring's, so every lane is a choice and enemies stay on a ring for a segment.
2. **Pacing:** the longest road from a gate to the citadel is **at most about 120 m** (3k: 100–250 m). Enemies stay **×1.3** faster on The Coil. (The 3k sim ran about twice as long as the bands.)
3. **Lane width:** drawn **1.6 m** (was 2.6 m). The look only; enemies walk the centre line. The space between barriers stays wide enough for the boss.
4. **Aggro, on every Citadel map:** taken within a **3 m** edge gap (was 5 m); the leash is **10 m** (was 14 m); an enemy **more than 3 s outside the 3 m zone goes back to the citadel, even while being hit** (today hits renew the 6 s aggro).
5. **Overview:**
   - the flare drawn **×3** in Overview;
   - a **red dot** under each enemy;
   - hero rings about **×2**, glowing in the player colour;
   - a **minimap of about 180 px in the bottom-right corner**, on by default, with a switch in Settings.
   - The minimap sits **above the controls list** (JCCJ 2026-12-01; the controls list stays in the bottom right).
6. **The other open items** (paused sim targets, the `run1e` flake, the bandwidth ceiling, version upgrades, the deferred hand checks) stay **paused** as listed under "Open items".

## 2026-12-01: Stage 3l planning

Planned in plan mode on 2026-12-01. JCCJ approved the plan with the defaults below. It settles "JCCJ's decisions for 3l" above, and one conflict in them: lanes at 44/34/24 m with 3 gaps offset 60° make every route about 157 m (three 60° arcs, 107 m, plus 50 m of radial legs), over the 120 m limit.

### JCCJ's answers (2026-12-01)

1. **Lanes:** rock rows at 39, 29 and 19 m, **6 gaps each** (every 60°), each row's gaps **30°** from the next row's. A lane segment is 30°. Every route without a loopback is **≈103 m**.
2. **The loopback stays:** once per enemy, it may carry on past a gap to the next one (+60° of arc). The longest route is ≈149 m (a loopback on the outer lane).
3. **Aggro:** after an enemy goes back to the citadel, **each hit pulls it again** with a fresh 3 s.
4. **The rock rows block movement only.** Bolts, gun shots, enemy bolts and aim assist pass over them.

### Defaults taken (JCCJ approved the plan with them)

- **Geometry:** lanes at 44, 34 and 24 m. The gates stay at 90/210/330°. Row 39's gaps are at 0, 60, …, 300°, row 29's at 30, 90, …, 330°, and row 19's at 0, 60, …, 300°.
- **The rows:** circles of r 0.9, 1.8 m apart (touching), kind `'barrier'`. Each gap is 4 m between rock surfaces, and at least the boss's diameter + 1 m.
- **Network:** each lane is a two-way ring with a point every 10°. A one-way radial runs through each gap, and each gate has a spoke to lane 44. Row 19's gaps lead to the citadel. 3k's `inwardFrac` rule is unchanged: both 30° arcs to a gap are inward, and carrying on past a gap is the loopback. The spirals, connectors and inner split are removed.
- **Rejoin stays in the enemy's own lane** (the band between the same rows).
- **The 3 m threat stops at a rock row:** a hero across a row doesn't threaten an enemy. Hits across a row still pull it.
- **The aggro clock:** it counts while the enemy is outside the 3 m zone of the hero holding its aggro, and resets inside it. A hit from the same hero doesn't reset it. A hit that takes aggro (with none held, or from another hero) starts a fresh 3 s. The 6 s `aggroSec` stays but no longer binds. Taunts and hunting the downed are unchanged, and normal mode is untouched.
- **Cover:** 3k's lane rocks go. Three columns stand in the inner ground at about 12 m, off the inner radials.
- **Crates on The Coil:** four zones at equal odds (the inner ground from 7.6 m, lane 24, lane 34, lane 44 up to 53.5 m).
- **Look:** instanced low rocks for the rows. The Coil's roads are drawn 1.6 m wide (the other maps keep 2.6 m). Lane 44 uses 3j's road colour, lane 34 the dark shade, lane 24 the light shade.
- **Overview only:** the flare at ×3, a red dot under each enemy, and hero colour rings at ×2, glowing.
- **Minimap:** a 180 px canvas in the bottom right, above the controls list (or above its tab). It shows on every map, in both camera modes, turned the same way as the screen, and updates about 10 times a second. A **Minimap** switch in Settings is on by default.
- **Fingerprints:** `normal3j` must stay unchanged. `citadel3jPin` is re-pinned on purpose (the new aggro numbers).

## 2026-12-01: Stage 3l build notes

Built in the same session as the planning, after JCCJ approved the plan.

### Implementation choices and deviations

- **The rows** (`coilRows` in `maps.ts`): 270 circles (126 at 39 m, 90 at 29 m, 54 at 19 m).
  - The rock either side of each gap sits `gapWidth / 2 + circleR` off the gap's radial, so the gap is exactly 4 m across the radial a unit walks.
  - The rest fill the arc evenly, at most 1.8 m apart (touching or overlapping).
  - The rows are part of `obstacles` (kind `'barrier'`) and of a new `barriers` field (empty on the other maps).
  - **Movement-only (JCCJ answer 4):** `shotList` / `shotSolids` give the solids without them. The World uses that list for hero bolts, gun shots, enemy bolts, aim assist and the turret's sight; movement, dashes, blinks and the magnet keep the full list.
  - **Default added in the build:** the boss slam's knockback stops at the rows as at the wall (`knockList`), so a 4 m push can't carry a hero across a row.
- **The network:**
  - 117 points and 237 roads; every gate's shortest road is 103.2 m.
  - The radials through the gaps use the connector class, lane 34 the dark class and lane 24 the light one. `ROAD_SPIRAL_A/B` were renamed `ROAD_DARK/LIGHT`.
  - 3k's `inwardFrac` rule needed no change: both arcs from an arrival point to a gap score 1 (inward), and carrying on past a gap scores 0 (the loopback).
- **Rejoining in the lane:** `nearestRoad(net, x, z, rows)` only takes a road that starts in the unit's band.
  - In the inner ground (inside row 19) no road starts, so it returns −1: walk straight in, as on 3j's last stretch.
  - Without `rows`, the answers are 3j's and 3k's (tested).
- **Bands** (`bandSolids`): every banded solid (wall, tower, barrier) is grouped by its interval of radii, with overlapping intervals merged. The Coil has four bands (the wall with its towers, and each row); Three gates has one, as in 3k.
  - `solidsNear` returns the list without every band out of reach, in the original order, cached per band mask.
  - Proven: identical answers at 4,000 random points, and The Coil's fingerprint the same with and without the short lists.
- **The threat stops at a row:** `inThreat` takes the rows near the enemy and is false when the line between the two centres touches one (grown by 0.1 m, so it can't pass between two touching rocks). A column doesn't block it (tested).
- **The aggro clock** (`outT`, `citadel.aggroOutSec` 3):
  - It runs while the enemy holds aggro, and is zeroed by the holder's zone and by a hit that takes aggro (none held, or another hero). A hit from the holder renews the 6 s `aggroSec`, which no longer binds.
  - **Default added in the build:** the priest's clock is zeroed by the zone too; only taking aggro by the zone stays exempt.
- **Found in the screenshots, fixed:**
  - **The far half of The Coil wasn't drawn in Overview** (a 3k bug). Overview sits about 207 m from the hold point, past the camera's 200 m far plane. The far plane now moves back with the camera, as the fog already did (`scene.ts`).
  - **On the minimap, player 1's red read as an enemy.** Every hero dot gets a white edge; mine is larger with a gold edge.
- **Found in the sim, fixed (each test was seen failing with its fix taken out):**
  1. **An assassin pressed against row 39 for 30 minutes.** Since 3h it always hunts a hero, so the wave never ended (The Coil, 1 bot, seeds 1 and 3).
     - Fix: `rowGapRoute`. A unit going for a point in another band heads for the gap in the next row between them that makes the walk shortest, then to 2 m past it. The World uses it for an enemy chasing a hero out of its reach, and for one walking straight at the citadel with no road (a revenant with no road was stuck the same way).
     - It keeps `dist`, so a ranged kind still shoots over a row. It never overrides the wall's gate route.
  2. **Bots stood against row 29 for minutes**, chasing across it (The Coil, 8 bots, seed 4). Fix: a bot's move toward a point across a row (looked at 10 m ahead) heads for a gap the same way. Other maps are unchanged (tested).
  3. **A gate jam on Three gates in Citadel mode** (8 bots, seed 3: 30 minutes at wave 8). It came from the new aggro numbers' run, but the cause was a 3j road bug.
     - A brute was pushed past its road's bend (36 m, 103°) without coming within `advanceDist` of it, then turned back toward it, into 25 rangeds walking the other way.
     - Fix: `pastNode`. An enemy that is nearer the stretch after its point than the one it came along, and past the point, moves on. This applies only where the way on is forced; a real choice is still made at the point.
     - **This changes road walking slightly on every Citadel map** (enemies move on a little earlier at sharp bends). Normal mode has no roads, and `normal3j` is unchanged.
- **Tests changed (each from a 3l rule):**
  - `shared/citadel3j` (3 m, 10 m) and `server/citadel3j` (the gap, the leash and the 3 m pull read from the tuning).
  - `server/citadel3a`: "a basic attack aggroes for 6 s; hits renew it" became the 3 s rule and the pull again.
  - 3k's spiral, connector, inner-path, three-ring crate and 6–8 props tests were removed from `maps3k`, `crates3k` and `coil3k` (3l's tests replace them). The rest point at lane 44, the rows, or the new inner radial. Their far hero stands at 150°, 10 m out, off the inner radials.
  - `solids3k`: barriers are banded too. `client/coil3k`: the shades are two-way lanes. `client/settings`: the `minimap` setting.
  - `citadel3jPin` **re-pinned on purpose.** Before re-pinning, 3l's code with 3j's aggro numbers put back still gave 3j's fingerprints; the final pins carry the new aggro numbers and `pastNode`.
- **Client:**
  - `RowsView` (one instanced mesh); `EnemyDots` (one instanced mesh, up to the enemy cap); `overviewLook`; `HeroUnit.setOverview`; `Flares.setOverview` / `fill`.
  - `Minimap`: two stacked canvases, static and units, drawn through a small context interface so it is unit-tested without a DOM.
  - The bottom-right corner is a flex column (minimap, then the controls list or its tab).
  - `flares.ts` takes a `TagSink` interface instead of importing `tags.ts`, which kept the root typecheck free of DOM types.

### Results

- **Tests written first and seen failing:**
  - The 3l tests: `maps3l`, `paths3l`, `solids3l`, `citadel3l` and `crates3l` (shared); `aggro3l` and `coil3l` (server); `overview3l` (client). 32 failed in the first run.
  - The sim fixes' tests: `rowGapRoute`, the assassin, the revenant with no road, `brain3l`, `pastNode` and `roads3l`.
  - The Playwright test `minimap3l` was written before the code, but first run after it.
- `npm test`: 2318 passed, 3 skipped.
  - One earlier full run failed `integration/run1e` (the known `sawEnemyBolt` flake, normal mode; 1 failure in 11 runs).
  - Lint and typecheck clean.
- **Playwright** (on mains power): 63 passed, the new `minimap3l` included. After the sim fixes, the 6 Citadel and camera specs passed again.
- **Load (3 minutes, 8 bots, Citadel, 8 turrets, each run alone):**
  - Before the sim fixes: The Coil **7.1 ms** (tick p95 6.2 + patch 0.85, 40.7 kB/s per client, `logs/load/2026-12-01T11-32-26.427Z_VJEP.jsonl`); Three gates **7.3 ms** (42.1 kB/s, `logs/load/2026-12-01T11-35-32.205Z_BXQN.jsonl`).
  - After them: The Coil **3.0 ms** (40.3 kB/s, `logs/load/2026-12-01T12-07-26.550Z_NVLT.jsonl`); Three gates **3.4 ms** (42 kB/s, `logs/load/2026-12-01T12-10-34.282Z_KDBC.jsonl`).
  - Three gates' cost isn't touched by the rows, so most of the drop is the machine's state between the two pairs. Each pair was run back to back.
  - 100% of samples had at least 114 enemies. Well under 10 ms: none of JCCJ's levers applies.
- **Sims** (`npm run sim -- --citadel [--map …] --players 1,4,8 --seeds 5`, report only, targets paused, after every fix):

  | Bots | The Coil                                         | Open field (Citadel)    | Three gates (Citadel)   | Band                        |
  | ---- | ------------------------------------------------ | ----------------------- | ----------------------- | --------------------------- |
  | 1    | fell 5/5, median wave 6                          | fell 4/5, median wave 6 | fell 4/5, median wave 7 | median wave 6–8, ≤ 1/5 wins |
  | 4    | **fell 5/5**, median wave 8                      | 3/5 wins, 12.1 min      | 2/5 wins, 13.7 min      | 1–3/5 wins                  |
  | 8    | 5/5 wins, **27.2 min**, lowest health median 70% | 5/5 wins, 16.3 min      | 5/5 wins, 18.2 min      | 3+/5 wins, 11–14 min        |
  - **No stalls on any map.** Before the fixes, The Coil timed out 30 minutes in 2 of 5 runs at 1 bot, 4 at 4 bots and 4 at 8 bots, and Three gates once at 8 bots.
  - The Coil is now hard for 4 bots (the walk is half of 3k's) and long for 8 (27 min against the 11–14 min band; 3k: every 8-bot run timed out).
  - Open field and Three gates sit close to 3j's numbers.

### Still open

- **The Coil's pacing** (above), for JCCJ. The knobs: `maps.coil.enemySpeedMul` (1.3), `lanesR` / `rows`, `citadel.threatGap` / `aggroOutSec`, and the shared `waves.enemyCap` and `citadel.breakSec`.
- **`pastNode` changed Citadel road walking on every map** (a sim-found fix, recorded here). JCCJ may want to confirm it.
- **Hand check (3l):** listed under "Deferred hand checks".

## 2026-12-01: The Coil made smaller (stage 3l, round 2; JCCJ)

JCCJ looked at the 3l build and found The Coil too large. He asked for:

- narrower gaps between the lanes (half a lane's width on each side);
- at most 2 roads into the citadel from the inner ring;
- the inner ring 30% smaller;
- the drain at the outer lane's outer edge;
- the gated wall brought in towards the lanes.

Planned in plan mode the same day; JCCJ approved the plan with the defaults below. Open field and Three gates are untouched.

### JCCJ's answers (2026-12-01)

1. **Corridors:** 0.8 m (half the 1.6 m lane) clear either side of each lane: 3.2 m between rock surfaces, lanes 5 m apart. The inner open ground goes 19 → 13.3 m (−30%). Rows at **23.3, 18.3, 13.3 m**; lanes at **25.8, 20.8, 15.8 m**; the drain ring at **26.6 m**.
2. **The wall sits right on the outer lane** (apothem 28.3 m): the outer lane is a corridor like the others, and each gate opens straight onto it.
3. **Enemy speed back to ×1.0** on The Coil (the walk is now about as long as the other maps').

### Defaults taken (JCCJ approved the plan with them)

- **Gaps:** rows 23.3 and 18.3 keep 6 gaps each (0/60/… and 30/90/…). Row 13.3 has **2 gaps, at 0° and 180°**. The step is per row: [60, 60, 180].
- **The wall:** 27 sides (divisible by 3, so the gates stay at 90/210/330°; pieces 6.6 m against 3c's 6.85 m). Each gate's entry is the outer lane's point at its angle, with no spoke.
- **Spawns** 32–37 m, **map edge** 41 m.
- **Routes:** about 56–72 m from a gate (was 103 m), about 99 m at most with the loopback.
- **Columns:** the three inner columns move to 8.4 m (×0.7), off the inner radials.
- **Crate zones:** 7.6–13.3, 13.3–18.3, 18.3–23.3 and 23.3–26.8 m.

### Build notes (round 2)

- **The layout** follows the answers. 27 wall sides: the gate towers reach about 0.6 m into the outer corridor beside each gate (roads stay 1 m clear, tested).
  - `rows.gapStepDeg` is per row ([60, 60, 180]).
  - `coilNetwork` makes a gate's entry the outer lane's point when its inner mouth falls on it.
  - Shortest route 55.9 m from every gate.
- **The loopback now reaches about 105 m at most** (planned: about 99). With the inner row's 2 gaps 180° apart, carrying on past one inner gap walks half the inner lane (about 50 m) to the other. That is within the 120 m limit (JCCJ 2026-12-01).
- **3k's inward rule, round 2's consequences** (no code change, tested):
  - From an inner-lane arrival 30° from a gap, the far way round is the loopback.
  - From the middle lane's arrivals at 60°/120°/240°/300°, the way toward the 90°/270° gap counts as outward, because that gap leads to the long inner walk.
  - At the middle lane's 90°/270° gaps, carrying on 60° to the next gap counts as inward.
- **Found in the sim, fixed (each test seen failing first):**
  1. **A brute knocked back into the outer lane**, still heading for its middle-lane road point, walked straight into the row (8 bots, seed 3, a 30-minute stall). Fix: an enemy whose next road point is across a row goes through a gap too (`rowGapRoute` with the road point as the goal). For an enemy on its own lane nothing changes.
  2. **A bot flip-flopped in the inner row's 180° gap for 30 minutes** beside a bone priest. The priest parks at its stand-off (about 11.6 m), just inside the 13.3 m row (1 bot, seed 4).
     - The cause: the bot's 10 m look-ahead landed past the row while the priest was 2.6 m away, so the gap route sent it back out every other tick.
     - Fix: a bot looks ahead no further than its goal (its chase target or the body it revives), and detours only when the rocks block that way.
- **Tried and taken back:** I first read a test's stalled crowd as units squeezed through two touching rocks, and added a rule that undid any step changing band outside a gap. The test had placed them inside the rows itself; with the placement fixed, nothing needed the rule, so it was removed.
- **Tests changed:** the 3l and 3k Coil tests now read the radii from `TUNING.maps.coil`. Positions moved onto the new rows and lanes. The aggro tests stand in the inner ground on The Coil, with heroes along z, because the corridors are 3.2 m. The crowd test lines its enemies up through the gate's passage. The speed tests expect ×1.0. The Coil's fingerprint was re-pinned, taken both ways (with and without the short lists); Open field and Three gates are unchanged.

### Results (round 2)

- `npm test`: 2321 passed, 3 skipped. Lint and typecheck clean.
- **Playwright** (on mains power): full run 62 passed, 1 failed (`map2b`'s outside-the-ring banner; passed 3 of 3 alone).
  - After the last sim fixes, the Citadel, camera and `map2b` specs: 7 passed, 1 failed (`map2b`'s column walk, then 1 failure in 7 runs alone).
  - Both are Open field normal-mode tests this round doesn't touch; the column walk's flake is the one 3j's notes describe. Listed under "Other open items".
- **Load** (3 minutes, 8 bots, Citadel, 8 turrets): The Coil **8.1 ms** (tick p95 7.25 + patch 0.85), 42.9 kB/s per client, 100% of samples at least 114 enemies (`logs/load/2026-12-01T13-53-08.684Z_AKHF.jsonl`).
- **Coil sim** (`npm run sim -- --citadel --map coil --players 1,4,8 --seeds 5`, report only, after every fix; no stalls):

  | Bots | The Coil, round 2                      | 3l (first build)   | Band                        |
  | ---- | -------------------------------------- | ------------------ | --------------------------- |
  | 1    | fell 4/5 (1 wiped), median wave 7      | fell 5/5, wave 6   | median wave 6–8, ≤ 1/5 wins |
  | 4    | **2/5 wins**, median wave 10, 16.3 min | fell 5/5, wave 8   | 1–3/5 wins                  |
  | 8    | 5/5 wins, **18.4 min**                 | 5/5 wins, 27.2 min | 3+/5 wins, 11–14 min        |
  - 1 and 4 bots sit inside their bands. 8 bots win as on Three gates in Citadel mode (18.2 min), above the 11–14 min band like every Citadel map.

### Still open (round 2)

- **The 8-bot run length** on every Citadel map (16–18 min against 11–14), for JCCJ.
- **Hand check:** The Coil's 3l line under "Deferred hand checks" now covers round 2's layout too (the 3.2 m corridors, the wall on the outer lane, the 2 inner roads).

## 2026-12-01: Overview closer, and a 5% repair (JCCJ, after 3l round 2)

### JCCJ's answers (2026-12-01)

1. **"Overview cam doesn't need to zoom out so much":** about **25% closer, on every map.** Overview fits 75% of the drain ring plus its margin (`camera.overview.ringFitShare` 0.75). On The Coil that is about 21 m (was 28.6), and 16.5 m in normal mode (was 22). A hero farther out still widens it (farthest hero + 2 m, up to the same cap).
2. **"Citadel repair between rounds to be 5% only":** `citadel.repairFrac` 0.1 → **0.05**, on every Citadel map. The toast reads "+5%" (it shows the rise).

### Results

- Tests first, seen failing: `client/camera3l` (new); `camera3f`, `client/citadel3j`, `shared/citadel3j` and `server/citadel3j` moved to the new numbers; e2e `camera3f` checks a fit of at least 16.5 m.
- `npm test`: 2323 passed, 3 skipped. Lint and typecheck clean. Playwright `camera3f` and `minimap3l` pass. A screenshot of The Coil in Overview: all three lanes fill the view, and the outer lane runs under the HUD at the top and bottom.
- **Citadel sims after the 5% repair** (1/4/8 bots, 5 seeds): the outcomes are the same as before the change on all three maps.
  - The Coil: 1 bot median wave 6; 4 bots 2/5 wins; 8 bots 5/5 wins, 18.4 min.
  - Open field: median wave 6; 3/5 wins; 5/5 wins, 16.3 min.
  - Three gates: median wave 7; 2/5 wins; 5/5 wins, 18.2 min.
  - The sim's falls happen within a wave, and 8 bots keep the citadel near full, so the repair barely matters to the bots.

## 2026-12-02: The Coil with Citadel off (JCCJ)

JCCJ: "The Coil map should work in Citadel Off mode too." This **replaces 3k decision 10** (The Coil in Citadel and Endless citadel only) and 3k answer 4 (the host page greyed it out; Citadel off moved to Three gates; the server refused it). Planned in plan mode; JCCJ approved the plan with the defaults below.

### JCCJ's answer (2026-12-02)

1. **With the citadel off, skeletons walk the lanes, then go for the heroes** (not straight for the nearest hero, as on the other maps in normal mode).

### Defaults taken (JCCJ approved the plan with them)

- **Choosing the map:** The Coil is offered and accepted with the citadel on or off. Turning the citadel off on The Coil keeps The Coil.
- **On The Coil with the citadel off:**
  - skeletons spawn at the gates and walk the lane roads, choosing at junctions as in Citadel mode;
  - while on a road they use Citadel mode's targeting: the 3 m zone, aggro from hits, the 10 m leash, 3 s out of the zone, then rejoin a road in their own lane (taunts and hunting the downed come first);
  - at the road's end they go for the nearest standing hero;
  - nothing attacks the centre; with no hero standing they stop; assassins hunt heroes directly, as on every map.
- **Everything else is normal mode:** no citadel, powers, bar, repair or fall; a 2 s break; the drain at 26.6 m. Crates use The Coil's four zones and the lanes are drawn in both modes.
- **Unchanged:** The Coil with the citadel on, and every other map in both modes.

### Build notes

- **The map choice:** `mapNeedsCitadel` is gone. `resolveMapChoice` takes the choice as given (it never refuses or switches). The host page always offers The Coil. The sim and load test take `--map coil` without `--citadel`.
- **The World:**
  - `roadsOn` (the citadel on, or The Coil) replaces `citadelOn` where roads are read (the spawns, the enemy step) and for taking aggro from hits.
  - `targetFor` keeps the citadel's targeting for an enemy with a road point on The Coil with the citadel off; null there means "walk the road".
  - The road branch sets `dist` to Infinity with the citadel off, so nothing hits or casts at the centre and the road is always followed to its end; `targetId` stays null.
  - The road ends at the inner lane's gap point, where an enemy turns to the nearest hero (through the gap by 3l's gap route).
- **Tests:**
  - first, seen failing: the regression test `set-mode-coil` (The Coil without the citadel taken, the citadel off keeps it, malformed maps still refused and counted, a player still can't pick it); `maps3k`'s and `client/coil3k`'s choice rules; `coil3k`'s "runs with the citadel off too"; the new `server/coilOff3l` (roads from the gates, each row at a gap, no target on the outer and middle lanes, then the hero; the 3 m pull and the rejoin; a ranged walking casts at nothing; no citadel to fall);
  - e2e `coil3k`: The Coil enabled with the citadel off, a run starts that way.
- **Two wrong guesses while chasing a sim stall, taken back:** a test of a shieldbearer fighting in a gap, and a test of a ranged bot's strafe. The bot in the stall was Tide, a melee hero.

### Results

- `npm test`: 2327 passed, 3 skipped. One failure: `integration/run1e`, the known `sawEnemyBolt` flake (normal mode; 2 of 3 passed alone). The fingerprints (`normal3j`, `citadel3jPin`) are unchanged: Citadel mode and the other maps behave as before. Lint and typecheck clean.
- **Playwright** (`coil3k`, `minimap3l`, `citadel3a`, `citadel3b`, `map3c`): 5 passed, **but on battery**, not mains power. The full suite is still to run on mains power.
- **Sim, The Coil with the citadel off** (`npm run sim -- --map coil --players 1,4,8 --seeds 5`, report only):
  - 1 bot: wiped 4/5, median wave 7, and **1 timeout (seed 3, Tide, wave 4)**;
  - 4 bots: 4/5 wins, 16.3 min;
  - 8 bots: 5/5 wins, 18.7 min.
- **The timeout is a bot weakness, not a game bug.**
  - A melee Tide bot stood in the middle row's 150° gap trading blows with a shieldbearer for 15 minutes. The shield blocked every hit from the front, and Tide's healing kept it up.
  - Bots only strafe round a shieldbearer as ranged heroes (3h); a melee bot has no way round. A player would walk round it.
  - A fix would change bots on every map (and the normal-mode fingerprints), so it is left for JCCJ.
- **Load test:** not re-run (on battery, the numbers would not compare). Done in the entry "2026-12-02: the full Playwright suite and the 15-minute load test again".

### Still open

- **The bot stall above:** melee bots against a shieldbearer facing them. JCCJ's call.
- ~~The full Playwright suite on mains power.~~ Done 2026-12-02 (63 passed; see the entry below).
- **Hand check:** The Coil with the citadel off (do the lanes play well without a citadel to defend; turning on a hero at the inner gap).

## 2026-12-02: the full Playwright suite and the 15-minute load test again

No game code changed. Mains power (`/sys/class/power_supply/AC/online` = 1 before the suite and after each run), nothing else running, each run alone. Run on `e33b238`+ (the tree was clean). The load logs' file names say 2026-12-01T21 (the machine's clock); the session date is 2026-12-02.

### Playwright (no retries)

- **63 passed, 0 failed, 15.4 min.** `map2b`'s column walk and outside-the-ring banner passed this time (no flake seen).

### 15-minute load tests (8 bots, one per hero, cap 120, server with `--trace-gc`)

| Run                               | tick p95 + patch        | live heap (limit)      | ≥ 114 enemies | bots | bandwidth per client     | log                                             |
| --------------------------------- | ----------------------- | ---------------------- | ------------- | ---- | ------------------------ | ----------------------------------------------- |
| `npm run load-test` (Open field)  | 2.4 + 0.8 = **3.2 ms**  | 99.3 → 98.7 MB (114.2) | 100%          | 8/8  | avg 42.4 kB/s, peak 51.3 | `logs/load/2026-12-01T21-00-32.671Z_QMAE.jsonl` |
| `--map gates --citadel --turrets` | 5.7 + 0.8 = **6.5 ms**  | 99.8 → 98.6 MB (114.8) | 99%           | 8/8  | avg 42.7, peak 46.4      | `logs/load/2026-12-01T21-15-35.284Z_MTPL.jsonl` |
| `--map coil --citadel --turrets`  | 6.05 + 0.8 = **6.9 ms** | 100 → 99.4 MB (114.9)  | 100%          | 8/8  | avg 42.4, peak 45.1      | `logs/load/2026-12-01T21-30-37.992Z_DGWN.jsonl` |

All three: **PASSED** (budget 10 ms; memory rule held, the live heap did not grow).

- **Against 2026-11-26:** the worst case (Three gates, Citadel, turrets) went from 4.5 to 6.5 ms; the Open field baseline from 2.4 to 3.2 ms. The Coil is the new worst at 6.9 ms. Both are inside the 10 ms budget, so the staggered-decisions fallback in CLAUDE.md is not needed yet. Bandwidth rose from about 37.5–40 to 42.4–42.7 kB/s per client on average (no ceiling is set).
- **Spikes:** no 124 ms tick. The largest single tick in any 10 s window was 10.8 ms (Open field), 19.4 ms (Three gates) and 15.3 ms (The Coil). In Three gates and The Coil the only windows with a p95 above 9 ms were in the first minute (20 s: 12.65 ms and 10.3 ms), while the 120 enemies are being spawned and walk in; after that every window is under the budget. The longest scavenge in the GC trace was 3.2 ms.
- The first-minute peak is not a pass/fail item (the verdict judges the whole run's p95), but it is the number to watch if a later stage adds work per enemy.

**Next:** security audit 5 (BRIEF-3.md), in its own session, starting in plan mode.

## 2026-12-02: Hero rework, stats and powers (worked out by JCCJ with Claude on claude.ai)

Append at the end of NOTES.md. It changes the stats and most powers of all 8 heroes and adds six rules. **It is an addition to the frozen Phase 3 scope**, so under the freeze rule either something of equal size leaves Phase 3 or this becomes Phase 4's first stages. **JCCJ decides which, and when it is built** (he builds only once he says so). Nothing here was checked against the code: every number is a starting value for `shared/tuning.ts`, and the "was" values come from older notes and may be stale.

### How to use this entry (for the planning session in plan mode)

1. Read it and diff the "was" values against `shared/tuning.ts` first. Only these were checked against the stat-bar entry (2026-11-19): Bastion Health 480, Damage 47.5/s, Speed 4.8; Gale Health 380, Range 2.2, Speed 6.8; Zephyr Health 380; Tide Damage 29.4/s, Range 14.4; Surge Area 16.8; Brand Area 67.2.
2. Critique it: silent failures, tick cost, bad inputs, anything that needs a new message (none is expected: every power rides the existing ability inputs; confirm).
3. Ask JCCJ about the open points at the end, then split into stages (a suggested split is at the end), tests first.

### New rules (JCCJ, 2026-12-02)

1. **25% bands.** Each pick-screen stat of the 8 heroes lies within a 25% band: the lowest is at least 75% of the highest. Health, Damage, Area and Speed use one band across all 8. **Range uses two bands, melee and ranged,** for the calculation only; the pick-screen bar keeps one scale.
2. **Area is now "zone power"** (replaces the damage-only definition of 2026-11-19): the Q's damage to one enemy standing in it for the whole cast (`dps × durationSec + impactDamage + burnDps × burnSec`) **plus the value of its effect**, at these rates (starting values):

   | Effect               | Value                                                   |
   | -------------------- | ------------------------------------------------------- |
   | Healing              | 1 HP healed = 1 point, counted for one ally             |
   | Stun, root or freeze | 10 points per second                                    |
   | Slow                 | slow % × seconds × 10                                   |
   | Damage-taken bonus   | bonus % × 40 dps (one hero) × duration                  |
   | Push or pull         | 5 points per metre moved, up to the zone's radius (3 m) |

   `client/src/hud/statBars.ts` and its test follow. The bar scale (weakest 15%, strongest full) is unchanged. Support stays out of the bars.

3. **Team bonuses add, reductions multiply.** Two +20% bonuses on one enemy make +40%, not +44%. Damage reductions keep multiplying.
4. **Ultimate cap: 140 per enemy at level 1** (Meteor is the reference). Value = damage + 10 per second of stun, root or freeze + bonus % × 40 dps × duration. Levels scale every ultimate alike, so compare at the same level. A test checks it for every ultimate that hits enemies.
5. **Mist floor.** A cooldown cut can't take a Q below its zone's duration. Checked: Ember's Q is 5 s and its zone lasts 4.2 s; Mist's 20% would give 4.0 s, so the floor holds it at 4.2 s.
6. **Unchanged:** no friendly fire (allies take nothing from any zone); the boss stays immune to stun, blind, root and knockback (it is not immune to slows or to damage reduction); level scaling (×1.15 and ×1.30 on amounts only, including aura and passive percentages and flat HP/s; radii, durations, cooldowns, speeds and counts stay); ultimates carry no element and never fuse; strongest slow wins.

### The 8 heroes: stats (was → new)

| Hero    | Health        | Damage per s (per hit)             | Range (m)       | Area (zone power) | Speed         |
| ------- | ------------- | ---------------------------------- | --------------- | ----------------- | ------------- |
| Ember   | 400 → **380** | 36.4 → **40** (22 per 0.55 s)      | 12 → **11**     | 58.8 → **58.8**   | 5.4 → **5.4** |
| Brand   | 460 → **475** | 42.9 → **44** (about 31 per 0.7 s) | 2.4 → **2.4**   | 67.2 → **67.2**   | 5.2 → **5.2** |
| Bastion | 480 → **500** | 47.5 → **36** (about 29 per 0.8 s) | 2.4 → **2.5**   | 55.2 → **65.2**   | 4.8 → **4.8** |
| Quarry  | 400 → **410** | 30 → **35** (21 per 0.6 s)         | 13 → **14.5**   | 25.2 → **58.8**   | 5.4 → **5.6** |
| Tide    | 400 → **390** | 29.4 → **33** (about 20 per 0.6 s) | 14.4 → **12.5** | 25.2 → **57.6**   | 5.2 → **5.4** |
| Surge   | 460 → **460** | 40 → **38** (about 30 per 0.8 s)   | 2.5 → **2.8**   | 16.8 → **50.4**   | 5.0 → **5.0** |
| Gale    | 380 → **400** | 42.2 → **42** (19 per 0.45 s)      | 2.2 → **2.2**   | 25.2 → **52.8**   | 6.8 → **6.4** |
| Zephyr  | 380 → **375** | 30 → **37** (18.5 per 0.5 s)       | 13 → **13.5**   | 25.2 → **51.0**   | 5.6 → **5.8** |

Checked by running them: Health 375–500, Damage 33–44, Speed 4.8–6.4 and Area 50.4–67.2 are each exactly 75%; ranged Range 11–14.5 is 76%; melee Range 2.2–2.8 is 79%. Zone power: Ember 14 × 4.2 = 58.8. Brand 24 + 18 + 25.2 = 67.2. Bastion 30 + 25.2 + 10 (1 s stun) = 65.2. Quarry 25.2 + 33.6 (+20% × 40 × 4.2) = 58.8. Tide 30 + 12.6 + 15 = 57.6. Surge 16.8 + 33.6 (8 HP/s × 4.2) = 50.4. Gale 37.8 + 15 = 52.8. Zephyr 6 strikes × 8.5 = 51.0 (one enemy alone).

### The 8 heroes: powers (as agreed)

**Ember** (fire, ranged, Mage)

- **Basic:** fire bolt 22 per 0.55 s, range 11.
- **Q Fire zone:** unchanged (14 dps, r 3, 4.2 s, cooldown 5 s, cast range 11).
- **E Flame step:** blink up to 6 m toward the aim. It passes enemies **and columns, rocks and the citadel**, and lands on the nearest clear spot along the line (never inside a solid). It **cannot cross the outer walls** on Three gates and The Coil. **A flame trail** sets enemies along the path burning (Kindle's burn).
- **Passive Kindle:** unchanged.
- **Aura Kindling (replaces Heat):** allies within 5 m set enemies burning with their hits (Kindle-sized burn). It feeds Brand's Bloodfire. Burn amounts are summed every 0.4 s, so small numbers such as "-2" appear more often; JCCJ accepts this (the earlier "-1" decision on Heat is moot).
- **Ultimate Meteor:** unchanged.

**Brand** (fire, melee, Barbarian)

- **Basic:** axe about 31 per 0.7 s, reach 2.4.
- **Q Flashpoint (replaces Scorch's effect):** Scorch's numbers stay (24 on the cast, burn 6/s for 3 s, zone 6 dps for 4.2 s). **An enemy that dies inside the zone bursts for 15 damage in 2 m.** A burst can kill and chain, at most 3 deep, and at most 6 bursts per second per cast.
- **E Charge:** unchanged (6 m, 25 damage, 0.5 s stun, cooldown 9 s).
- **Passive Bloodfire:** unchanged (6 HP per axe hit on a burning enemy), but it only heals from his own axe hits, never from Flashpoint bursts or Inferno damage.
- **Aura Kindled fury (replaces Fury):** allies within 5 m deal **+20% to burning enemies and +5% to others**. Allies only, not Brand.
- **Ultimate Inferno (replaces Rampage):** a **5 m ring** on him for **6 s**, **18 dps plus a 4 dps burn** (132 per enemy, under the cap). It sets enemies burning and follows him.

**Bastion** (earth, melee, Knight)

- **Basic:** sword about 29 per 0.8 s, reach 2.5.
- **Q Quake:** unchanged (30 on the cast and a 1 s stun, then 6 dps).
- **E Stone skin:** unchanged (60% less damage for 4 s, taunt within 6 m, cooldown 14 s).
- **Passive Retribution (replaces Steadfast's flat 15%):** **40% of the damage enemies deal to him (before reductions) is dealt back to the attacker.** Reflected damage never reflects again.
- **Aura Bulwark:** allies within 5 m take **20%** less damage (was 15%). Allies only.
- **Ultimate Fortress:** unchanged.

**Quarry** (earth, ranged, Rogue)

- **Basic:** stone bolt 21 per 0.6 s, range 14.5.
- **Q Rockfall:** unchanged (r 3, 4.2 s, 6 dps, enemies inside take +20% from every hero, kept 0.2 s after they leave).
- **E Spike line:** unchanged (9 m × 1.2 m, 30 damage, 1 s stun, cooldown 10 s).
- **Passive Shrapnel (replaces Heavy bolts' knockback):** every 3rd bolt **splashes 50% of its damage to enemies within 1.5 m** of the target.
- **Aura Prospector (replaces Quicksand):** allies within **7 m** of Quarry, and Quarry, earn **+25% XP** from kills. If levels come too fast, try +15%.
- **Ultimate Rampart (replaces Earthquake):** **6 stone pillars** (r 1.2 m) in an arc at the aim point for **10 s**. They block enemy movement and bolts, can't be damaged, and enemies path around them.

**Tide** (water, ranged, Rogue)

- **Basic:** water bolt about 20 per 0.6 s, range 12.5.
- **Q Tidal pool (replaces the slow):** on the cast every enemy in the 3 m zone takes **30 damage and is pushed 6 m directly away from Tide** (the push stops at obstacles; the boss takes the damage and is not pushed). The pool then stays 4.2 s at **3 dps**, with no slow. 6 m is the pool's width, so every enemy leaves it.
- **E Mending wave:** unchanged.
- **Passive Sapping bolts (replaces Undertow's slow):** enemies hit **deal 20% less damage for 2 s**, refreshing on a new hit.
- **Aura Wellspring:** allies within 5 m get a **flat +5 HP/s** (was +3).
- **Ultimate High tide:** unchanged.

**Surge** (water, melee, Knight)

- **Basic:** axe cleave about 30 per 0.8 s, reach 2.8.
- **Q Healing rain:** unchanged (r 3, 4.2 s, standing heroes inside heal 8 HP/s, enemies take 4 dps; downed heroes are not healed).
- **E Tidal guard:** unchanged (120-point shield, 5 s, cooldown 14 s).
- **Passive Lifetide:** unchanged (4 HP per swing that hits, not per enemy).
- **Aura Mist:** allies' Q and E cooldowns **20% faster** (was 10%), with the Mist floor (rule 5).
- **Ultimate Freeze (replaces Maelstrom):** every enemy within **7 m** of Surge takes **40 damage** on the cast and is **frozen 5 s** (can't move or attack), taking **+20% from every hero**. The boss takes the 40 and is slowed 50% for 5 s. Value 130 per enemy, under the cap.

**Gale** (air, melee, Rogue)

- **Basic:** daggers 19 per 0.45 s, reach 2.2.
- **Q Cyclone:** pull 2 m/s unchanged, **9 dps** (was 6).
- **E Gust dash:** unchanged.
- **Passive Shred (replaces Tailwind):** each hit on the same enemy within 3 s adds **+10% damage, up to 3 stacks**.
- **Aura Gust:** allies within 5 m attack **15%** faster (was 10%).
- **Ultimate Flurry (replaces Hurricane):** for **5 s** Gale blinks from enemy to enemy within 8 m, one strike every **0.3 s** (up to about 16) for **50 damage**, **each enemy struck at most twice** (100 per enemy). He can't be hit while it lasts. If no enemy is left in range he waits, untouchable, and strikes new arrivals. He returns to where he started. The boss can be struck, with the same limit.

**Zephyr** (air, ranged, Mage)

- **Basic:** wind bolt about 18.5 per 0.5 s, range 13.5.
- **Q Storm cell (replaces Updraft):** r 3, 4.2 s. Every **0.7 s** lightning hits a random enemy inside for **8.5 damage** and **arcs to up to 2 other enemies within 2 m for 50%**. One enemy alone takes 6 strikes (51.0). Updraft's outward push is gone.
- **E Wind wall:** 5 m long, 2.5 m ahead, 4 s, cooldown 12 s, blocks enemy bolts (as now). **New:** allied bolts passing through deal **+25% damage**, and enemies crossing are **slowed 40% for 1.5 s** (the boss is not immune). Blocking enemy movement was rejected: it would copy Rampart.
- **Passive Ricochet:** unchanged (jumps once at 60% to the nearest enemy within 5 m).
- **Aura Piercing winds (replaces Farsight):** allies' bolts within 5 m **continue through the first enemy for 50% damage**.
- **Ultimate Jet stream:** unchanged (r 8, resets every standing hero's Q and E).

**Removed:** Heat, Fury (+10%), Rampage, Scorch's plain damage, Steadfast, Quicksand, Heavy bolts, Earthquake, Undertow, Maelstrom, Tailwind, Hurricane, Updraft, Farsight. Left unchanged, by choice: Charge, Quake, Stone skin, Fortress, Rockfall, Spike line, Mending wave, High tide, Healing rain, Tidal guard, Lifetide, Gust dash, Ricochet, Jet stream, Meteor, the fire zone, Kindle, Bloodfire.

### Side effects to know

- **The team has far fewer slows.** Tide's pool and passive and Quarry's aura no longer slow. What remains: Zephyr's wall (40% on crossing), Freeze on the boss, and the Citadel's Stone ward.
- **Pushes:** Tide's wash and Gale's dash now. Pulls: Cyclone only (Maelstrom is gone). Citadel mode still wants more ways to pull enemies onto heroes; only Bastion's taunt and Cyclone do.
- **Bastion's damage drops from 47.5 to 36/s;** Retribution is his offence.
- **Freeze and Inferno last longer than most (5 s and 6 s) and overlap** with the team's other buffs; the sim should look at that pair.

### Open points for the planning session (ask JCCJ; nothing here is decided)

1. **The freeze rule:** equal removal from Phase 3, or Phase 4 stages. JCCJ's call, and when.
2. **Rampart on the road network** (3j, 3k): pillars on a road, the 1 m clearance rule, steering jams, cast range, arc shape.
3. **Flame step:** the landing spot rule near walls, the trail's cost, client prediction (as Gale's dash).
4. **Flurry:** targeting order, whether "within 8 m" is measured from the start or the current spot, prediction and the untouchable state, a log line.
5. **Flashpoint, Storm cell, Retribution, Piercing winds, Shrapnel:** tick cost and server RNG for Storm cell's random targets; measure at the end of each stage against the 10 ms p95 (levers in the 3k entry apply).
6. **Shred:** stacks stored per target; what resets them (a switch of target, 3 s without a hit).
7. **Prospector:** how it interacts with the catch-up rule and audit 4's B3 (XP farming).
8. **Mist:** does it apply to Surge himself? Piercing winds: to Zephyr's own bolts? Sapping bolts: does it work on the boss? (assumed yes).
9. **Hero cards and the kit text** for all 8; the stat bars and `statBars.ts` for the new Area.
10. **Bots:** do they use Rampart, Flurry and Freeze? The sim targets stay paused; report only.
11. **Visual effects of the Qs and ultimates** (JCCJ asked 2026-12-02): to be specced separately, not part of this entry.

### Suggested stages (Claude Code decides in plan mode)

- **H1 Stats and the Area bar:** the five stats, zone power, the bar and its tests, rule 1 to 5 as tests.
- **H2 Passives and auras:** Kindling, Kindled fury, Retribution, Bulwark, Shrapnel, Prospector, Sapping bolts, Wellspring, Mist and its floor, Shred, Gust, Piercing winds.
- **H3 Qs and Es:** Flame step, Flashpoint, Tidal pool, Cyclone, Storm cell, Wind wall.
- **H4 Ultimates:** Inferno, Rampart, Freeze, Flurry, and the ultimate-cap test.
- Each stage: a server slice and a client slice, tests first, a Docker check at the end, a tick measurement, and a reminder of the deferred hand checks.

### Diff of the "was" values against the code (2026-12-02, before planning H1)

Run with the real `heroStats()` (client/src/hud/statBars.ts) and `shared/tuning.ts`.

- **All stat "was" values match the code,** except **Tide's Speed: the code has 5.72, the entry says 5.2** (the entry's new 5.4 stands; it is a −0.32 change, not +0.2). Everything else (Health, Damage, Range, Area, Speed of the other 7 heroes, and Tide's other four) is exact.
- **The power "was" values checked match:** Bulwark ×0.85, Wellspring 3 HP/s, Mist ×1.1, Gust ×1.1, Fury ×1.1, Cyclone 6 dps, Scorch 24 + burn 6 × 3 s + 6 dps, Rain 4 dps and 8 HP/s, Quake 30 + 1 s stun + 6 dps, Rockfall ×1.2, Tide's old pool (6 dps, slow 50%).
- **The new numbers hold:** every new stat satisfies the 75% bands as the entry says (checked again: Health 375/500, Damage 33/44, Speed 4.8/6.4, Area 50.4/67.2, ranged Range 11/14.5, melee Range 2.2/2.8), and each new zone power adds up as written.
- **Tide's basic changes interval too:** 16 per 0.545 s today, "about 20 per 0.6 s" in the entry.

## 2026-12-02: Stage H1 build notes (Phase 4, hero rework: stats and the Area bar)

JCCJ answered the planning questions: the rework is **Phase 4, stages H1–H4** (Phase 3's freeze stands; security audit 5 is still next for Phase 3), and **the Area band test runs on the entry's target table now and switches to the live kit in H3**. Planned in plan mode, tests first.

### What changed

- **The 8 heroes' stats** (`TUNING.heroes`): the entry's table. Per-hit damage as built: Ember 22 / 0.55 s, Brand 31 / 0.7, Bastion 29 / 0.8 (36.25/s), Quarry 21 / 0.6, Tide 20 / 0.6, Surge 30 / 0.8, Gale 19 / 0.45, Zephyr 18.5 / 0.5. Health 380 / 475 / 500 / 410 / 390 / 460 / 400 / 375 (Ember, Brand, Bastion, Quarry, Tide, Surge, Gale, Zephyr), Range and Speed as listed. **Tide's basic changed too:** 16 per 0.545 s became 20 per 0.6 s, and the old Speed was 5.72 (the entry said 5.2; the new 5.4 stands). **Live game values changed**, not only the bars.
- **Zone power** (`shared/rules/zonePower.ts`, rates in `TUNING.zones.power`: heal 1 per HP, stun/root/freeze 10 per s, slow fraction × s × 10, damage-taken bonus × 40 dps × s, push or pull 5 per metre up to the zone radius, so 15). The stat bar's Area (`client/src/hud/statBars.ts`) calls it. Replaces the damage-only Area of 2026-11-19.
- **Area after H1:** Ember 58.8, Brand 67.2, Bastion 65.2, Quarry 58.8 and Surge 50.4 are on the entry's numbers. **Tide 46.2, Gale 40.2 and Zephyr 40.2 are interim** (the old slow, pull and push; they become 57.6, 52.8 and 51.0 when H3 changes their Qs). The live Area band is `it.todo` in `bands4.test.ts` until then.
- **Ultimate value** (`ultimateValue`, `ULTIMATE_VALUE_CAP` 140 in `shared/rules/ultimates.ts`, rule 4): Meteor 140, Hurricane 140 (35 × 4), Maelstrom 75 (25 + 2.5 s root × 10), Earthquake 25 (2.5 s stun × 10); the other four hit no enemy. All are at or under the cap. H4 extends it.
- **Card HP is whole** (`client/src/hud/cards.ts`): 390 × 1.15 = 448.5 would have shown as "448.5 HP"; it now rounds like the stat bar (449). Found by the `cards2f` browser test.
- **Deviation from the entry's suggested split:** rules 3 (bonuses add) and 5 (Mist floor) move to **H2**, where the new auras and their code land. Rule 1 (bands) and rule 4 (the cap) are tests in H1; rule 2 is the Area formula. No new messages or inputs.

### Tests

- New, seen failing first: `shared/zonePower.test.ts` (rates, the 8 zone powers, ultimate values and the cap), `shared/bands4.test.ts` (Health, Damage and Speed within 75% of the highest; melee and ranged Range as two bands; the target Area table; the live Area todo).
- Moved to the new numbers (nothing silent): `statBars`, `cards` (one added whole-HP test), `abilities`, `heroes2c`, `levels` (Ember 380 → 437 → 494), `levels2d`, `auras` (Tide's 0.545 s carry test now sets 0.545 in its own tuning, since every hero's interval is a whole number of ticks), `heroes` (Mending wave 30% of the target's max HP, Kindle 22, Undertow 20, Bastion 29, the pick and switch pins), and the Playwright specs `statBars` and (the bug above) `cards2f`.
- **Fingerprints re-pinned on purpose** (Ember and Bastion are in them): `normal3j` field 26919362 / 6 / 263 → 550191797 / 5 / 233 and gates 943416426 / 6 / 233 → 6875635 / 5 / 225; `citadel3jPin` field 634899685 / 4 / 145 → −541139030 / 4 / 144, gates 424215981 / 4 / 134 → 513258237 / 4 / 122, coil 920110057 / 3 / 85 → 941014957 / 3 / 78. The Coil's new hash was taken both ways (the short lists of solids bypassed, then restored): the same. The old fingerprints no longer guard against behaviour drift, only against drift since H1.

### Results

- `npm test`: 2353 passed, 3 skipped, 1 todo. Typecheck and lint clean (`NOTES.md` and `hero-rework.md` got a Prettier pass; NOTES had been failing Prettier since the 2026-12-02 load-test entry).
- **Playwright** (mains power): the full run was 62 passed, 1 failed (`cards2f`, the HP text above); after the fix `cards2f` and `statBars` pass. The full suite was not run again after the fix.
- **Sim** (`npm run sim -- --players 1,4,8 --seeds 5`, Open field normal mode, report only, targets paused): 1 bot median wave 6, 0/5 wins; 4 bots median wave 10, 2/5 wins, median win 9.5 min; 8 bots median wave 10, 5/5 wins, median win 11.3 min.
- **Load test smoke** (3 min, Open field): tick p95 2.75 + patch 0.85 = **3.6 ms**; 8/8 bots; 43.8 kB/s per client on average, peak 49.1. Numbers only changed, so no tick cost was expected.
- **Docker check (JCCJ, 2026-12-02):** `bash tools/docker-check.sh` passed. Stage H1 is closed.
- Screenshot of the pick screen (Bastion): Health 500, Damage 36.3/s, Range 2.5 m, Area 65.2 per zone, Speed 4.8 m/s; level 2 and 3 HP 575 and 650.

### Still open

- **Hand check:** do the 8 heroes still feel different with the new stats (Bastion's damage fell from 47.5 to 36/s; Gale's speed from 6.8 to 6.4)?
- The deferred hand checks (Open items) wait as before.
- Next in Phase 4: **H2** (passives and auras, with rules 3 and 5), planned in its own session in plan mode. Phase 3's next item is still security audit 5.

## 2026-12-02: Visual effects direction for Q abilities and ultimates

Decision by JCCJ: the Effects Lab artifact (https://claude.ai/artifact/8pzj62w9CAtJ9qfycXfyQu, "Crossfire Effects Lab") shows the agreed direction. JCCJ's verdict on 2026-12-02: "the visual effects are very good". Build to match it. This entry covers all 48 hero effects (8 basic attacks, 8 passives, 8 auras, 8 Qs, 8 E abilities and 8 ultimates) and the 8 crates. The lab is at version 7.

Read the "2026-12-02: Hero rework, stats and powers" entry first. This entry sets how those powers look, not what they do. If the two disagree about a number, the hero rework entry wins.

### How to use this entry

- This is a spec for the look and the timing. The lab is the reference: open it, play the ability, then build it.
- The lab's code is a throwaway prototype, not game code. Do not copy it into the repo. Rebuild each effect in the game's own renderer, with the game's pools and the game's tiers.
- Gameplay numbers (radius, duration, damage) come from `shared/tuning.ts`, never from the lab. Where the lab and tuning differ, tuning wins and the effect scales to it.
- Check the three.js version and APIs in the docs before writing code, as the repo rules say. The lab used three.js 0.170.
- **This entry changes no rule, number or spec, but two parts need server data, so they are decisions for the stage plan, not drawing tasks:** the floating numbers (the client needs the real value of each hit, heal and absorb) and the aura icons (the client needs to know which auras reach each ally). Check what the server already sends, and if a message must change, it goes through the frame gate and validation with a regression test and a bandwidth check. The Numbers setting (Off, Key, All) and the screen-shake option are new player settings: ask JCCJ before adding them.

### Rules every effect follows

1. **Identity:** body = model, element = effect colour, player = ground ring colour and name tag. An effect never recolours a hero's body.
2. **Four beats:** telegraph, cast, impact, linger. Every zone and ultimate has a visible edge from the telegraph until it ends, and the edge must match the real hit area.
3. **The edge is the contract.** A player must be able to tell from the edge alone where the effect works. Zones use an outer ring and a tick ring. Ultimates use a ring or a dome edge.
4. **Each Q reads differently at a glance.** Colour alone is not enough because two Qs share fire and two share water. Each has its own texture and motion: cracks and rising flames (Ember), dark scorch and a red tint (Brand), crack reveal and dust (Bastion), shadows then falling rocks (Quarry), chevrons showing the push direction (Tide), rain and plus signs (Surge), an inward spiral and funnel (Gale), a dark cloud and lightning (Zephyr).
5. **Zones last 4.2 s** (see the hero rework entry). The effect fades out over the last 0.7 s.
6. **No allocation in hot paths.** Particles, rings, bolts and debris come from pools, as the repo's architecture rules require.
7. **Lights:** at most four point lights in the scene, created once. Changing the light count recompiles every shader and causes a hitch. Two are held by long effects, two are used for flashes.
8. **Effects are visual only.** The server decides hits, damage, pushes, freezes and kills. Clients draw from server events. Nothing in this entry changes the simulation.

### Quality tiers

| Tier   | Particle multiplier        | Lights | Bloom | Shadows | Pixel ratio cap |
| ------ | -------------------------- | ------ | ----- | ------- | --------------- |
| High   | 1.0                        | on     | on    | on      | 2               |
| Medium | 0.6                        | on     | off   | on      | 2               |
| Low    | 0.25 (minimum 1 per spawn) | off    | off   | off     | 1               |

- This matches the game's three existing tiers (High, Medium, Low).
- Screen flash and screen shake apply on every tier. Flash opacity peaks are listed per effect below. Give the player an option to turn shake off. This is a new setting, so ask JCCJ before adding it.
- Bloom only on High. Do not rely on bloom for readability: every effect must still read clearly on Medium and Low.

### Particle budget (measured in the lab)

Peak live particles for one effect on its own, at High. Use these as the ceiling when rebuilding.

| Effect            | Peak |     | Effect            | Peak |
| ----------------- | ---- | --- | ----------------- | ---- |
| Ember: Meteor     | 238  |     | Tide: Tidal pool  | 162  |
| Brand: Inferno    | 167  |     | Quarry: Rampart   | 132  |
| Brand: Flashpoint | 95   |     | Ember: Fire zone  | 85   |
| Quarry: Rockfall  | 85   |     | Bastion: Fortress | 66   |
| Bastion: Quake    | 65   |     |                   |      |

Not measured at High: Tide: High tide, Surge: Healing rain, Surge: Freeze, Gale: Cyclone, Gale: Flurry, Zephyr: Storm cell, Zephyr: Jet stream. Measured on Low (multiplier 0.25) they peaked at 76, 38, 116, 60, 19, 11 and 61, so the High figures will be roughly four times that for the particle-heavy ones. Measure them in the game.

- Worst case to design for: four effects at once, around 1,000 particles. The lab warns above 3,000.
- Server cost is none, but the tick budget (10 ms p95) must not move. These effects are client-only.

### Colours

Fire `#ff7a2b`, bright fire `#ffc247`, red `#ff3a1a`, water `#49b1ff`, ice `#bfeaff`, earth `#d9a35a`, dust `#b89a6a`, air `#cdf7ff`. Hero UI accents: fire `#ff6a2b`, earth `#d9a35a`, water `#3fa7ff`, air `#c8f6ff`. Put these in one shared palette file, not in each effect.

### Q abilities

All zones: a tick ring telegraph for 0.35 to 0.4 s that shrinks to the real radius, then a white flash ring and a coloured expanding ring on the cast, then the zone body, then a 0.7 s fade.

| Hero    | Name         | Status  | Look                                                                                                                                                                                                     | Key timing                                                                                                 |
| ------- | ------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Ember   | Fire zone    | same    | Lava cracks, orange glow, flames and sparks rising, scorch under the zone, a flickering orange light. Enemies inside tint orange.                                                                        | Telegraph 0.35 s. Flicker about 9 Hz.                                                                      |
| Brand   | Flashpoint   | changed | Darker, redder than Ember: dark scorch, slow red cracks, low red embers. A red glow marks each enemy inside. An enemy that dies bursts for 2 m and the burst can chain.                                  | Demonstration bursts at 1.4 s and 3.0 s. Chain delay 0.18 s per link. Show at most 3 links.                |
| Bastion | Quake        | same    | Slam: the cracks spread out from the middle in 0.25 s, a dust ring, debris, a dust cloud. Stunned enemies get three stars circling the head.                                                             | Stars while the stun lasts (1.2 s in the lab). Screen shake 0.4.                                           |
| Quarry  | Rockfall     | same    | A shadow grows on the ground, then a rock lands on it. Eight rocks over about 0.9 s. Afterwards each enemy inside gets an orange down-chevron overhead (the +20% damage mark).                           | First rock about 0.5 s. Marks appear at 1.2 s.                                                             |
| Tide    | Tidal pool   | changed | A white-and-blue wave sweeps straight away from Tide and carries spray. Chevrons on the ground point the push direction. Enemies slide 6 m. Then a calm pool with ripples.                               | Wave 0.35 to 1.0 s. Slide 0.55 s. Ripple pulse every 0.75 s.                                               |
| Surge   | Healing rain | same    | Falling rain streaks, splashes, soft green-white rings and rising plus signs over the zone. A calm look, not a threat.                                                                                   | Ring pulse every 1.0 s.                                                                                    |
| Gale    | Cyclone      | same    | A see-through funnel that turns, an inward spiral on the ground, wind streaks spiralling in. Enemies are pulled to the middle and turn slowly.                                                           | Pull 2 m/s in the lab (display only). Funnel turns 4 rad/s.                                                |
| Zephyr  | Storm cell   | new     | A dark cloud cluster 4.7 m up, a lightning bolt from the cloud to a random enemy every 0.7 s, then arcs to up to 2 neighbours within 2 m. A white flash, a small blast and a short light on each strike. | First strike 0.9 s, then every 0.7 s for 6 strikes in the lab. Never strike the same enemy twice in a row. |

### Ultimates

| Hero    | Name       | Status | Look                                                                                                                                                                                                                                                                      | Key timing                                                                        |
| ------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Ember   | Meteor     | same   | Red telegraph for 1.5 s: a filling disc, a tick ring, a ring that shrinks to the target, a flashing crosshair. The meteor falls in 0.35 s with a fire trail. Impact: a screen flash, big shake, shockwave rings, a column of light, debris, a crater with cooling cracks. | Telegraph 1.5 s. Fall 0.35 s. Impact at 1.85 s. Screen flash peak 0.85 for 0.5 s. |
| Brand   | Inferno    | new    | A ring of flame, 5 m, that follows Brand: a flame-curtain wall, tongues of fire along the edge, scorched ground, heat glow. Enemies inside tint and smoulder.                                                                                                             | Rises 0.4 s. Lasts 6 s. The edge must show where the damage applies.              |
| Bastion | Fortress   | same   | A hex-patterned dome, 5 m, with a soft inner shell and a ring on the ground. Hits on it flash and spark where they land.                                                                                                                                                  | Rises in 0.35 s with a small overshoot. Falls in 0.4 s.                           |
| Quarry  | Rampart    | new    | Six pillars rise on an arc, each with a ring marker first, dust, debris and a glowing rune. Enemies walk around them.                                                                                                                                                     | Pillars 0.12 s apart, each takes 0.4 s to rise. Lasts 10 s, sinks over 0.8 s.     |
| Tide    | High tide  | same   | A wide wave from Tide to 8 m, with spray. Downed allies are lifted up in a column of light with plus signs. Warm, rising light.                                                                                                                                           | Wave 0.9 s. Arrival delay per ally by distance.                                   |
| Surge   | Freeze     | new    | Frost spreads out to 7 m in 0.45 s. Each enemy is encased in an ice block with ice spikes as the frost reaches it. After 5 s the blocks shatter.                                                                                                                          | Freeze at 0.3 s. Shatter at 5.3 s. Screen flash peak 0.4, shatter flash 0.35.     |
| Gale    | Flurry     | new    | Gale blinks from enemy to enemy: a streak between the points, a slash flash on the target, and a ring at each start. A marker on the ground shows where he returns.                                                                                                       | A strike every 0.3 s for 5 s, return at 5.35 s. Maximum 2 strikes per enemy.      |
| Zephyr  | Jet stream | same   | A burst ring out to 8 m with a beam of wind. Each ally gets a swirl as the burst reaches them. The HUD cooldown dials for Q and E refill.                                                                                                                                 | Burst 0.7 s. The dials must visibly reset: this is the ultimate's whole effect.   |

### Things for JCCJ to confirm during the build

1. **Meteor's impact flash** is very bright on Medium (a near-white screen for about 0.3 s). Keep it, or lower the peak? Hand check on a real laptop first.
2. **Screen shake option** in the settings (see tiers).
3. **Frozen enemy look in the game:** the lab draws an ice block around each skeleton. Confirm it also works for the boss, which is immune to freeze but slowed 50% (the boss needs a different look, such as frost on the ground and a blue tint, with no block).
4. **Rampart and the real map:** the lab uses an empty field. Check the pillars against solid obstacles on the real map (open point 1 in the hero rework entry).
5. **Fortress and hits on the dome:** the lab fakes hits. The real effect needs a server event per blocked hit.

### Sync rules (so the look cannot lie)

- Every visual that implies a hit (burst, strike, freeze, shatter, push, mark) is triggered by a server event, not guessed on the client.
- If the client misses an event, the effect must still end cleanly at its end time.
- Telegraph timing for Meteor is a gameplay promise: the team gets 1.5 s of warning. The visual and the server's delay must use the same tuning value.

### Order of work

Follows the stages in the hero rework entry:

- **H1, H2:** nearly no new visuals. Can go ahead now.
- **H3 (Qs and Es):** the Q visuals above. The E visuals are not covered here and need their own pass.
- **H4 (ultimates):** the ultimate visuals above.
  Each stage still needs its tests written first, plan mode first, and a stop for review. The visual checks are hand checks on the host's laptop at all three tiers. Add them to the stage's list of hand checks.

### Hand check list (visual)

- Play each effect at High, Medium and Low. Each one still reads on Low.
- Two effects at once, then four. The frame time stays inside budget on the host laptop.
- A player can point to the edge of every zone and ultimate and say where it works.
- The eight Q zones are told apart in one second without reading any text.
- Meteor: the team can leave the circle in the 1.5 s warning.

### Added 2026-12-02 (lab v5): rules for attacks, passives, auras, Es and numbers

**Quiet by default.** JCCJ asked for less clutter. These are decisions:

- **Auras are quiet.** A faint ring on the ground, a soft glow, and at most one slow ambient motion. No orbiting motes, no cooldown dials on Wellspring.
- **Prospector:** no XP motes flying back to the player. Only a gold + over the killer when they are inside the ring. Nothing over an ally outside it. Confirm with JCCJ that the bonus goes to the killer.
- **Bloodfire:** no wisps. A green +6 over Brand on each burning-target hit.
- **Shrapnel and Shred:** no pips. Shred shows its stacks through the damage numbers (19, 20.9, 22.8, 24.7) and a warmer glow on the enemy.
- **Wind wall:** edge-on it reads weakly from the lab camera. Check it at several aim angles in the real game.

**Aura icons (new).** Each aura puts a small round icon above the head of every ally inside it. The icon has a dark disc, a ring in the hero's element colour, and a white glyph for that aura.

- Icons line up in a row centred over the head, so the row length shows how many auras affect that player right now.
- An icon shows only while the ally is inside the ring and the aura is on. It leaves when they step out.
- Quarry's aura also shows an icon on Quarry (the owner benefits too). The other seven show on allies only.
- Position: 2.35 m above the ground, 0.5 m apart. Always drawn on top of the scene.
- Kindled fury's icon is a jagged three-tongued flame, so it reads differently from Ember's single teardrop flame (JCCJ asked for a different fire icon, 2026-12-02).
- Shift-click layering of several auras is untested in the lab. Check it in the game.

**Floating numbers (new).** Damage and health changes show as a signed number over the unit, on players and enemies alike.

- A real minus sign (U+2212) for loss and + for gain. Whole numbers show as they are, others to one decimal (22.8, 11.1).
- Colours: damage white-cream, damage taken red, heal green, bonus damage gold, absorbed damage light blue.
- The number pops in, rises about 0.9 m over 1 s and fades. Numbers on the same spot stack upward so they stay readable.
- Three levels, a player setting: **Off**, **Key** (the default: hits, heals, big events) and **All** (adds per-second zone ticks and burn ticks).
- Values come from the hero rework entry, never from the lab. In the game the number shown is the server's real value for that event.
- Examples at Key: basic hits (Ember 22, Brand 31, Bastion 29, Quarry 21, Tide 20, Surge 30, Gale 19, Zephyr 18.5), Charge 25, Spike line 30, Freeze 40, Flurry 50, Kindled fury 26.4 gold on a burning enemy (23.1 otherwise, 22 outside the ring), Retribution −20 on Bastion and 8 back to the attacker, Bulwark −16 inside the ring and −20 outside, Lifetide +4, Bloodfire +6, Wellspring +5 each second, Mending wave +150, +123, +117 (Bastion 30%, Quarry 30%, Tide 30% of max HP; the ally outside the range gets none), Tidal guard −24 per hit in light blue (120 absorbed in all).
- At All: Kindle burn −2 every 0.4 s, Inferno −18 per second, zone ticks (Ember 14, Brand 6, Bastion 6, Quarry 6, Tide 3, Surge 4, Gale 9).
- Kindling, Gust and Mist show no numbers by design (they change speed or range, not HP).
- Server cost is none. The numbers are client-only, drawn from server events.

**Effect text for the new kinds** (what each looks like, one line each):

- Attacks: a projectile or swing with a hit spark and a damage number. Ranged and melee heroes differ in the shape of the shot, not the colour rule.
- Passives: the trigger is the show. Kindle: a burn ring on the target. Retribution: a flash on Bastion and a red return strike. Shrapnel: a ring at the third bolt, 1.5 m. Lifetide and Bloodfire: a green number over the hero. Shred: warmer glow per stack. Ricochet: a second bolt to a neighbour. Piercing winds: the bolt passes through, the second hit is half.
- Auras: a ground ring of the aura's element colour, and the icon row above allies. Nothing else unless the rule needs a cue.
- Es: each has its own telegraph and a clear end, as the Qs do. See the lab for the shape of each.

**Hand checks to add to the stage list:**

- Turn Numbers to Off, Key and All. Off hides every number. Key stays readable with four heroes fighting. All does not hide the action.
- Stand in two or three auras at once. The icon row matches the count and the icons come and go as you cross the rings.
- Numbers stay readable on Low.

### Added 2026-12-02 (lab v7): crates

JCCJ asked for the crates on 2026-12-02. All eight are in the lab under "Crates". Four are in the game now (Gun, Mortar, Steroids, Flak vest). Four are stage 3d (Rocket launcher, Magnet, Sentry turret, Amphetamines), taken from the 3d spec in NOTES.md. If the lab and the spec disagree on a number, the spec and `shared/tuning.ts` win.

**The crate itself.** An olive box with a yellow-and-black hazard stripe and its label on the sides (GUN, MORTAR, STEROIDS, FLAK, ROCKETS, MAGNET, TURRET, AMPS). A faint gold beam, a soft glow at the base and a gold name tag above. It bobs and turns. It appears with a dust ring and a pop-in over 0.4 s, and stays until someone takes it. On pickup: a gold burst and ring, and the box flies into the hero. The 2.4 s pickup banner and the HUD slot are not in the lab.

| Crate           | Status | What the effect shows                                                                                                                                                                                                                                                                                       | Numbers shown                                                             |
| --------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Gun             | same   | Armed glint, then 30 small yellow tracers, 0.11 s apart, muzzle flash and hit sparks. The empty puff when the ammo ends.                                                                                                                                                                                    | -13 per hit (All); -130 per ten shots (Key)                               |
| Mortar          | same   | A red 2.9 m aiming ring follows the aim. The click marks a point. Three shells land 1.1, 1.42 and 1.74 s later, each up to 1.6 m off the mark: its own pulsing red ring, a glow falling in the last 0.55 s, then a blast with a 2.9 m ring, shake and a scorch mark. Enemies are knocked back.              | -90 per enemy per shell                                                   |
| Steroids        | same   | A green pulse on the ground, green sparks and plus signs rising.                                                                                                                                                                                                                                            | +40% of max HP (Tide: +156)                                               |
| Flak vest       | same   | A grey, translucent plate shell around the hero for 8 s, seen by everyone. Hits flash it. In the last 1.2 s it blinks, then it bursts at 8 s.                                                                                                                                                               | -4 per hit while it holds, -10 after (a 10-damage hit, for the demo only) |
| Rocket launcher | new    | Armed like the gun. 3 rockets, 0.5 s apart, 20 m/s: a pale core and a grey smoke trail. Each bursts on the first enemy it touches. The fireball is a small shell burst with a light shake, and its ground ring runs out to the full 3 m so the edge matches the damage.                                     | -60 to every enemy within 3 m, knockback 9 m/s                            |
| Magnet          | new    | R arms it. A click within 1.5 m of a target, up to 15 m away, pulls it at 14 m/s on a pale cyan line. An enemy is pulled to the hero and stunned during the pull and 1 s after (stars). A crate flies into the slot. A downed teammate is dragged along the ground, with faint green pulses for the revive. | none                                                                      |
| Sentry turret   | new    | The Adventurers crossbow on a 0.8 m post at scale 1.2. It rises with a dust ring, turns to the nearest enemy within 10 m, and fires ice-blue bolts 5 times a second for 15 s. A ring in the owner's colour runs down the 15 s. It ends with a smoke puff.                                                   | -8 per bolt (All); -40 per second (Key); numbers belong to the owner      |
| Amphetamines    | new    | +30% walking speed for 8 s, self only. A second use resets to 8 s. A lime pulse on use, speed streaks, afterimages, and a lime ring at the feet that counts down.                                                                                                                                           | none                                                                      |

**Rules for the crate effects**

- The Rocket launcher's ring and the Mortar's ring show the real damage radius (3 m and 2.9 m). The edge is the contract.
- The Magnet pulls only what is under the click, in the spec's order: a downed teammate, then a crate, then an enemy. The boss is immune.
- The Sentry turret cannot be attacked and is not solid. Its damage is credited to the owner, and each hit makes the enemy turn on the owner. A new turret replaces the player's old one (the old one is removed at once), and it keeps shooting while the owner is down until its 15 s are up.
- A rocket bursts on the first enemy, an obstacle or the citadel wall, or at 18 m if it touches nothing. A magnet click that catches nothing leaves the magnet armed. Going down ends Amphetamines.
- Dashes, blinks and Charge are not sped up by Amphetamines. Its slot frees at once, and the HUD shows "Amphetamines N s" on the same line as the Flak vest.
- All of these are drawn from server events. The pull, the shells, the rockets and the bolts are not guessed by the client.

**For JCCJ to confirm**

1. **Amphetamines look:** the spec sets only the numbers. The lime pulse, streaks, afterimages and ring are a proposal.
2. **Rocket blast size:** a small fireball with a 3 m ring, or a fireball as large as the damage radius?
3. **Flak vest numbers:** -4 and -10 assume a 10-damage hit. Use a real skeleton hit.
4. **Flak vest blink:** the blink in its last 1.2 s is a proposal.
5. **Gun and Mortar animation:** the lab uses placeholder clips. The game uses the one-handed ranged clip for the Gun and a throw clip for the Mortar.
6. **Crate names on the tags:** Rocket launcher, Magnet, Sentry turret and Amphetamines come from JCCJ's own words. Confirm the names the HUD should show.
7. **Turret size:** at the Overview camera it is small and the post is hard to see. Check it at the game's camera.

**Hand checks to add to the stage list**

- All eight crates on the map at once: each is told apart by its label and name tag from across the ring.
- Take a crate: the burst, the box flying in and the banner all land within a second.
- Magnet: an enemy, a crate and a downed teammate, each pulled in turn. The line is visible, and the boss is not moved.
- Rocket: the ring matches the real 3 m. Three rockets at once on a crowd stay readable on Low.
- Sentry turret: the ring counts down in the owner's colour, and a second turret from another player is told apart by ring colour.
- Amphetamines: a second use visibly resets the ring.

## 2026-12-02: Stage H2 build notes (Phase 4, hero rework: passives and auras)

Planned in plan mode; JCCJ's answers: **Shred multiplies** (it is a personal passive, outside the team-bonus sum); **Kindling, Piercing winds and Sapping bolts work on basic attacks only** (bolts and melee swings), and a bolt's passive runs on its first hit only; **Shred stacks are per Gale, one target** (switching resets); **Prospector multiplies kill XP only**. Tests first (seen failing: 20 of 28 server tests and the shared file), then the code.

### What changed

- **Names and numbers** (`shared/heroes.ts`, `shared/tuning.ts`): Heat to **Kindling** (5 m), Fury to **Kindled fury** (+20% to a burning enemy, +5% to others), Steadfast to **Retribution** (40% reflect), Bulwark 0.85 to 0.8, Undertow to **Sapping bolts** (0.8 for 2 s), Wellspring 3 to 5 HP/s, Tailwind to **Shred** (+10% a stack, 3 stacks, 3 s), Gust 1.1 to 1.15, Heavy bolts to **Shrapnel** (every 3rd hit, 50% in 1.5 m), Quicksand to **Prospector** (7 m, +25% kill XP), Mist 1.1 to 1.2, Farsight to **Piercing winds** (50% through the first enemy). `HERO_LEVEL_FIELDS` lists every new percentage (amount, or bonus for the multipliers: Bulwark, Sapping, Gust, Mist); radii, windows and counts stay. Level 2 and 3 values read through `heroKit` as before (Retribution 46%, 52%; Prospector 28.75%, 32.5%; Kindled fury 23% and 26% on a burning enemy; Piercing 57.5%, 65%).
- **Aura bits** (`shared/types.ts`): `fury` is now `kindledFury` (8), `farsight` is `piercing` (32), and two bits are new: `kindling` 64 and `prospector` 128. The low byte is now full; the level bytes still fit the uint32, so **`HeroState.auras` and the schema are unchanged**. No new message or input; `gateFrame` is untouched, so no regression test was added (nothing crosses the LAN boundary differently).
- **Allies only** (`auraMask` in `shared/rules/auras.ts`): Bulwark, Kindling and Kindled fury skip a source that is the target itself. A second Bastion still gives the first one Bulwark.
- **Rule 3** (`shared/rules/bonuses.ts`, `addBonuses`; `damageEnemy` takes a `bonus`): Kindled fury and Rockfall's +20% now add (+40% together, not +44%). The level factor and Shred multiply outside the sum. Reductions still multiply.
- **Rule 5** (`qCooldownRate` in `shared/rules/auras.ts`): the Q cooldown runs at `min(Mist, cooldown / zone duration)`, so Ember's 5 s Q is 4.2 s with Mist at any level. The E cooldown runs at plain Mist. The cap is in shared code; **the client prediction only predicts the E cooldown (Mist), so it needed no change.**
- **Retribution** (`hitHero` in `server/src/sim/world.ts` takes the attacker): 40% (at Bastion's level) of the hit **before any reduction** goes back through `damageEnemy` with `over = true` (no aggro), credited to Bastion. It works from a swing, the assassin's dash, the boss slam and an enemy bolt (`shooterOf`), and even when a shield or Stone skin takes the hit. Steadfast's flat 15% is gone from `damageTaken`; Stone skin stays.
- **Sapping bolts:** `sapT`/`sapMul` on the enemy (no `ENEMY_FX` bit: all eight are used). The factor is applied where the enemy's damage is made: a swing and the assassin's dash at the hit, a slam at the hit, and a bolt **when it is fired** (so a bolt already in the air keeps its damage).
- **Shrapnel:** the splash is `splashFrac` of the bolt's damage to the other risen enemies within `splashRadius` of the one hit, credited to Quarry as non-aggro damage (`over = true`), no passives on the splash. The knockback of Heavy bolts is gone.
- **Prospector:** in the kill grant, the killer's own aura mask of that tick (Quarry or a hero within 7 m of a standing Quarry) multiplies the kill XP. Combo, revive, heal and soak XP and the catch-up rule are unchanged.
- **Kindling:** on a basic hit by an ally in a standing Ember's 5 m, the enemy's one burn slot is set to Ember's Kindle burn at the aura's level, credited to the hitter (a new burn replaces the old). Ember keeps her own Kindle; the bolt's Ricochet jump and a Piercing winds second hit do not burn again.
- **Kindled fury** is read **before** that hit's Kindling burn (an enemy burning from earlier counts as burning). A bolt carries the numbers from its fire time (`furyBurn`, `furyOther`, `kindleDps`, `kindleSec`, `pierce` on `SimProjectile`); a swing reads them per enemy. Brand himself gets none of it, and Ricochet's jump bolt gets no fury (it is a new bolt without the numbers).
- **Piercing winds:** the bolt's owner's mask at fire time. On the first hit the bolt goes on with `ignoreUid` set to that enemy, at `pierceFrac` of the damage, once; an obstacle, a shieldbearer's block or the end of its range stops it. The second hit runs no passive. The gun, rockets and turret never pierce.
- **Shred** (`shredHit` in `shared/rules/abilities.ts`; `SimHero.shred`): a swing's **target is the nearest enemy among those it hits**; only it gets the stacks (the others take the plain damage), and the bonus is the stacks before this swing: 19, 20.9, 22.8, 24.7 and then 24.7 (the lab's sequence). A different target or 3 s without a hit starts over. Reset with the other kit effects on a hero switch.
- **Removed:** Heat and Quicksand's enemy-side machinery (`heatLevel`, `quicksandLevel`, `inHeat`, `inQuicksand`, `e.heated`, `e.quicksand`), the bolt slot of `strongestSlow` (now zone slow and Stone ward), Farsight's range factor and its aim-assist reach (`assistRange` has no multiplier any more; `client/src/game.ts` follows), Tailwind's count, the level argument of `damageTaken`.
- **Client:** names and card text only (`client/src/hud/cards.ts` passive and aura rows, the chips in `hud/auras.ts` in bit order with Kindling and Prospector last, the ring style names in `render/auras.ts`; the ring art is unchanged, only renamed). **No new ring looks, icon rows or numbers:** those are the visual-effects entry's work for later stages.

### Tests

- New, seen failing first: `tests/unit/shared/auras4.test.ts` (starting values, the level list, bits and allies-only, each aura's factor, rule 3, rule 5) and `tests/unit/server/passives4.test.ts` (28 tests in a stepped World).
- Moved to the new numbers or names, nothing silenced: `shared/{abilities,auras,auras2d,citadel3b,heroes2c,levels,pickups}`, `server/{auras,citadel3a,enemies1e,heroes,heroes2c,stats}`, `client/{auras,cards,levels}`, `integration/{auras,run1e}` (a lone Bastion has no Bulwark now, so Ann stands only under Bo's Wellspring), `e2e/{auras,heroes}`. Tests of removed behaviour (Heat, Quicksand, Farsight, Heavy bolts, Tailwind, Undertow's slow, Steadfast) were deleted or rewritten for the new kit.
- **Fingerprints re-pinned on purpose** (headers note the old values): `normal3j` field 550191797 / 5 / 233 to 284936322 / 5 / 220 and gates 6875635 / 5 / 225 to 163995080 / 5 / 231; `citadel3jPin` field -541139030 / 4 / 144 to 878886070 / 4 / 145, gates 513258237 / 4 / 122 to 90686348 / 4 / 129, coil 941014957 / 3 / 78 to 54651596 / 3 / 85. **On the Open field in normal mode the two bots (Ember, Bastion) now fall inside the 3 minutes** (`wiped`; before: `timeout`): `normal3j` pins the result per map.

### Results

- `npm test`: **2383 passed, 3 skipped, 1 todo** (H1: 2353; 30 more tests). Typecheck and ESLint clean. **Prettier fails on `visual-effects-notes.md` only:** it is the untracked source file I could not delete (see below); the same text is in this file, formatted.
- **Playwright** (mains power): the full suite, **63 passed** (14.9 min).
- **Sim** (`npm run sim -- --players 1,4,8 --seeds 5`, Open field, normal mode, report only, targets paused): 1 bot median wave 5, 0/5 wins (H1: wave 6); 4 bots median wave 10, 4/5 wins, median win 9.4 min (H1: 2/5, 9.5 min); 8 bots median wave 10, 5/5, 11.3 min (the same as H1). Kindling and Kindled fury help the 4-bot teams; the 1-bot run is a wave shorter without Heat.
- **Load test smoke** (3 min, Open field, 7 bots): tick p95 3.15 + patch 0.8 = **4.0 ms** (budget 10; H1: 3.6 ms); 7/7 bots; 39 kB/s per client on average, peak 46.6.
- **Docker check (JCCJ, 2026-12-03):** `bash tools/docker-check.sh` passed. Stage H2 is closed.

### Still open

- **Hand checks:** do the eight heroes still feel different (H1's check, plus the passives); Retribution against a crowd (the dealt numbers over Bastion); is Kindling too strong with fast attackers (Gale, Gust and a burn on every hit); Shred's stacks in real play; Prospector's XP pace (the entry says to try 15% if levels come too fast); is Piercing winds visible without its look (the effect work is the visual stage's).
- **Sapping bolts, Shred and Prospector have no visible cue yet.** The numbers and the aura icons wait for the visual stage; the icon row can read the existing `auras` mask (the two new bits are in it).
- The deferred hand checks (Open items) wait as before. Next in Phase 4: **H3** (Qs and Es: Flame step, Flashpoint, Tidal pool, Cyclone, Storm cell, Wind wall; the live Area band test switches on there). Phase 3's next item is still security audit 5.
- **Untracked source files:** `hero-rework.md` and `visual-effects-notes.md` were copies of entries now in this file; deleted at JCCJ's call, 2026-12-03.

## 2026-12-03: Combos by element, the ultimate ladder and the boss (worked out by JCCJ with Claude on claude.ai)

Append at the end of NOTES.md, after the hero-rework entry of 2026-12-02. It changes the combo rules (slices 1c.1 and 1c.2), the ultimates' numbers and cooldown, and how the boss reacts to ultimates. **Phase 3's scope stays frozen, so this is Phase 4 work,** next to the hero rework (H1 and H2 are built; H3 and H4 are not). **The ultimate part (section 3) fits H4:** H4 can build Freeze, Inferno and Flurry straight to the numbers here, Meteor's new numbers with them, the cap at 280 and the cooldown at 105 s. The combo part becomes new Phase 4 stages after H4. **JCCJ decides, and when it is built** (he builds only once he says so). Checked against NOTES.md as of 2026-12-03 (after H2), not against the code: every number is a starting value for `shared/tuning.ts`. It relies on the hero-rework entry (zone-power rates in `TUNING.zones.power`, and Freeze, Inferno, Flurry and Rampart as the new ultimates).

### How to use this entry (for the planning session in plan mode)

1. Read it and diff it against `shared/rules/combos.ts`, `server/src/sim/zones.ts` and `combos.ts`, and `shared/rules/ultimates.ts`.
2. Critique it: silent failures, tick cost, bad inputs, anything that needs a new message (none is expected).
3. Ask JCCJ about the open points at the end, then split into stages (a suggested split is at the end), tests first.

### 1. Combos are element-based (JCCJ, 2026-12-03)

- **The combo depends only on the two zones' elements,** never on which heroes cast them. Fire + water is always Steam burst. This **replaces** the rule that the shape follows the heroes' styles (line, burst, zone).
- **Any two zones of different owners can fuse,** including two zones of the same element. **Removed:** "different elements" in the fuse check, and the test "two same-element zones never combo". Duplicate heroes are allowed in a team ("duplicates stack"), so Ember + Ember can combo.
- **This replaces the standing decision** "Combos keep their rule for all 8 heroes (different elements and different owners; the two styles set the shape)". The "a player disconnecting changes nothing" part stays.
- **Unchanged fuse rules:** centres at most 5.7 m apart, the older zone at most 1.6 s old on the sim clock, different owners, neither zone already fused, a new zone fuses with the oldest eligible one (ties to the lowest uid), three zones in one tick make one combo, the fuse centre is the midpoint.
- **The source zones fade in 0.3 s and their effects do not carry into the combo.** So Quarry's +20%, Bastion's stun, Brand's Flashpoint bursts and the other reworked Q effects stop when they fade. A combo's value depends only on its element pair.
- **Two kinds:**
  - **Cross-element** (6 pairs): the two elements react, with one clear effect (blind, root, push, pull or burn).
  - **Signature** (4 cases, same element): the element at full strength, with more damage and several extras. It needs two casters of one element, so it is the narrower setup and is priced higher.
- **Renames:** the fire+fire and earth+earth combos are **Conflagration** and **Landslide**, because Inferno is Brand's ultimate and Quake is an existing ability. Deluge and Cyclone are free.

### 2. The ten combos (fixed shape per pair, values per enemy for the whole duration)

Rates are the hero-rework zone-power rates: stun, root, blind or freeze 10 per second; slow % × seconds × 10; damage-taken bonus % × 40 dps × duration; push or pull 5 per metre up to 3 m (15); healing 1 point per HP for one ally.

| Pair          | Combo         | Shape                                                             | Effect                                                                            | Value                  |
| ------------- | ------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------- |
| Fire + water  | Steam burst   | Ring burst, 0.9 s                                                 | 65 damage, blind 4 s                                                              | 65 + 40 = **105**      |
| Earth + fire  | Magma         | Zone, 5 s                                                         | Burns 24 dps (was 32, 160 per enemy)                                              | **120**                |
| Air + fire    | Firestorm     | Zone, 5 s, drifts toward the nearest enemy within 12 m at 2.6 m/s | 22 dps (was 28)                                                                   | **110**                |
| Earth + water | Mud           | Zone, 5 s                                                         | Rooted while inside, 12 dps                                                       | 60 + 50 = **110**      |
| Air + water   | Squall        | Line, 3.6 s                                                       | 26 dps, push along the line                                                       | 93.6 + 15 = **109**    |
| Air + earth   | Dust devil    | Zone, 5 s                                                         | 19 dps, pull                                                                      | 95 + 15 = **110**      |
| Fire + fire   | Conflagration | Zone, 5 s                                                         | 28 dps; enemies that die inside burst and chain (the bursts are not in the value) | **140**                |
| Earth + earth | Landslide     | Zone, 5 s                                                         | 12 dps, stun 2 s, +30% damage taken for 5 s                                       | 60 + 20 + 60 = **140** |
| Water + water | Deluge        | Zone, 5 s                                                         | 11 dps, heals allies inside 12 HP/s, enemies slowed 50%                           | 55 + 60 + 25 = **140** |
| Air + air     | Cyclone       | Zone, 5 s                                                         | 25 dps, pull                                                                      | 125 + 15 = **140**     |

- **Shapes and sizes are as built:** the fused zone is a 5.2 m disc; the line is 13 × 3.2 m; the burst is a ring band growing to 6.2 m in 0.45 s. Other numbers already built (blind held 3 s in a zone, push 26 m/s² along the line, and so on) stay unless a row above changes them.
- **Budget:** a cross-element combo is at least 1.5× the best solo Q (Brand, 67.2), so at least 100. A signature is 140.
- **The reward is the area, not the per-enemy value.** The fused zone is about three times the area of a 3 m Q, and two Qs together already deal about 110 to 125 per enemy, so a combo is roughly break-even per enemy. JCCJ chose to keep it that way (2026-12-03): more enemies hit, plus an effect a Q doesn't have.
- **Damage-taken bonuses add** (team bonuses add), with no cap: Landslide's +30% on top of Quarry's +20% and Freeze's +50% makes +100%. See open point 3.
- **Rockfall ×1.2, kill credit, XP, the end-screen counts and the damage numbers are unchanged.** Combos still skip enemies that are still rising, and ultimates carry no element and never fuse.

### 3. The ladder: Q < combo << ultimate (JCCJ, 2026-12-03)

| Tier                | Per-enemy value | How often               |
| ------------------- | --------------- | ----------------------- |
| Q                   | 50 to 67        | Every 5 s               |
| Cross-element combo | 105 to 120      | Whenever two Qs line up |
| Signature combo     | 140             | Same                    |
| Damage ultimate     | up to **280**   | Every **105 s**         |

- **The old rule "an ultimate shouldn't out-damage a well-timed combo" is deleted.** The reference line about a zone combo at 160 per enemy goes with it.
- **Ultimate cap:** 140 → **280** per enemy. `ULTIMATE_VALUE_CAP` in `shared/rules/ultimates.ts` (H1) and its test in `shared/zonePower.test.ts`. Ultimates don't scale with level (a standing decision), so the cap holds at every level.
- **Ultimate cooldown:** 90 s → **105 s** (`uCd`). It changes the standing decision on ultimates and, once built, CLAUDE.md's controls line ("Space ultimate (level 3, every 90 s)"). The unlock at level 3 is unchanged. **Mist still doesn't speed up ultimates** (decided again on 2026-12-03), and Jet stream still doesn't reset them.
- **Four damage ultimates are rescaled.** The others (Rampart, Fortress, High tide, Jet stream) are unchanged.

| Ultimate | Hero  | New spec                                                                                                                                  | Value                   |
| -------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Meteor   | Ember | Aim within 11 m, 1.5 s mark, radius 5 m, knockback as now. Impact **220** (was 140), then enemies burn **10 dps for 4 s** (Kindle's burn) | 220 + 40 = **260**      |
| Inferno  | Brand | Ring 5 m, 6 s, follows him, as now. **33 dps** (was 18) plus **10 dps** burn (was 4). Bloodfire still heals only from his own axe hits    | 198 + 60 = **258**      |
| Freeze   | Surge | 7 m, **80** damage on the cast (was 40), frozen **6 s** (was 5), **+50%** damage taken for 6 s (was +20%)                                 | 80 + 60 + 120 = **260** |
| Flurry   | Gale  | 5 s, 8 m, a strike every 0.3 s, as now. **85** per strike (was 50), each enemy struck up to **3 times** (was 2)                           | **255**                 |

### 4. The boss

- **Unchanged:** the boss is immune to stun, blind, root and knockback, and ignores zone pulls and pushes. It takes damage, burns, slows, taunt, damage-taken bonuses and damage reduction. Q, E and combos keep the immunity.
- **New, ultimates only:** stun, root, blind and freeze from an ultimate **work on the boss at half duration**. After any such control the boss **can't be controlled again by an ultimate for 10 s**. Displacement (knockback, pull, push) stays ignored. In practice only Freeze changes: the boss is frozen 3 s and slowed 50% for the other 3 s.
- **Not adopted (JCCJ, 2026-12-03):** turning ignored control into damage (so the boss simply loses that value), multiplying ultimate damage on the boss by the player factor, and a stagger that interrupts the slam wind-up.
- **What the boss ignores now:** Steam burst loses its blind (40 of 105), Mud its root (50 of 110), Landslide its stun (20 of 140), and Squall, Dust devil and Cyclone their 15. Bastion's 1 s stun (10 of 65.2) is lost too.
- **Scale:** the first boss has about 15,000 HP at 4 players and 30,500 at 8 (3,500 × the player factor 1 + 1.1 × (players − 1), before level growth), so a 260 ultimate is under 2% and under 1% of it. Accepted for now (JCCJ left out multiplying ultimate damage on the boss by the player factor); see the bot re-run below.

### 5. Visuals (drafted in the Effects Lab, version 8, 2026-12-03)

The game still uses the Phase 1 look-test shapes for combos. The Effects Lab (version 8, a "Combos" group) plays all ten, each with two casters, the gold cue, the fuse and the popup; build to match it once JCCJ has looked. The looks:

- **Steam burst:** a white ring in 0.45 s and a rising steam cloud; blinded enemies glow white.
- **Magma:** an orange-black pool, slow bubbles, embers lifting.
- **Firestorm:** a fire cyclone drifting toward the horde, leaving an ember trail.
- **Mud:** a thick brown pool with bubbles; rooted enemies get brown rings.
- **Squall:** a rain-and-wind line with streaks along the push.
- **Dust devil:** a swirling dust funnel, grit spiralling inward.
- **Conflagration:** a red-white pool with a flame column; each death throws a small burst and chains.
- **Landslide:** pulsing cracked-ground rings, jumping rocks, an amber weak-point mark while +30% is active.
- **Deluge:** a cyan pool with raindrops, a green ring on allies and a blue drag on enemy feet.
- **Cyclone:** a tall white-blue funnel; enemies spiral in, then are thrown out.

The signatures look clearly bigger and brighter than the cross-element combos. The existing cues stay: the gold pulse ring, "Q now: <name>", the popup, the fuse flash and the shake. The four rescaled ultimates need their effects reworked to match the new numbers (Meteor's burn, Freeze's longer freeze, and so on); the lab already has the first drafts of all 48 hero effects.

### What changes in code and tests

- **Rules:** `shared/rules/combos.ts` gets an element-pair table with fixed shapes and the power budget, and the fuse check drops "different elements". `comboFor` and the shape choice stop reading `style`.
- **Tests:** replace "two same-element zones never combo"; pin all 10 pairs; a test that every combo's value is inside its band (cross at least 100, signature 140); the ultimate-cap test at 280; `uCd` 105; Mist still not applying to ultimates; the boss half-duration and 10 s lockout for an ultimate; the boss still immune for Q, E and combos.
- **Server:** the signature combo effects (death bursts, a heal, a stun, a damage-taken bonus) use existing mechanics; none needs a new message.
- **Bots:** their combo logic reads all-pairs. A bot run should compare before and after.

### Open points (all settled by JCCJ, 2026-12-03)

1. **Conflagration's death bursts: settled** (JCCJ, 2026-12-03): Flashpoint's rule exactly, one code path: 15 damage in 2 m, at most 3 deep, at most 6 bursts per second per combo. Not in the 140.
2. **Landslide's shape: settled** (JCCJ, 2026-12-03): a 5 s zone, like the other three signatures.
3. **Damage-taken stacking: settled, no cap** (JCCJ, 2026-12-03). Team bonuses keep adding (Freeze +50%, Landslide +30%, Rockfall +20%, Kindled fury +20% on a burning enemy: up to +120%). A cap on the sum wouldn't be a hard ceiling anyway, since the level factor and Shred multiply outside it. Watch it in the sim and hand checks; a cap is a one-line change later.
4. **Ultimates and levels (settled by the standing decision):** ultimates don't scale with level, so the hero-rework line "levels scale every ultimate alike" doesn't apply. Nothing to decide; listed so the planning session doesn't reopen it.
5. **The 10 s lockout: settled** (JCCJ, 2026-12-03): it starts when the control ends, so the boss always has 10 s free between ultimate controls (Freeze: 3 s frozen, then 10 s).
6. **Meteor at 220: settled, accepted** (JCCJ, 2026-12-03). On wave 9 (HP ×1.96) it kills everything but brutes (about 382) and shieldbearers (about 314; ultimates ignore the shield), and collapses a revenant (about 216) whose remains the burn finishes. In endless it stops one-shotting the rest from about wave 12.
7. **Freeze's +50% on the boss: settled** (JCCJ, 2026-12-03): it applies for the full 6 s. Damage-taken bonuses aren't on the immune list, and only control is halved.
8. **Run length: settled** (JCCJ, 2026-12-03): keep 105 s. The sim report gains **ultimates cast per hero per run** and **the minute level 3 is reached**, so the number is checked.
9. **Bots: settled** (JCCJ, 2026-12-03): run the 1/4/8-bot sim (5 seeds) before and after each stage (H4, the combo stages, the Mortar Mage's M1) and record the change in its build notes. After H2: 4 bots 4/5 wins, 8 bots 5/5. The targets stay paused; any retune is JCCJ's call.

### Suggested stages (tests first)

- **C1:** combo rules, the element-pair table and the renames.
- **C2:** the six cross-element numbers and the four signature effects.
- **C3, folded into H4:** the ladder (cap 280, cooldown 105) and the four ultimates at their new numbers.
- **C4:** the boss rules for ultimate control and the lockout.
- **C5:** visuals (lab first, then the game).

## 2026-12-03: The Mortar Mage, an area-damage enemy (worked out by JCCJ with Claude on claude.ai)

Append at the end of NOTES.md, after the combos and ultimates entry of 2026-12-03. It adds a tenth enemy kind that hits an area from beyond every hero's basic-attack range. **Phase 3's scope stays frozen, so this is Phase 4 work** (like the hero rework, H1 to H4). **JCCJ decides where it goes in Phase 4, and when it is built** (he builds only once he says so). Checked against NOTES.md as of 2026-12-03 (after H2), not against the code: every number is a starting value for `shared/tuning.ts`.

### How to use this entry (for the planning session in plan mode)

1. Read it and diff it against `shared/tuning.ts` (`enemies`, `waves.table`, `client.enemies.tints`), `ENEMY_KINDS`, `shared/rules/enemies3h.ts` and `enemies3i.ts` (`isShooter`, `keepsDistance`) and the bots' chase ranges in `brain.ts`.
2. Critique it: silent failures, tick cost, bad inputs, anything that needs a new message (none is expected; the lob's mark needs syncing, see "Server").
3. Ask JCCJ about the open points at the end, then split into stages (a suggested split is at the end), tests first.

### Why this enemy (JCCJ, 2026-12-03)

- The Bone King's slam is the only area attack today. Holding the point, zones and combos all reward heroes standing together, and nothing punishes it.
- **Chosen: artillery** (option A) over an exploder (option B, a fused rusher that detonates). A punishes clumping and standing still with a readable ground mark, and reuses machinery that exists (the shooters' standoff, the archer's locked aim, the boss's telegraph, Meteor's marks, bots stepping out of a slam). B is close to the "bomber" JCCJ didn't pick on 2026-11-29, overlaps with rushers, favours ranged heroes and sets off oddly with pulls and pack kills. **B is kept as a possible later type.**
- **Name: Mortar Mage.** The kind is `mortarMage`, appended to `ENEMY_KINDS` as index 9, so synced indices don't change (the unknown-index tests move to 10). Its projectile is a **lob** in the code, so nothing mixes with the Mortar crate's `shellImpactSec` and `shellLanded` rules.

### Where it sits among the shooters

| Kind            | HP (base) | Keeps     | Backs off inside | Reach    | Attack                                   |
| --------------- | --------- | --------- | ---------------- | -------- | ---------------------------------------- |
| Mage (ranged)   | 39        | about 9 m | 6 m              | 12 m     | slow bolt you can dodge                  |
| Archer          | 36        | 12 m      | 8 m              | 15 m     | 0.8 s aim, fast straight bolt, 14 damage |
| Bone priest     | 60        | 10 m      | 7 m              | —        | heals and raises                         |
| **Mortar Mage** | **60**    | **16 m**  | **12 m**         | **18 m** | **a lob on a 2.5 m area**                |

It outranges the Mage (JCCJ's ask) and the archer, and every hero's basic attack (Quarry 14.5, Zephyr 13.5, Tide 12.5, Ember 11; melee about 2 to 3 m).

### The Mortar Mage

|             | Value                                                                                                                                                                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HP          | **60** base (JCCJ kept 60 over 45 on 2026-12-03: at 45 it dies too often to stray splash). It grows +12% of base per level like every kind, and its level is the wave number: about 82 on wave 4 and 118 on wave 9                                                                                                       |
| Model       | **The existing Skeleton Mage file, tinted soot or charcoal (about `0x6b6058`) with a fiery orange-red eye glow** (`TUNING.client.enemies.tints`). The model budget is at 3.49 of 3.5 MB, and the bone priest is already the Mage tinted pale violet; a tint adds no bytes, a new prop would need JCCJ to raise the limit |
| Speed       | 1.6, like the priest (the Mage's own is in `shared/tuning.ts`), ±10% like every kind                                                                                                                                                                                                                                     |
| Standoff    | Moves toward the heroes until the nearest standing hero is within **16 m**, then holds. Backs off at normal speed if a hero comes within **12 m**                                                                                                                                                                        |
| Fire rate   | Every **5 s**                                                                                                                                                                                                                                                                                                            |
| Cast        | **0.5 s** (the Mage's cast pose); the target spot locks at the start, like the archer's aim                                                                                                                                                                                                                              |
| Slow window | **25% speed during the cast and for 1.5 s after** (2 s of each 5 s cycle), its own behaviour, not a status. A hero slow on top still works                                                                                                                                                                               |
| Lob reach   | The mark can be placed up to **18 m** away                                                                                                                                                                                                                                                                               |
| Mark        | Lands **1.5 s** after it is placed                                                                                                                                                                                                                                                                                       |
| Area        | **2.5 m radius, 22 damage** base to every standing hero inside, with the same +5% per level step as other kinds' hits (about 25 on wave 4, 31 on wave 9)                                                                                                                                                                 |
| XP          | 3 for a kill (as the priest, also 60 HP)                                                                                                                                                                                                                                                                                 |
| Cap         | Counts toward the 120 enemy cap                                                                                                                                                                                                                                                                                          |

**The cost of killing it:** heroes move 4.8 to 6.4 m/s and skeletons 1.3 to 2.6, so a Mortar Mage that backs off can't outrun anyone. Closing 16 m at about 4 m/s net takes 3 to 4 s, so a charging hero takes one lob and usually reaches it before the second. The slow window lets a hero who times the run to the shot gain about 4 m. The real price is time away from the hold, plus the ring's drain when it stands past the ring (20 m on Open field and Three gates, 30 m on the ×1.5 Citadel maps, the drain ring at 26.6 m on The Coil). When the heroes hold near the centre, it often stands inside the ring and the chase is free of drain.

### The lob

- **Targeting:** the spot covering the **most standing heroes** (ties go to the nearest hero), at their positions when the cast starts, with no leading. Moving always works, and clumping costs.
- **Downed heroes are never targeted and never hit** (enemies never damage downed heroes, a standing rule). **A standing hero reviving one can be hit:** they can step out and abort, or take the hit and finish the revive (JCCJ, 2026-12-03).
- **Damage** goes through `hitHero` like any enemy hit: Fortress ×0.3, Bulwark, flak, Tidal guard's shield and the other reductions all apply. It never hurts enemies.
- **It arcs over everything:** like the Mortar crate's shells, a lob passes obstacles, the citadel, Wind wall, Rampart's pillars and Stone ward (they block bolts, and a lob isn't a bolt).
- **Disruption:** a stun, blind or freeze during the 0.5 s cast cancels the lob, and the cooldown still starts (as the archer's aim and the priest's pulse). Root does not cancel it. **Once the mark is down, the lob lands** whatever happens to the caster.
- **No stacked marks:** a mark is never placed within 2.5 m of a live mark; the next-best spot is taken instead.
- **Pool:** 16 lob slots. A full pool refuses the cast without starting the cooldown.

### Behaviour with the 3g to 3l rules

- **Formations:** it keeps its own 16 m (`keepsDistance`) and is not an `isShooter` for the formation rule; at 16 m it is already behind the anchors.
- **Hunting the downed:** it never hunts (as the priest). It keeps its standoff; its lob targeting already ignores the downed and can hit the reviver.
- **Citadel mode and The Coil:** its lob targets heroes only, never the citadel (as the priest never hits it). On the lane maps it walks the roads like the others and stops at its standoff once a hero is within 16 m. Aggro and the threat radius change nothing for it, since it never closes to melee.
- **End of a wave:** with 3 or fewer enemies alive, it walks in to 8 m and keeps lobbing.
- **The bone priest** can raise a dead Mortar Mage like any kind but the boss.

### Waves (replace Mages, so totals don't grow)

The current rows (after 3i) per player, ranged column only, and the agreed rule of moving some Mages to Mortar Mages from wave 4:

| Wave         | Mages now | Mages + Mortar Mages | At 4 players | At 8 players |
| ------------ | --------- | -------------------- | ------------ | ------------ |
| 4            | 4         | 3 + **1**            | 5            | 9            |
| 5            | 4         | 3 + **1**            | 5            | 9            |
| 6            | 4         | 3 + **1**            | 5            | 9            |
| 7            | 5         | 4 + **1**            | 5            | 9            |
| 8            | 5         | 4 + **1**            | 5            | 9            |
| 9            | 8         | 7 + **1**            | 5            | 9            |
| 10 (escorts) | 3         | 2 + **1**            | 5            | 9            |

- The player factor is now 1 + 1.1 × (players − 1), so 4.3 at 4 players and 8.7 at 8, and each kind rounds up on its own. **1 per player on every wave (JCCJ, 2026-12-03):** the first table, with 2 per player on waves 7 to 9, gave 18 at 8 players once the real factor was applied.
- **Endless mode:** a quarter of the Mage row, rounded up.
- Wave 4 is one wave after Mages first appear.

**Pressure, for reference:** one Mortar Mage is about 4.4 dps on a clump (22 every 5 s, before the level step). Five (4 players) are about 22 dps and nine (8 players) about 40, if nobody moves.

### Client

- **Mark:** a **red** ground ring at 2.5 m with a fill that closes over 1.5 s. Red matches the archer's red aim line (red means an enemy attack is coming) and can't be mistaken for Meteor's orange mark or the gold combo cue.
- **Lob:** an arc from the Mortar Mage to the mark, then an impact puff and a small shake for heroes inside.
- **Caster tell:** the Mage's cast pose with a red glow during the cast and slow window.
- **Sound:** synthesized, like every sound since 2026-11-26.
- **Lab:** drafted in the Effects Lab, version 8 (a "Mortar Mage" group: cast and lob, no stacked marks, cancel and dead caster, revive under fire), with the real Skeleton Mage model, tinted. Build to match it once JCCJ has looked.

### Server

- A new kind and tuning block (`TUNING.enemies.mortarMage`); the cast as a new state or the existing `casting`, with its own speed multiplier for the cast and the slow window.
- A lob pool like `UltPool` (Meteor marks). Each lob's centre and landing time reach the client, as Meteor's marks do; reuse that sync if it fits, otherwise one small synced list. No new message.
- The targeting search covers standing heroes only: at most 8 × 8 distance checks per cast.

### Bots

- **They step out of a mark** the way they step out of the slam today.
- **Melee bots chase Mortar Mages out to ring + 18 m** (mages + 8, archers and priests + 12). The 3i sim stalled on a lone priest held just past its chase range; a Mortar Mage at 16 m would do the same with a shorter leash.
- **Load room mix:** it joins the 3 : 1 mix with damage 0, so it still lobs.
- Measure the damage bots take from lobs and the 1, 4 and 8-bot results (after H2: 4 bots 4/5 wins, 8 bots 5/5; the targets are still paused).

### Tests (written first)

- Standoff at 16 m, backing off inside 12 m, and the 25% slow window.
- Targeting: the most standing heroes, ties to the nearest, downed heroes never chosen, the spot locked at the cast's start.
- Damage: every standing hero within 2.5 m, through `hitHero`; downed heroes untouched; a reviver hit; enemies untouched; the level step.
- A lob passes an obstacle, the citadel, Wind wall and a Rampart pillar.
- Disruption: a stun, blind or freeze in the cast cancels it and starts the cooldown; root doesn't; a mark already placed lands after its caster dies.
- The pool: refusal when full, no cooldown started.
- Wave rows for waves 4 to 10 and endless; `ENEMY_KINDS` index 9; the unknown index at 10.
- Citadel mode: it never targets the citadel.
- Bots: the chase range and stepping out of a mark.
- A 3-minute load run on the worst case (Three gates, Citadel, 8 turrets), then the 15-minute one.

### Open points (all settled by JCCJ, 2026-12-03; the planning session confirms the code facts)

1. **Counts: settled** (1 per player on every wave, JCCJ 2026-12-03).
2. **No stacked marks: settled** (JCCJ, 2026-12-03): a Mortar Mage never places its mark within 2.5 m of a live mark; it takes the next-best spot (the next most heroes), else the nearest hero. At most 16 extra distance checks per cast.
3. **The last enemies: settled** (JCCJ, 2026-12-03): when 3 or fewer enemies are alive, it drops its standoff and walks in to 8 m, still lobbing. Only the Mortar Mage; the lone-priest chore stays with the 3i hand check.
4. **The level step: settled** (JCCJ, 2026-12-03): the lob uses the same +5% per level step as other enemies' hits (capped at ×2): about 25 on wave 4 and 31 on wave 9. The planning session confirms the step in the code.
5. **The tint and eye glow: settled** (JCCJ, 2026-12-03): a soot or charcoal body (about `0x6b6058`) with a fiery orange-red eye glow, redder than the archer's amber and brighter than the assassin's. Checked in the Effects Lab next to the Mage and the priest first.
6. **Lob sync: settled** (JCCJ, 2026-12-03): follow the archer's precedent (share an existing synced mark list with a `look` field if its shape fits, else one small synced list; no new message). **The client detects a landing as Meteor's marks do** ("a mark only goes by landing"), **not with the Mortar crate's `shellLanded` rule**, which missed landings on a slow page and may explain a known test flake.

### Suggested stages (tests first)

- **M1 server:** the kind, behaviour, lob pool, targeting, damage, disruption, waves and bots.
- **M2 client:** the mark, lob, impact, tell and tint (lab draft first).

## 2026-12-03: Security audit 5 (Phase 3 and Phase 4 H1/H2)

Checklist `audits/audit-5.md` (committed `0e22afe`), run as a cold subagent with only that file (the same deviation as audits 1–4), report `audits/audit-5-findings.md`. Scope: stages 3a–3l and H1, H2 (not the combo rework, the Mortar Mage, H3 or H4: unbuilt). Nothing in the repo was changed by the audit.

- **Result:** no high or medium findings; all 21 items PASS apart from two LOW. Phases 3 and 4 broke nothing from audits 1–4. `guard.ts` is unchanged since audit 4 and no route was added.
- **C1 (LOW):** `ws` 8.22.1 has advisory GHSA-37g9-w4hg-h9qr (unbounded automatic pong replies, fixed in 8.23.0); `npm audit --omit=dev` fails. One stalled socket pinging grew server memory 114 → 150 MB; the stalled-reader drop (`HoldRoom.ts:747`) then cut it. A slower sender under that drop was not tried. Proposed fix: bump `ws`, a lock-file config test, and `npm audit --omit=dev --audit-level=high` in `tools/docker-check.sh`.
- **C2 (LOW, test gap):** `tests/regression/obstacle-touch.test.ts` (audit 4 B1) covers only Open field with the citadel off. B1 itself holds on all six map/citadel combinations (0 pass-throughs in about 57,000 resting starts). Proposed fix: extend the test to all maps and both citadel flags.
- **Also checked:** full suite 2383 passed in a copy; live production server with no debug flags (debug messages closed, host-only messages refused, Host/Origin and `/api/lan` guards hold, path traversal 404); crafted-move fuzz on all maps (0 NaN, 0 off-map, 0 inside solids); 20-minute endless run with 8 turrets (enemy cap 120, corpses 64, tick p95 1.6 ms); 3-minute load test on The Coil with the citadel on and 8 turrets: p95 7.5 + 0.85 ms patch, 43 kB/s per client.
- **For JCCJ (needs root or a browser, not run):** Playwright, `docker ps` and `docker inspect`, `ufw status` (commands in findings item 19). Audit 3's A2 (the host laptop's open ports with ufw off) is unchanged; the game-night checklist covers it.
- **Method notes for the next audit:** give the repo copy its own `node_modules` (a symlink resolves the workspace links into the real repo); `@colyseus/testing`'s `boot()` ignores the port when given a `Server`, so the copy's default port had to be patched.
- **Decisions:** JCCJ approved recording the audit (2026-12-03). **C1 and C2 fixes are pending**: they need their own session, in plan mode, regression tests first.

## 2026-12-03: Audit 5 fixes built (C1 and C2)

Planned in plan mode, tests first; JCCJ approved the plan. No game code changed.

- **C2:** `tests/regression/obstacle-touch.test.ts` now runs on Open field, Three gates and The Coil, citadel on and off (`mapLayout` + `obstaclesFor`, that map's ring). Maps with more than 20 solids try every 6 degrees, the others every degree. Proof it bites: with the audit-4 B1 line in `hitT` (`shared/rules/obstacles.ts`) removed for one scratch run, the "stops on the near side" test failed on all six map/citadel combinations; the line was restored (`git checkout`).
- **C1:** `ws` bumped to 8.23.1 (`^8.23.1` in `package.json`, devDependencies; production gets it through `@colyseus/ws-transport`, whose range is `^8.19.0`). The lock diff touches only `ws`. Release notes for 8.23.0 and 8.23.1 checked: the fix adds a `maxPendingAutoPongs` option and the rest are bug fixes; no breaking change. New `tests/unit/tools/deps.test.ts` (lock file at 8.23.0 or later, `package.json` range, and `tools/docker-check.sh` contains the audit line). `tools/docker-check.sh` now runs `npm audit --omit=dev --audit-level=high` first: a high advisory fails it; an unreachable registry (offline) only prints WARN, so a venue check still works. `npm audit --omit=dev` now reports 0 vulnerabilities.
- **Skipped (JCCJ may overrule):** the optional ping-flood regression test (RSS growth is flaky; the version test closes the advisory).
- **Results:** `npm test` 2396 passed, 3 skipped, 1 todo (a first run failed on port 2568 because two test runs overlapped; rerun alone was clean); typecheck and lint clean; Playwright 63/63; load smoke (3 min, Open field): p95 tick 2.85 + patch 0.8 = 3.7 ms, 8/8 bots, 42.9 kB/s average, 46.7 max.
- **Docker check (JCCJ, 2026-12-03):** `bash tools/docker-check.sh` passed, including the new audit line. **Audit 5 is closed.** Still for JCCJ from the audit: Playwright on the host was run here; `docker ps`/`inspect` and `ufw status` need root (findings item 19). Next: H3 (Qs and Es) on JCCJ's call; a later delta check covers H3, H4, the combos and the Mortar Mage.

## 2026-12-03: Stage H3 build notes (Phase 4, hero rework: Qs and Es)

Planned in plan mode, tests first. JCCJ's answers: **visuals are split** (H3 = rules and simple cues; the full eight Q looks are a new stage, **H3v**); the **flame trail** is a 1.2 m strip that lasts 2 s; **Flame step passes The Coil's rock rows** (outer walls still stop it); **Wind wall's +25% is for hero basic bolts only** (their Ricochet and pierce hits too; not the gun, rockets, turret or Firebolt).

### What changed

- **Tidal pool:** 30 on the cast and a 6 m push straight away from Tide (knockback velocity, stops at solids; the boss takes the damage only), then 3 dps for 4.2 s, no slow. **Cyclone** 9 dps. **Storm cell** (zone id `storm`, was Updraft): a strike of 8.5 every 0.7 s, 6 in all, arcing to up to 2 others within 2 m for half; it avoids the last target only while another enemy is inside, so a lone enemy takes 51; its own random stream. **Flashpoint** (zone id `flashpoint`, was Scorch): a death inside bursts for 15 within 2 m, 3 deep at most, 6 a second per cast; a revenant's collapse is not a death; run at the end of the tick, no recursion.
- **Flame step:** passes enemies, columns, rocks, rows and the citadel; not an outer wall; lands on the nearest clear spot back along the line (shared by the server and prediction). It leaves the burning strip (Kindle's burn at Ember's level).
- **Wind wall:** as before, plus the bolt bonus (added to the other team bonuses) and a 40% slow for 1.5 s on enemies that step through (the boss too). The old zone slow fields became the wall slow.
- **Area** is now on the entry's table for all 8, and the live band test is on.
- **New server-to-client message `fx`** (`shared/rules/fx.ts`): bursts, strikes, arcs, the push and the trail, broadcast only when there are any, at most 400 numbers a tick. **A deviation:** the hero entry expected no new message; the visual entry requires hits drawn from server events. Clients send nothing new.
- **Client:** names, card text, ids; Storm cell's particles are a dark cloud; simple particle cues for the events (`render/h3Fx.ts`).

### Deviations from the plan

- **Wind wall does not scale with level** (the plan said the bonus would): the standing rule is that every E stays at level 1.
- **No separate mark on the wall** for boosted bolts; it waits for the visual work.
- **Audit regression changed on purpose** (`tests/regression/obstacle-touch.test.ts`): dashes keep audit 4 B1's rule; a Flame step is now checked for "never inside a solid, never through an outer wall".

### Side effect to judge

- **Tidal pool's push runs on the cast, before any combo forms,** so a Tide combo (Mud, for one) can find its enemies already thrown out of the area. The Mud root test sets the push to 0. For JCCJ and the combo rework.

### Tests and results

- New, seen failing first: `shared/qe5`, `server/qe5`, `client/h3Fx`; `regression/fx-from-client`. Updated to the new behaviour: the zone-name and zone-number tests, the Flame step tests (client citadel and prediction, `map2b`), the Mud test, two browser specs' ids.
- `normal3j` field re-pinned 284936322/5/220 (wiped) → 226119408/6/247 (timeout); gates and `citadel3jPin` unchanged.
- `npm test` 2431 passed, 3 skipped; typecheck and lint clean. Playwright: 61 of 63 on the full run (the two failures were old zone ids in `heroes2c.spec`), then `heroes2c` 7/7; the full suite was not run again after that fix.
- Sim (5 seeds, report only). 4 bots: before 4/5 wins, median win 9.4 min; after 4/5, 9.5 min. 8 bots: before 5/5, 11.3 min; after 5/5, 11.0 min. 1 bot after: median wave 5, 0/5 (H2 recorded median wave 5; this session's "before" line for 1 bot was cut off).
- Load smoke, 3 min: Open field p95 2.85 + 0.8 = 3.7 ms, 40.9 kB/s avg; The Coil with citadel and turrets 7.6 + 0.8 = 8.4 ms, 42.2 kB/s avg (budget 10).

### Still open

- **Docker check:** passed, run by JCCJ (recorded 2026-12-04).
- **Hand checks:** Flame step through rocks and rows; whether the Tidal push helps or scatters; Flashpoint chains and Storm strikes readable on Low; Wind wall at several aim angles; do the 8 heroes still feel different.
- **Next:** H3v (the eight Q looks, Effects Lab v7), then H4 (ultimates), on JCCJ's call.

## 2026-12-04: Stage H3v planning (Phase 4: the eight Q looks)

Planned in plan mode. Scope: the eight Q zone looks from "Visual effects direction" (Effects Lab v7). Not E, ultimate, combo, crate, attack, passive or aura visuals; no new setting; no rule change. JCCJ's answers:

- **Timing: the impact plays on the cast,** when the server hits; the shrinking tick ring plays over it (the lab waits 0.35 s first).
- **Particles: the spec's 1.0 / 0.6 / 0.25 (minimum 1) for the Q looks only.** Other particles keep `fxScale`.
- In the approved plan: stun stars and Rockfall chevrons follow the server's status bits; `FX.push` gains the caster's position (server-to-client only); four point lights created once (dark on Low).

## 2026-12-04: Stage H3v build notes (Phase 4: the eight Q looks)

### What changed

- **The eight Q zones have their own looks** (`client/src/render/qLooks/`: `timeline`, `zoneLook`, `marks`, `lights`, `textures`; colours in `render/palette.ts`; numbers in `TUNING.client.qLooks`). All share an edge ring on the real radius, a tick ring and a shrinking telegraph ring; the impact plays on the cast.
- **Marks** from the server: stars while an enemy is stunned (any stun), a chevron while it is vulnerable (as well as the old violet status glow); an orange or red glow inside Fire zone or Flashpoint; enemies inside Cyclone turn (drawing only).
- **Events:** Storm strikes and arcs are jagged bolts with a flash; Flashpoint bursts flash and shake; the Tidal push draws a wave, chevrons and spray.
- **`FX.push` now carries `(x, z, casterX, casterZ)`** (was `(x, z)`). Server-to-client only; clients send nothing new.
- **Removed:** the old zone disc and its animation (`zoneAnim`, `TUNING.client.zoneFx`, `zoneOpacity`) and their tests. The gold combo ring stays (`ZoneCue`).

### Deviations from the plan and the visual entry

- **Storm cloud lighter than the lab** (opacity 0.4, sprites 3.2 m): at the lab's strength it hid the hero and the enemies under it at the game camera.
- **Light count:** the four effect lights come on top of the hold point's brazier light, so five in all (the entry says at most four). On Low the four are removed.
- The Q sounds, the E visuals and the floating-number rules are untouched.

### Tests and results

- New, seen failing first: `client/qLooks`, the push cases in `client/h3Fx` and `server/qe5`; `client/zoneFx` rewritten for the new motions. `e2e/qLooks` (12): each Q's parts, stars and chevrons, no page errors. A `starsSeen` debug counter was added (a stun can pass between polls on a slow machine).
- `npm test` 2447 passed, 3 skipped; typecheck and lint clean. Playwright full run: 74 of 75 (the stars test cast before the skeletons arrived; fixed, then the two mark tests passed three runs in a row; the full suite was not run again).
- Load smoke, 3 min: Open field p95 3.2 + 0.8 = 4.0 ms, 37.9 kB/s avg; The Coil with citadel and turrets 7.55 + 0.85 = 8.4 ms, 42.5 kB/s avg (budget 10). No sim run (no rule change).
- **Frame cost, headless software rendering only:** Low unchanged (about 5 fps both before and after); **Medium about 18% slower with no zone on screen** (3.98 → 3.25 fps), most likely the four point lights. Not measured on a real GPU.

### Still open

- **Docker check:** passed (2026-12-04).
- **Hand checks:** each Q at High, Medium and Low; the eight told apart in one second; the edge shows where it works; two and four zones at once; frame rate on the host laptop on Medium (if it costs too much: lights on High only); the Storm cloud's strength; Gale's bright edge and funnel; stars readable over a stunned skeleton.
- **Next:** H4 (ultimates), on JCCJ's call.

## 2026-12-04: Ember's aura damages enemies again

Planned in plan mode, tests first. JCCJ asked for the damage effect **in addition to** Kindling; this changes the 2026-12-02 decision "Aura Kindling (replaces Heat)". JCCJ's answers: **3 damage/s within 5 m** (Kindling's radius) and **it scales with level** (3, 3.45, 3.9).

- **Rules (as Heat worked):** every risen, targetable enemy within 5 m of a standing Ember, the boss too; on top of a burn; once per enemy (the highest-level Ember counts and gets the credit and kills); no aggro; it is not a "burn" for Bloodfire or Kindled fury; enemies inside show the burning glow.
- **Code:** `aura.dps` in `shared/tuning.ts` and the level fields; `heatLevel` in `shared/rules/auras.ts`; `stepBurns` and the `heated` flag on the server; the card and HUD aura line ("Aura: Kindling · within 5 m enemies take 3/s; ally hits burn 4/s for 2 s"). No new message, input or schema field; ring art unchanged.
- **Tests moved:** `auraOff` also zeroes `dps`; the Ember tuning, level-field and aura-line pins; the normal and Citadel fingerprints re-pinned (old values in each file's header).
- **Results:** `npm test` 2457 passed, 3 skipped (one earlier run had a single failure that was not captured and did not recur); typecheck and lint clean. Playwright full run 74 of 75: the column-slide test in `map2b` got too few frames because the longer aura line wrapped the HUD further. The line was shortened and that test then passed 6 of 6; the full suite was not rerun after it. The test has little margin on this machine in software rendering.
- **Sim** (5 seeds, Open field, report only): 1 bot median wave 5, 0/5; 4 bots median wave 10, 3/5, median win 9.1 min (after H3: 4/5, 9.5 min); 8 bots 5/5, 11.0 min (after H3: the same).
- **Docker check:** passed (JCCJ, 2026-12-04), covering H3v too.
- **Open:** hand checks: is Ember too strong with both effects, and are the many "-1" numbers acceptable.

## 2026-12-04: Stage H4a build notes (Phase 4: the ultimate ladder, Meteor, Inferno, Freeze)

Planned in plan mode, tests first (seen failing: 20 of 24 new tests).

### JCCJ's answers (2026-12-04)

- **H4 is split:** H4a (this stage), H4b (Flurry, Rampart), then H4v (ultimate visuals).
- **The boss rule (stage C4) is built with Freeze.**
- **Strongest burn wins,** for all burns.
- **Inferno's burn ends with the ultimate:** at most 258; an enemy that leaves burns until the 6 s are over.
- **A Freeze on a locked-out boss** deals its damage, gives +50% for 6 s and **slows it 50% for 6 s**.
- **For H4b: Rampart pillars are fully solid, like columns** (heroes, hero shots, aim assist, dashes). Still to ask at H4b's planning: placement (pillars can seal a Three gates gate or a 3.2 m Coil lane), the client predictor, and Flurry's targeting, untouchable rules and camera.

### What changed

- **Cap 280, cooldown 105 s.** Values: Meteor 260 (220 + burn 10/s for 4 s), Inferno 258 (33 dps + 10/s burn, 5 m ring on Brand, 6 s), Freeze 260 (80 damage within 7 m, frozen 6 s, +50% damage taken 6 s).
- **Rampage and Maelstrom are gone** (with Rampage's faster swings and heal, and Maelstrom's pull).
- **Burns:** one `ignite` for every source; a weaker burn can't replace a running one, and an equal one never shortens it.
- **Freeze** has its own timers and its own bonus slot, so +50% adds to Rockfall's +20%. It cancels wind-ups, aims, dash tells and (on the boss) a slam. Knockback and pulls still move a frozen skeleton.
- **Boss:** frozen 3 s, slowed 50% for the other 3 s, lockout 10 s from the freeze's end. Summons still happen. Until H4b the boss stays immune to Earthquake.
- **Client:** names, card text, "every 105 s", sound ids (same recipes), Inferno's edge ring and sparks, burst sizes for Inferno and Freeze. No schema change, no new message or input.
- **Sim report:** ultimates per hero per run and the minute level 3 is reached.
- **Fingerprints re-pinned on purpose:** Three gates normal and Open field Citadel (waves and kills unchanged; old values in the file headers).

### Results

- `npm test` 2474 passed, 3 skipped; typecheck, ESLint and Prettier clean.
- **Playwright** (mains power): 73 of 75. `map2b`'s column walk (a known flake) failed, also on a copy of the previous commit. `crates3d` rockets failed in the full run and once alone, then passed 3 of 4 repeats; it passed once on the previous commit. The load average was about 12 (a browser tab on one core), and both tests are frame-timed. The cause of the rockets failure is not confirmed.
- **In the browser:** Ember, Brand and Surge cast at level 3 with no page errors; Inferno's ring seen. Freeze's stars and chevrons were not seen on a surviving enemy (the cast killed the wave 2 rushers).
- **Sim** (5 seeds, Open field, report only), before and after: 1 bot median wave 5, 0/5, both. 4 bots 3/5 both, median win 9.1 to 9.5 min, ultimates per run 15 to 13. 8 bots 5/5 both, 11.0 to 10.7 min, ultimates 36 to 33. Level 3 at minute 3.0 to 2.9 (4 bots) and 3.2 (8 bots).
- **Load smoke** (3 min): Open field p95 tick 1.8 + patch 0.55 = 2.4 ms, 41.8 kB/s avg; The Coil with citadel and turrets 3.1 + 0.5 = 3.6 ms, 43 kB/s (budget 10).

### Still open

- **Docker check:** passed (JCCJ, 2026-12-04). Stage H4a is closed.
- **Hand checks:** do Meteor, Inferno and Freeze feel right at the new numbers; is Inferno's ring clear on Low; can you see that skeletons are frozen with only stars and chevrons; is 105 s right.
- **H4v:** the frozen look needs a status bit, and all 8 `ENEMY_FX` bits are used (a wider `fx` would be a schema change).

## 2026-12-04: Stage H4b planning (Phase 4: Flurry and Rampart)

Planned in plan mode; JCCJ approved the plan.

### JCCJ's answers (2026-12-04)

- **Rampart:** a solid wall of six touching pillars (r 1.2 m); **sealing gates, lanes and gaps is allowed;** cast within 11 m, pillars rise 0.12 s apart and are solid after 0.4 s, units in the way are pushed out; solid like columns (melee and the slam unchanged); enemies, the boss too, walk round an open end and wait when both ends are sealed.
- **Flurry:** 8 m from the cast point, Gale returns there; fewest strikes, then nearest; a pure cutscene (no actions but the flare; no enemy damage, drain, targeting, body blocking or pickups); strikes are ultimate damage, not basic hits; never through an outer wall; **Gale's Close camera holds on the cast point** (option A).

### Defaults taken (JCCJ approved the plan with them)

- **Rampart:** arc radius 6 m, centres 2.4 m apart, centred on the aim, bulging away from Quarry (aim on Quarry: their facing); all six always rise, overlapping solids if need be; all fall 10 s after the cast, also if Quarry goes down or leaves; zones, mortar, Spike line and Flame step pass; a road point under a pillar counts as reached.
- **Flurry:** strikes at 0.3 to 4.8 s (16), return at 5.0 s; stands beside the target at the nearest clear spot, waits when there is none; each Gale counts their own 3 per enemy; the boss is strikeable; enemies drop taunt and aggro; no auras given or got, heals still land; still counts as standing; a dash or magnet pull ends at the cast, armed crates and timers carry on; a disconnect doesn't stop it.
- **Both:** bots cast Flurry at 4 weighted enemies within 8 m, Rampart at 8 within 11 m (3 m short of the pack), and walk round pillars; simple cues only (the looks are H4v); no new message or input.

## 2026-12-04: Stage H4b build notes (Phase 4: Flurry and Rampart)

### What changed

- **Hurricane and Earthquake are gone.** Gale has Flurry (85 per strike, 3 per enemy: 255), Quarry has Rampart (no damage: value 0).
- **New rules:** `shared/rules/rampart.ts` (arc, rise times, the way round) and `flurry.ts` (target pick).
- **Rampart on the server:** one entry per pillar in the ultimate pool (`cap` 16 to 64; a cast with fewer than 6 free is refused). The solid lists are rebuilt only when a pillar rises or falls.
- **Flurry on the server:** the hero is `away`; targeting, auras, crates and damage skip them.
- **Client:** pillars block prediction and aim assist; nothing is predicted during Flurry; ground ring then stone cylinder per pillar; a streak per blink and a ring on the return point. The Hurricane spin and gusts are removed.
- **Synced additions:** `flurryX`, `flurryZ` on heroes; `solid`, `group` on placed ultimates. No new message or input.

### Deviations and choices made while building

- **Push-out:** touching and overlapping pillars break the one-pass assumption, so `pushOutOfObstacles` repeats (up to 12 passes) when a pillar was touched. Without pillars it behaves as before.
- **Flurry's blinks** are sent as `FX.flurry` in the existing `fx` message.
- **`group` is synced** (not in the plan's list): bots need it to walk round one wall at a time.
- **Detour:** line checks use a radius 0.06 m slimmer, or a unit resting on a pillar (the boss) never saw a clear way.
- **Tests changed:** the boss walk-round test uses speed 4, not 2. **At real speed the boss may not get round before the wall falls** (the way round is about 22 m; the pillars are solid for about 9 s). Old ultimate tests that used Quarry's stun to detect a cast now count pillars.
- **Tests were written before the code but not run against the old code,** so they were not "seen failing".
- **Quarry's cast burst** shrank from 20 m to 6 m (shake 1 to 0.6); Gale's grew to 8 m.

### Results

- `npm test` 2523 passed, 3 skipped; typecheck, ESLint and Prettier clean. No fingerprints re-pinned.
- **Playwright** (mains power): 76 of 76.
- **Tick** (a temporary bench, 120 enemies, 8 walls): worst p95 2.9 ms (Three gates).
- **Load smoke** (3 min, 8 bots): Open field p95 4.3 ms, The Coil 8.5 ms (budget 10). **No bot cast a Rampart in either** (both stayed on wave 1), so walls under load are covered by the bench only.
- **Sim** (5 seeds, Open field, report only), before and after: 1 bot median wave 5, 0/5, both. 4 bots 3/5 both, median win 9.5 to 8.6 min, ultimates per run 13 to 12. 8 bots 5/5 both, 10.7 min both, ultimates 33 to 32. Quarry and Gale per run: 4 bots 2.0 and 3.5 to 2.7 and 3.5; 8 bots 3.2 and 4.6 to 3.0 and 4.8.
- **Not done:** the plan's try-out by eye of both ultimates on all three maps (Playwright checks state and page errors, not looks). It is in the hand checks.
- **Docker check:** passed (JCCJ, 2026-12-04).

## 2026-12-04: Stage H4v planning (Phase 4: the eight ultimate looks)

Planned in plan mode; JCCJ approved the plan. Scope: the eight ultimate looks from "Visual effects direction" (Effects Lab). Not E, attack, passive, aura, crate or combo visuals, floating-number rules, aura icons, new settings or new sounds. No rule change.

### JCCJ's answers (2026-12-04)

- **All eight in one stage.**
- **Frozen enemies:** `EnemyState.fx` widens to 16 bits with a `frozen` bit.
- **Fortress hit flashes:** a new server event in the existing `fx` message.
- **Screen flash:** Meteor peak 0.5 (the spec says 0.85); Freeze 0.4 and its shatter 0.35, Jet stream 0.3.

### Defaults taken (JCCJ approved the plan with them)

- **Boss under Freeze:** frost on the ground and a blue tint for the freeze and slow, no ice block. The bit is set while frozen or freeze-slowed.
- **Frozen skeletons:** animation stops; the ice block appears as the frost reaches them and shatters when the bit clears or they die.
- **High tide and Jet stream:** the server says who was revived, healed or reset. Jet stream pulses my Q and E slots.
- **Rampart:** pillars sink over 0.8 s after the server removes them.
- **Dome hits:** at most one event per protected hero per 0.2 s.
- **Particles** use the Q looks' factor; **lights** are the four existing ones; shake obeys its setting; the flash has no setting and shows on every tier.
- The generic cast bursts and placeholder meshes go where a new look replaces them.

## 2026-12-05: Stage H4v build notes (Phase 4: the eight ultimate looks)

### What changed

- **The eight ultimates have their own looks:** `client/src/render/ultLooks/` (`timeline`, `ultLooks`) and `render/ults.ts` for the placed ones (Meteor mark, Fortress dome, Rampart pillars). Numbers in `TUNING.client.ultLooks`; reaches from `TUNING.ultimates`. Everything is pooled; frozen skeletons' ice is instanced.
- **Server (looks only):** `EnemyState.fx` is `uint16` with `ENEMY_FX.frozen` (256); `FX` kinds `domeHit`, `revived`, `healed`, `reset`; `fortress.hitFxEverySec` 0.2. No rule change, no new message or input, no fingerprints re-pinned.
- **Screen flash:** `#screen-flash`, under the HUD. **Jet stream** pulses my Q and E slots.
- **Removed:** the generic cast bursts (`ultBurst`, `client.ult.bursts`), the old Inferno and Flurry rings and sparks.

### Deviations and choices made while building

- **`revived`, `healed` and `reset` carry the caster's position** too: the `fx` message arrives before the patch that tells of the cast.
- **No stars over a frozen skeleton** (the ice replaces them). The vulnerable chevrons stay.
- **A skeleton the cast kills shows no ice** (Freeze's 80 damage kills a rusher at once).
- **Cast beat:** every ultimate has a small ring on the caster; Fortress (0.3) and Rampart (0.6) shake.
- **Jet stream's slot pulse** goes to the player whose hero is nearest the reset event.
- **Tuned by eye** from screenshots: weaker frost, stronger Inferno curtain. **By the particle ceilings:** fewer Meteor particles, more Inferno flames.
- **The Playwright spec was written after the code;** the unit tests were seen failing first.

### Results

- `npm test` 2549 passed, 3 skipped, 1 failed: `integration/run1e`, the known flake (it passed alone). Typecheck, ESLint and Prettier clean.
- **Playwright** (mains power): 86 of 86.
- **Live particle peaks at High,** each effect alone (a script, no GPU): Meteor 240 (spec 238), Inferno 150 (spec 167), Freeze with 8 shatters 112, High tide 140, Jet stream 160, Rampart dust 96 (spec 132), Flurry 10, Fortress hits 20 (spec 66).
- **Load smoke** (3 min, 8 bots): Open field p95 tick 3.5 + patch 0.9 = 4.4 ms, 42.6 kB/s avg; The Coil with citadel and turrets 8.05 + 0.9 = 9.0 ms, 42.9 kB/s (budget 10; H4b had 8.5 ms).
- **By eye:** screenshots at Medium in software rendering. Ice was seen with rusher HP raised for that run only. Not judged: Low and High side by side, a real GPU, frame rate, the boss's frost.

### Still open

- **Docker check:** passed (JCCJ, 2026-12-05). Stage H4v is closed. Players must reload: the enemy state's schema changed.
- **Hand checks:** see Open items, H4v.

## 2026-12-05: The reconnect kick fixed

- **Cause:** `hud/join.ts` re-sent the aim-assist setting from `room.onReconnect`. The SDK (0.18.9) calls that listener before it sends the JOIN ack, after `holdDuringHandshake` has stopped holding, so the server cut a still-joining client off as `protocol`. Every automatic reconnect did this.
- **Fix:** `sendAfterReconnect` (`client/src/net/handshake.ts`) runs the listener one microtask later, after the ack. The server's rule is unchanged. Regression in `tests/regression/reconnect-handshake.test.ts`, seen reproducing the kick.
- Closes the open item first seen on 27 Nov and again on 4 Dec. Players must reload.

## 2026-12-05: Joining a run in progress

Replaces BRIEF.md's lobby item 1 ("late joiners wait for the next run").

### JCCJ's answers

- The hero appears right away after the pick, mid-wave or mid-boss.
- Level: the team's lowest, with that level's XP.
- Leaving and joining again: no rule (a dead hero comes back and cooldowns reset).
- Scale everything up with the new player.

### Defaults (approved with the plan)

- Joining works while a run is running, paused too; on the end screen it is refused as before.
- The joiner sees the lobby's hero cards with "Join the fight"; no time limit. The host page shows "choosing a hero".
- The hero appears at its start spot, full HP, empty crate slot, ultimate ready, no spawn protection.
- Level counts every hero in the run, downed and dead included.
- Citadel max and current health and the crate cap grow only when the hero count passes the run's highest.
- A boss already on the field keeps its HP. Without a hero there is no pause or flare. If no hero is left, the run ends (`empty`).
- 8 players, one seat per laptop and the kick cooldown are unchanged. Bots are added in the lobby only.

### Build notes

- `World.joinRun`; the room takes `pick` and `ready` mid-run from a player with no hero only. No new message or route. Match log: `joined`.
- **Deviation from the plan:** the starting level is set directly (no `level` events or `join` cause); the `joined` line carries it.
- Old "late joiner is refused" assertions updated (`lobby`, `reconnect`, `leave-quit`, `f1.spec`).
- **Results:** `npm test` 2559 passed, 3 skipped, 1 failed: `integration/run1e`, the known flake (passed alone). Typecheck and lint clean. Playwright 86 of 86. Load smoke (3 min, The Coil, citadel and turrets): p95 tick 8.2 + patch 0.85 = 9.0 ms, 42.6 kB/s avg.
- **Docker check:** passed (JCCJ, 2026-12-06). The reconnect kick fix and joining a run in progress are closed apart from the hand checks (Open items). Players must reload.

## 2026-12-07: Tick budget

Planned in plan mode; JCCJ's answers (2026-12-06): the 4 Dec server ran on the same laptop as Joey's browser (High); the target is **p95 tick + patch under 10 ms in every 10 s window**, not only over the whole run.

- **Measured first.** In the 4 Dec Coil game (5 players) the tick grew with enemies, about 0.1 ms per enemy (11 to 15 ms at 120). The load test at 114+ enemies cost about 0.06 ms per enemy (worst window 7.9 ms). A CPU profile of the server (5 bots, The Coil, citadel) put about 40% of the busy time in the collision code (`pushOutOfObstacles`, `steerAround`, `pushPass`), `stepEnemies` itself 14%, and `targetFor` 0.6%.
- **Deviation from the plan (JCCJ "ok", 2026-12-07):** lever 1 (staggered enemy decisions) was **not built**: decisions cost 0.6% of the tick, so it would save almost nothing. The collision work was cut instead, with the same answers:
  - `solidsAround` (`shared/rules/obstacles.ts`): a grid of 4 m cells with each cell's solids, in the original order, for reach up to 6 m (longer falls back to `solidsNear`). The Coil's lanes drop from 100 to 260 circles per enemy to a handful.
  - The second push-out pass (walled maps) runs only if the first moved the enemy.
  - Tests first: `tests/unit/shared/solidsAround.test.ts` (push-out and steering equal to `solidsNear`'s on all three maps, citadel on and off); the load test now has a `windows` check (`tools/load/verdict.ts`, 3 tests).
  - Limit: a unit that starts more than about 1 m from a valid position (6 m grid reach minus its own reach) could differ; enemies move about 0.25 m per tick.
- **Results** (The Coil, citadel, 114+ enemies, 5 min, no browser): 5 bots p95 tick + patch 7.3 → **4.3 ms**, worst window 7.9 → **5.2 ms**; 8 bots 4.9 ms, worst 5.3 ms. `npm test` 2577 passed, 3 skipped. Scaling the 4 Dec worst window (15.3 ms) by the same ratio gives about 9 ms: inside the target but thin.
- **Open:** lever 2 (the host's own browser drops to Low and a 30 fps cap) is not built; it needs JCCJ's call after a real game. Hand check (CLAUDE.md status updated 2026-12-07): a real game on The Coil with 5+ players, then read the log for windows over 10 ms, ideally once with the host's browser closed. **Docker check: passed (JCCJ, 2026-12-07).** Hand checks open (Open items, P1a).

## 2026-12-06: A map builder for location-based maps, and the Expedition mode (worked out by JCCJ with Claude on claude.ai)

It records an idea JCCJ wants kept, not a stage plan: a tool that turns a real place into a Crossfire map, and the mode its first map (Panjim, Goa) is for. **Nothing here is scheduled.** Phase 3's scope stays frozen; this would be its own Phase 4 (or later) work, several stages, planned in plan mode when JCCJ says so. Nothing here was checked against the code; every number is a starting value.

### The idea (JCCJ, 2026-12-06)

- A larger map based on a real location, starting with **Panjim, Goa**. Players meet roving enemies on the roads, rescue villagers, and fetch relics from landmarks.
- A **map builder** that takes the name of a location, suggests a base, landmarks and other key places with a role in the game, accepts feedback and changes, and saves the result to a **growing pool of location-based maps**.

### The Expedition mode (decided: option a, JCCJ 2026-12-06)

Today's maps are defences: enemies come to the heroes. An expedition sends the heroes out across the map from a base.

- **Run shape:** a fixed list of objectives across the map, smaller attacks on the base on a timer (so the team can't all leave), about 20 to 25 minutes, then a final defence (a wave or a boss) at the base.
- **Roving patrols:** groups of skeletons walking set routes along the roads.
- **Relics:** at landmarks, often guarded. A hero carries one back to the base, moving slower while carrying it.
- **Rescues, outside only (JCCJ):** no building interiors; all fighting is in the streets, and buildings are solid blocks.
  1. A rescue building is marked (a glow and a minimap icon), with skeletons guarding the street around it.
  2. Once no enemy is within about 12 m of its door for 3 s, the villagers come out.
  3. They walk slowly to the base; enemies, patrols included, go for them. A villager has a little HP and can be healed.
  4. Each villager who reaches the base counts toward the win; each one lost counts against it.
- **Win:** a set number of relics and villagers delivered, then the final defence. **Lose:** the base falls, or everyone is down.
- Options not chosen: waves at the base with optional objectives between them (b); open roaming with no waves and no fixed ending (c).

### The map builder

A developer tool (for example `tools/mapbuilder/`), run at home with internet access. Its output is a map file in the repo, so **the game stays LAN-only**; only the builder fetches anything.

1. **Fetch.** Type a place, pick an area of about 300 × 300 m on a map. The builder pulls **OpenStreetMap** data for it: roads, building footprints, water, parks and named places (places of worship, markets, monuments, museums).
2. **Simplify into game terms.**
   - Roads become the road network the game already uses (`shared/rules/paths.ts`).
   - Buildings become box solids, merged and capped so the tick stays within budget.
   - Water becomes impassable.
   - Hills are not in that data: they are marked by hand and use the Plateau's cliff and ramp rules (one-way cliffs).
3. **Suggest roles,** by simple rules (no AI needed in the tool):
   - **Base:** a large open square near the centre, preferably beside a landmark.
   - **Relic sites:** named landmarks, spread out.
   - **Rescue sites:** dense residential blocks.
   - **Patrol routes:** the main roads.
   - **Spawns:** where the main roads leave the map's edge.
   - **Chokepoints:** bridges.
4. **Review and edit** in a browser page that draws the plan top-down: drag the base, change roles, rename places, delete clutter, move or resize the area. It checks as you go: every objective reachable from the base, sensible distances between objectives, the solid count within budget.
5. **Save** a versioned map file (for example `shared/maps/<slug>.json`) to the pool. The host picks a map from the pool as today.

Claude can review a map's plan with JCCJ on claude.ai before it is saved; the tool itself doesn't depend on that.

### Panjim, the first map (a starting list for JCCJ to correct)

A stylized, compressed slice of central Panjim, not to scale:

| Place                                                 | Role                                                       |
| ----------------------------------------------------- | ---------------------------------------------------------- |
| Church Square (Our Lady of the Immaculate Conception) | The base; its zig-zag stairs work as ramps (Plateau rules) |
| Fontainhas                                            | Narrow lanes and close-packed houses: rescues              |
| The Mandovi riverfront                                | A long open road along the river: the main patrol route    |
| Altinho                                               | The hill: a raised plateau with a relic at the top         |
| Ourem creek                                           | Water with a few bridges: chokepoints between districts    |
| Azad Maidan                                           | A large open square: big fights                            |
| The market                                            | Supplies: crates spawn here                                |

### What makes it hard (for the planning sessions)

1. **Size:** about 300 × 300 m against about 120 m today, roughly 6 times the area, with the same 120-enemy cap. The minimap, the camera (Close and Overview) and objective markers need rethinking.
2. **Box solids:** the physics knows only circles today. Building footprints need boxes (or many circles), on the movement list and the shot list.
3. **Art:** the model budget is at 3.49 of 3.5 MB. Buildings need a generic kit (houses, a church, trees), sized from their footprints, with name labels on landmarks; no look-alike models. Raising the budget is JCCJ's call.
4. **A spread-out team:** revives, crates, auras and combos all assume heroes near each other. Expect rule changes for 8 players spread across a city.
5. **New behaviours:** patrols, rescue groups, villagers, carrying relics, base attacks on a timer.
6. **Tick and network:** more ground and pathing; the 10 ms budget and the 3j levers apply.
7. **Bots:** they need objectives, escort and carrying, or the sim can't test the mode.
8. **Licence:** OpenStreetMap data needs "© OpenStreetMap contributors" in the game's credits, and map files built from it stay under its open data licence (ODbL).

### Suggested order (Claude's recommendation, not yet decided)

Build the builder's fetch, simplify and edit steps first, and make Panjim with them, so the Expedition mode is tested on a real map and no work is thrown away. The suggestion rules and the map pool come after, once Panjim shows which choices matter. (The other way: hand-build Panjim first, the builder later: faster to play, but the work gets redone.)

## 2026-12-06: Playtest feedback, rules and HUD and visuals (worked out by JCCJ with Claude on claude.ai)

JCCJ's feedback from playing, reviewed point by point. **Nothing here was checked against the code;** the planning session reads the code first. It is Phase 4 polish: two stages (below), each planned in plan mode, built only when JCCJ says so.

### Agreed (JCCJ, 2026-12-06)

**Rules**

1. **Revive by standing, no F.** A standing hero within 2 m of a downed hero revives them: 3 s, as holding F did. Walking out of the 2 m pauses the timer (it doesn't reset), as letting go of F does today. **A full death works the same way:** every standing player inside the revive radius for 5 s, no key. F is no longer used; the controls list and CLAUDE.md drop it. Hunting the downed (3g) and the Mortar Mage's lob on a reviver are unchanged: standing next to a body still makes you the target.
2. **The revive indicator goes above the downed hero's head:** a ring of dots facing the camera that fills over the 3 s (5 s for a full death), dimmed while paused. It replaces the ring on the ground.

**HUD**

3. **Bigger damage numbers:** from 14–22 px to about **18–30 px**, big hits larger, plus a **Small / Medium / Large** setting (Medium is the new default). The 2h summing, colours and caps are unchanged.
4. **Every floating HUD panel can be hidden:** a **HUD** section in Settings with a switch per panel (kit bar, XP bar, team list, citadel bar, combo popups, damage numbers, minimap, controls list), remembered per browser like the controls list's choice today. **H** hides or shows all of them.
5. **Role and element beside each name on the main menu:** for example "Ranged · Fire", in the element's colour, in the lobby's player list.
6. **XP to the next level on the XP bar:** text such as "120 / 300 XP"; "Max" at level 3.

**Visuals** (drafted in the Effects Lab first, then built to match)

7. **Spike line (Quarry's E) needs a visual in the game:** the lab's draft: a lane telegraph for 0.5 s, then earth spikes bursting up along the 9 m line, dust, and spikes sinking after about 1.7 s.
8. **Basic-attack projectiles much more distinct:** bigger (about ×1.45), with a white core, a wide pulsing halo in the element's colour and a denser trail, plus the existing impact puffs. Drafted for the four ranged heroes (Ember's fire bolt, Quarry's stone, Tide's water bolt, Zephyr's wind bolt). Enemy bolts stay red, so a hero's bolt never looks like an enemy's.
9. **Green rising plus signs on every heal:** a stronger green (about `0x4dff6e`) and slightly larger. Every heal area shows them: Healing rain, Wellspring, Mending wave, High tide and Deluge (Wellspring had only numbers before). **Only the plus signs change;** the areas keep their element colours (JCCJ).

**Alerts for the citadel and downed heroes** (added by JCCJ later on 2026-12-06; sounds are synthesized, as every sound is since 2026-11-26, until JCCJ picks files)

10. **Citadel under attack.** On top of today's screen-edge marker (3a): the citadel bar flashes red with a small shake on each hit; a red pulse on the citadel model where it is hit; the citadel icon on the minimap pulses red while hits continue. **Sound:** a low horn when an attack starts, at most once every 4 s while hits continue, with a more urgent version below 50% and again below 25% of the citadel's HP.
11. **Downed hero.** A soft pillar of light in the player's colour over the body, visible across the map; a pulsing cross on the minimap; a screen-edge marker (like the citadel's) for teammates who can't see the body; the player's entry in the team list grey with a red cross; the downed player's own screen drained to grey. **Sound:** a short falling sting for everyone, and a heavier one for the player who went down.
12. **Bleed-out countdown: one combined indicator above the head (JCCJ).** An **outer red ring drains** as the bleed-out runs, with the seconds left as a number; the **green revive ring (point 2) fills inside it.** The team list and the edge marker show the same seconds. **Sound:** a heartbeat in the last 5 s that speeds up, loud for the downed player and quiet for teammates nearby; a single low toll on bleeding out.

**Minimap** (added by JCCJ later on 2026-12-06)

13. **Crates on the minimap: one gold icon for every kind (JCCJ chose option a).** A small gold square with a dark outline, apart from heroes' player colours and enemies' red dots. One expanding ring pings when a crate appears. The icon goes when the crate is picked up; a crate pulled by a magnet moves on the minimap as it flies. Both camera modes; it follows the minimap's existing on/off switch. Not chosen: a colour per crate group (too small to read at 180 px, and red would clash with enemy dots).

### Skipped (JCCJ, 2026-12-06)

- **R for the ultimate:** stays Space; R stays the crate.
- **Turret projectiles:** left as they are.
- **Inferno's inner animation:** left as it is.

### Effects Lab

Drafted on 2026-12-06: the four ranged basic attacks (bold), green plus signs on every heal (Wellspring added), and a new **Team** group with **Revive by standing** (walk in, the ring above the head filling, step out and pause, back in, revived). Spike line's draft was already there. **Points 10 to 12 are not drafted in the lab (JCCJ deferred it);** the revive draft shows only the green ring, so P2 adds the red countdown ring around it.

### Suggested stages (tests first)

- **P1, rules and HUD:** revive by standing (and the full death), the indicator above the head, the bigger numbers and their setting, the HUD switches and H, the lobby labels, the XP text; the alerts' HUD, minimap, edge markers, team-list states, the grey screen and all their sounds (points 10 to 12); crates on the minimap (point 13). Tests: revive progress while within 2 m, the pause on leaving, the full death needing every standing player, no F handled; the settings remembered and failing safely without storage; the citadel horn's 4 s limit and its two thresholds; the heartbeat starting 5 s before bleed-out; a crate's minimap icon appearing with its crate and going on pick-up. Bots: they revive by standing next to the body instead of holding F.
- **P2, visuals:** Spike line, the bold bolts, the green plus signs (matching the lab), the citadel's hit pulse, the beacon over a downed hero and the combined countdown and revive indicator. Check fps on Low with 8 players firing.

## 2026-12-06: Maps and modes shortlist (JCCJ with Claude on claude.ai)

A record of the shortlist, so the next planning talk starts from it. Nothing scheduled.

- **Square spiral** (sketched): one sealed road, two full coils (about 278 m), normal enemy speed, hero-only crossings through 1 m walls, citadel on or off, drain only at the map edge. Enemies never leave the road. **Paired with the Holdout mode** (below), since waves that end only on their last enemy would wait on a brute's 3½-minute walk.
- **Plateau** (sketched; next to plan): the citadel on a raised plateau, three ramps that run along the cliff foot and turn once; height drawn, not simulated. Enemies pushed off land stunned **3 s** and walk back to a ramp; **heroes may drop off** (no stun) and climb back by a ramp; one-way cliffs. The boss can't be pushed.
- **Panjim, Expedition:** see the map builder entry.
- **Walled Coil, Tidal flats:** listed; keep or drop to be decided.
- **Modes to plan first:** **Holdout** (enemies stream without waves; survive a time, or as long as you can in Endless) and **Moving hold point** (the hold point moves every few waves, announced a wave ahead).
- **Also ranked high, not yet planned:** Shrines, Portal hunt. **Later:** Escort, Boss rush, Two citadels.
- **Dropped:** Crossroads (too close to Three gates), Mutators, Corruption, Day and night, Barricades, Elemental ground, Graveyard, The Pit, Rolling boulders.
- Sketches: the "Crossfire Map Sketches" artifact on claude.ai.

## 2026-12-07: Execution plan for the decided work (JCCJ with Claude on claude.ai)

The order for everything decided since H2 and not yet built, checked against CLAUDE.md and NOTES.md as of 2026-12-07. **JCCJ approved the order on 2026-12-07.** Each stage is its own session, starts in plan mode, writes tests first, and builds only when JCCJ says go. Each sim run is 5 seeds, report only, before and after, recorded in the stage's build notes.

**Baseline to compare against** (H4a, Open field): 1 bot median wave 5, 0/5; 4 bots 3/5, median win about 9.5 min, 13 ultimates per run; 8 bots 5/5, about 10.7 min, 33 ultimates; level 3 at about minute 3.

### Already built from the 2026-12-03 entries

H4a built the combos entry's section 3 (the ladder: cap 280, 105 s, Meteor, Inferno, Freeze) and section 4 (the boss's half-duration ultimate control and 10 s lockout; it was stage C4). H4b built Flurry and Rampart; H4v the ultimate looks. Stages C3 and C4 are therefore done. Left from that entry: C1, C2 and the combo looks.

### Two decisions for the combo stages (JCCJ, 2026-12-07)

- **The air + air combo is renamed Hurricane** (was Cyclone), because Gale's Q is called Cyclone. Hurricane was Gale's ultimate until H4b; the name is free, but C1 checks for leftover ids, sound recipes and test names, and gives the combo its own id (for example `hurricaneCombo`). The combo itself is unchanged: a 5.2 m zone for 5 s, 25 dps, enemies pulled in and lifted, then thrown out as it ends; value 140.
- **Tidal pool's push and combos** (flagged in H3's notes): the push runs on the cast, before any combo forms, so a Tide combo (Mud, for one) can find its enemies already thrown out. **C1 decides it with JCCJ:** hold the push while the zone can still fuse, or accept it.

### The order

| #     | Stage                                 | What it builds                                                                                                                                                                                                                                                                | Size | Source                           |
| ----- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | -------------------------------- |
| 0     | Housekeeping                          | The tick work's Docker check; one game night for the open hand checks (H3, H3v, Ember's aura, H4a, H4b, H4v, joining a run, tick windows on The Coil with 5+ players); then JCCJ's call on lever 2                                                                            | —    | Open items                       |
| 1     | **P1: rules and HUD**                 | Revive by standing (and full deaths); the revive and bleed-out indicator's logic; the alerts' HUD, minimap, edge markers, team-list states, grey screen and sounds; bigger numbers and their setting; HUD switches and H; lobby role labels; XP text; crates on the minimap   | M    | Playtest entry 1 to 6, 10 to 13  |
| 2     | **C1: combos by element**             | Any two zones of different owners fuse; same element gives the signature; a fixed shape per pair; renames (Conflagration, Landslide, Hurricane); the Tidal pool decision                                                                                                      | M    | Combos entry 1, 2                |
| 3     | **C2: combo numbers and signatures**  | The ten values; Conflagration's death bursts (Flashpoint's rule), Landslide's stun and +30%, Deluge's heal and slow, Hurricane's pull and throw                                                                                                                               | M    | Combos entry 2                   |
| 4     | **M1: Mortar Mage (server)**          | The kind (`ENEMY_KINDS` index 9), lob pool, targeting, no stacked marks, the end-of-wave walk-in, disruption, waves (1 per player from wave 4), bots                                                                                                                          | M    | Mortar Mage entry                |
| 5     | **V1: visuals**                       | Playtest 7 to 9 and 10 to 12's field visuals (Spike line, bold bolts, green plus signs, the citadel's hit pulse, the downed beacon, the combined ring); the ten combo looks; the Mortar Mage's mark, lob, tell and tint. Splits into V1a, V1b, V1c if large, like H3v and H4v | L    | Lab v8 and later; playtest entry |
| 6     | **Plateau**                           | One-way cliffs (each body knows if it is on the plateau), turning ramps, drawn height, the 3 s falling stun, heroes dropping off                                                                                                                                              | L    | Shortlist entry                  |
| 7     | **Holdout mode**                      | Enemies stream without waves; a set time, or Endless                                                                                                                                                                                                                          | M    | Shortlist entry                  |
| 8     | **Square spiral**                     | Sealed walls, enemy-only solids (reusing the Plateau's work), hero-only crossings, two coils; paired with Holdout                                                                                                                                                             | L    | Shortlist entry                  |
| 9     | **Moving hold point**                 | The hold point moves every few waves, announced a wave ahead                                                                                                                                                                                                                  | M    | Shortlist entry                  |
| Later | Map builder, then Panjim (Expedition) | Its own phase                                                                                                                                                                                                                                                                 | —    | Map builder entry                |

Stages 6 to 9 each need a planning talk with JCCJ before their plan-mode session. Still to decide: Tidal flats and the Walled Coil (keep or drop); Shrines and Portal hunt (plan or park).

### Kickoff prompts (paste into a new Claude Code session)

**P1**

```
Plan stage P1 (Phase 4, playtest rules and HUD). Read CLAUDE.md, NOTES.md's Standing decisions and Open items, and "2026-12-06: Playtest feedback", points 1 to 6 and 10 to 13 (point 2's and 12's indicator only as logic and HUD; their field visuals are V1). Revive by standing replaces hold F, full deaths included; bots revive by standing. Plan mode first; tests before code; sim before and after.
```

**C1**

```
Plan stage C1 (Phase 4, combos by element). Read CLAUDE.md, NOTES.md's Standing decisions, "2026-12-03: Combos by element..." sections 1 and 2, and "2026-12-07: Execution plan" (Hurricane replaces Cyclone; the Tidal pool question). Fuse rules, element-pair table, fixed shapes, renames; check for leftover Hurricane ids. Not the numbers (C2) or looks (V1). Plan mode first; tests before code.
```

**C2**

```
Plan stage C2 (Phase 4, combo numbers and signatures). Read the combos entry's section 2 and open points 1 to 3, and C1's build notes. The ten values, the four signature effects, Flashpoint's burst rule for Conflagration, no cap on damage-taken bonuses. Plan mode first; tests before code; sim before and after.
```

**M1**

```
Plan stage M1 (Phase 4, the Mortar Mage, server). Read "2026-12-03: The Mortar Mage" and its settled open points. Kind index 9, lob pool, targeting, no stacked marks, the end-of-wave walk-in, disruption, waves (1 per player from wave 4), bots (chase range ring + 18 m, stepping out of marks). Plan mode first; tests before code; sim and a 3-minute load run before and after.
```

**V1**

```
Plan stage V1 (Phase 4, visuals). Read the playtest entry (points 7 to 12, field visuals), the combos entry section 5, the Mortar Mage entry's Client section, and match the Effects Lab (Combos, Mortar Mage and Team groups, the bold basic attacks, green plus signs). The red countdown ring around the green revive ring is not in the lab. Propose a split into V1a/V1b/V1c if it is large. Plan mode first; check fps on Low.
```

## 2026-12-07: Stage P1 planning (Phase 4, playtest rules and HUD), split into P1a and P1b

Planned in plan mode from "2026-12-06: Playtest feedback".

### JCCJ's answers (2026-12-07)

- **Split (approved):** **P1a** = points 1 to 6 (revive by standing and full deaths, bots, the indicator's logic, bigger numbers and their size setting, the HUD switches and H, lobby role labels, XP text). **P1b** = points 10 to 13 (the citadel and downed alerts and all their sounds, crates on the minimap). Each in its own session.
- **Casting or dashing does not stop a revive.** Standing within the revive radius is all that counts. (Still no revive during a Flurry cutscene, as no actions are allowed there, and none while downed or dead.)
- **Standing near a body in a fight revives it.** Accepted; it pairs with the 3g hunting rule.
- **The `revive` input field is removed** from the input message. A client that has not reloaded is rejected; the game-night tip (reload after an update) covers it.

### Defaults taken

- The radius stays 2 m (`TUNING.revive.radius`), 3 s downed, 5 s full death, progress pauses when out of range. A reviver still works on the nearest body.
- `holdingRevive` becomes `canRevive` (standing and not in a Flurry), set by the world each tick.

## 2026-12-07: Stage P1a build notes (Phase 4: revive by standing, HUD)

Points 1 to 6 of "2026-12-06: Playtest feedback". P1b (points 10 to 13) is next.

### Implementation choices and deviations

- **Revive by standing.** `ReviveHero.holdingRevive` became `canRevive` (standing, not in a Flurry; the world sets it each tick). `stepRevive` and the 3g hunt (`HuntHero`) read it. The radius (2 m), 3 s, 5 s and the pause on leaving are unchanged. Casting and dashing do not stop a revive (JCCJ).
- **The `revive` input field is gone** from `InputMessage`, validation, the client send and the bots. `sanitizeInput` still accepts exactly the known keys, so **a client that has not reloaded is rejected** (kept strict on purpose; test in `validation.test.ts`). I had first thought an old client would still connect; the guard's "exactly the known keys" rule says no, and I left the rule alone.
- **F is gone:** `KeyF` is no longer a game key; the controls list says "Stand next to a fallen teammate to revive them"; banners and the downed panel text changed.
- **Bots** walk to 0.6 of the radius and stop; the hold-F share (`reviveHold`) is removed.
- **Indicator logic:** `client/src/hud/reviveIndicator.ts` (drain, fill, seconds). The status panel's bar uses it. The ring over the head and the red outer ring are V1; the ground arc stays until then.
- **Damage numbers:** 18 to 30 px at Medium (was 14 to 22); `TUNING.client.numbers.sizeScale` small 0.8, medium 1, large 1.25. Setting `numberSize`, a select in Settings.
- **HUD switches:** `hudKit`, `hudXp`, `hudTeam`, `hudCitadel`, `hudCombo` join the existing minimap, damage numbers and controls-list switches (a "HUD panels" group in Settings). **H** hides or shows all eight; the H state is **not saved** (a default I took). Panels hide by a class on `body` and `visibility: hidden`, so the layout and Overview's kit-bar measure stay. The XP bar stays visible when only the kit is hidden. The citadel's under-attack arrow and cue are alerts and are not hidden by the citadel switch (my default).
- **Lobby labels:** "Ranged · Fire" in the element's colour, in the lobby list and the host page's list (`roles.ts`, `roleSpan.ts`).
- **XP text:** "120 / 300 XP" is cumulative XP over the next threshold (the bar's fill is the progress between the two thresholds); "Max" at level 3. The XP bar grew from 3 to 12 px to hold it.
- **`normal3j` re-pinned** (bots now stand next to a body): Open field 438146897 / 6 / 237 → 910879848 / 6 / 240; Three gates unchanged.

### Results

- Tests first: `tests/unit/shared/revive.test.ts` (rewritten), `tests/unit/server/reviveStanding.test.ts`, `tests/unit/client/p1a.test.ts`, `tests/e2e/p1a.spec.ts`; about 30 older tests lost their `revive` input or `holdingRevive`.
- `npm test`: 2602 tests, all passing apart from `integration/run1e`, the known flake (passes alone). Typecheck, ESLint and Prettier clean.
- **Sim, 5 seeds, Open field** (baseline H4a in brackets): 1 bot median wave 5, 0/5 (same); 4 bots 2/5 wins, median win 9.3 min, 9 ultimates a run (3/5, 9.5 min, 13); 8 bots 5/5, 10.9 min, 34 ultimates (5/5, 10.7, 33); level 3 at minute 3.0 to 3.3 (about 3). Four-bot wins moved by one seed of five and its ultimates are lower; sim targets are paused, so nothing fails.
- `npm test` after the last fixes: all green but the known `run1e` flake. Playwright: 87 specs (86 passed in the full run; the one failure, `2a` controls-list collapse, was my CSS hiding the "? Controls" tab, fixed: only H hides the controls list; both specs re-run green). Docker check passed (JCCJ).

## 2026-12-07: Stage P1b planning and build notes (Phase 4: alerts and crates on the minimap)

Points 10 to 13 of "2026-12-06: Playtest feedback". Planned in plan mode, then built.

### JCCJ's answers (2026-12-07)

- The quiet heartbeat for teammates fades with distance. The toll and the falling sting are team-wide.
- The citadel bar's shake follows the camera-shake setting. No new alert-sound switch (M and the volume only).
- The citadel model's pulse, the pillar of light over a body and the ring over the head are **V1**, not P1b (as in the execution plan).

### Implementation choices and deviations

- **Client only.** No server, message or input change, so the guard and `tests/regression/` are untouched. Pure logic is in `client/src/hud/alerts.ts` (`hornTier`, `citadelHorn`, `heartbeatInterval`, `beatDue`, `pulse`, `CrateTracker`); numbers in `TUNING.client.alerts` and `TUNING.client.minimap`.
- **Horn:** three sounds (`citadel.horn`, `.hornUrgent` below 50%, `.hornCritical` below 25%), at most one every 4 s while hits continue; a stronger tier sounds at once.
- **Citadel bar:** a red flash on each hit and a small shake (CSS animation restarted by `CitadelBar.flash`). The minimap's citadel disc pulses red while `markerActive` (1.5 s after a hit). The old screen-edge arrow is unchanged.
- **Downed hero:** the minimap dot keeps the player's colour (dimmed) with a pulsing red cross over it (the plan said "in the player's colour"; the red cross reads as downed at 180 px, and the dot still says who); an edge marker per off-screen downed teammate in their colour with the seconds (`downedMarkers.ts`, the same projection as the citadel's arrow); the team row greyed with a red cross; my own screen grey (`downed-self` on the game root) **only while the run is running** (a solo player's downing ends the run at once).
- **Sounds (placeholders, synthesized):** `downed.self` (heavier, only for the downed player; `downed` stays for the others), `heartbeat` (loud, mine), `heartbeat.mate` (quiet, positional), `bleedout.toll` (team-wide, on downed → dead). The heartbeat runs the last 5 s of the bleed-out, from one beat a second to one every 0.35 s.
- **Deviation:** the teammate's heartbeat uses the standard positional fade (full within 8 m, silent from 30 m, `TUNING.client.sound.near` and `far`), not a separate 25 m rule.
- **The alerts are not hidden by the HUD switches or H** (the same default as the citadel arrow in P1a).
- **Crates on the minimap:** one gold square with a dark outline for every kind, drawn from the synced `crates` map each minimap update (so a magnet-pulled crate moves as it flies), one expanding ring when a crate appears (not for crates already there when the minimap starts or is switched on), gone on pick-up. Follows the minimap switch, both cameras.
- Debug view: `alerts` (bar flashes, horns by tier, grey, markers, heartbeats, crate icons, pings).

### Results

- Tests first: `tests/unit/client/p1b.test.ts` (horn limits and tiers, heartbeat timing, same seconds in the team list and indicator, crate tracker, minimap drawing), `tests/e2e/p1b.spec.ts` (downed: grey screen, team row, heartbeat, back in colour on death; citadel hit flashes the bar and sounds a horn; crate icons match the crates).
- `npm test`: 2624 passed, 3 skipped. Typecheck, ESLint and Prettier clean. Playwright: `p1b` (2), `minimap3l`, `citadel3a`, `p1a`, `2a` pass.
- **Not run:** the sim and the load test (nothing server-side changed). **Not covered by a test:** the edge marker's look and placement (DOM, hand check), the sounds' mix.
- Docker check passed (JCCJ, 2026-12-07).

### Hand checks (JCCJ decides when)

- **P1b** (2026-12-07): the horn's feel (is 4 s right; are the three horns told apart); the bar's flash and shake; the heartbeat's audibility for the downed player and for teammates at 8 to 30 m, and the toll; the grey screen's readability; edge markers with several downed; the red cross and crate squares at 180 px, and the ping; the placeholder sounds (JCCJ names real ones).

## 2026-12-07: Stage V1 planning (Phase 4, visuals): order kept, split into V1a, V1b, V1c

Planned in plan mode. Nothing built.

### JCCJ's answers (2026-12-07)

- **Order kept:** C1, C2 and M1 come before V1, since the combo looks need C1's element-pair shapes and renames, and the Mortar Mage's look needs M1's kind and lob sync. None of V1 is built early.
- **V1 splits into three stages,** each its own session, starting in plan mode, tests first, fps checked on Low with 8 players firing, Docker check after:
  - **V1a:** bold basic bolts (Ember, Quarry, Tide, Zephyr), green rising plus signs on every heal, Spike line.
  - **V1b:** the citadel's red hit pulse, the pillar of light over a downed hero, the combined indicator above the head (outer red ring draining with the seconds, green revive ring filling inside it; the red ring is not in the lab). It replaces the ground arc; the logic is `client/src/hud/reviveIndicator.ts`.
  - **V1c:** the ten combo looks (after C1 and C2), then the Mortar Mage's mark, lob, caster tell and tint (after M1).
- V1a and V1b don't depend on C1 to M1; when to plan them is JCCJ's call.

## 2026-12-07: Stage C1 build notes (Phase 4: combos by element)

Planned in plan mode from "2026-12-03: Combos by element" sections 1 and 2 and the execution plan; JCCJ approved the plan.

### JCCJ's answers (2026-12-07)

- **Tidal pool's push is accepted as it is:** it runs on the cast, before a zone can fuse (the open question from H3). A Tide combo can find its enemies already thrown out. Pinned by a test.
- **The four signatures are ids and shape only in C1:** 5 s zones at the generic `TUNING.combos.dps.other` rate, effect `'none'`. C2 gives them their numbers and extras.

### Implementation choices and deviations

- **Ten combos.** `COMBO_IDS` gains `conflagration`, `landslide`, `deluge` and `hurricaneCombo` (name Hurricane; Gale's Q stays Cyclone). `ComboDef` gets a fixed `shape` and `ComboEffect` gets `'none'`. Colours and "what" lines for the four are placeholders for V1c.
- **Rules.** `comboFor` has no same-element exception; `comboShape(id)` reads the combo's own shape (it no longer takes the heroes' styles); `canFuse` only rejects the same uid, the same owner and fused zones, plus the window and distance. `SimZone.style` is gone (nothing else read it).
- **Shapes changed for two old pairs:** Steam burst is now always a ring burst (was a line for two ranged heroes) and Dust devil a zone (was a burst for two melee heroes); Squall is now always a line.
- **Client:** the combo-ready cue no longer skips a zone of my own element, so a teammate's same-element zone shows "Q now: Conflagration" and so on. The renderer already draws any kind from its shape and colours.
- **Comments** that called the old ultimate "Hurricane" (`client/src/game.ts`, `client/src/net/state.ts`, `server/src/sim/world.ts`) now say Flurry. A test pins that no combo id other than `hurricaneCombo` mentions hurricane or cyclone. No sound recipe names a combo, so nothing else was left over.
- **Bots:** `server/src/bots/brain.ts` has no combo logic; they fuse by chance when their Qs land together. Nothing changed.
- **Standing decision replaced:** "Combos keep their rule for all 8 heroes" (above).
- **Tests that assumed same-element zones never fuse** (two Embers' stacking, two Rockfalls) now set `combos.windowSec` to 0 or -1 so they test the zones alone.

### Results

- Tests first: `tests/unit/shared/combos.test.ts`, `tests/unit/server/combos.test.ts` and `tests/unit/client/combo.test.ts` rewritten for ten pairs and fixed shapes; the integration and e2e combo specs updated for Steam burst's burst shape.
- **Sim, 5 seeds, Open field** (before in brackets, the P1a figures): 1 bot median wave 5, 0/5 (same); 4 bots median wave 10, 3/5 wins, median win 9.3 min, 13 ultimates a run (wave 9, 2/5, 9.3 min, 9); 8 bots 5/5, 11.5 min, 33 ultimates (5/5, 10.9, 34); level 3 at minute 3.2 and 3.8 (3.0 and 3.3). Within seed noise; targets are paused.
- `tests/e2e/combos.spec.ts`: the combo-ready cue spec failed once in a batch and passed alone (a 1.5 s poll for the cue); the other three passed.

- **Docker check passed (JCCJ, 2026-12-07).** Stage C1 is closed.

### Hand checks (JCCJ decides when)

- **C1** (2026-12-07): two of the same hero fusing in play (the cue, the popup, the fuse flash); Steam burst as a ring and Dust devil as a zone with the old look-test shapes; the placeholder look of the four signatures (V1c does the real ones).

## 2026-12-07: Stage C2 build notes (Phase 4: combo numbers and signatures)

Planned in plan mode from "2026-12-03: Combos by element" section 2 and open points 1 to 3; JCCJ approved the plan. Tests first.

### JCCJ's answers (2026-12-07)

- **Hurricane pulls, then throws enemies out when it ends** (an extra, not in its 140; the boss ignores it). The throw distance, **4 m**, was my starting value (`TUNING.combos.hurricane.throwDistance`); **JCCJ kept it (2026-12-07).**
- **Landslide's +30% holds like Rockfall:** while inside, 0.2 s after leaving, in its own slot, so it adds to Rockfall and Freeze (no cap).

### Implementation choices and deviations

- **Numbers** (`TUNING.combos.dps` by combo id): Magma 24, Firestorm 22, Mud 12, Squall 26, Dust devil 19, Conflagration 28, Landslide 12, Deluge 11, Hurricane 25; Steam burst's hit 40 -> 65 (the old `burnDamage` and the generic `other` rate are gone). `comboValue(id)` (`shared/rules/comboValue.ts`) turns them into the table's values at the zone-power rates; tests pin 105, 120, 110, 110, 108.6 (Squall: 93.6 + 15, the table's "109"), 110, 140 x4, and the bands (cross >= 100, signature 140).
- **Conflagration:** one burst code path with Flashpoint (`queueBurst` / `rateOk` / `drainBursts`): 15 damage within 2 m, 3 deep, 6 bursts a second per combo, read from `zones.flashpoint` at level 1. A death inside the 5.2 m disc owes the burst; kill credit and numbers go to the combo's casters.
- **Landslide:** 2 s stun on first entering (once per enemy per combo, via `hitOnce`; the boss resets it as always), +30% damage taken in a new `comboVulnT/Mul` slot added in `damageEnemy`. Its own 12 dps is not raised by its own bonus (the bonus is netted out), so the value stays 140.
- **Deluge:** 50% slow in a new `comboSlowT/Frac` slot inside `enemySlow` (the strongest slow wins; it never replaces a stronger Wind wall or Stone ward; the boss is slowed), held 0.2 s; heals standing, present heroes inside 12 HP/s each (Healing rain's pattern: heal XP and numbers to the newer caster).
- **Hurricane:** pull as Dust devil; on its last tick every enemy inside except the boss slides 4 m straight out (the knockback that travels exactly that far; a pile at dead centre spreads by uid).
- **Not built:** a test for two Conflagrations covering one death (the one-burst-per-death rule is the Flashpoint code, unchanged).
- Burst-shape root, push and pull branches in `burstHit` are now unused (only Steam bursts); left in place.

### Results

- **Tests:** shared and server combo tests rewritten first (value table, bands, burst chain depth and rate, Landslide stun once and +30% hold and adding, Deluge slow and heal, Hurricane throw, boss cases); all pass. Two determinism pins re-pinned on purpose (the combos' numbers change the bots' fights): `normal3j` (field 910879848 / 6 / 240 -> 797375595 / 6 / 233; gates 268029076 / 6 / 261 -> 423240221 / 5 / 234) and `citadel3jPin` field (84511164 / 4 / 145 -> 581517631 / 4 / 151). Full Vitest, lint, Prettier and typecheck clean; `tests/e2e/combos.spec.ts` 3/3.
- **Sim, 5 seeds, Open field** (before = C1): 1 bot median wave 5, 0/5 (same); 4 bots median wave 10, 4/5 wins, median win 8.8 min, 13 ultimates a run (3/5, 9.3, 13); 8 bots 5/5, 11.0 min, 31 ultimates (5/5, 11.5, 33); level 3 at minute 3.1 and 3.7 (3.2 and 3.8). Within seed noise; targets paused.
- Damage-taken stacking has no cap (as decided); watch it in hand checks.

### Hand checks (JCCJ decides when)

- **C2** (2026-12-07): each signature in play with two of the same hero: Conflagration's death bursts chaining, Landslide's stun and +30%, Deluge's slow and heal, Hurricane's pull and the 4 m throw-out (the looks are V1c); a cross-element combo's feel at its new rate; Landslide + Rockfall + Freeze stacking on one enemy.

## 2026-12-07: Stage M1 build notes (Phase 4: the Mortar Mage, server only)

Planned in plan mode from "2026-12-03: The Mortar Mage" (all its open points were settled); JCCJ approved the plan. Server, shared rules, waves and bots only; the look, tint, sound and lab match are M2 (V1c).

### JCCJ's answers (2026-12-07)

- **Endless:** a quarter of the Mage column, rounded up, taken out of the Mages (`TUNING.waves.endless.mortarFrac` 0.25). In `waveCounts` the column is the row's Mages plus Mortar Mages; each share is multiplied by the growth and the player factor and rounded up on its own (wave 11 at 1 player: 7 Mages and 3 Mortar Mages, 10 before).

### What was built

- **Kind and numbers:** `mortarMage` is `ENEMY_KINDS` index 9 (the unknown index tests moved to 10); `TUNING.enemies.mortarMage` holds the table's numbers (HP 60, speed 1.6, keep 16 m, back off inside 12 m, reach 18 m, 5 s fire rate, 0.5 s cast, lob: 1.5 s delay, 2.5 m radius, 22 damage, mark gap 2.5 m, pool 16, 25% speed for the cast and 1.5 s after; walk-in: 3 enemies alive, 8 m). XP 3.
- **Rules** (`shared/rules/enemies4m.ts`, pure): `lobSpot` (the standing hero's spot in reach covering the most standing heroes, ties to the one nearest the caster, never within 2.5 m of a live mark, else the nearest hero in reach), `lobDamage` (22 with the usual +5% a level, capped x2: 25.3 on wave 4, 30.8 on wave 9), `lobSlowMul`, `walksIn`. `keepsDistance` includes it, `isShooter` does not; `huntTarget` skips it.
- **Waves:** one per player on waves 4 to 10 out of the Mage column (`ranged` 4,4,4,5,5,8,3 became 3,3,3,4,4,7,2 plus 1), so every row keeps its 1-player total. At 4 and 8 players that is 5 and 9 Mortar Mages (each kind rounds up on its own, so a wave can be 1 enemy larger than before at 4 players).
- **Sim** (`world.ts`): it uses the existing `casting` state (the client already plays the Mage's cast pose), so stun, blind and freeze cancel it and root does not, with no new disruption code. `startLob` locks the spot (stored on the enemy: `lobX`, `lobZ`) and starts the cooldown; the mark is placed when the cast ends. A full pool or no standing hero in reach starts nothing and no cooldown. The 25% window is `lobSlowT`; it continues if the cast is cancelled. With 3 or fewer enemies alive and the wave all spawned it keeps 8 m instead of 16 and never backs off. It skips the formation rule and never hunts. Its marks are in their own pool, `World.lobs` (16 slots, ids from 1 << 20); `stepLobs` counts them down and `lobImpact` hits every standing, non-away hero in the disc through `hitHero` (Fortress, Bulwark, flak and the shield apply; downed heroes and enemies are untouched; a reviving hero is hit). The hit uses the level stored on the mark, so it lands whatever happens to its caster.
- **Sync, no new message:** `HoldRoom` puts the lobs into the same `ults` map as Meteor's marks with `kind: 'lob'` and `remaining`. **The client ignores `lob` for now** (a guard in `game.ts`), so until M2 the marks are invisible; the Mortar Mage wears the Mage model (`MODEL_FILES.enemies.mortarMage` is the Mage's file, so the assets test now expects one file fewer than kinds; M2 gives it its own tinted file).
- **Bots:** melee bots chase it to ring + 18 m (`BOT.chaseOutMortar`; the priest keeps 12); a bot inside a live mark's disc plus 1.2 m walks straight out (`BotView.lobs`, read from the synced `ults`). The load room mix gains one per 3 rushers (damage 0 as for every kind, so it still lobs).

### Deviations and honest gaps

- **Tests first, with one exception:** the shared and server tests came first; the bot tests (`brain4m.test.ts`) were written right after the bot code, not before it.
- **Not tested one by one:** the lob passing a Wind wall, a Rampart pillar and the citadel. By construction a lob is a mark in its own pool, not a bolt, so none of them is consulted; the tests cover an arena obstacle in the way and a Fortress dome (the dome's damage factor applies, it does not stop the lob).
- **Not measured:** the damage the bots take from lobs. The sim summary has no such number and the CLI takes no tuning override; the sim results below are the whole effect.
- **Pending marks can stack:** the no-stacking rule reads placed marks, so two Mortar Mages casting in the same half second can still choose the same spot. Left as is (one cast is 0.5 s).
- **Bastion's reflect** does not apply to a lob (no attacker is passed, since the caster may be dead).

### Results

- **Tests:** shared 20 and server 25 new tests, 4 bot tests; the wave-table tests (`scaling`, `endless`, `enemies3h`, `enemies3i`, `loadtest`) updated to the new columns; the unknown-index tests moved to 10. Two determinism pins re-pinned on purpose (the new kind changes the spawn order): `normal3j` (field 797375595 / 6 / 233 -> 825845849 / 6 / 237; gates 423240221 / 5 / 234 -> 878377136 / 5 / 237) and `citadel3jPin` (field 581517631 / 4 / 151 -> 615763692 / 4 / 148; gates 485026849 / 4 / 120 -> 6520583 / 4 / 123). Full Vitest: 2711 passed, 3 skipped, 1 failed: `integration/run1e`, the known flake (3 of 3 passed alone). Lint, Prettier and both typechecks clean; `tests/e2e/combos.spec.ts` 3/3.
- **Sim, 5 seeds, Open field** (before = the C2 baseline run at the start of this session): 1 bot median wave 6, 0/5 (5, 0/5); 4 bots median wave 9, 2/5 wins, median win 9.7 min, 9 ultimates a run (10, 4/5, 8.8 min, 13); 8 bots median wave 10, 5/5, median win 12.0 min, 36 ultimates (5/5, 11.0, 31); level 3 at minute 3.2 and 3.9 (3.1, 3.7). The artillery costs the 4-bot team two wins and about a minute; targets stay paused.
- **Load test, Three gates, Citadel, 8 turrets, 8 bots, cap 120:** 3 minutes: p95 tick 3.65 + patch 0.8 ms, worst window 5 ms. 15 minutes: p95 2.6 + 0.75 = 3.4 ms, 0 of 78 windows over 10 ms (worst 5.5 ms), live heap 100.7 -> 99.4 MB, 100% of samples at 114+ enemies, 8 of 8 bots, 43.9 kB/s per client. Passed.

### Still open

- **Docker check:** passed (JCCJ, 2026-12-07; reported as "docker checks passed", covering C2 and M1).
- **Hand checks** (JCCJ decides when; the marks are invisible until M2, so watch the HP and the bots): a Mortar Mage holding 16 m out and lobbing every 5 s (heroes lose about 25 HP a hit on wave 4); backing off when a hero closes under 12 m; the walk-in when 3 or fewer enemies are left; bots stepping out of marks; wave 4 to 10 counts at 4 and 8 players (5 and 9); the Mage model standing in for it.

## 2026-12-08: Stage M2 build notes (Phase 4: the Mortar Mage's look, client only)

Planned in plan mode from "2026-12-03: The Mortar Mage", section Client; JCCJ approved the plan. No server, rule or wire change.

### What was built

- **Tint, no new file:** `TUNING.client.enemies.tints.mortarMage` is `0x6b6058` (charcoal); the eye glow `0xff4a1a` was already there. The Mortar Mage's model is its own load of `Skeleton_Mage.glb` (GLTFLoader gives each load its own materials), so the tint leaves the ranged Mage alone and the model set stays under the 3.5 MB test (a new file would have cost about 126 KB; the set is at 3.49 MB).
- **Mark** (`client/src/render/lobs.ts`, `LobMesh`): a red ring at the blast radius (2.5 m) with a fill closing over the lob's 1.5 s (`lobFill`). Its own pool of 16 (`TUNING.enemies.mortarMage.lob.poolCap`) in `game.ts`, apart from the Meteor pool. Colours and sizes are in `TUNING.client.lob`.
- **Arc:** a glowing shell with a short trail flies from the caster to the mark over the mark's life (`lobArcPoint`, a parabola; 5 m peak). The caster's place is not synced, so the client takes the nearest live Mortar Mage within 22 m when the mark first shows (`nearestCaster`); with none, the shell falls from 14 m.
- **Landing:** as Meteor's marks: the mark leaves `ults` while the phase is `running`. A white and a red ring, sparks and dust (scaled by the tier), the sound, and a camera shake only for my hero inside the blast, stronger at the centre (`lobShake`).
- **Caster tell:** the Mage's cast glow, red for the Mortar Mage, on while it casts and fading over the 1.5 s slow window after (`tellGlow`, timed client-side from the end of the cast; a cancelled cast gets the window too).
- **Sound:** synthesized `lob.cast` (rising whistle at the mark's first sight, from the caster) and `lob.hit` (thud and noise).
- **Debug view:** `lobs` (marks drawn) and `lobsLanded`.

### Deviations and honest gaps

- **Tests first, in one pass:** `tests/unit/client/mortar4m.test.ts` was written before the code, but I did not run it red before writing `lobs.ts`.
- **No Playwright check for the lobs:** the debug room has no way to spawn an enemy or skip to wave 4, and adding one would be a server change outside M2. The lob look is covered by unit tests (the pure functions, `LobMesh`, the tint, the recipes); the landing detection in `game.ts` has no unit test of its own. The existing smoke, ults and sound specs pass.
- **Lab not matched:** the Effects Lab v8 is not in the repo; the look follows the Client section of the 2026-12-03 entry.
- **Overview and the minimap:** nothing added (the entry lists none). Marks are 2.5 m rings on the ground; check they read in Overview on the hand check.
- **The cast sound** plays when the mark first shows (the end of the 0.5 s cast), not at its start.

### Results

- Full Vitest: 2727 passed, 3 skipped, 0 failed (the run1e flake did not appear). Lint, Prettier and both typechecks clean. Playwright `smoke`, `ults2e`, `sound`: 9/9.
- Not measured: fps on Low with 8 players and 9 Mortar Mages. For JCCJ's hand check or the Docker check.

### Still open

- **Docker check:** passed (JCCJ, 2026-12-08).
- **Hand checks** (JCCJ decides when): the red mark closing over 1.5 s and matching the blast; the shell leaving the right Mortar Mage; the landing puff and thud; the shake only inside the blast; the red glow through the slow window; the charcoal body with the orange eyes beside a Mage and a priest; the mark readable in Overview; fps on Low at wave 4 with 8 players. Plus the open M1, C2, V and H hand checks.

## 2026-12-08: Enemy HP growth softened (JCCJ)

JCCJ: enemies felt like their HP grew too much towards the end of the 10 waves. Read from the logs (`RVSE` solo, `ARCT` solo, `QGZG` five players, all wiped on wave 8 or 9): clear times roughly doubled at waves 5 and 7 (solo `RVSE` wave 7 took 217 s against 76 s for wave 6). The logs don't record per-enemy HP or damage dealt, so the cause of the wave 7 jump (HP, which kinds the row adds, or kiting) is not separated. By the formula, per-enemy HP was ×1.96 on wave 9 and ×2.08 on wave 10, and a wave's total HP was about 19 times wave 1's on wave 9 (1 player).

### Decision (JCCJ, 2026-12-08)

- **`levelHpStep` 0.12 to 0.06** on all ten kinds, and a **new `levelHpCap` of 1.5** on all ten (HP stops growing at 150% of base HP). `enemyStats` (`shared/rules/scaling.ts`) reads both: `baseHp × min(1 + step × (level - 1), cap)`.
- With the step at 0.06 the cap is reached at wave 10 (1.54 uncapped), so on waves 1 to 9 the effect is the step alone (wave 9 per-enemy HP ×1.48 instead of ×1.96), and the cap holds wave 10 and all of endless mode at ×1.5. Endless waves still get harder through their counts (+8% a wave) and damage, speed and size (their own caps).
- The boss's own `bossHpMul` (×1.25 per earlier boss wave in endless) is unchanged and sits on top of the capped base.
- **Not changed:** damage, speed, size steps and every wave count.

### Tests and results

- New tests in `scaling.test.ts` (every kind has step 0.06 and cap 1.5; 6% a level; stops at 150% on wave 10 and 40; damage unaffected); the old "12% a level" test and the Mortar Mage's settled numbers updated.
- **Determinism pins re-pinned on purpose** (fights end sooner, so the sim runs differ): `normal3j` field 825845849 / 6 / 237 to 269499899 / 6 / 236, gates 878377136 / 5 / 237 to 270073245 / 6 / 234; `citadel3jPin` field 615763692 / 4 / 148 to 215968707 / 4 / 150, gates 6520583 / 4 / 123 to 583379686 / 4 / 127, Coil 54651596 / 3 / 85 to 304640347 / 3 / 81.
- Full Vitest 2731 passed, 3 skipped, 0 failed; lint, Prettier and both typechecks clean.
- **Sim, 5 seeds, Open field** (before = the M1 run on 2026-12-07): 1 bot median wave 6, 0/5 (6, 0/5); 4 bots median wave 10, 4/5 wins, median win 8.9 min (9, 2/5, 9.7 min); 8 bots median wave 10, 5/5, median win 10.7 min (10, 5/5, 12.0 min). Bots win more and about a minute sooner. The targets stay paused; the 4-bot and 8-bot numbers are now above the old target bands (1 to 3 wins in 5; 11 to 14 min), so a further retune in the other direction (counts, damage) is JCCJ's call.
- Not run: the 3-minute and 15-minute load tests (a lower HP shortens the heaviest wave, so tick cost should not rise; not measured).

### Still open

- **Docker check:** passed (JCCJ, 2026-12-08).
- **Hand check** (JCCJ decides when): do waves 7 to 10 feel right now? Say which way if not.

## 2026-12-08: Stage V1a planning and build notes (Phase 4: bold bolts, heal pluses, Spike line)

Points 7 to 9 of "2026-12-06: Playtest feedback". Planned in plan mode against the Effects Lab artifact; JCCJ approved the plan. Tests first (run red).

### JCCJ's answers (2026-12-08)

- **Spike line:** spikes at once, no 0.5 s warning lane (the lab has one, but the damage and stun are instant).
- **Pluses:** the five listed heals only (Healing rain, Wellspring, Mending wave, High tide, Deluge), not every heal.
- **Citadel Firebolts:** keep the old look.

### What was built

- **Bolts:** `BoltSprite.setElement` is the bold look; `setPlain` is the old one (Firebolts). Trails in `client/src/render/boltTrails.ts`, scaled by tier. Numbers in `TUNING.client.bolts`.
- **Firebolts:** `BOLT_LOOKS.citadel = 3`, chosen by `boltLookOf` (`server/src/sim/projectiles.ts`). The only server change; no new message or route.
- **Pluses:** `client/src/render/healPluses.ts`. A heal is a standing hero's HP rising with the same max HP (so not a revive or a level-up), in Wellspring (the synced aura bit), a rain, a Deluge, or within 6 m of a Tide whose E fired in the same patch. The rain zone's own pluses and High tide's changed colour and size; their rings and lights did not. `TUNING.client.healPlus`.
- **Spike line:** `client/src/render/spikeLine.ts`, one instanced mesh, 8 lines; the old earth chips stay, plus dust per cluster and a small shake for my own cast. `TUNING.client.spikeLine`.

### Defaults taken

- Enemy bolts stay violet (the playtest entry says "red", and also that they don't change).
- Quarry's third bolt is not drawn bigger (the client can't know which one splashes) and has no lobbed arc.
- Zephyr's ricochet bolt is bold too.
- A self-heal (Bloodfire, Lifetide) inside a heal area can raise a plus, since the client sees only HP.
- Not in V1a: Wind wall's gold boosted bolts, the lab's other aura looks.

### Results

- Full Vitest 2750 passed, 3 skipped, 0 failed; lint, Prettier and both typechecks clean.
- Playwright: `v1a` (new, 4), `heroes2c`, `crates3d`, `qLooks`, `ultLooks`, `citadel3b`, `smoke` passed. Not the full suite.
- Found in review and fixed (test first): with two heal areas down, every scattered plus could go to one of them.
- Screenshots checked on High and Low (bolts slowed for the picture): Tide's and Zephyr's read clearly, Quarry's stone more than its glow; spikes and pluses show. Ember's in-flight look was not caught.
- **Not run:** the sim (no rule change), the load test, the fps check on Low with 8 players firing.

### Still open

- **Docker check:** passed (JCCJ, 2026-12-08).
- **Hand checks** (JCCJ decides when): see "Deferred hand checks", V1a.

## 2026-12-08: Stage V1b planning and build notes (Phase 4: citadel pulse, downed pillar, indicator)

Points 2 and 10 to 12's field visuals of "2026-12-06: Playtest feedback". Planned in plan mode against the Effects Lab ("Revive by standing"); JCCJ approved the plan. Tests first (run red). Client only: no server, rule, message or guard change.

### JCCJ's answers (2026-12-08)

- **A downed hero's revive resets** when nobody is near. The code was right. This replaces "walking out of the 2 m pauses the timer" (2026-12-06 point 1, and "Stage P1 planning") for downed heroes; P1a's note "the pause on leaving is unchanged" holds only for a full death, which still pauses.
- The red bleed-out ring is a **solid arc** round the green dots, with the seconds in the middle.
- On the ground, a **green 2 m circle** replaces the red pulsing ring and the gold arc.
- A fully dead body gets the **green ring and a dimmer pillar** (no arc, no seconds).

### What was built

- `client/src/render/downed.ts`: `downedLook`, `reviveState` (who is helping, as `stepRevive` decides) and `DownedLooks`, 8 pre-built sets. One canvas per set, redrawn only on a change. `TUNING.client.downed`.
- `CitadelView.hitFlash` also lights a red curved glow on the hit side (4 at most; a hit near a live one refreshes it). `TUNING.client.citadel.hitPulse`. The sparks stay.
- `HeroUnit` lost its down ring, revive arc and the `reviveProgress` argument.

### Changed from the plan, after screenshots

- **No "×2 in Overview":** at ×2 the ring was about 17 px and hidden behind the name tag, and in Close the tag covered its lower part. The ring now keeps one size on screen (about a tenth of the view's height), lifted above the tag in screen space.
- **Pillar in Overview:** × 3 wide and × 4 tall; at its Close size it could hardly be seen.
- The lab's ring sits at 2.15 m and has no name tag, arc or dark backing disc; ours has a disc behind it so it reads on grass.

### Defaults taken

- Not hidden by H or the HUD switches. Shown only while the run is running. The lab's "revived" burst is not built.

### Known

- The downed player's own screen: the "You're down" panel sits over their own ring (the panel shows the same seconds and a revive bar), and the screen is grey. Left as it is.

### Results

- Full Vitest 2767 passed, 3 skipped, 0 failed; typecheck, lint and Prettier clean.
- Playwright: `v1b` (new, 2), `p1a`, `p1b`, `citadel3a`, `citadel3b`, `camera3f`, `smoke`: 13 passed. Not the full suite.
- Screenshots: the citadel glow on High and Low (slowed for the picture); the downed look on High in Close and Overview, with the grey filter and the panel removed. Not seen: a revive filling the dots, the final look on Low.
- **Not run:** the sim and the load test (nothing server-side changed); the fps check on Low with 8 players firing (only a headless browser here).

### Still open

- **Docker check:** passed (JCCJ, 2026-12-08).
- **Hand checks** (JCCJ decides when): see "Deferred hand checks", V1b.

## 2026-12-08: Stage V1c planning and build notes (Phase 4: the ten combo looks)

The last part of V1 (its Mortar Mage half was built as M2). Section 5 of "2026-12-03: Combos by element", matched against the Effects Lab's Combos group (its "Cyclone" is the game's Hurricane). Planned in plan mode; JCCJ approved the plan. Tests first (run red). No rule or number of the game changed.

### JCCJ's answers (2026-12-08)

- Landslide's mark comes from the server: its +30% also sets the existing `vulnerable` bit.
- No "+30% DAMAGE TAKEN" text on the field.

### What was built

- `client/src/render/comboLooks/`: `comboLook.ts` (one pooled look with every part built once), `emit.ts` (particles by tier), `rules.ts` (which marks an enemy gets; when Hurricane has thrown). `TUNING.client.comboLooks`.
- `qLooks/marks.ts`: pools for the white glow, the amber weak point, and the mud, drag and heal rings.
- Server: one line in `enemyFx`. No new message, route or guard change.
- The old flat shapes (`ComboMesh`, `emitCombo`, `emitPerSec`, `ringSparks`) are gone. The cue, popup, fuse flash and shake are unchanged.

### Defaults taken

- The four signatures' colours and popup lines (placeholders since C1) are kept as final.
- Not copied from the lab: enemies lifting off, slowed animation clips, per-second damage numbers.
- Hurricane's end shake (0.18) is felt by everyone.
- Fire combos hold one of the four fixed look lights (off on Low); no light was added.

### Changed from the plan, after screenshots

- Mud's pool, and the dark ground of Magma and Conflagration, are solid discs: with the scorch texture they barely showed.
- Squall's lane has a plain brighter fill; the weak-point marks are smaller (they swamped a crowd).
- Conflagration, the signature halo and the fire combos' lights are dimmer than first built.

### Known

- Short of the plan: of the four signatures only Conflagration and Hurricane are taller. Landslide (jumping rocks) and Deluge are told apart by the halo alone.
- Inside a Landslide, enemies also take the violet `vulnerable` tint (it comes with the bit), as Rockfall's and Freeze's targets do.
- One coloured glow per enemy: a Q zone's glow wins over a combo's.
- The ground decals pass under the raised hold platform, as the Q zones do.

### Results

- Full Vitest 2785 passed, 3 skipped, 0 failed; typecheck, lint and Prettier clean.
- Playwright: `v1c` (new, 10), `combos`, `v1a`, `qLooks`, `smoke`: 34 passed. Not the full suite. One earlier run missed Landslide's fuse; it then passed 4 of 4.
- `tests/integration/run1e.test.ts` ("sawEnemyBolt") failed once in the full run; it also fails now and then on the tree without V1c (1 in 6).
- Screenshots, paused in software rendering: on Low all ten drew (Steam late in its burst). On High only Magma, Firestorm, Dust devil, Conflagration and a late Steam were caught, with no page errors; several were greyscale (the watcher was downed). The final Conflagration brightness on High is not settled by these pictures. The last dimming of Conflagration and the halo, and Squall's brighter fill, were not re-shot on Low.
- **Not run:** the sim and the load test (only a sync bit changed); an fps check on Low (headless numbers don't count).

### Still open

- **Docker check:** passed (JCCJ, 2026-12-08).
- **Hand checks** (JCCJ decides when): see "Deferred hand checks", V1c.

## 2026-12-08: Plateau planning (stage 6 of the execution plan), split into 6a and 6b

Planned in plan mode from "2026-12-06: Maps and modes shortlist" and the "Crossfire Map Sketches" artifact. **6a** = the rules, enemies, bots and a flat placeholder look. **6b** = the drawn height (its own session).

### JCCJ's answers (2026-12-08)

1. **Across the cliff:** shots, zones, combos, auras and heals cross both ways (enemy bolts and lobs too). Melee, revive, crate pick-up and body contact do not.
2. Enemies never jump down after a hero; they fall only when pushed or pulled.
3. Works with the citadel on and off from the start.
4. Two stages, 6a and 6b.
5. The drain starts past the ramp feet (about 24 m).
6. Every ability push, throw and pull can move a body off the edge (the boss slam on heroes too); crowd jostling never does.
7. Drawn height 2 m (6b).
8. The 3 m pull and downed hunting stop at a cliff; a real hit still takes aggro (then 3l's 3 s rule).

Already decided (shortlist and sketch): height drawn, not simulated; a fallen enemy is stunned 3 s and walks back to a ramp; heroes may drop off (no stun, no damage), dashes and blinks included; nothing gets up except by a ramp; the boss can't be pushed.

### Defaults in the approved plan

- Geometry (`TUNING.maps.plateau`, one layout for citadel on and off): plateau radius 16 m; ramps at 270/30/150°; each foot leg spans 32° with its centreline at 20.6 m, then turns once and climbs in radially; ramps 3.6 m wide (sketch 3.2); at least 2 m of ground between a foot leg and the cliff; drain 24 m; spawns near 47 m; map edge 50 m; enemy speed ×1.0.
- Flame step from below never lands on top. Flurry may strike both levels.
- A magnet can't drag a body up; a crate flies across.
- The boss slam and the assassin's dash stay on their own level; the dash stops at the edge.
- Priest heal and raise count as ranged (they cross).
- Crates may drop on either level, clear of cliff edges.
- Ranged skeletons on a ramp hold no formation.
- With the citadel on, a ranged skeleton in reach may shoot it from the ramp or the ground.
- Bots walk off an edge only to reach a downed teammate below.
- Rampart keeps its rules (it may seal a ramp).

## 2026-12-09: Stage 6a build notes (the Plateau: rules, enemies, bots, placeholder look)

### Implementation choices and deviations

- `shared/rules/plateau.ts` is new. Up or down is read from the position: no new synced state, no new message, no route.
- The cliffs are circles (r 0.5, 0.5 apart) just inside the raised region's outline, in the map's own solid list; bodies above and shots leave them out.
- **A ramp's first 1.5 m has no cliff at its sides either** (`footOpen`): with sides closed from the very end, the boss could not get in. A body can step on or off there.
- Routing across a cliff picks one of about 33 fixed points (`rampRoute`); no pathfinding.
- A pushed enemy keeps its knockback after it falls.
- Melee aim assist: when its pick is across a cliff, that swing gets no assist.
- A ranged skeleton in shooting reach across a cliff stands and shoots; one that wants to get nearer takes the ramp.
- Rejoining a road never picks one across a cliff.
- Updated older tests: `maps3c` (four map ids), `aggro3l` (typed to its three maps).

### Found by the sim (fixed, with tests)

The first sims left many runs unfinished at 30 minutes. Mages and priests in reach of the citadel never took the ramp; a body beside a ramp's foot jammed on the cliff's end; a melee bot opposite it stood swinging; the last Mortar Mage walked into the cliff. After the fixes all 30 runs finish.

### Results

- Full Vitest: 2829 passed, 3 skipped; typecheck, lint and Prettier clean. The pinned runs on the other maps did not move. Two later full runs each had one failure; the one named was the known `integration/run1e` flake.
- Browser suite on mains: 103 passed, 3 failed in the full run; the new `plateau6a` smoke passes. Alone, `v1c` Steam passed; `map2b`'s column walk and `ultLooks` Meteor (High) failed again, and **both also fail on the last commit without 6a**. They are not fixed.
- Sim, 5 seeds each (median wave, wins, median win):

  | Bots | Citadel on                       | Citadel off            |
  | ---- | -------------------------------- | ---------------------- |
  | 1    | wave 6, 0/5, citadel fell 5 of 5 | wave 8, 0/5            |
  | 4    | wave 10, 5/5, 11.9 min           | wave 10, 5/5, 11.1 min |
  | 8    | wave 10, 5/5, 16.1 min           | wave 10, 5/5, 14.7 min |

- Load, 3 min, 8 bots, 114+ enemies: citadel on p95 tick + patch 7.6 ms, worst window 8.2 ms; off 7.4 ms, worst 8.0 ms. Inside 10 ms, with less room than The Coil had (worst 5.2 ms).
- **Not measured** (the plan asked): how often ranged skeletons shoot the citadel from below, and how many enemies fall in a run.

### Still open

- **Docker check** (JCCJ).
- **Hand checks** (JCCJ decides when): see "Deferred hand checks", 6a.
- **6b:** the drawn height (2 m), raised units and effects, mouse aim on the raised ground, camera, tags and numbers, minimap polish, a falling cue.

## 2026-12-09: Stage 6b planning (the Plateau's drawn height), split into 6b1 and 6b2

Planned in plan mode. Client only: the physics stays flat, with no server, wire or rule change.

### JCCJ's answers (2026-12-09)

1. **A ground effect that crosses a cliff** stays flat at its centre's height, plus one edge ring that follows both levels (so the hit area stays honest).
2. **Two sessions, 6b1 and 6b2.**
3. **The look is drafted on claude.ai first** (cliff face, top and lower ground, ramp, lip, falling cue, the two-level ring). 6b1 waits for the draft.

### Defaults taken

- **6b1** = `groundY(x, z)` in `client/src/render/ground.ts` (0 off the Plateau; 2 m on the disc; ramps rise from 0 at the foot to 2 m where they meet the disc, with a flat landing at the turn); the raised top, ramps and cliff faces; roads, hold platform, citadel and props on the top; every placement at its centre's height (units, bolts, crates, turrets, flares, reticle, downed looks, all ability and effect views, particles); the Close camera following height, Overview looking at the raised hold point; mouse aim meeting the height field; name tags, numbers and edge markers. **Moved here from 6b2:** the centre-height lift of every effect, because an effect left at 0 would be hidden under the raised ground.
- **6b2** = the one two-level edge ring (zones, combos, ultimates, lob marks, auras, the Q aim preview), the falling cue (about 0.35 s ease, dust, a synthesized thud), minimap polish (cliff outline, ramp direction), a pass over every effect.
- A bolt crossing a cliff glides to the new height. No see-through outline for units hidden just behind the far cliff (about 1.5 m at the Close camera): judge by hand. Cliff faces cast and receive shadows on High and Medium. No new model files (the budget is 3.49 of 3.5 MB).

### Brief for the look draft (JCCJ takes this to claude.ai; paste the whole section)

**What exists.** Crossfire is a browser LAN co-op (three.js, up to 8 heroes against skeleton waves, a hold point or a citadel in the middle). The Plateau (stage 6a) is a fourth map: a raised disc, with the citadel (or the hold brazier) on top. It plays today on flat ground with a tinted disc and a dark cliff line. Stage 6b draws it 2 m high. Nothing about the rules changes.

**Geometry (metres; the rules are built and fixed).**

- Plateau: a disc of radius 16, centred on the hold point. Map edge 50 m; the red drain edge at 24 m; skeletons spawn near 47 m. The lower ground is the usual grass-and-dirt field.
- Three ramps, at 270°, 30° and 150°. Each ramp is 3.6 m wide and runs **along the cliff foot** (a leg at radius 20.6 m, spanning 32° of arc, about 11 m long), **turns once** (a rounded corner), then **climbs in radially** to the disc's edge (about 6.6 m, from radius 20.6 down to 14). Each rises from ground level at its foot to 2 m where it meets the disc: roughly 1 m of climb per 8 m, with a flat landing at the turn. At least 2 m of ground lies between a ramp's leg and the cliff.
- The ramp's first 1.5 m has no cliff at its sides, so a body can step on or off there. Farther up, both sides are cliff edges (low at the bottom, 2 m at the top).
- Units are circles about 1 m wide; heroes are about 1.8 m tall. Crowds of up to 120 skeletons.

**Rules that the look must not contradict.**

- One-way cliffs: bodies below cannot climb a cliff; only a ramp gets you up. Heroes may step off the top any time (no damage, no stun, dashes and blinks included). Skeletons fall only when pushed or pulled by an ability (3 s stunned on landing, never the boss), then walk back to a ramp.
- Shots, zones, combos, auras and heals cross a cliff both ways. Melee swings, revives, crate pick-ups and body contact do not.
- Zone and combo areas are flat discs on the ground (Q zones 4.2 m radius, combos 5.2 m); they hit both levels where they overlap.

**Camera.** Close: behind and above, 17 m up and 12.5 m back, about 54° down, fov 42; follows my hero. Overview: 62° down, fitted to the whole ring, with units drawn larger and a red dot under each skeleton. At the Close angle the plateau hides about 1.5 m of ground just behind its far cliff.

**Look budget.** No new model files: everything is drawn in code (flat-shaded geometry, a few textures drawn on a canvas). The Low graphics tier has no shadows and no bloom, so edges must read from colour and shape alone. Existing look: the field is grass with a dirt disc in the middle; roads are 1.6 m ribbons in two sandy shades; rocks are grey; the plateau top is tan (0xb38a5a) with a dark brown cliff line (0x4a3018).

**What to settle (the draft should show each at Close and Overview, on Low):**

1. The cliff face: colour, flat facets or a texture, how the 2 m wall reads from the front and the back.
2. The top ground against the lower ground, so the edge reads at once.
3. The ramp surface, its low sides, and where the climb starts.
4. A lip or edge marking so a player reads "drop off here".
5. The falling cue: how a skeleton looks falling 2 m (about 0.35 s), dust and a thud.
6. A hit-area ring (a zone) that crosses the cliff and runs over both levels.
7. Anything that tells you which level a unit is on in Overview.

**What to bring back.** Short answers per item above (colours as hex, sizes in metres, timings in seconds), plus a picture or sketch if you made one. They go into NOTES.md as the look's decisions, and the 6b1 session starts from them.

### Still open

- The claude.ai look draft (JCCJ).
- 6a's Docker check and hand checks; a Plateau run before 6b1 would catch geometry changes early.
- `map2b`'s column walk and `ultLooks` Meteor (High) fail on the commit before 6a too; fix them before 6b1 so it can finish green.

## 2026-12-09: The two failing browser tests (test-only fixes, no game change)

Both were named in the 6a build notes as failing on the commit before 6a too. The causes were in the tests, not the game; no `client/`, `server/` or `shared/` file changed.

- **`map2b`, both tests** (`tests/e2e/map2b.spec.ts`):
  - The column walk counted frames (`> 20` in 3.5 s). The page draws fewer on a busy machine (exactly 20, then 8 to 15 under load), and the server position only changes 20 times a second. The count is gone: no sample may be inside the column, no step may be longer than the column's diameter, and each step's segment may dip toward the column only as far as a chord of a hero sliding round it would. A path through the column still fails.
  - The outside-the-ring banner failed (once in a full run, 1 in 3 alone) when a crate lay on the walk: the HUD ranks the 1.2 s "Press R" pick-up message above the ring warning (`hud.ts` banner order, unchanged). The test skips those samples, walks 6.5 s, and needs more than 5 warned samples past 21 m.
- **`ultLooks` Meteor and Freeze on High** (`tests/e2e/ultLooks.spec.ts`): in a 1280 x 720 headless page, High drew a frame every few seconds on this machine (a 1 s wait plus a state read took 3 to 15 s). Space reached the server after the first skeletons had downed the stationary hero (probe: `status: downed`, `uCd` still 0), so nothing was cast. The counters need no pixels, so High cases now open a 640 x 360 page; the cast lands within 7 s.
- **Results:** `map2b` 8 of 8 runs; `ultLooks` 3 full runs of 10 passed (before: Freeze High failed 4 of 4 alone). Lint and Prettier clean on `tests/e2e`.
- **Not run:** the full Vitest and the other 100 browser tests; other High-tier specs were not checked for the same slowness. The machine had other heavy work running (load average 6 to 9), which is when these showed.

## 2026-12-09: Plateau look decisions (the 6b draft, worked out by JCCJ with Claude on claude.ai)

The look draft that "Stage 6b planning" asked for. **JCCJ approved it on 2026-12-09;** 6b1 starts from it. Drafted as a live page (the "Plateau Look Draft" artifact on claude.ai): the game's Close and Overview cameras, on Low and High, with stand-in shapes for units. Everything is drawn in code; no model files. Geometry as in "Stage 6b planning" and `TUNING.maps.plateau`.

### The seven answers

1. **Cliff face.** Laterite red-brown `0x8a4a2c`, with two darker bands `0x6a3620` and pale chips, drawn on a canvas texture; 64 flat facets so light breaks across it. The top 0.15 m of the face is lighter, `0xb0683e`. A soft dark contact band on the lower ground at the cliff's foot: `0x2a1c12` at 50%, fading out over 1.2 m (it reads on Low, where there are no shadows). From the front the whole 2 m face shows, a little taller than a hero; from behind it hides under the top and only the lip shows. Units in the 1.5 m behind the far cliff stay hidden; judged by hand, as planned.
2. **Top against lower ground.** The top is dry sand `0xc9a46a` (lighter than today's `0xb38a5a`), mottled `0xb8945c`, with sparse dry tufts. The lower ground stays the green field `0x5d8a4a`. Green below and sand above: the level reads from colour alone on Low.
3. **Ramp.** Packed earth `0xb08a58` with darker cross-ridges `0x8a6840` every 0.8 m, so it reads as a climb. Low side walls in the cliff's laterite, as tall as the ramp at that point; none in the first 1.5 m (where a body can step on or off). The climb starts between two pale stone posts `0xd8d0c0`, 0.45 m tall, one at each side of the foot.
4. **Lip.** A pale band `0xead7a4`, 0.3 m wide, just inside the edge (15.7 to 16 m), broken at each ramp's top, above the face's lighter top. It reads as "you can drop off here" and outlines the plateau on Low and in Overview.
5. **Falling cue.** 0.35 s: the skeleton slides about 2 m outward while it drops 2 m with an ease-in (height = 2 × (1 − t²)), tipping 20° outward. On landing: a dust ring `0xcbb08a` growing from 0.4 to 1.5 m over 0.45 s and fading; 10 pebbles; a 0.1 s squash (height ×0.85); the synthesized thud; then the usual stun stars for 3 s.
6. **Ring across the cliff.** The fill stays flat at the centre's height (decided), at 25%. The edge is a 0.14 m band at the ground's height plus 0.07 m, in the zone's edge colour; where it crosses the cliff it drops straight down the face, 0.1 m out from it, and up or down a ramp's side wall the same way. A fill cast below hides under the top where they overlap; the edge still shows the true area.
7. **Level in Overview.** Units on the top get a pale outline `0xf3dfb0`: around a skeleton's red dot and around a hero's ring. Units below stay plain. With the sand top, the lip and the cliff's dark foot, the two levels read at a glance.

### Found while drafting (for 6b1)

- **The ramp's turn can't be tight.** A 3.6 m ramp folds its inner edge over itself at a corner much sharper than about 3 m. The draft uses about a 3 m corner (the leg runs to 8° before the ramp's angle, the climb starts at 17.7 m), which leaves about 1.7 m to climb the last 0.56 m into the disc, steeper than the rest. 6b1 checks this against the built ramp path (`rampRoute`) and, if it is too steep, spreads the climb through the turn instead of keeping the landing flat (a look change only; the rules read position, not height).
- **A fill cast from the top floats over the lower ground** where it overlaps the cliff (decided: flat at the centre's height). The edge band is what shows the true hit area, so it must always draw.
- The draft's road meets each ramp's foot along the leg's direction; the built roads should too.

## 2026-12-10: Stage 6b1 build notes (the Plateau drawn 2 m high; client only)

Built from "Stage 6b planning" and "Plateau look decisions". No `server/` or `shared/rules/` change; `shared/tuning.ts` got the art values (`TUNING.client.plateau`, which replaces the 6a placeholder fields). Tests first: `tests/unit/client/ground6b.test.ts` (new), `plateau6a.test.ts` (extended), `tests/e2e/plateau6a.spec.ts` (extended).

### What was built

- **`client/src/render/ground.ts`:** `groundY(x, z)` and `setGroundMap(layout)`, a module-level height field (0 on every other map; `game.ts` sets it first in the layout change, before the roads). The disc is 2 m. Each ramp climbs at one even slope from 0 at its foot to 2 m where it meets the disc, with a flat landing 1.8 m either side of its turn (`landingHalf`). The slope comes out at about 0.162 (the test limit is 0.2), so **the look notes' worry about a steeper last 0.56 m did not arise**: the climb is not spread through the turn because the built ramp's geometry (turn at r 20.6, disc at r 16) already gives an even slope. No side slope. Allocation-free.
- **Terrain (`render/plateau.ts`, rewritten):** sand top (`0xc9a46a`) with 14 darker patches and 40 dry tufts (cones); the cliff face as open cylinders between the ramps (about 1.5 m facets, flat-shaded, banded by vertex colour, a lighter top 0.075 m), left open 7.5° either side of each ramp; the pale lip (0.3 m, stopping 2.4 m short of each ramp's centre); the dark foot band (a vertex-alpha ring, 1.2 m, 50%); each ramp as a ribbon of 0.1 m pieces with a ridge every 0.8 m, a rounded cap at the turn, low laterite walls from 1.5 m up (the turn's cap has a cylinder wall), and two pale posts at the foot. Every height is read from `groundY`, so the drawing matches where units stand. No textures and no canvas, so it runs in the node tests. Faces and ramp walls cast shadows (`shadowCasters()`, added to the stage as the rows are); all of it receives them.
- **Hold platform, citadel, props, roads:** the platform and the citadel lift to the top (`Stage.setHoldHeight`, `CitadelView.setHeight`); `envLayoutFor` drops torches, pebbles and trees that would stand on or beside the raised ground (`clearRaised`); the roads are cut into 1 m triangles and each vertex lifted (`liftTriangles`), so they climb the ramps.
- **Everything else lifts to its centre's height:** units, bolts, crates, flares, turrets, the reticle, the Q preview, pulses, downed looks, tags, damage numbers, edge markers, the Q marks, combo and ultimate looks, lob marks, Spike line, heal pluses, the Rampart's streak walls, lights. `Particles.emit` adds `groundY` itself and keeps its floor above the ground, so the 55 emit sites needed no edit. Views with absolute heights (`ultLooks`, `lobs`, `ults`, the marks) add the base at the call. A flat disc keeps its own height as `userData.y0` (`put` in `ultLooks.ts`).
- **Camera and aim:** `CameraRig.focusY` eases like x and z; Close and the sun follow it; Overview looks at the hold point's height. The mouse ray meets the drawn ground (`rayToHeight` in `input/aim.ts`: it walks down from 2.5 m in 0.4 m steps, then bisects), so a click on the top aims where the cursor shows.
- **Overview:** a pale outline (`0xf3dfb0`) round the red dot of each enemy on raised ground (a second instanced mesh, a child of the dots) and round each hero's ring.
- **Debug:** `__crossfire.height` = `{ me, look }` (the drawn height under my hero and the camera's look point).

### Decisions and deviations

- **Zones, combos, ultimates, lob marks and auras are flat discs at their centre's height** (the planning answer 1). The two-level edge ring is 6b2. A hero's aura ring and colour ring are flat too, so on a ramp they float or sink a little: hand-check them.
- **A bolt's height is the ground under it at each step** (it glides over a cliff edge).
- **The tufts are small brown cones**, not "dry tufts" in the draft's sense; a look to judge by hand.
- **Not drawn here (6b2):** the falling cue, the minimap polish, the two-level ring.
- **Test results:** the full Vitest run passed (2846 passed, 3 skipped, 240 files), lint and Prettier clean, `npm run build` clean. Playwright: `plateau6a`, `camera3f`, `map2b` (2), `minimap3l`, `v1b` (2) and `ultLooks` (10) passed. The other browser specs were not re-run.
- **Not done:** the Docker check (JCCJ), the hand checks, a measure of fps on Low on the Plateau.

### Hand checks for 6b1 (JCCJ decides when; with the open 6a checks)

- The Plateau at Close and Overview on Low, Medium and High: the cliff face and its foot band, the lip, the ramps (ridges, side walls, posts), the sand top and tufts; do the two levels read at a glance.
- Walking up a ramp and off the edge: the camera easing, the hero's height, the mouse aim on the top, on a ramp and at the cliff's edge.
- Units hidden in the 1.5 m behind the far cliff (judged by hand, as planned).
- Every effect on the top: Q zones, combos, all eight ultimates (Meteor's column, Rampart's pillars, the Fortress dome), lob marks, bolts, crates, turrets, flares; nothing hidden under the ground; the aura and colour rings on a ramp.
- Overview's outlines round dots and rings on the top; the minimap as is.
- The roads climbing the ramps; props near the plateau; the citadel and the hold platform on the top; fps on Low.

## 2026-12-11: Stage 6b1 Docker check passed (JCCJ)

JCCJ ran the Docker check for stage 6b1 and every check passed. The hand checks listed in "Stage 6b1 build notes" (with the open 6a ones) are still open.

## 2026-12-11: Stage 6b2 planning (the two-level edge ring, the falling cue, minimap polish; client only)

Planned in plan mode from "Stage 6b planning", "Plateau look decisions" and "Stage 6b1 build notes". No `server/`, `shared/rules/` or wire change; art values in `TUNING.client.plateau`.

### JCCJ's answers (2026-12-11)

1. **The fall is a drop only.** The client animates the height (2 × (1 − t²) over 0.35 s) and a 20° tip outward; the sideways motion is the server's real position. The draft's 2 m drawn slide is not added (deviation from "Plateau look decisions" 5).
2. **A hero stepping off** gets the same 0.35 s ease-in drop: no tip, no dust, no thud, no stars.
3. **The two-level edge goes on all six:** Q zones, combos (the lane combos' rectangle too), ultimate discs, lob marks, hero auras and the Q aim preview. Each keeps its flat edge where its path is flat; the terrain edge takes over only when the path crosses a height change. Fills stay flat at the centre's height.
4. **Minimap:** the disc in the sand top colour, a laterite cliff outline, the ramps in the ramp colour, one chevron per ramp pointing uphill.

### Defaults in the approved plan

- The terrain edge walks the path in 0.1 m steps; a jump of more than 0.05 m between samples is a step (the steepest ramp is 0.162 m per m), found by bisection and drawn as a vertical strip 0.1 m out from the face; elsewhere a 0.14 m band at ground + 0.07.
- A fall starts when the drawn ground under a unit drops more than 1 m between frames. On a skeleton's landing: a dust ring `0xcbb08a` 0.4 to 1.5 m over 0.45 s, 10 pebbles, a 0.1 s squash to 0.85, a synthesized `plateau.fall` thud; the stun stars come from the existing `stunned` bit.

## 2026-12-11: Stage 6b2 build notes (the two-level edge, the falling cue, minimap polish; client only)

Built from "Stage 6b2 planning". No `server/`, `shared/rules/` or wire change; `shared/tuning.ts` got art values only (`TUNING.client.plateau.edge`, `.fall`, the minimap's four Plateau colours, the `plateau.fall` recipe). Tests first: `tests/unit/client/terrainEdge6b2.test.ts`, `fall6b2.test.ts`, `minimap6b2.test.ts` (new), `tests/e2e/plateau6a.spec.ts` (extended).

### What was built

- **`client/src/render/terrainEdge.ts` (new):** `edgeCircle` and `edgeLane` walk a circle or a lane's rectangle in 0.1 m steps (at most 600 samples) reading `groundY`. A jump of more than 0.05 m between two samples is bisected; at the step a vertical strip is drawn, 0.1 m out from the face along its normal (`stepNormal` in `ground.ts`: the disc's rim, a ramp's side or its turn). Elsewhere a band at the ground + 0.07. A `TerrainEdge` mesh rebuilds only when its centre, size or the map changes (`groundVersion`), and draws only when its path isn't one height (`flatAround` skips the walk for circles wholly on the top or wholly below). The owner hides its flat edge while the terrain edge draws, so other maps and flat spots look exactly as before.
- **The six owners:** Q zones (`zoneLook.ts`), combos including the lane's rectangle (`comboLook.ts`; growing rings rebuild as they grow), Inferno and Freeze (`ultLooks.ts`), lob marks (`lobs.ts`), hero auras (`units.ts`, a fainter 0.1 m band in the element's colour), the Q aim preview (`effects.ts`, in the element's colour). Fills stay flat at the centre's height.
- **The fall (`client/src/render/fall.ts`, new):** a drop of more than 1 m in the drawn ground under a unit between frames starts it: drawn height (drop) × (1 − t²) over 0.35 s. Skeletons lean up to 20° away from the Plateau's middle and squash to 0.85 for 0.1 s on landing; `game.ts` then fires a dust ring (`0xcbb08a`, 0.4 to 1.5 m over 0.45 s), 10 pebbles and the synthesized `plateau.fall` thud. Heroes only drop. The stun stars come from the `stunned` bit as before.
- **Minimap:** the disc in the sand top's colour, the ramps in the ramp's, a laterite outline in three arcs between the ramps, and one pale chevron up each ramp's foot leg, drawn after the roads so they show. The dotted cliff circles are gone.
- **Debug:** `__crossfire.plateau` = `{ terrainEdges, falls }`.

### Decisions and deviations

- **Ultimates with an edge:** only Inferno and Freeze have a lasting edge ring; the others' rings are one-shot pulses (`Pulses`) and stay flat. Flurry's 0.9 m return ring stays flat.
- **Freeze's edge** is a soft ring texture; where it crosses, the terrain edge draws it as a solid band (up to 0.25 m) in its colour and opacity.
- **The combo-ready cue** (the gold ring round a zone I can fuse with) is not one of the six and stays flat.
- **A small step** (under 1 m, such as a ramp's low side near its foot) snaps as before; it gets a strip in the edge.
- **Name tags and damage numbers** read the ground's height, not the drawn fall, so for 0.35 s a falling unit's tag is already below. Judge by hand.
- **The fall's counter** counts since the page loaded.

### Results

- Full Vitest: 2870 passed, 3 skipped (244 files). Typecheck, ESLint and Prettier clean; `npm run build` clean (in the Playwright web server).
- Playwright: `plateau6a` (with the new aura-edge check), `minimap3l`, `camera3f`, `map2b` (2), `qLooks` (12), `ultLooks` (10), `v1c` (10): 37 passed. The other browser specs were not re-run.
- Screenshot (`test-results/plateau-6b2-edge.png`): Ember's aura edge runs over the top, drops down the face in two strips and continues below; the minimap shows the new look.
- **Not seen in a browser:** a skeleton falling (no scripted push in a test), and the zone, combo, lob and Inferno edges on the Plateau (unit-tested only). No load run (client only).

### Hand checks for 6b2 (JCCJ decides when; with the open 6a and 6b1 checks)

- A Q zone, a combo (a ring and Squall's lane), Inferno, Freeze and a lob mark across the cliff and across a ramp's side: the edge over both levels, the strip down the face, nothing flickering.
- Auras near the edge while walking: the edge's look and cost (fps on Low with 8 heroes near the cliff).
- The Q preview held over the edge.
- A skeleton pushed off (Tide's wave, Gale's push, Surge's pull): the drop, the lean, dust, pebbles, thud, then the stars; a hero stepping off: the drop only.
- The minimap's Plateau: outline, ramps, chevrons readable at 180 px.

## 2026-12-11: Stage 6b2 Docker check passed (JCCJ)

JCCJ ran the Docker check for stage 6b2 and every check passed. The hand checks listed in "Stage 6b2 build notes" (with the open 6a and 6b1 ones) are still open.

## 2026-12-12: Stage 7 planning (Holdout mode)

Planned in plan mode from "2026-12-06: Maps and modes shortlist" and "2026-12-07: Execution plan". Enemies stream with no waves; the host picks a timed run or Endless.

### JCCJ's answers (2026-12-11 and 2026-12-12)

1. **Both timed and Endless:** "Holdout 15 min" and "Holdout Endless" (two new game modes).
2. **A step every minute.** Minute m uses the wave table's mix and enemy level (minute 1 = wave 1's kinds), spread evenly through the minute. No breaks, no wave banners.
3. **The boss comes in the last minutes** (timed: at 12:00 of 15). The run is won by surviving to 0:00, boss dead or not.
4. **A small repair every minute:** the citadel's 5% at each minute step.
5. **All four maps, citadel on or off.**
6. **15 minutes.** Endless carries on with wave 9's mix growing +8% a minute, a boss every 10 minutes, boss HP ×1.25 per earlier boss.
7. **The crowd cap stays 120:** spawns wait for a free slot.
8. **HUD:** "TIME m:ss / HORDE n" (timed) or "HELD m:ss / HORDE n" (Endless); a toast each minute and for the boss; the end screen shows time held and kills.

### Defaults in the approved plan

- Minutes 1 to 9 = table rows 1 to 9 (× the player factor); minute 10 on = row 9 × (1 + 0.08 per minute past 9); row 10 is not used (the boss is its own event). Enemy level = the minute.
- A minute's shuffled queue spawns evenly over 60 s; what the cap held back carries over (the backlog grows). `TUNING.holdout.minuteScale` (start 1.0) scales every minute's count; the sims set it.
- The boss: one, at 12:00, and in Endless at 12:00 and every 10 minutes after (HP ×1.25 per earlier boss).
- Flank sides are picked again each minute. The Mortar Mage never walks in (no "wave all spawned" in a stream). The minute step reuses the wave-start sound.
- New synced field `runSec` (the run clock); `wave` = the minute.

## 2026-12-12: Stage 7 build notes (Holdout mode)

Built from "Stage 7 planning". Tests first: `tests/unit/shared/holdout7.test.ts`, `tests/unit/server/holdout7.test.ts` and `holdoutWorld7.test.ts`, `tests/unit/client/holdout7.test.ts`, `tests/integration/holdout7.test.ts`, `tests/regression/set-mode-holdout.test.ts`, `tests/e2e/holdout7.spec.ts`; also `loadtest.test.ts` and `sim.test.ts` (extended).

### What was built

- **Modes:** `GAME_MODES` = waves, endless, **holdout**, **holdoutEndless** (`shared/types.ts`); `sanitizeMode` takes them unchanged.
- **`shared/rules/holdout.ts` (new, pure):** `holdoutCounts` (minutes 1 to 9 = table rows 1 to 9; minute 10 on = row 9 × (1 + 0.08 per minute past 9); × the player factor and `holdout.minuteScale`; the boss added on its minute), `holdoutBossMinute` (timed: 12; Endless: 12, 22, 32 ...), `holdoutBossHpMul` (×1.25 per earlier boss), `holdoutGap`, `holdoutMinute`, `holdoutWon`. `TUNING.holdout` = limit 900 s, minute 60 s, boss at 12 then every 10, `minuteScale` 1.
- **`server/src/sim/holdout.ts` (new):** `HoldoutDirector`: no breaks; a step each minute queues that minute's shuffled enemies (the boss first), spawned evenly over the minute under the 120 cap; what the cap holds back carries over; no spawns and no new minute while nobody stands; the timed run's minute stops at 15. `world.ts` uses it for the Holdout modes (`director`, `allSpawned`): the citadel repair comes on each minute step, the timed win is `holdoutWon(simSec)`, the Mortar Mage never walks in, a boss's HP uses the Holdout factor.
- **Synced state:** `HoldState.runSec` (uint16, whole seconds; the one wire change); `wave` is the minute.
- **Client:** host page buttons "Holdout 15 min" and "Holdout Endless"; the lobby line; the HUD stat reads "Time left m:ss" (timed) or "Held m:ss" (Endless) with the horde; a banner "Minute N" each minute from 2 and "Minute 12: the boss arrives!"; the wave-start sound on each minute; the end screen ("You held!", "The hold fell in minute N", "Minute N reached", "Citadel fell in minute N") with "Minute reached" in the stats.
- **Tools:** `npm run sim -- --mode holdout|holdoutEndless` (report line `holdoutPace`, a `peakEnemies` stat); `npm run load-test -- --mode holdout`; the load room's tuning has nine identical rows and `loadTest.holdoutMinuteEnemies` (6000 a minute) so Holdout keeps the field at the cap.

### Decisions and deviations

- **The minute step reuses the `waveStarted` event and log line** (`wave` = the minute), not a new `minuteStarted`: the sims, the log and the client already read it.
- **The end event's `wave` is the minute reached;** the timed win is clamped to minute 15.
- **`runSec` was needed** because the client had no run clock.
- **Updated older test:** `endless.test.ts` pinned `GAME_MODES` to two modes.

### Results

- Full Vitest: 2919 passed, 3 skipped (250 files, after the fix above; one run before it had that one failure). Typecheck, ESLint and Prettier clean.
- Playwright: `holdout7` (new), `mode2g`, `plateau6a` passed. The other browser specs were not re-run.
- **Sims, 5 seeds, report only, `minuteScale` 1.0** (wins / median minute reached; 1 bot never wins):

  | Map, citadel     | 4 bots                            | 8 bots                  |
  | ---------------- | --------------------------------- | ----------------------- |
  | Open field, off  | 0/5, wiped at minute 10 (9.3 min) | 3/5, minute 16 (15 min) |
  | Open field, on   | 0/5, citadel fell 5, minute 14    | 5/5                     |
  | The Coil, on     | 0/5, citadel fell 5, minute 10    | 5/5                     |
  | Plateau, off     | 2/5, minute 14                    | 5/5                     |
  | Three gates, off | 0/5, wiped at minute 12           | 5/5                     |

  The peak crowd is the 120 cap from about minute 8 on. Bots lose to Holdout at 4 players from minute 9 to 14, which is when rows 8 and 9 (49 and 64 × 4.3 = 210 to 275 a minute) arrive with no breaks. **No tuning change was made**; `holdout.minuteScale` is the lever if the mode should be gentler (JCCJ's call).

- **Load, 3 min, 8 bots, citadel on, Holdout:** The Coil p95 tick + patch 5.1 ms, worst window 6.3 ms; Plateau 8.4 ms, worst window 8.4 ms. Both inside 10 ms, 100% of samples at the cap.

### Still open

- **Docker check** (JCCJ).
- **Hand checks** (JCCJ decides when): a real 15 minute run with several people: is the ramp right (minutes 1 to 5 easy? the crowd from minute 8?), the minute banners and clock in the HUD, the boss at 12:00, the repair each minute, the end screens, "Holdout Endless" past minute 22 (second boss), the 4-player difficulty above.
- Not measured: a full 15 minute load run (3 minutes only).

## 2026-12-12: Stage 8 planning (The Spiral)

Planned in plan mode from "2026-12-06: Maps and modes shortlist" and "2026-12-07: Execution plan" (row 8, "Square spiral"). JCCJ's answers (2026-12-12):

1. **All four modes** (Waves, Endless, Holdout, Holdout Endless), citadel on or off.
2. **The citadel at the spiral's centre;** enemies enter at the outer mouth and walk inward; the drain edge is at the map's edge.
3. **Enemy-only walls:** heroes walk through, shots and zones cross. (The shortlist said "hero-only crossings through 1 m walls"; this replaces it: no crossing points.)
4. **Round coils, not square.** JCCJ chose round coils, so the map is **"The Spiral"** (id `spiral`), not "Square spiral". Replaces the shortlist's name and shape. About 278 m, two full coils.
5. **A wave ends 90 s after its last spawn** even with enemies alive; stragglers carry into the next wave (a brute needs about 3.5 min at normal speed). Enemy speed stays normal (no Coil-style multiplier).

## 2026-12-12: Stage 8 build notes (The Spiral)

Built from "Stage 8 planning". Tests first: `tests/unit/shared/spiral8.test.ts`, `tests/unit/server/spiral8.test.ts`, `tests/regression/set-map-spiral.test.ts`, `tests/e2e/spiral8.spec.ts`; `maps3c.test.ts` and `holdoutWorld7.test.ts` updated for the fifth map id.

### What was built

- **`shared/rules/spiral.ts` (new, pure):** `spiralRoad` (the mouth at 44 m, then the spiral every 5°, then the hold point), `spiralWalls` (one spiral of circles, kind `'sealed'`, half a pitch outside the road, going three turns so the last coil's inner wall is part of it), `spiralRoadLength`, `spiralWallBetween` (a segment against the walls, read from the 4 m grid). `TUNING.maps.spiral`: outer radius 29 m, pitch 7 m (a 6 m clear lane), 2 turns, wall circles r 0.5 every 0.8 m (about 490 of them), the outer wall starts 25° round from the mouth and the inner stops 40° short of the road's end (both ends open), ring 38 m, map 50 m, spawn 44 m, `waveLimitSec` 90.
- **The map:** `'spiral'` in `MAP_IDS`; `buildSpiral` in `maps.ts` (one layout, citadel on or off, one road entry, `sides` = [0]). `MapLayout.enemySolids` (new, optional) is what stops enemies: the walls join it and not `obstacles`, so heroes, shots, dashes and the client's prediction never see them.
- **World:** `enemySolids` reads the layout's list (and Rampart's pillars join it as before); `across` also answers true when a sealed wall lies between two points, so a melee enemy ignores a hero (and a downed one) behind a wall, as it does across a cliff; roads are walked with the citadel off too; `waveLimitSec` is handed to the director on The Spiral only. The assassin's dash reads the cell's solids (`solidsAround`, same answers) so the 490 walls are not scanned.
- **Waves:** `WaveDirector.limitSec` (default Infinity): the wave ends that long after its last spawn; **never on the last wave of a Waves run** (it is won by the boss's death; the first sim run showed it ending wave 10 with the boss alive).
- **Client:** a "The Spiral" host button and name; `client/src/render/spiralWalls.ts` (one instanced mesh of low stone pieces, 1 m high, shadow tier follows); the walls on the minimap; the road is drawn by the existing roads view; debug `arena.spiralWalls`.

### Decisions and deviations

- **A melee enemy never reaches across a wall:** its target is dropped (citadel on: it walks on to the citadel), downed heroes too (the hunt). A hero standing inside a wall circle counts as across. **Ranged kinds (JCCJ, 2026-12-13) do take a hero across a wall:** archers, Mages, priests and Mortar Mages shoot over it, as the shots cross. The check is `World.wallBlocks` (enemy targeting only); it is not part of `across`, so heroes' swings, revives and the crowd's separation ignore the walls.
- **The 90 s limit applies on The Spiral only,** in Waves and Endless (Holdout has no wave end).
- **Lane width, wall height and the wall's look are starting values** (art and tuning, `TUNING.maps.spiral`, `TUNING.client.spiral`).

### Results

- Full Vitest: 2942 passed, 3 skipped before the last test additions (the wave-limit test for the last wave and the regression test were added after; both pass). Typecheck, ESLint and Prettier clean.
- Playwright: `spiral8` passed (screenshot `test-results/spiral-8.png`: road, walls, minimap). The other browser specs were not re-run.
- **Sims, 5 seeds, citadel on, report only:** Waves 4 bots 4/5 wins, median win 8.2 min; 8 bots 5/5, 10.8 min. Holdout 4 bots 2/5 (3 wiped in minutes 13 to 15); 8 bots 5/5. The citadel's lowest health was 100% in every run: the long road lets the bots kill everything before it arrives. Balance is JCCJ's call (the levers: `maps.spiral.waveLimitSec`, `holdout.minuteScale`, a speed multiplier like The Coil's).
- **Load, 3 min, 8 bots, citadel on, Holdout:** p95 tick + patch 5.5 ms, worst window 6.9 ms, 100% of samples at the cap.

### Still open

- **Docker check:** passed (JCCJ, 2026-12-13). Stage 8 is closed apart from the hand checks.
- **Hand checks** (JCCJ decides when): the walls' look at High, Medium and Low and in Overview; the road's readability; fighting from a lane across a wall (do shots and zones cross as expected); the 90 s limit's feel (stragglers merging into the next wave); the pace (the citadel is never touched in the bot sims); the minimap's spiral at 180 px.

## 2026-12-13: Stage 9 planning (Moving hold point)

Planned in plan mode from "2026-12-06: Maps and modes shortlist" and "2026-12-07: Execution plan" (row 9). JCCJ's answers (2026-12-13):

1. **Open field only.** Coil, Three gates, Plateau and Spiral keep a fixed hold point.
2. **Teleport at the wave break.** The next site is announced one wave ahead (marker, toast, minimap); at the break the platform (and the citadel, if on) appears at the new spot. Heroes are not moved.
3. **The citadel keeps its health;** no extra repair beyond the existing wave-end repair.
4. **Every 3 waves** (after waves 3, 6, 9...; Endless continues the pattern).

Claude's assumptions, not yet confirmed by JCCJ: Waves and Endless only (Holdout has no breaks, so its hold point stays fixed); 4 fixed sites on a circle, the next one picked by the seeded rng and never the current one; enemies already on the field retarget the new centre and are not teleported. Tuning lives in `TUNING.movingHold`. Build plan: the plan file for this session; first step is a grep for every origin-bound use (`hypot(x, z)`, `x*x+z*z`, `0, 0`) in sim, bots and client.

## 2026-12-13: Stage 9 build notes (Moving hold point)

Built from "Stage 9 planning". Tests first: `tests/unit/shared/hold9.test.ts`, `tests/unit/server/hold9.test.ts`, `tests/unit/tools/brain9.test.ts`, `tests/integration/hold9.test.ts`, `tests/integration/prediction-hold9.test.ts`, `tests/e2e/hold9.spec.ts`.

### What was built

- **Rules** (`shared/rules/hold.ts`, `TUNING.movingHold`): Open field in Waves and Endless only; after waves 3, 6, 9... (`everyWaves: 3`; 0 turns it off); announced as that wave starts (`announceWaves: 1`); 4 sites 12 m from the map centre at 45° + k × 90°; the first move goes from the centre to one of them, later moves to another site, picked by the run's seeded rng. The break after a move wave is `breakExtraSec: 6` s longer.
- **Centre parameter** (default the map centre, so every other map and mode is byte-identical): `citadelObstacle`, `obstaclesFor`, `surfaceDist`, `canOvercharge`, `constrainToArena`, `stepHero`, `blinkTarget`, `dashStep`.
- **Server** (`World.hold`, `World.nextHold`, `moveHold`): the platform solid and its obstacle lists, enemies' target direction and keep-off, Firebolts, the Gale pulse, the slam, the overcharge and aura distances, shove-out, the citadel hit angle. Events `holdAnnounced` and `holdMoved` (log lines too).
- **Synced** (`HoldState`): `holdMoves`, `holdX`, `holdZ`, `nextHoldOn`, `nextHoldX`, `nextHoldZ`.
- **Bots** (`BotView.hold`, the sim runner too): home, drift, Flame step home and the overcharge follow the hold point.
- **Client:** the platform, brazier flame and embers, the citadel (and its particles), Overview's look point, prediction (`Predictor.setHold`), the minimap's disc and a pulsing ring at the announced site, a ground marker (`client/src/render/holdMarker.ts`), toasts ("The hold point moves after this wave", "The hold point has moved"; `TUNING.client.citadel.holdMarker`), and `debugView().hold`.

### Deviations from the plan, and decisions

1. **The drain ring, the map edge, the spawn ring and the crate ring stay centred on the map, not on the hold point.** Moving them would have meant touching the spatial grid, the roads' spawn points and the crate rules for no gameplay gain; the sites are inside the ring. (The plan said "SpatialGrid stays origin-centred"; this extends it to the ring.)
2. **The roads stay as they are.** They end at the old platform spot, so after a move an enemy walks its road to the end and then straight to the new hold point. I first switched the roads off after a move; the sim then ran about 40% shorter and 4 bots won 2/5, so that was undone. This is a look-and-feel question for JCCJ (roads leading to an empty spot), not a rules one.
3. **Citadel off:** the platform and the brazier still move (and heroes can't enter it), but enemies go for heroes as before, so the move changes little there.
4. **Existing pins** (`normal3j`, `citadel3jPin`, the 5 s break in `auras`) run with `movingHold.everyWaves = 0`, so they still prove that nothing else changed (their old values hold). A float-order detail mattered: at the map centre the new clamp code has to match the old arithmetic to the bit (`x * (r / d)`).
5. **Not done:** moving enemies already on the field (they retarget the new centre); Holdout (no breaks); other maps; a host option for how often (JCCJ chose every 3 waves).

### Results

- Typecheck, ESLint and Prettier clean. Full Vitest: 2986 passed, 3 skipped, 1 failed: `run1e.test.ts` ("syncs kinds, the telegraph and enemy bolts", an enemy-bolt sighting inside a time window); it passes alone and when re-run, so it looks load-sensitive under the full parallel run; not caused by this stage as far as I can tell, but I have not run it on the commit before.
- Playwright: `hold9.spec.ts` passed (2/2). **The full Playwright suite was not re-run.**
- **Sims, 5 seeds, citadel on, Open field, report only** (baseline before / after): 1 bot fell 5/5, median wave 7 / fell 4/5, median wave 7 (one wipe); 4 bots 5/5 wins, median 11.3 min / 5/5, 11.7 min; 8 bots 5/5, 15.0 min / 5/5, 15.1 min. Level 3 at minute 4.2 / 4.4 (4 bots), 6.8 / 4.4 (8 bots). So pacing is about the same.
- **Load, 3 min, 8 bots, citadel on, Open field:** p95 tick + patch 5.5 ms, worst window 6.6 ms, all passed. The load room never starts wave 3, so the move itself was not in that run; the tick cost of a move is one list rebuild.

### Still open

- **Docker check** (JCCJ): passed (2026-12-13).
- **Hand checks** (JCCJ decides when): the marker and toast readable in a real fight; whether 6 s extra is enough to walk 12 to 24 m (sites are 17 m apart); the roads ending at the old spot; Overview's fit when the hold point is off-centre (the ring is not re-fitted, so the far side may crop); the minimap ring; a hero standing on the old platform spot at the move; fps on Low.
- The full Playwright suite and a wave-3 load run (a real room, not the load room) are still to run.

## 2026-12-13: Where things stand, and what is left to ideate on (Claude, at JCCJ's request)

A snapshot written so the next planning talk starts from one page. No decisions here; each item names where its detail lives.

### Built and Docker-checked

Phases 1 to 3, Phase 4 (heroes H1 to H4v, combos C1 and C2, Mortar Mage M1 and M2, visuals V1a to V1c, P1a and P1b), the Plateau (6a, 6b1, 6b2), Holdout (7), The Spiral (8) and the moving hold point (9). **Rows 0 to 9 of "2026-12-07: Execution plan" are all built** except row 0 (housekeeping: a game night for the open hand checks, which is JCCJ's call). Five maps (Open field, Three gates, The Coil, Plateau, The Spiral), four modes (Waves, Endless, Holdout, Holdout Endless), citadel on or off, eight heroes, ten enemy kinds, ten combos. Stage 9 was committed and pushed to `origin/main` on 2026-12-13 (`f019c68`, notes `3f2e508`).

### Still to run (not design questions)

- The full Playwright suite after stage 9 (last full pass: 63/63 on 2026-12-02; stages since have run only their own specs).
- A real-room run that reaches wave 3 or more, to see a hold move and its tick cost.
- The deferred hand checks above; JCCJ decides when. One game night could clear most of them.
- `run1e` flaked once in the full parallel suite on 2026-12-13 (already a known flake class; see "Occasional Vitest flakes").

### Open design questions from stage 9

- **Roads end at the old spot.** After a move, enemies walk the road to its end and then straight to the new hold point. Options: leave it; re-end each road at the new hold (needs the road network stored per site); or draw the old spot as a ruin. The first attempt (roads off after a move) made the game about 40% shorter, so any fix must keep the pace.
- **Site count, spacing and pattern.** 4 sites at 12 m, 17 m apart; "every 3 waves" from JCCJ. Could be per-host, random, or growing over a run; sites on the Coil, Gates and Plateau are not designed.
- **Holdout** has no breaks, so its hold point is fixed. A move every few minutes (announced) is possible but unplanned.
- **Enemies already on the field** at a move are not teleported or re-pathed beyond retargeting.

### Not yet planned (from "2026-12-06: Maps and modes shortlist")

- **Decide keep or drop:** Tidal flats, the Walled Coil.
- **Plan or park:** Shrines, Portal hunt (ranked high). Later: Escort, Boss rush, Two citadels.
- **Its own phase:** the map builder, then Panjim (Expedition).
- **Dropped:** Crossroads, Mutators, Corruption, Day and night, Barricades, Elemental ground, Graveyard, The Pit, Rolling boulders.

### Older open questions that bear on new ideas

- **Newcomers struggle** (the 2026-12-04 game night: a first-time player was downed 5 times in game 1). A gentler start, a hint or a handicap is undecided.
- **Paused sim targets:** 4 bots on Open field are about a wave short of the old target; turning them back on is JCCJ's call. Current sim baselines are in each stage's build notes (stage 9: 1 bot falls around wave 7; 4 bots win in about 11.7 min; 8 bots in about 15.1 min).
- **Tick budget:** JCCJ's target is every 10 s window under 10 ms; a real game on 4 Dec had 9 of 51 windows above it before the 2026-12-07 collision work. The host graphics mode is still unbuilt. If a new idea adds per-enemy work, re-measure first.
- **Bandwidth ceiling** never set (about 40 kB/s per client measured).
- **Endless length:** 8 bots last about 61 min in the sim; the knobs are `growthPerWave` and `bossHpMulPerBoss`.
- **Sound:** synthesized only since 2026-11-26; JCCJ brings file sounds back one at a time.
- **Parked ideas** (under "Parked" in Open items): hero-specific combo flavours, a distinct Tide model, bombing run and element orb crates, citadel upgrades between waves, anything that carries over between runs, music.
