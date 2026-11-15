import { describe, expect, it } from 'vitest';
import { COMBOS, COMBO_IDS, ELEMENT_IDS, HEROES, HERO_IDS, type Element } from '@crossfire/shared/heroes';
import {
  burstRadius,
  canFuse,
  comboFor,
  comboShape,
  inBurstBand,
  inComboDisc,
  inLine,
  lineDir,
  pickPartner,
  type FuseZone,
} from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';

const C = TUNING.combos;

function zone(
  uid: number,
  ownerId: string,
  element: Element,
  x: number,
  z: number,
  castAtSec: number,
): FuseZone {
  return { uid, ownerId, element, x, z, castAtSec, fused: false };
}

describe('combo table', () => {
  const pairs: [Element, Element, string, string][] = [
    ['fire', 'water', 'steam', 'Steam burst'],
    ['earth', 'fire', 'magma', 'Magma'],
    ['air', 'fire', 'firestorm', 'Firestorm'],
    ['earth', 'water', 'mud', 'Mud'],
    ['air', 'water', 'squall', 'Squall'],
    ['air', 'earth', 'dustDevil', 'Dust devil'],
  ];

  for (const [a, b, id, name] of pairs) {
    it(`${a} + ${b} = ${name}, in either order`, () => {
      expect(comboFor(a, b)).toBe(id);
      expect(comboFor(b, a)).toBe(id);
      expect(COMBOS[id as keyof typeof COMBOS].name).toBe(name);
    });
  }

  it('there are exactly six combos and every element pair has one', () => {
    expect(COMBO_IDS.length).toBe(6);
    const seen = new Set<string>();
    for (const a of ELEMENT_IDS) for (const b of ELEMENT_IDS) if (a !== b) seen.add(comboFor(a, b)!);
    expect(seen.size).toBe(6);
  });

  it('two zones of the same element never make a combo', () => {
    for (const el of ELEMENT_IDS) expect(comboFor(el, el)).toBeNull();
  });

  it('effects follow the look test', () => {
    expect(COMBOS.steam.effect).toBe('blind');
    expect(COMBOS.magma.effect).toBe('burn');
    expect(COMBOS.firestorm.effect).toBe('storm');
    expect(COMBOS.mud.effect).toBe('root');
    expect(COMBOS.squall.effect).toBe('push');
    expect(COMBOS.dustDevil.effect).toBe('pull');
  });
});

describe('combo shapes', () => {
  it('ranged + ranged = line, melee + melee = burst, mixed = zone', () => {
    expect(comboShape('ranged', 'ranged')).toBe('line');
    expect(comboShape('melee', 'melee')).toBe('burst');
    expect(comboShape('ranged', 'melee')).toBe('zone');
    expect(comboShape('melee', 'ranged')).toBe('zone');
  });

  it('the six Phase 1 hero pairs: Steam = line, Dust devil = burst, the rest = zone', () => {
    const want: Record<string, string> = {
      steam: 'line',
      dustDevil: 'burst',
      magma: 'zone',
      firestorm: 'zone',
      mud: 'zone',
      squall: 'zone',
    };
    const phase1 = HERO_IDS.slice(0, 4);
    for (const a of phase1) {
      for (const b of phase1) {
        const ha = HEROES[a];
        const hb = HEROES[b];
        const id = comboFor(ha.element, hb.element);
        if (id === null) continue;
        expect(comboShape(ha.style, hb.style), `${a}+${b}`).toBe(want[id]);
      }
    }
  });

  it('all 8 heroes (stage 2c): different elements fuse; the two styles set the shape', () => {
    let pairs = 0;
    for (const a of HERO_IDS) {
      for (const b of HERO_IDS) {
        const ha = HEROES[a];
        const hb = HEROES[b];
        const id = comboFor(ha.element, hb.element);
        expect(id === null, `${a}+${b}`).toBe(ha.element === hb.element);
        if (id === null) continue;
        pairs++;
        const want = ha.style !== hb.style ? 'zone' : ha.style === 'ranged' ? 'line' : 'burst';
        expect(comboShape(ha.style, hb.style), `${a}+${b}`).toBe(want);
      }
    }
    // 8 × 8 ordered pairs, minus the 16 same-element ones.
    expect(pairs).toBe(48);
  });
});

describe('canFuse: the 1.6 s window, overlap and who may fuse', () => {
  const older = () => zone(1, 'a', 'fire', 0, 8, 10);

  it('at 1.55 s yes, at exactly 1.6 s yes, at 1.65 s no', () => {
    const n = zone(2, 'b', 'water', 0, 8, 0);
    expect(canFuse(older(), n, 10 + 1.55)).toBe(true);
    expect(canFuse(older(), n, 10 + C.windowSec)).toBe(true);
    expect(canFuse(older(), n, 10 + 1.65)).toBe(false);
  });

  it('accumulated tick time at exactly 32 ticks still counts as 1.6 s', () => {
    let t = 10;
    for (let i = 0; i < 32; i++) t += 1 / TUNING.tickHz;
    expect(canFuse(older(), zone(2, 'b', 'water', 0, 8, t), t)).toBe(true);
  });

  it('centres 5.7 m apart fuse, 5.8 m apart do not', () => {
    expect(canFuse(older(), zone(2, 'b', 'water', 5.7, 8, 0), 10.5)).toBe(true);
    expect(canFuse(older(), zone(2, 'b', 'water', 5.8, 8, 0), 10.5)).toBe(false);
  });

  it('a player cannot combo with themselves', () => {
    expect(canFuse(older(), zone(2, 'a', 'water', 0, 8, 0), 10.5)).toBe(false);
  });

  it('two same-element zones from different players never fuse', () => {
    expect(canFuse(older(), zone(2, 'b', 'fire', 0, 8, 0), 10.5)).toBe(false);
  });

  it('a zone already fused cannot fuse again (either side)', () => {
    const o = older();
    o.fused = true;
    expect(canFuse(o, zone(2, 'b', 'water', 0, 8, 0), 10.5)).toBe(false);
    const n = zone(2, 'b', 'water', 0, 8, 0);
    n.fused = true;
    expect(canFuse(older(), n, 10.5)).toBe(false);
  });

  it('a zone never fuses with itself', () => {
    const o = older();
    expect(canFuse(o, o, 10.5)).toBe(false);
  });
});

describe('pickPartner', () => {
  it('picks the oldest eligible zone', () => {
    const zs = [
      zone(5, 'b', 'water', 0, 8, 10.4),
      zone(3, 'c', 'earth', 0, 8, 10.1),
      zone(4, 'd', 'fire', 0, 8, 10),
    ];
    const n = zone(9, 'a', 'air', 0, 8, 10.5);
    // uid 4 is fire and oldest; air + fire is fine.
    expect(pickPartner(zs, zs.length, n, 10.5)).toBe(2);
  });

  it('breaks a tie in age by the lowest uid', () => {
    const zs = [zone(7, 'b', 'water', 0, 8, 10), zone(6, 'c', 'earth', 0, 8, 10)];
    expect(pickPartner(zs, zs.length, zone(9, 'a', 'fire', 0, 8, 10.5), 10.5)).toBe(1);
  });

  it('skips ineligible zones and returns -1 when none is left', () => {
    const zs = [
      zone(1, 'a', 'water', 0, 8, 10),
      zone(2, 'b', 'fire', 0, 8, 10),
      zone(3, 'c', 'water', 30, 8, 10),
    ];
    const n = zone(9, 'a', 'fire', 0, 8, 10.5);
    expect(pickPartner(zs, zs.length, n, 10.5)).toBe(-1); // own zone, same element, too far
  });

  it('only looks at items[0..count)', () => {
    const zs = [zone(1, 'b', 'fire', 0, 8, 10), zone(2, 'c', 'water', 0, 8, 10)];
    expect(pickPartner(zs, 1, zone(9, 'a', 'water', 0, 8, 10.5), 10.5)).toBe(0);
    expect(pickPartner(zs, 1, zone(9, 'a', 'fire', 0, 8, 10.5), 10.5)).toBe(-1);
  });

  it('never picks the new zone itself', () => {
    const n = zone(9, 'a', 'fire', 0, 8, 10.5);
    expect(pickPartner([n], 1, n, 10.5)).toBe(-1);
  });
});

describe('line geometry', () => {
  it('points from the hold point out through the fuse centre', () => {
    const out = { x: 0, z: 0 };
    lineDir(0, 8, 0, out);
    expect(out.x).toBeCloseTo(0);
    expect(out.z).toBeCloseTo(1);
    lineDir(3, -4, 0, out);
    expect(out.x).toBeCloseTo(0.6);
    expect(out.z).toBeCloseTo(-0.8);
  });

  it('uses the facing when the centre is within 1 m of the hold point', () => {
    const out = { x: 0, z: 0 };
    lineDir(0.5, 0.2, Math.PI / 2, out);
    expect(out.x).toBeCloseTo(1);
    expect(out.z).toBeCloseTo(0);
  });

  it('covers 13 m from 2 m behind the centre, 3.2 m wide (+0.3 m slack)', () => {
    // Centre (0, 8), dir +z: the line runs z = 6 .. 19, |x| < 1.9.
    expect(inLine(0, 6.1, 0, 8, 0, 1)).toBe(true);
    expect(inLine(0, 5.9, 0, 8, 0, 1)).toBe(false);
    expect(inLine(0, 18.9, 0, 8, 0, 1)).toBe(true);
    expect(inLine(0, 19.1, 0, 8, 0, 1)).toBe(false);
    expect(inLine(1.85, 10, 0, 8, 0, 1)).toBe(true);
    expect(inLine(-1.95, 10, 0, 8, 0, 1)).toBe(false);
  });
});

describe('burst and zone geometry', () => {
  it('the burst ring grows to 6.2 m in 0.45 s, then holds', () => {
    expect(burstRadius(0)).toBe(0);
    expect(burstRadius(C.burst.growSec / 2)).toBeCloseTo(3.1);
    expect(burstRadius(C.burst.growSec)).toBeCloseTo(6.2);
    expect(burstRadius(0.8)).toBeCloseTo(6.2);
  });

  it('the band is 1.8 m deep behind the front, with 0.3 m slack in front', () => {
    const age = C.burst.growSec; // r = 6.2
    expect(inBurstBand(6.45, age)).toBe(true);
    expect(inBurstBand(6.55, age)).toBe(false);
    expect(inBurstBand(4.5, age)).toBe(true);
    expect(inBurstBand(4.3, age)).toBe(false);
  });

  it('on its first tick the band covers the centre', () => {
    expect(inBurstBand(0, 1 / TUNING.tickHz)).toBe(true);
  });

  it('each tick the front moves less than the band depth, so nothing is skipped', () => {
    const step = burstRadius(1 / TUNING.tickHz);
    expect(step).toBeLessThan(C.burst.bandDepth);
  });

  it('the combo zone is a 5.2 m disc', () => {
    expect(inComboDisc(5.1)).toBe(true);
    expect(inComboDisc(5.3)).toBe(false);
  });
});
