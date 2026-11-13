/**
 * Game-night check (audit 3, A2): at a friend's house only the game port should be reachable
 * from the network. Lists every TCP listener on this laptop that isn't bound to loopback, other
 * than the game port, and says whether the ufw firewall is on. Changes nothing.
 *   npm run lan-check            (PORT=2567 by default)
 * Exit code 0: only the game is open. 1: something else listens on the network (stop it first).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Local address column of `ss -Htln` lines (`0.0.0.0:2567`, `[::]:80`, `*:80`, `127.0.0.53%lo:53`). */
function localAddress(line: string): string | undefined {
  const cols = line.trim().split(/\s+/);
  return cols.length >= 5 ? cols[3] : undefined;
}

function isLoopback(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const v4 = h.startsWith('::ffff:') ? h.slice(7) : h;
  return /^127\./.test(v4) || h === '::1';
}

/** Every listener reachable from the network except the game port, as `address:port`. */
export function exposedListeners(ssOutput: string, gamePort: number): string[] {
  const out: string[] = [];
  for (const line of ssOutput.split('\n')) {
    const addr = localAddress(line);
    if (!addr) continue;
    const colon = addr.lastIndexOf(':');
    const host = addr.slice(0, colon);
    const port = Number(addr.slice(colon + 1));
    if (isLoopback(host) || port === gamePort) continue;
    out.push(addr);
  }
  return out;
}

/** ufw is on when its config says `ENABLED=yes` (readable without sudo). */
export function ufwEnabled(conf: string | undefined): boolean {
  return conf !== undefined && /^ENABLED=yes\s*$/m.test(conf);
}

function main(): void {
  const port = Number(process.env.PORT ?? 2567);
  const ss = execFileSync('ss', ['-Htln'], { encoding: 'utf8' });
  const open = exposedListeners(ss, port);
  let conf: string | undefined;
  try {
    conf = readFileSync('/etc/ufw/ufw.conf', 'utf8');
  } catch {
    conf = undefined;
  }
  const fw = ufwEnabled(conf);
  if (open.length === 0) console.log(`PASS  only the game port ${port} listens on the network`);
  else {
    console.log(`FAIL  also listening on the network (stop these before playing):`);
    for (const a of open) console.log(`        ${a}   (owner: sudo ss -tlnp | grep -F '${a}')`);
  }
  console.log(
    fw
      ? 'PASS  ufw firewall is on (check the rule: sudo ufw status verbose)'
      : `WARN  ufw firewall is off: sudo ufw default deny incoming && sudo ufw allow from <your subnet>/24 to any port ${port} proto tcp && sudo ufw enable`,
  );
  console.log('NOTE  ports published by other Docker containers skip ufw: stop those containers.');
  process.exitCode = open.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
