# Security audit 3: findings

**Scope:** slice 1g.3, at commit `f530552` (1g.2). Focus: LAN exposure, open ports, Docker config, logs, plus anything stages 1e–1g broke in audits 1 and 2.
**Method:** a cold read of the code and config, plus live probes against a production server (`NODE_ENV=production PORT=2690 LOG_DIR=<scratch>/logs node --import tsx server/src/index.ts`). The probes ran from the laptop's LAN address `192.168.1.11` and its second IPv4 address `172.16.0.2` (Cloudflare WARP), and from loopback where a probe stood in for a web page in the host's own browser.
**Scratch scripts:** `/tmp/claude-1000/-home-joey-Documents-Projects-crossfire/4221c2d2-f09f-4bb6-a1de-666e26cf5b84/scratchpad/audit3/` (`lib.mjs`, `o2.mjs`, `p3.mjs`, `p4b.mjs`, `lock.mjs`, `recon.mjs`, `p2.ts`).
**Not changed:** nothing in the repo except this file. Port 2567 was never used. The audit server (pid in `server.pid`) was stopped, and `ss -tlnp | grep :269` came back empty afterwards. No sudo was used, no image was built and no container was started.
**Not measured live:** P8 (connection flood). The cost of many idle connections is argued from Node's defaults and the process limits below, not from a flood run.
**Versions:** `@colyseus/core` 0.18.25, `@colyseus/ws-transport` 0.18.4, `ws` 8.22.1, `express` 5.3.0, `tsx` 4.23.15, Node image `node:22.23.4-bookworm-slim`, Docker 29.8.0 (snap).

## Summary

| #   | Finding                                                                                                                                                                                            | Severity                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| A1  | **O2 confirmed.** A web page in the host's browser (or one rebound by DNS) finds the room code by brute force in about 2.5 min, joins as **host**, and kicks players                               | **HIGH**                             |
| A2  | The host laptop exposes other services to the LAN: ufw is off; Apache :80, AnyDesk :7070, a Docker-published MySQL :3316 and a web app :5003 all listen on 0.0.0.0                                 | **HIGH** (host setup, not game code) |
| A3  | Reconnect (1f): replaying a reconnection token, or a genuine reload while the old socket is still open, force-closes the live player, and the room then **removes** them. Logged as `protocol`     | **MEDIUM**                           |
| A4  | P3 + P4: a kicked address still gets seat reservations. Reservations count toward Colyseus' `maxClients` (12), so about 4 addresses on one device lock the lobby; 2 addresses already hold 2 seats | **MEDIUM**                           |
| A5  | Docker: no log rotation, no memory/pids/CPU limit, `restart: unless-stopped` brings the LAN-facing server back after every reboot, base image pinned by tag only                                   | **LOW**                              |
| A6  | P8: no per-address or total connection cap; Node defaults hold a connection for up to 60 s before headers and 300 s per request; fd limit 1,048,576                                                | **LOW**                              |
| A7  | O4: `/api/lan` (any LAN device, any Origin) lists the Docker bridge `172.18.0.1` and the VPN address `172.16.0.2`                                                                                  | **LOW**                              |
| A8  | P2: emoji tag characters carry hidden text inside a name (`"Bob"` + 13 hidden characters accepted) and reach the match log raw                                                                     | **LOW**                              |

Accepted risk, outside any code fix: everything is plain HTTP and WS. On a shared-password (WPA2-PSK) Wi-Fi, another member who captures the handshake can decrypt traffic, and an ARP-spoofing laptop can read reconnection tokens or change the JS the server sends. The threat model rules out a hostile Wi-Fi owner but not a hostile laptop doing ARP spoofing. TLS on a LAN without a CA is not practical, so this goes in the game-night checklist ("only play on a network whose other members you'd lend your laptop to"). It also explains how A3's token could leak.

Everything else passed. Audits 1 and 2 still hold (see item 19).

---

## A1: a cross-origin page in the host's browser becomes host (O2, DNS rebinding) (HIGH)

**Checklist:** 5 (fails), 6 (the loopback check is right, but loopback is not "the host").

**Where.**

- `server/src/http/guard.ts:152-172`: the guard checks the method, route, body size and loopback. It never checks `Origin` or `Host`.
- `guard.ts:187`: the guard's own refusals echo `req.headers.origin`.
- Colyseus answers every response with `Access-Control-Allow-Origin: <echoed origin>` (or `*`) and `Access-Control-Allow-Credentials: true` (seen on every route, `curl -sI`).
- `HoldRoom.onAuth` (`HoldRoom.ts:430-435`) grants `role: 'host'` to any loopback socket. The ws-transport (`WebSocketTransport.mjs onConnection`) never looks at `Origin`.
- A loopback caller has no `ReservationLimiter` (`guard.ts:169`), so it can try codes as fast as the server answers.

**Reproduction** (`o2.mjs`). A real host plus a LAN player Alice are in room `SMSM`. The "page" speaks from 127.0.0.1 with `Origin: https://evil.example`:

```
preflight 204 ACAO= https://evil.example ACAH= Origin, X-Requested-With, Content-Type, Accept, Authorization ACAC= true
brute force: 6553 wrong codes in 3 s = 2182/s, statuses { '522': 6553 } -> whole space (331,776) in ~2.5 min worst case
evil page joined as HOST via ws with Origin https://evil.example session GTkJD4Y-O
alice close code after evil kick: 4021 (4021 = kicked)
```

The requests the page sends are `POST http://127.0.0.1:2567/matchmake/joinById/<code>` with body `{"role":"host"}`, then `new WebSocket('ws://127.0.0.1:2567/<processId>/<roomId>?sessionId=<sid>')`, then a `kick`/`start`/`restart`/`addBot` frame. More from the same run:

- `Content-Type: text/plain` (a "simple" request with no preflight) also creates rooms: `{"roomId":"VSRP",...}`.
- **DNS rebinding:** `Host: rebind.evil.example:2690` with a matching `Origin` → `create` answered 200 (`{"roomId":"GJLN"}`). The server accepts any `Host`, so a rebound page is same-origin, and an Origin-only check would not stop it.
- `GET /api/lan` with a foreign Origin → 200, readable (ACAO echoed).

**Impact.** Any page the host opens during a game night can end the run, kick anyone (who then waits 60 s), force-start, and add bots. Ad frames, a music site or a link a guest sends all count. It is the same impact as audit 1's F1, by another route. The only thing in the way is the browser:

- Chrome's Local Network Access permission prompt (public site → loopback) blocks it if the host answers "Block". It does nothing if the host clicks "Allow" or if the browser doesn't enforce it.
- The laptop runs **Brave** (seen in `ps`), not the Chrome the brief assumes, so check Brave's behaviour too.

The server must not depend on the browser here.

**Proposed fix** (all in `GuardedServer`, before Colyseus or Express sees anything, for both `request` and `upgrade`):

1. **Host allow-list (stops rebinding):** accept `Host` only if it is `localhost`, `127.0.0.1` or `[::1]`, or one of `lanAddresses(...)`/`LAN_HOST`, each with the server's port. Anything else gets 421 on HTTP and a destroyed socket on upgrade.
2. **Origin check:** if `Origin` is present, it must equal `http://<Host>`. A request without `Origin` (non-browser tools, bots) passes. On loopback, for `create` and for any socket that will ask for `role: 'host'`, require `Origin` to be absent or a loopback origin (`http://localhost:<port>`, `http://127.0.0.1:<port>`).
3. **Stop echoing Origin:** override `matchMaker.controller.getCorsHeaders` to return no CORS headers (the production client is same-origin). Drop `refuse()`'s echo too. Keep a dev-only allowance for Vite's `http://<host>:5173`, behind the same switch as `CROSSFIRE_DEBUG`.
4. Optional: `X-Frame-Options: DENY` / `Content-Security-Policy: frame-ancestors 'none'` on `/` and `/host`, so a page cannot frame the host page and trick the host into clicking Kick or Start.

**Regression test** (`tests/regression/cross-origin.test.ts`), against `createApp()` on a test port:

- (a) `POST /matchmake/create/hold` from loopback with `Origin: https://evil.example` → 403, and no room is created.
- (b) The same with `Host: rebind.evil.example:<port>` and a matching Origin → refused.
- (c) A raw `ws` upgrade with `origin: 'https://evil.example'` on a valid reservation → closed, never JOIN_ROOM.
- (d) The SDK client without an Origin (bots, `smoke-server.ts`) still works.
- (e) `/api/lan` with a foreign Origin returns no `Access-Control-Allow-Origin`.

---

## A2: other services on the host laptop are reachable from the LAN (HIGH, host setup)

**Checklist:** 1 (fails: the game is not the only thing reachable), 13, 20.

**Evidence** (read-only commands):

```
$ grep ENABLED /etc/ufw/ufw.conf
ENABLED=no
$ ss -tlnp     (non-loopback listeners)
0.0.0.0:3316  [::]:3316    docker-proxy -host-ip 0.0.0.0 -host-port 3316 -container-ip 172.18.0.3 -container-port 3306   (MySQL)
0.0.0.0:5003  [::]:5003    docker-proxy ... -container-ip 172.18.0.2 -container-port 8080                                (php -S web app)
*:80                       apache2
0.0.0.0:7070  [::]:7070    AnyDesk
$ for p in 80 3316 5003 7070; do timeout 2 bash -c "</dev/tcp/192.168.1.11/$p" && echo open; done
80 open / 3316 open / 5003 open / 7070 open
$ systemctl list-units --state=running | grep ...
anydesk, apache2, mongod (127.0.0.1 only), mysql (127.0.0.1 only), ollama (127.0.0.1 only), snap.docker.dockerd
```

**Reproduction from a hostile device at a friend's house:** `nmap -p- <host-laptop-ip>` lists 80, 2567, 3316, 5003 and 7070. `mysql -h <ip> -P 3316 -u root` reaches a database. `curl http://<ip>/` and `curl http://<ip>:5003/` reach whatever is served there.

**Impact.** The game itself is well-guarded, but the laptop it runs on offers a database, two web servers and a remote-desktop listener to every phone, TV and guest on someone else's Wi-Fi. Even if ufw is turned on, it would not cover 3316 and 5003: Docker-published ports are DNAT'd in `PREROUTING`/`FORWARD` and skip ufw's `INPUT` rules. On public Wi-Fi (out of scope) this would be the main exposure.

**Proposed fix** (host setup, no game code):

- Before a night away, stop the containers that publish 3316 and 5003, or change those projects to publish on `127.0.0.1:3316:3306` and the like.
- Run `sudo systemctl stop apache2 anydesk` (or bind Apache to 127.0.0.1).
- Turn the firewall on with only the game allowed from the local subnet: `sudo ufw default deny incoming && sudo ufw allow from <subnet>/24 to any port 2567 proto tcp && sudo ufw enable`. The game container uses `network_mode: host`, so ufw does govern 2567.
- For Docker-published ports, also add rules to the `DOCKER-USER` chain, or keep them on 127.0.0.1.

**Regression test.** A host-side check in `tools/docker-check.sh`, or a new `tools/lan-exposure-check.sh` that the game-night checklist runs. It parses `ss -Htln` and FAILs on any listener not bound to loopback other than the game port (`*:2567`/`0.0.0.0:2567`). Its unit test (`tests/unit/tools/lan-exposure.test.ts`) feeds it a canned `ss` output with `0.0.0.0:3316` and expects FAIL; an output with only `0.0.0.0:2567` and loopback listeners passes.

**Commands for JCCJ to run (need sudo):**

```
sudo ufw status verbose
sudo iptables -S DOCKER-USER; sudo iptables -t nat -S DOCKER
sudo ss -tlnp            # owners of 80, 7070, 5003, 3316
sudo docker ps --format '{{.Names}} {{.Ports}}'
```

---

## A3: a reconnect while the old socket is still open removes the player (MEDIUM)

**Checklist:** 8 (fails partly), 19.

**Where.**

- Colyseus `Room.checkReconnectionToken` (`node_modules/@colyseus/core/build/Room.mjs:455-466`): when the token belongs to a client that is **still connected**, it calls `#_forciblyCloseClient(client, CloseCode.WITH_ERROR)` (4002) and returns that sessionId, expecting `onDrop` to allow the reconnection.
- `HoldRoom.onDrop` (`HoldRoom.ts:487-497`) refuses to wait when `code === FORCED_CLOSE` (4002, the same code), so the player goes straight to `onLeave` with reason `protocol`.
- The new socket then fails with 4003, so nobody gets the seat back.

**Reproduction** (`recon.mjs`). Alice joins from 192.168.1.11, the run starts, and her token (`KBCQ:<9 chars>`) is POSTed from 172.16.0.2:

```
wrong token -> 524 reconnection token invalid or expired.
replayed token from 172.16.0.2 -> 200 seat for 4Usis5ARH
alice close code 4002 ; players  ; heroes 0
attacker socket: closed 4003
```

The match log recorded `{"ev":"left","name":"Alice","reason":"protocol"}`, then `{"ev":"end","reason":"empty"}`.

**What holds:** the token is a 9-character nanoid (about 54 bits), so it can't be guessed. Each address gets 2 attempts per 5 s (`guard.ts:168-170`). A wrong token gets 524. The attacker never gets Alice's seat or hero. The token is in `localStorage` (`client/src/net/resume.ts`), not in the page URL, the QR code (`host.ts:129`: address and code only) or the logs.

**Impact.**

- (1) **Hostile:** anyone holding a leaked token (A9-style sniffing, or a moment at the victim's unlocked laptop) can eject that player from the run for good with one POST. The log blames the victim (`protocol`).
- (2) **Functional, more likely:** this is exactly the 1f case. A player's Wi-Fi drops silently and they reload, but the server still sees the old socket (6–9 s, NOTES P5). The reload's `reconnect` then _removes_ them instead of resuming. Stage 1f's "reload takes your seat back" fails in the case it was built for.

**Proposed fix.**

- Wrap `checkReconnectionToken` in the `HoldRoom` constructor, the way `_onMessage` already is. When the token matches a live client, mark that sessionId as `replaced` before calling the original. In `onDrop`, treat `replaced` like a normal drop (allow the reconnection), and log `ev: 'dropped'`.
- Optionally (JCCJ to decide): a LAN reconnect must come from the same address as `seatIps.get(sessionId)`. That blocks a replay from another device, at the cost of a player whose DHCP address changes.
- Also run the kick cooldown on reconnect: today `onReconnect` doesn't check `kicks`. A kicked player's wait is rejected, so that path is closed for now, but it isn't stated in code.

**Regression test** (`tests/regression/reconnect-replay.test.ts`, using `ReconnectHoldRoom`): a player in a run, then `POST /matchmake/reconnect/<room>` with that player's token while their socket is open. Assert:

- (a) the player is not removed from `state.players` (they wait, `connected=false`);
- (b) the new socket completes JOIN in the same seat with the same hero;
- (c) the log has no `left`/`protocol` line for them.

With the address rule added: (d) the same POST from a different `localAddress` is refused and the original socket stays open.

---

## A4: kicked addresses keep reserving seats; aliases multiply per-address limits; reservations can lock the lobby (MEDIUM; P3, P4)

**Checklist:** 7.

**Where.**

- The kick cooldown and one-seat rule are checked only on the socket, in `onAuth`/`onJoin` (`HoldRoom.ts:438-440, 464-467`). The HTTP guard reserves a seat for any address within `ReservationLimiter` (2 per 5 s, `guard.ts:168-170`).
- Colyseus counts unconsumed reservations toward `maxClients` (`HoldRoom.ts:131`, 8 + 4 = 12) and locks the room when it is reached.
- Every per-address rule (1 seat, 2 reservations, 60 s kick) keys on the IPv4 address. A hostile laptop on a friend's Wi-Fi can add addresses to itself (`ip addr add 192.168.1.200/24 dev wlan0`, or extra DHCP leases with random MACs).

**Reproduction.**

- `p3.mjs`, one machine, two IPv4 addresses (192.168.1.11 and 172.16.0.2, both bound with `localAddress`):
  ```
  P4: one machine, two IPv4 addresses -> 2 seats: Mallory, Mallory 2
  P3: kicked address, 2 POSTs -> 200 200 (200 = seat reserved for 5 s)
  P3: kicked address WS join -> refused (429/undefined)
  ```
- `lock.mjs`: a host plus 3 players (4 clients), then 8 open reservations. This is what 4 LAN addresses × 2 produce; loopback stood in for the 4 addresses, because this laptop's Docker NAT folds its other aliases into 192.168.1.11. Result:
  ```
  5th friend (LAN) while 8 reservations are open -> 522 room "LYWR" is locked
  after the reservations lapse -> 200 reserved
  ```
  Re-POSTing every 5 s keeps the lock indefinitely.
- IPv6 is **not** a way in: the server binds `0.0.0.0` (IPv4 only; `ss` shows `0.0.0.0:2690`), so temporary IPv6 addresses don't reach it.

**Impact.** The kick does stop a kicked device from _joining_, but it can still deny the lobby to everyone. With a handful of aliases one device can hold several seats (the host has to kick each one), or lock the room so friends get "room is locked". Griefing only; no control is gained.

**Proposed fix.**

1. Move the kick cooldown check to the HTTP guard as well: share one `KickCooldown` (static on `HoldRoom`, or a module singleton that the guard reads) and refuse `joinById`/`reconnect` from a blocked address with 403 `kickedWait` before any reservation.
2. Decouple Colyseus' lock from the player cap: raise `maxClients` well above 12 (e.g. 64). Keep the real cap of 8 players in `onJoin` (already there) and add a cap on concurrent _unconsumed_ reservations per LAN address (1) and in total (e.g. 8) in the guard.
3. Accept P4 as an IP-level limit that can't be fully fixed; record it. The host's kick plus (1) handles a few aliases; a device with dozens of aliases is out of scope for a friends' night.

**Regression test** (`tests/regression/kicked-reserve.test.ts`, `lanClients: true`):

- (a) After a kick, `POST joinById` from that address gets 403 `kickedWait` and does not reserve a seat (check through `matchMaker` that the room's reserved seats are unchanged).
- (b) With 4 clients joined, 8 open reservations from 4 test addresses (`localAddress` 127.0.0.2–5, which Linux routes on `lo`, using a test switch that treats 127.0.0.2+ as LAN) do not lock the room: a 5th player still joins.

---

## A5: Docker config gaps (LOW)

**Checklist:** 11, 12 (partly fail), 13.

**Evidence.**

- `docker compose config` (above): no `logging:`, no `mem_limit`/`pids_limit`/`cpus`, `restart: unless-stopped`.
- `/var/snap/docker/current/config/daemon.json` is `{"log-level": "error"}`, so the default `json-file` driver runs with **no `max-size`**.
- `Dockerfile:4,15`: `FROM node:22.23.4-bookworm-slim` (a tag, not `@sha256:`).
- `/var/run/docker.sock` is `srw-rw---- root root`: only sudo can use the daemon (good). Note that user `joey` is in the `lxd` group, which is root-equivalent; that isn't game-related.

**Impact.**

- **Logs:** `docker logs` grows without bound. It is quiet in production (my whole probe session printed one line; Colyseus prints stacks only for non-`ServerError`s, and audit 1 P6 bounded the per-malformed-frame stack), so this is slow growth, not a flood.
- **Restart:** the snap `dockerd` starts at boot, so `unless-stopped` brings the LAN-facing server back on 0.0.0.0:2567 after any reboot, at home or at the next café, unless the host ran `docker compose down` (a `docker stop` survives, a reboot after a crash doesn't).
- **Limits:** no memory or pids limit means a future leak or fork bug can take the whole laptop with it.
- **Base tag:** the image can change under the same name on rebuild.

**Proposed fix** (compose):

```yaml
restart: 'no' # or on-failure:3; the host starts it on purpose each night
mem_limit: 1g
pids_limit: 256
cpus: 2
logging: { driver: json-file, options: { max-size: 10m, max-file: '3' } }
```

Also pin `FROM node:22.23.4-bookworm-slim@sha256:<digest>`, and refresh the digest on purpose.

**Regression test.** Extend `tests/unit/tools/docker.test.ts` (it already parses the compose file with `yaml`) to assert `logging.options.max-size`, `mem_limit`, `pids_limit`, `restart !== 'always' && restart !== 'unless-stopped'`, and that both `FROM` lines contain `@sha256:`.

---

## A6: no connection cap (P8) (LOW)

**Checklist:** 7 (P8).

**Evidence.**

- `grep -rn "headersTimeout|requestTimeout|maxConnections|keepAliveTimeout" server/src` → nothing set. The Node defaults (`node -e`) are `headersTimeout 60000`, `requestTimeout 300000`, `keepAliveTimeout 5000`, `maxConnections undefined`.
- Process limit: `Max open files 1048576`.
- `GuardedServer` has no `connection` handler. WS upgrades aren't counted per address: an upgrade with no `sessionId`/`roomId` gets ws-transport's latency-probe socket, which answers each message with a PING for 1 s (`WebSocketTransport.mjs onConnection`), and it isn't limited either.
- Not measured live (see the note at the top).

**Impact.** One device can hold a very large number of idle or slow-header TCP connections (each held up to 60 s and re-opened at will), and the server and container have no ceiling below the fd limit. Expect memory growth and accept-queue pressure, not a takeover. The frame gate, join-ack timeout and backlog drop already bound everything _after_ a seat is taken.

**Proposed fix.** In `GuardedServer`:

- `this.on('connection', s => ...)` counts open sockets per `remoteAddress` and destroys anything over e.g. 16 per LAN address (loopback exempt);
- set `server.maxConnections = 512`, `headersTimeout = 10_000`, `requestTimeout = 15_000`.

**Regression test** (`tests/regression/connection-cap.test.ts`, `lanClients: true`): open 17 sockets from one address and assert the 17th is closed within 100 ms while the first 16 stay open; assert a socket that sends no complete headers is closed by about 10 s; assert `GuardedServer`'s `headersTimeout`/`maxConnections` values.

---

## A7: `/api/lan` reveals virtual and VPN addresses to anyone (O4) (LOW)

**Checklist:** 3.

**Evidence.**

- `curl http://192.168.1.11:2690/api/lan` → `{"addresses":["192.168.1.11","172.18.0.1","172.16.0.2"]}`. Those are the Wi-Fi address, the Docker bridge `br-28b052b1aeb2` and the Cloudflare WARP tunnel (`ip -br addr`).
- It is answered to any LAN device and, with ACAO echoed, to any web page.
- `lan.ts:20-35` filters on private IPv4 only, not on interface. IPv6 and public addresses are correctly left out.
- Only the host page uses it (`client/src/hud/host.ts:115`, `connection.ts:102`). It picks `addrs[0]`, so the ranking (192.168 > 10 > 172) usually picks the Wi-Fi. But at a friend's house on `10.x`, or with a VPN on `192.168.x`, the QR could point at the wrong address.

**Impact.** Minor information leak (that a VPN is in use, and Docker networks), plus a possible wrong QR address.

**Proposed fix.**

- Serve `/api/lan` to loopback callers only (403 otherwise), since only the host page needs it.
- Skip interfaces named `docker*`, `br-*`, `veth*`, `virbr*`, `tun*`, `wg*` and `CloudflareWARP`, and rank the interface of the default route first (`ip route get 1.1.1.1`, or `LAN_HOST`).

**Regression test** (`tests/unit/server/lan.test.ts`): `lanAddresses` with a fake `networkInterfaces()` holding `wlp0s20f3: 10.0.0.5`, `br-x: 172.18.0.1`, `CloudflareWARP: 172.16.0.2`, `tun0: 192.168.100.2` returns `['10.0.0.5']`. An integration case: `GET /api/lan` via `lanClients: true` → 403.

---

## A8: emoji tag characters hide text in names (P2) (LOW)

**Checklist:** 7 (P2), 15.

**Where.** `shared/rules/validation.ts:191-196,216`: `isAfterBase` keeps U+E0020–E007F after _any_ kept character, not only inside a flag sequence (U+1F3F4 … U+E007F).

**Reproduction** (`p2.ts`, `npx tsx`): the input `'Bob' + tags('admin says hi')` gives:

```
accepted; visible-looking name "Bob"; UTF-16 length 29 ; hidden text kept: "admin says hi"
skeleton "bob" (duplicate check unaffected)
JSON.stringify keeps tags raw: true
```

**Impact.** Up to about 30 invisible characters per name (the 64-unit cap) travel to every client and into the match log. There's no injection: the text is rendered as `textContent`, the log line is JSON, and `nameSkeleton` strips them, so duplicate names are still caught. It's a covert-text and log-hygiene issue only.

**Proposed fix.** Keep tag characters only after U+1F3F4 (or a tag directly after it), and only when the run ends with U+E007F; drop them everywhere else.

**Regression test** (extend `tests/regression/name-lookalikes.test.ts` or `name-separators.test.ts`):

- `sanitizeName('Bob'+tags('hi'))` → `'Bob'`;
- the England flag `🏴󠁧󠁢󠁥󠁮󠁧󠁿` is kept intact;
- `'🏴'+tags('gbeng')` without the terminator → `'🏴'`.

---

## Checklist results

### LAN exposure and open ports

1. **FINDING (A2)** for the laptop; **PASS** for the game.
   - The production game opens exactly one TCP listener: `0.0.0.0:<PORT>` (`ss`: `LISTEN 0.0.0.0:2690 node`), with no UDP.
   - Bot processes are `fork`ed with IPC and `execArgv: ['--import','tsx']` (`server/src/bots/supervisor.ts:41-43`). They only connect _out_ to `botUrl` = `127.0.0.1` (`index.ts:13-14`), so they have no listener and no `--inspect`.
   - No inspector flag appears anywhere (`Dockerfile:31`, `server/package.json`).
   - Vite dev (`client/vite.config.ts`: `host: true`, 5173) and `vite preview` (4173; it inherits `server.host`) listen on **all interfaces**. Dev only, never on a game night; add to the checklist.
   - Playwright's server binds `127.0.0.1` (`playwright.config.ts:22`).
   - Other listeners on the laptop: A2.
2. **PASS (keep 0.0.0.0), with a note.**
   - `index.ts:5` and `docker-compose.yml` use `0.0.0.0`, which is IPv4 only, so IPv6 isn't served.
   - Binding to the Wi-Fi interface alone would hide the game from the Docker bridge and the VPN interface. But the host would have to find the right address at every friend's house (`BIND_HOST=$(ip -4 route get 1.1.1.1 | ...)`), and binding to one address would break the host page at `localhost` (the loopback host check needs 127.0.0.1), so it would need two listeners.
   - The real exposure is the other services (A2), not the game's bind. The cheaper control is `ufw allow from <subnet> to any port 2567`.
   - On public Wi-Fi the bind would matter more; there, firewall to the subnet as well.
3. **FINDING (A7).**
4. **PASS** (except CORS, see A1).
   - Every probe went through `curl --path-as-is` from the LAN address. `/`, `/host`, `/host/`, `/HOST` and `/index.html` give the 391-byte index. `/api/lan` is open (A7). `/__healthcheck` gives "OK".
   - Everything else is 404 with the 140–170-byte Express "Cannot GET" page: `/.env`, `/.git/config`, `/package.json`, `/../package.json`, `/%2e%2e/package.json`, `/assets/%2e%2e/%2e%2e/package.json`, `/assets/..%2f..%2fpackage.json`, `/..%5c..%5cpackage.json`, `//etc/passwd`, `/server/src/index.ts`, `/%00`, `/%ff`, `/%`, `/assets/%c0%ae%c0%ae/`, `/assets/` and `/models/` (no directory listing), `/matchmake`, `/monitor`, `/playground`, `/colyseus`.
   - There is no source map in `client/dist` (`ls client/dist/assets`: one `.js`, one `.css`). `manifest.json` has relative model sources only.
   - No stack traces or paths in any response under `NODE_ENV=production`. `x-powered-by` is absent. The 404 page carries `CSP: default-src 'none'` and `nosniff`.
   - Methods: PUT, DELETE, PATCH, TRACE and PROPFIND get 405 (`guard.ts:155`); OPTIONS gets 204.
   - Weak spots: every response has `Access-Control-Allow-Origin` (echo or `*`) with `Allow-Credentials: true`, and `/`/`/host` have no frame protection (A1, items 3–4). `npm run server` without `NODE_ENV=production` would show Express stack traces for errors. Docker sets it (`Dockerfile:16`), so tell the host to use Docker.
5. **FINDING (A1).**
6. **PASS for the address logic, FINDING via A1.**
   - `isLoopbackAddress` (`validation.ts:561-566`) accepts `127.0.0.0/8`, `::ffff:127.x`, `::1` and its long form. It rejects link-local and the laptop's own LAN address: the probes from `192.168.1.11` were treated as LAN (one-seat and per-address limits applied, `p3.mjs`), and `docker-check.sh:118-121` checks this in the container.
   - The forged-IP headers are still stripped (`guard.ts:176-180`; `host-spoof.test.ts` passes).
   - Under host networking the container sees the real peer address. There's no NAT on the game's path; this laptop's Docker MASQUERADE only rewrote traffic sourced from its own bridge addresses.
   - The gap is that "loopback" includes every web page in the host's browser (A1).
7. **FINDING (A4: P3, P4; A6: P8; A8: P2).**
8. **FINDING (A3)**, otherwise PASS.
   - The token can't be guessed (9-character nanoid; wrong token → 524; 2 tries per 5 s per address).
   - It isn't in the page URL or the QR, and it isn't logged (grep of the probe log for `sessionId|reconnectionToken|192.168|172.16|127.0.0` → 0).
   - It is in `localStorage` for the game origin only (`resume.ts:9,29`), and in the WS upgrade query string (`?reconnectionToken=`), which is plaintext on the wire (accepted-risk note).
   - A hostile device can't take a dropped player's seat or hero without the token.
   - Allowing `reconnect` in the gate (`validation.ts:511`) opens nothing new beyond A3: it shares the per-address limit (`guard.ts:168`), and Colyseus' `reconnect()` needs a live `_reconnections` entry.
   - Note: `onReconnect` doesn't check the kick cooldown or the address (A3 fix).
9. **PASS.**
   - `CROSSFIRE_DEBUG`/`CROSSFIRE_LOAD_ROOM` are read only in `index.ts:8,17`. Neither is set in `docker-compose.yml`, `Dockerfile` or `server/package.json` (`docker compose config` shows only PORT, BIND_HOST and LOG_DIR), and `docker.test.ts` asserts it.
   - `testRooms`/`lanClients` are `createApp` options that only tests pass (`app.ts:48-61,71-83`); `index.ts:21` passes neither.
   - The client's `?debug=1` (`input/cast.ts:80`) only lets the client _send_ `debugHero`/`debugCrate`, which the server refuses unless `HoldRoom.debugHeroSwitch` is set (`HoldRoom.ts:1003-1010`).
   - `window.__crossfire` (`client/src/debug.ts`) is in the production bundle. It is a plain object of display state the client already holds (phase, own position, counts, settings, sound state). It has no tokens, no other players' inputs and no functions, so it controls nothing.
10. **PASS.** The join URL and QR are `http://<addrs[0]>:<port>/?code=<ROOM>` (`client/src/hud/host.ts:127-135`), nothing else. The address comes from `/api/lan` (see A7 on picking the wrong interface).

### Docker config

11. **PASS with A5 items.**
    - Multi-stage build; the runtime stage runs `npm ci --omit=dev` from the committed `package-lock.json` (`Dockerfile:18-22`), `USER node` (`:27`), `/app/logs` owned by node (`:26`).
    - The runtime copies only `shared/`, `server/`, the package files and `client/dist` (`:23-25`), so `.git`, `.claude`, logs, tests, `assets/`, `audits/` and NOTES never reach the image. `.dockerignore` keeps `.git`, `.claude`, `logs`, `assets/kaykit` and `node_modules` out of the build context. `audits/`, `tests/` and `tools/` are in the context but never copied; adding them to `.dockerignore` is optional.
    - The HEALTHCHECK fetches `/api/lan` on 127.0.0.1 (`:29-30`). It would need to change if A7 makes `/api/lan` loopback-only (it already calls from loopback, so it keeps working).
    - `tsx` is a production dependency (`server/package.json`) and runs the TypeScript at runtime (`Dockerfile:31`), so esbuild's native binary is in the image. Low risk: it only reads files already in the image (read-only root). Compiling to JS at build time would shrink the image and the runtime dependencies; optional.
    - The base image is pinned by tag only (A5).
12. **FINDING (A5)** for logging, limits and restart.
    - `network_mode: host` is justified (`docker-compose.yml:39-41`): it keeps the host browser at 127.0.0.1 for the host check and gives real peer addresses. It exposes exactly what the server binds (`0.0.0.0:2567`), the same as `ports: ["2567:2567"]` would, but without docker-proxy and without the Docker DNAT that skips ufw. So host networking is actually _better_ with ufw.
    - `read_only: true`, `tmpfs: /tmp` and `cap_drop: ALL` are in place. `no-new-privileges` is absent, as recorded in NOTES 2026-11-02 item 10. With `USER node` and no capabilities, setuid binaries can't gain privileges, so this is acceptable.
13. **FINDING (A2).**
    - Docker is snap 29.8.0, rev 3618 (`snap list docker`). The socket is `root:root 0660`, so only sudo can use it.
    - Docker's iptables rules publish 3316 and 5003 from _other_ projects on 0.0.0.0. The game container adds no rules (host networking).
    - ufw is disabled (`/etc/ufw/ufw.conf: ENABLED=no`). The sudo commands to confirm are in A2.
14. **PASS.**
    - `npm audit --omit=dev` → `found 0 vulnerabilities`. The full `npm audit` → 10 moderate, all dev-only (`minimatch` ReDoS via the tooling chain); not in the image.
    - The lockfile is committed and used by `npm ci` in both stages.
    - P7: the ranges are `^` (`server/package.json`: `@colyseus/core ^0.18.25`, `ws-transport ^0.18.4`, `express ^5.3.0`), but `npm ci` installs exactly what the lockfile says, so the image is reproducible.
    - Recommendation: pin exact versions for `@colyseus/core`, `@colyseus/ws-transport` and `@colyseus/sdk`. The game wraps two Colyseus internals (`_onMessage`; `checkReconnectionToken` per A3), and `half-join.test.ts` already guards one of them. A careless `npm install` would otherwise move them silently.

### Logs

15. **PASS.**
    - The probe log (`2026-11-13T02-24-49.297Z_KBCQ.jsonl`) has names only: 0 hits for IPs, `sessionId`, `reconnectionToken` or `evil`.
    - The file name is `ISO-time_CODE.jsonl`, and `logFileName` validates the code against `^[ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$` (`format.ts:152-158`). The code is server-generated (`HoldRoom.ts:1240-1250`), so a client can't affect the path.
    - `LOG_DIR` comes from the environment only (`MatchLog.ts:10-12`), which the host controls.
    - Permissions: files are `0664` and the folder `0775`, owned by `joey` (umask 0002, `ls -la logs`). In the container, `node` is uid 1000, which is `joey` (`docker-check.sh:129` checks it).
    - Minor: the logs are readable by every local user. On a single-user laptop that's fine; `umask 077` or `chmod 700 logs` is optional.
    - A8 hidden tags and the A3 misattribution (`protocol`) are the only content issues.
16. **PASS (bounded), retention note.**
    - A file is opened only on `startRun`, which only a host can trigger (`HoldRoom.ts:319-323,799`), so a LAN client can't add files. (Through A1, a cross-origin page _can_ start runs: one file per start/restart cycle. Fixing A1 closes that.)
    - Per-client lines in a file:
      - `dropped`/`reconnected`: about 60 bytes per cycle, at most about 0.4 cycles/s per address (the reservation limiter);
      - `flare`: once per wave per player (`world.ts:243-258`);
      - `paused`: player cooldown (`HoldRoom.ts:720-741`);
      - `left`: once per session;
      - `perf`: every 10 s, fixed shape.
    - So the worst case is roughly 150 KB per address per hour of run. The real logs: 49 runs plus 7 load runs come to 772 KB (`du -sh logs`).
    - Retention: logs are never deleted. Deleting them is manual (`rm logs/*.jsonl`); add it to the checklist. A cap isn't needed at this size.
17. **PASS.**
    - The whole probe session (O2 brute force at 2,182 requests/s, reservation floods, kicks, token replay) printed **one** line to the console: the "listening" line (`server.out`). `ServerError`s aren't printed (`Debug.mjs:21-27`).
    - Client-triggered lines are the bot-join warning (`HoldRoom.ts:690`, host-only, bounded by 8 seats) and the stack per malformed frame (audit 1 P6, bounded by the frame gate's close on the first bad frame).
    - Docker log growth: A5.
18. **PASS.**
    - `sanitizePerfReport` (`validation.ts:132-146`) requires exact keys, a known tier, finite ranges and rounding.
    - Reports are accepted only from a player during an unpaused run, at most 1 per 5 s, latest only, and dropped after 20 s (`HoldRoom.ts:375-386,954-957`).
    - They're keyed by name in null-prototype maps (`:938,953`).
    - Everything else in the perf line is computed by the server.

### Regressions and the game night

19. **PASS, apart from A3.**
    - `npx vitest run tests/regression tests/unit/tools/docker.test.ts tests/integration/reconnect.test.ts tests/integration/reconnect-edge.test.ts tests/integration/static.test.ts` → `Test Files 16 passed, Tests 119 passed` (96.8 s).
    - Live checks: the host-header spoof is stripped; remote `create` → 403 (`docker-check.sh` path); the frame gate and reservation limiter work (429 seen); one seat per address holds per address.
    - What 1e–1g added:
      - The flare, settings, `addBot {hero}` and `botHero` messages: exact-key validators (`validation.ts:66-105`) behind the same frame gate and token bucket (`HoldRoom.ts:618-633`).
      - Host-only checks on `botHero`/`addBot`/`removeBots` (`:352-373`).
      - The flare is once per wave and clamped to the ring (`world.ts:254`).
      - Reconnect: the new code path in A3. Also, `onDrop` doesn't re-arm the 1 MB backlog rule (fine), and `onReconnect` re-arms the JOIN-ack timer (`:518`), so the half-join protection still holds on reconnect.
      - The 1g client: no `innerHTML`/`insertAdjacentHTML`/`outerHTML`/`document.write`/`eval`/`new Function` anywhere in `client/src` or `client/index.html` (grep clean). Name tags and the team panel use text. URL parameters only choose the tier and the debug keys.
20. **Game-night host checklist (draft):**
    1. At home, before leaving: `git pull`, then `npm ci && npm test`, and run `bash tools/docker-check.sh` until it is all PASS.
    2. On the laptop at the venue:
       - stop everything that listens on the LAN: `sudo systemctl stop apache2 anydesk`, and `docker compose down` in any other project (MySQL 3316, web 5003);
       - no `npm run dev`, Vite or `vite preview`, and no `CROSSFIRE_DEBUG`/`CROSSFIRE_LOAD_ROOM`;
       - check with `ss -tln | grep -v 127.0.0` that only `:2567` is left.
    3. Firewall: `sudo ufw default deny incoming && sudo ufw allow from <venue subnet>/24 to any port 2567 proto tcp && sudo ufw enable`.
    4. Start with `sudo docker compose up -d` (not `npm run server`: it lacks `NODE_ENV=production`). Open the host page at `http://localhost:2567/host` and check that the QR address is the Wi-Fi address. If it isn't, set `LAN_HOST`.
    5. While playing, the host browser has **only** the game tabs open: no other sites (A1, until it's fixed). Deny any "access local network" prompt from another site.
    6. Only play on a network where you trust the other members' laptops (plain HTTP). Never forward port 2567, and never play on public or venue Wi-Fi.
    7. Afterwards:
       - `sudo docker compose down` (with `restart: unless-stopped` it would otherwise come back after every reboot, A5);
       - `sudo ufw disable` if you want, or leave it on;
       - restart the services you stopped only at home;
       - copy out the logs you want to keep, then `rm logs/*.jsonl`;
       - optionally `sudo docker system prune` to drop old images and container logs.

## Fix-priority order

1. **A1** (Host and Origin allow-list, no Origin echo): the only remaining host takeover. Then **A2** (a host-setup step, no code) before any night away.
2. **A3** (treat a token-replaced client as a drop): it also fixes a real 1f reconnect failure.
3. **A4** (kick cooldown at the HTTP gate; decouple `maxClients` from reservations).
4. **A5** (compose logging, limits, restart; digest pin), **A6** (connection cap), **A7** (`/api/lan` loopback-only, interface filter), **A8** (flag-only tag characters).

Each goes with the regression test named in its section, written first and seen failing.
