# Security audit 3 (before the first game night outside JCCJ's home)

**When:** slice 1g.3, after the art pass (1g.1, 1g.2), before any game night away from home.
**Focus (BRIEF.md):** LAN exposure, open ports, Docker config, logs.
**How:** a cold subagent started from a Claude Code session, given only this prompt and the repo (the same deviation from the brief as audits 1 and 2, NOTES.md 2026-11-07). It gets one extra line on where to put scratch scripts, which ports to use, and to stop what it starts.
Every finding is fixed with a regression test (in `tests/regression/`, or a config test for the Docker files) before stage 1 closes.

## Prompt for the cold audit

```text
You are doing security audit 3 of this repo. You have no build context on purpose.
Read audits/audit-3.md (this checklist) and the "Security guardrails and audits" section of BRIEF.md.
Audits 1 and 2 (audits/audit-1*.md, audits/audit-2*.md) covered network input, names, rate limits
and server authority; do not repeat them, but report anything in them that stages 1e–1g broke
(reconnect, the support flare, the settings, the 1g client).
Treat every device on the game network as untrusted. Audit the code and config; do not change them.
For each checklist item, write PASS, FINDING or NOT APPLICABLE with evidence (file:line, or the
command you ran and its output). For each finding give: severity (high / medium / low), a concrete
reproduction (a script, a command, or the exact requests a hostile device sends), the impact, and a
proposed fix with the regression test that would prove it. You may write and run throwaway scripts
in a scratch folder to confirm a finding.
Write the report to audits/audit-3-findings.md and stop. Do not fix anything.
```

## Threat model

- **The networks (JCCJ, 2026-11-13):** a friend's home Wi-Fi, or JCCJ's own phone hotspot or travel router. Hostile: any other laptop on that network (with a modified client, raw `@colyseus/sdk`, a raw WebSocket or plain HTTP), and **any household device** on a friend's Wi-Fi (phones, TVs, smart speakers, IoT), and a guest who is not playing.
- **Out of scope:** the internet (no port is ever forwarded) and a hostile Wi-Fi owner (who can see and change all traffic). Public or venue Wi-Fi is out of scope too, but say per item what would change there.
- **The host laptop and its user are trusted. Web pages open in the host's own browser are not** (any site the host visits could talk to `localhost:2567`).
- **Run mode away from home is Docker** (`docker compose up`, `docker-compose.yml`). Check `npm run server` (no Docker) lightly. `npm run dev` sets `CROSSFIRE_DEBUG=1` and is never used on a game night.
- `CROSSFIRE_DEBUG=1` and `CROSSFIRE_LOAD_ROOM=1` are never set on a game night.

## Known open items to check (parked earlier, see NOTES.md)

- **O2:** Colyseus echoes any `Origin` and doesn't check `Origin` on WebSocket upgrades, so a web page in the host laptop's browser might act as host.
- **O3:** the server binds `0.0.0.0` (all interfaces).
- **O4:** `/api/lan` lists Docker bridge (and maybe VPN or virtual) addresses.
- **P2:** emoji tag characters (U+E0020–U+E007F) as hidden text inside names.
- **P3:** a kicked address can still make HTTP seat reservations.
- **P4:** per-address limits vs IP aliases (IPv4 and IPv6, several addresses on one device).
- **P7:** dependency ranges (`^`) instead of exact Colyseus versions.
- **P8:** no per-address connection cap.
- **Docker:** no `no-new-privileges` (it breaks every exec under snap Docker's AppArmor, NOTES.md 2026-11-02 item 10); `cap_drop: ALL` instead.

## Where to look

- `server/src/index.ts` (bind address, env switches), `server/src/app.ts` (routes, static files, rooms), `server/src/http/guard.ts` (the LAN boundary in front of Colyseus), `server/src/lan.ts` (`/api/lan`).
- `server/src/rooms/HoldRoom.ts`: the host check, kick, reconnect (30 s window), bots, the perf reports, the match log events.
- `server/src/bots/` (how bot processes are started and talk to the room), `server/src/log/` (`MatchLog.ts`, `format.ts`, `perf.ts`).
- `shared/rules/validation.ts`, `shared/types.ts`, `shared/tuning.ts`.
- `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `tools/docker-check.sh`, `package.json` scripts, `package-lock.json`.
- `client/vite.config.ts`, `client/src/hud/join.ts` (reconnect token in localStorage, QR), `client/src/hud/host.ts`, `client/src/debug.ts` (`window.__crossfire`).
- NOTES.md entries that mention "audit 3".
- Existing tests: `tests/regression/`, `tests/unit/server/` and `tests/integration/` (Docker config tests, guard, reconnect).

## Checklist

### LAN exposure and open ports

1. **What listens, where.** List every listening socket the game can open: the game server (address, port), anything the bot processes open, Node inspector or debug ports, the Vite dev and preview servers, Playwright's server. Compare the code with the real laptop (`ss -tlnp`, `ss -ulnp`) while a production server runs. Nothing but the game port should be reachable from the LAN.
2. **Bind address (O3).** `0.0.0.0` vs binding to the game network's interface only. Is it worth it, given Docker host networking and the host's other interfaces (Docker bridge, VPN)? What would a fix cost the host (finding the right interface at a friend's house)?
3. **`/api/lan` (O4).** What it reveals and to whom (any LAN device can call it). Docker bridge, VPN, virtual and IPv6 addresses. Does a non-host need it at all?
4. **HTTP surface.** Every route and static file served: nothing outside `client/dist` (path traversal, encoded slashes, dotfiles, source maps, `index.html` fallbacks), no directory listing, no stack traces or file paths in error responses, `x-powered-by` off, reasonable headers. Unknown routes and methods.
5. **Origin and cross-site requests (O2).** Can a web page in the host's browser (or a LAN guest's browser) create a room as host, start, restart, kick, add bots, or read the room list? Check matchmaking requests (CORS preflight, simple requests), the WebSocket upgrade, and DNS rebinding against `localhost:2567` / `127.0.0.1:2567`.
6. **The host check on the real path.** Host-only means loopback only: check IPv6 loopback, IPv4-mapped IPv6 (`::ffff:127.0.0.1`), link-local, the laptop's own LAN address, and Docker host networking (the container sees the real peer address).
7. **Parked per-address items:** P3 (kicked address still reserves seats), P4 (one device with several addresses: IPv4 + IPv6, temporary IPv6 addresses), P8 (how many raw TCP or WebSocket connections one device can hold open, and what that costs the server), P2 (tag characters in names).
8. **Reconnect over the LAN (stage 1f).** Can the reconnection token be guessed, replayed from another device, or read from the URL, the logs, or another page? Can a hostile device take a seat or a hero during the 30 s window? Does `reconnect` in the matchmaking gate open anything the gate closed before?
9. **Test-only switches.** `CROSSFIRE_DEBUG`, `CROSSFIRE_LOAD_ROOM`, `testRooms`, `lanClients`: none reachable in Docker or `npm run server`. The client's `window.__crossfire` debug view in the production build: what it exposes (read-only? anything the server doesn't already send?).
10. **The join QR code and URL.** What they contain (address and room code only); nothing else leaks.

### Docker config

11. **`Dockerfile`:** base image pinning (tag vs digest), the non-root `node` user, `npm ci --omit=dev` from the lockfile, nothing secret or unneeded in the image (check `.dockerignore`: `.git`, `.claude`, logs, tests, `assets/`), the HEALTHCHECK, what runs at runtime (`tsx`: is it a production dependency, and is it a risk?).
12. **`docker-compose.yml`:** `network_mode: host` (why, and what it exposes compared with a port mapping), `read_only`, `tmpfs`, `cap_drop: ALL`, the missing `no-new-privileges` (known), `restart: unless-stopped` (does the server come back after a reboot without the host knowing, at home or away?), no memory, CPU or pids limit, `docker logs` growth (log driver and rotation).
13. **The real Docker install (read-only).** Snap or apt, version, who can use the daemon socket, whether Docker's iptables rules open anything beyond the game port, and how ufw (if used) interacts with host networking. Commands that need sudo: write them down for JCCJ instead of running them.
14. **Dependencies:** `npm audit --omit=dev`, P7 (pin exact versions?), the lockfile is committed and the Docker build uses it.

### Logs

15. **Match logs:** names only (no addresses, tokens, user agents or other personal data); file names (time and room code); file permissions on the host and in the container; no path tricks through the room code or `LOG_DIR`.
16. **Log growth:** can a client grow a log file or the number of log files without bound (join/leave loops, reconnects, flares, perf reports, kicks)? Measure a long run's log size. Retention: logs are never deleted. Is there an easy delete path, and should there be a cap?
17. **Console and `docker logs`:** what the server prints in response to client input (errors, warnings); can a client flood it?
18. **Perf lines (client fps reports):** validated, capped and rate-limited; nothing a client sends reaches the log unchecked.

### Regressions and the game night

19. **Did 1e–1g break audits 1 and 2?** Run `tests/regression/` and look at what 1e–1g added (the flare, the settings, reconnect, the 1g client) against the audit 1 and 2 checklists.
20. **Game-night host checklist.** Draft the short list the host should follow before playing away from home (firewall, Docker up, no `npm run dev`, no other servers on the laptop, what to do after the night, e.g. stop the container, delete logs).

## How to run things

- `npm ci`, then `npm test` (unit + integration + regression), `npm run lint`, `npm run test:e2e` (first time: `npx playwright install chromium`).
- `npm run build`, then `PORT=<port> npm run server` starts a production game server (`BIND_HOST` defaults to `0.0.0.0`).
- `tools/smoke-server.ts` and `server/src/bots/` show how a scripted client connects with `@colyseus/sdk`. `tests/regression/raw.ts` has raw HTTP and WebSocket helpers.
- `docker compose config` shows the resolved compose file without starting anything.
