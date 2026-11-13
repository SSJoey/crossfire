/**
 * Audit 3, A7 (low; O4). `/api/lan` answered every LAN device and listed the Docker bridge and
 * the VPN address too; only the host page uses it, and the QR code takes the first address. Now
 * virtual interfaces (Docker, bridges, VPN tunnels) are left out, and only the host laptop may
 * call the route (tests/regression/matchmake-lan.test.ts).
 */
import type { NetworkInterfaceInfo } from 'node:os';
import { describe, expect, it } from 'vitest';
import { lanAddresses } from '../../server/src/lan';

function v4(address: string): NetworkInterfaceInfo[] {
  return [
    {
      address,
      family: 'IPv4',
      internal: false,
      netmask: '255.255.255.0',
      mac: '00:00:00:00:00:00',
      cidr: null,
    },
  ];
}

describe('A7: the LAN address list leaves out virtual interfaces', () => {
  it('keeps the Wi-Fi or Ethernet address only', () => {
    const list = lanAddresses(
      {
        wlp0s20f3: v4('10.0.0.5'),
        enp3s0: v4('10.0.1.7'),
        'br-28b052b1aeb2': v4('172.18.0.1'),
        docker0: v4('172.17.0.1'),
        veth12ab: v4('172.17.0.9'),
        virbr0: v4('192.168.122.1'),
        CloudflareWARP: v4('172.16.0.2'),
        tun0: v4('192.168.100.2'),
        wg0: v4('10.66.0.2'),
        tailscale0: v4('100.64.0.1'),
        lxdbr0: v4('10.150.0.1'),
        vboxnet0: v4('192.168.56.1'),
      },
      {},
    );
    expect(list).toEqual(['10.0.0.5', '10.0.1.7']);
  });
});
