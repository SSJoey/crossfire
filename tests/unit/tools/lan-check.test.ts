/**
 * Audit 3, A2 (host setup). At a game night away from home only the game port should be
 * reachable from the network. `tools/lan-check.ts` reads `ss -Htln` and lists every other
 * listener that isn't bound to loopback, and says whether ufw is on.
 */
import { describe, expect, it } from 'vitest';
import { exposedListeners, ufwEnabled } from '../../../tools/lan-check';

const SS = [
  'LISTEN 0      511          0.0.0.0:2567       0.0.0.0:*',
  'LISTEN 0      4096       127.0.0.1:3306       0.0.0.0:*',
  'LISTEN 0      4096   127.0.0.53%lo:53         0.0.0.0:*',
  'LISTEN 0      4096         0.0.0.0:3316       0.0.0.0:*',
  'LISTEN 0      4096            [::]:3316          [::]:*',
  'LISTEN 0      511                *:80               *:*',
  'LISTEN 0      128          0.0.0.0:7070       0.0.0.0:*',
  'LISTEN 0      4096           [::1]:631           [::]:*',
  'LISTEN 0      511      192.168.1.11:5003      0.0.0.0:*',
].join('\n');

describe('lan-check', () => {
  it('lists every non-loopback listener except the game port', () => {
    expect(exposedListeners(SS, 2567)).toEqual([
      '0.0.0.0:3316',
      '[::]:3316',
      '*:80',
      '0.0.0.0:7070',
      '192.168.1.11:5003',
    ]);
  });

  it('a laptop with only the game open passes', () => {
    const ok = [
      'LISTEN 0 511 0.0.0.0:2567 0.0.0.0:*',
      'LISTEN 0 4096 127.0.0.1:3306 0.0.0.0:*',
      'LISTEN 0 4096 [::1]:631 [::]:*',
      'LISTEN 0 4096 [::ffff:127.0.0.1]:9000 [::]:*',
    ].join('\n');
    expect(exposedListeners(ok, 2567)).toEqual([]);
  });

  it('reads ufw on/off from its config file', () => {
    expect(ufwEnabled('# comment\nENABLED=yes\nLOGLEVEL=low\n')).toBe(true);
    expect(ufwEnabled('ENABLED=no\n')).toBe(false);
    expect(ufwEnabled(undefined)).toBe(false);
  });
});
