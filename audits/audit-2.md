# Security audit 2 (after stage 1d)

**When:** after stage 1d (slices 1d.1, 1d.2 and 1d.3), before stage 1e starts.
**Updated in 1d.3 (2026-11-11):** hero auras replaced the passive picks and the intermission (NOTES.md 2026-11-10 and 2026-11-11).
**Focus (BRIEF.md):** server authority over pickups, damage and cooldowns.
**How:** a cold subagent started from a Claude Code session, given only this prompt and the repo (the same deviation from the brief as audit 1, NOTES.md 2026-11-07). It gets one extra line on where to put scratch scripts, which ports to avoid, and to stop what it starts.
Every finding is fixed with a regression test (in `tests/regression/`) before stage 1e starts.

## Prompt for the cold audit

```text
You are doing security audit 2 of this repo. You have no build context on purpose.
Read audits/audit-2.md (this checklist) and the "Security guardrails and audits" section of BRIEF.md.
Audit 1 (audits/audit-1*.md) covered network input, trust boundaries, names and rate limits;
do not repeat it, but report anything in it that stages 1b–1d broke.
Treat every client as untrusted. Audit the code; do not change it.
For each checklist item, write PASS, FINDING or NOT APPLICABLE with evidence (file:line).
For each finding give: severity (high / medium / low), a concrete reproduction (a script or the
exact messages a malicious LAN client sends), the impact, and a proposed fix with the regression
test that would prove it. You may write and run throwaway scripts in a scratch folder to confirm a finding.
Write the report to audits/audit-2-findings.md and stop. Do not fix anything.
```

## Threat model

- As in audit 1: every other laptop on the game Wi-Fi may be hostile. It can run a modified client (or no client: raw `@colyseus/sdk` or a raw WebSocket) and send any message, in any order, at any rate under the limits.
- New since audit 1: a cheating player. In a co-op game the harm is mostly to the run's fairness (endless ammo, no cooldowns, invulnerability, auras where they shouldn't reach), but anything that crashes the room, blocks other players or corrupts the match log is a real fault.
- The host laptop is trusted. `CROSSFIRE_DEBUG=1` and `CROSSFIRE_LOAD_ROOM=1` are never set on a game night (Docker never sets them).

## Where to look

- `shared/types.ts` (`InputMessage`, `CAST_IDS`, `MSG`), `shared/rules/validation.ts` (`sanitizeInput`, `sanitizeDebugCrate`).
- `shared/rules/abilities.ts`, `shared/rules/pickups.ts`, `shared/rules/auras.ts`, `shared/rules/ring.ts`, `shared/rules/combos.ts`, `shared/tuning.ts`.
- `server/src/sim/world.ts` (tick order, `setInput`, casts, `useSlot`, the gun, the mortar mark, crates and grabs, the auras in `stepHeroes` and `stepBurns`, the basic attack's carried cooldown, `debugCrate`, `switchHero`), `server/src/sim/heroes.ts` (`applyKit`, `resetHero`), `server/src/sim/pickups.ts`, `server/src/sim/zones.ts`, `server/src/sim/combos.ts`, `server/src/sim/waves.ts`.
- `server/src/rooms/HoldRoom.ts`: message handlers, `debugAllowed`, `syncState` (what is synced), the match log events.
- `server/src/rooms/state.ts`: the synced schema.
- `client/src/game.ts`, `client/src/input/`, `client/src/hud/`: only to see what an honest client sends, and how synced strings reach the DOM.
- Existing tests: `tests/unit/server/{heroes,pickups,auras,attack-latch,combos,debug1d}.test.ts`, `tests/integration/{heroes,pickups,auras,debug-pickups,combos,pause}.test.ts`, `tests/unit/shared/{abilities,pickups,auras,validation}.test.ts`.

## Checklist

### Cooldowns and casts

1. Q, E and R are refused on cooldown, while not standing, while paused and with stale input; a refused cast never starts a cooldown or consumes anything. No sequence of `cast` values, sequence numbers or message timing gets more than one cast per cooldown.
2. The latched cast (`pendingCast`) can't be used to queue several casts or to cast after going down.
3. Cast targets: the zone point is clamped to cast range and the map; Flame step and Gust dash can't move a hero further than their rule, through the arena edge, or while frozen.
4. The basic attack's rate can't be exceeded (holding `attack`, toggling it every message, many messages per tick). Since 1d.3 a held click carries the leftover time into the next attack (NOTES.md 2026-11-11): check that the carry can't build up (idle time, an armed gun or mortar, going down, the debug switch) into a burst of attacks. Melee reach and arc, bolt range and aim assist are all decided on the server.
5. The debug hero switch keeps cooldowns and HP fraction and can't reset a cooldown or heal (with `CROSSFIRE_DEBUG=1`), and is fully off without it.

### Pickups

6. Crates: only a standing hero within `grabRadius` (centre to centre) with an empty slot takes one; two heroes in one tick resolve to one; a crate can't be taken twice or from afar; crate positions and kinds come only from the server's seeded generator.
7. R (`cast: 'r'`): refused with an empty slot, an armed gun or mortar, or not standing. Steroids heal is capped at max HP; flak can't be stacked beyond its multiplier or extended; it multiplies only enemy hits.
8. Gun: exactly `shots` shots per crate, at most one per `intervalSec` on average, damage and range from tuning; no way to refill ammo or keep the gun through a down. Gust doesn't speed up the gun.
9. Mortar: one mark per crate; the mark is clamped to the map; exactly 3 shells with the tuned timing, damage and radius; shells don't hurt heroes; a hero can't mark twice by sending `attack` edges fast.
10. Going down clears the slot, an armed gun or mortar and a running flak vest.

### Auras (new in 1d.3)

11. Auras are worked out on the server only, from server positions and statuses (`auraMask`, `stepBurns`). Only standing heroes give off an aura and only standing heroes receive one; each kind counts once per target; nothing a client sends adds an aura, stacks one, or widens its radius.
12. Bulwark multiplies with Steadfast, Stone skin and flak on enemy hits only (never the ring drain) and can't reach 0 damage; Wellspring heals at most its tuned rate, capped at max HP, never a downed or dead hero; Gust shortens only the basic-attack interval; Heat damages only risen enemies, once per enemy however many Embers stand near.
13. The removed 1d.2 messages (`choosePassive`, `debugIntermission`) are unknown types now: dropped and counted, never handled; there is no intermission state left a client could reach.

### Damage and health

14. Damage to heroes comes only from enemies and the ring; nothing a client sends lowers another hero's HP or raises its own beyond the rules (regen, Mending wave, steroids, revive).
15. Damage to enemies comes only from the server's own attacks, zones, combos, burns, Heat, gun and mortar. A client can't name a target, choose a damage amount, or apply an effect twice (e.g. burst hit-once, Kindle refresh).
16. HP never goes below 0 or above max; NaN or Infinity can't enter any HP, position, timer or multiplier (check every division and every value derived from client numbers).

### Debug commands (new in 1d.2)

17. `debugHero` and `debugCrate` are refused unless the server runs with `CROSSFIRE_DEBUG=1`, from host pages, outside a running run, and while paused; each is limited to once per `heroSwitchSec` per player. Nothing in production (`npm run server`, Dockerfile, docker-compose.yml) sets the flag.
18. With the flag on: a debug command can't crash the room, push the crate pool past its cap, or break the wave state machine. The debug hero switch can't be used to change auras in a way the rules don't allow (e.g. keep a Gust interval after switching away from Gale).

### Synced state, logs and the DOM

19. The synced state carries nothing a cheater could use beyond what the game shows (no RNG state or seed, no other players' inputs). Every synced string the client shows (crate kinds, act names, zone elements; the aura bits only select fixed chip names) is checked against a fixed table before it becomes text, and only through `textContent`.
20. New match log lines (`crate`, `pickup`, `used`) hold names and fixed ids only, and can't be forged or flooded by a client beyond what the game itself does.
21. Pools (crates, shells, zones, combos, bolts) stay bounded under any client behaviour; nothing a client sends grows server memory without bound.

## How to run things

- `npm ci`, then `npm test` (unit + integration + regression), `npm run lint`, `npm run test:e2e` (first time: `npx playwright install chromium`).
- `npm run server` starts the game server on port 2567 (`npm run build` first to serve the client). `CROSSFIRE_DEBUG=1 npm run server` turns the debug commands on, for checking item 18.
- `tools/smoke-server.ts` and `server/src/bots/` show how a scripted client connects with `@colyseus/sdk`.
