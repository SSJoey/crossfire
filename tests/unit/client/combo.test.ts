import { describe, expect, it } from 'vitest';
import { COMBOS, COMBO_IDS, ELEMENT_IDS, type Element } from '@crossfire/shared/heroes';
import { comboFor } from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';
import { ENEMY_FX } from '@crossfire/shared/types';
import {
  comboCue,
  isComboId,
  isComboShape,
  isCueZone,
  popupFrame,
  popupText,
  type CueMe,
  type CueZone,
  type PopupFrame,
} from '../../../client/src/hud/combo';
import {
  comboAge,
  comboOpacity,
  linePlacement,
  statusGlow,
  zoneOpacity,
} from '../../../client/src/render/fx';
import { Shake } from '../../../client/src/render/shake';

const DUR = TUNING.zones.durationSec;
const WIN = TUNING.combos.windowSec;
const POP = TUNING.client.combo.popupSec;

/** A zone `age` seconds old, owned by `owner`. */
function zone(
  id: string,
  element: Element,
  age: number,
  x = 2,
  z = 0,
  owner = 'other',
  fused = false,
): CueZone {
  return { id, x, z, element, owner, fused, remaining: DUR - age };
}

function me(over: Partial<CueMe> = {}): CueMe {
  return { id: 'me', x: 0, z: 0, element: 'water', standing: true, qReady: true, paused: false, ...over };
}

describe('combo-ready cue (1c.2)', () => {
  it("a teammate's fresh zone of another element, in cast range, is a cue", () => {
    const zs = [zone('1', 'fire', 0.5)];
    expect(isCueZone(zs[0]!, me())).toBe(true);
    const c = comboCue(zs, 1, me());
    expect(c.index).toBe(0);
    expect(c.combo).toBe('steam');
  });

  it('my own zone, the same element and a fused zone are never cues', () => {
    expect(isCueZone(zone('1', 'fire', 0.5, 2, 0, 'me'), me())).toBe(false);
    expect(isCueZone(zone('1', 'water', 0.5), me())).toBe(false);
    expect(isCueZone(zone('1', 'fire', 0.5, 2, 0, 'other', true), me())).toBe(false);
  });

  it('the window: under 1.6 s is a cue, exactly 1.6 s or older is not', () => {
    expect(isCueZone(zone('1', 'fire', WIN - 0.01), me())).toBe(true);
    expect(isCueZone(zone('1', 'fire', WIN), me())).toBe(false);
    expect(isCueZone(zone('1', 'fire', WIN + 0.5), me())).toBe(false);
  });

  it('only within my cast range (from me to the zone centre)', () => {
    const r = TUNING.zones.castRange;
    expect(isCueZone(zone('1', 'fire', 0.2, r, 0), me())).toBe(true);
    expect(isCueZone(zone('1', 'fire', 0.2, r + 0.01, 0), me())).toBe(false);
    expect(isCueZone(zone('1', 'fire', 0.2, 3, 4), me({ x: 3, z: 4 + r }))).toBe(true);
  });

  it('no cue while my Q cools down, while I am not standing, or while paused', () => {
    const zs = [zone('1', 'fire', 0.2)];
    for (const m of [me({ qReady: false }), me({ standing: false }), me({ paused: true })]) {
      expect(isCueZone(zs[0]!, m)).toBe(false);
      expect(comboCue(zs, 1, m).index).toBe(-1);
      expect(comboCue(zs, 1, m).combo).toBeNull();
    }
  });

  it('two eligible zones: the oldest wins; equal ages: the lowest id', () => {
    const zs = [zone('7', 'earth', 0.2), zone('9', 'fire', 0.9), zone('3', 'air', 0.4)];
    const c = comboCue(zs, 3, me());
    expect(c.index).toBe(1);
    expect(c.combo).toBe('steam');
    const tie = [zone('12', 'earth', 0.5), zone('9', 'air', 0.5)];
    // Ids compare as numbers: 9 < 12.
    expect(comboCue(tie, 2, me()).index).toBe(1);
    expect(comboCue(tie, 2, me()).combo).toBe('squall');
  });

  it('only the first `n` zones count (the array is a reused pool)', () => {
    const zs = [zone('1', 'water', 0.2), zone('2', 'fire', 0.2)];
    expect(comboCue(zs, 1, me()).index).toBe(-1);
  });

  it('names the right combo for all six pairs', () => {
    for (const a of ELEMENT_IDS)
      for (const b of ELEMENT_IDS) {
        if (a === b) continue;
        const c = comboCue([zone('1', a, 0.2)], 1, me({ element: b }));
        expect(c.combo).toBe(comboFor(a, b));
      }
  });
});

describe('synced combo kinds and shapes (1c.2)', () => {
  it('only known kinds and shapes pass; prototype keys never do', () => {
    for (const id of COMBO_IDS) expect(isComboId(id)).toBe(true);
    for (const bad of ['', 'Steam', '__proto__', 'toString', 'constructor'])
      expect(isComboId(bad)).toBe(false);
    for (const sh of ['line', 'burst', 'zone']) expect(isComboShape(sh)).toBe(true);
    for (const bad of ['', 'disc', '__proto__']) expect(isComboShape(bad)).toBe(false);
  });
});

describe('combo popup (1c.2)', () => {
  it('the title is the combo name; the line names both casters and the effect', () => {
    for (const id of COMBO_IDS) {
      const t = popupText(id, 'Ann', 'Bo', 'Cy');
      expect(t.title).toBe(COMBOS[id].name);
      expect(t.line).toBe(`Ann + Bo · ${COMBOS[id].what}`);
    }
  });

  it('"You" stands for me, on either side', () => {
    expect(popupText('steam', 'Ann', 'Bo', 'Bo').line).toBe('Ann + You · enemies miss');
    expect(popupText('mud', 'Ann', 'Bo', 'Ann').line).toBe('You + Bo · roots them');
  });

  it("a caster who left still shows by the name stored at cast time; an empty name of mine isn't You", () => {
    expect(popupText('magma', 'Gone', 'Bo', 'Bo').line).toBe('Gone + You · burns the ground');
    expect(popupText('magma', '', 'Bo', '').line).toBe(' + Bo · burns the ground');
  });

  it('follows the look-test keyframes and is gone after 1.7 s', () => {
    const f: PopupFrame = { opacity: 0, scale: 0, dy: 0 };
    popupFrame(0, f);
    expect(f).toEqual({ opacity: 0, scale: TUNING.client.combo.popScale, dy: 0 });
    popupFrame(POP * 0.12, f);
    expect(f.opacity).toBeCloseTo(1, 6);
    expect(f.scale).toBeCloseTo(1, 6);
    popupFrame(POP * 0.75, f);
    expect(f.opacity).toBeCloseTo(1, 6);
    expect(f.dy).toBeCloseTo(0, 6);
    popupFrame(POP, f);
    expect(f.opacity).toBeCloseTo(0, 6);
    expect(f.dy).toBeCloseTo(-TUNING.client.combo.popRise, 6);
    popupFrame(POP + 1, f);
    expect(f.opacity).toBe(0);
    popupFrame(-1, f);
    expect(f.opacity).toBe(0);
  });
});

describe('combo shapes on the ground (1c.2)', () => {
  const C = TUNING.combos;
  it('a combo’s age comes from its shape’s life and the time left', () => {
    expect(comboAge('line', C.line.lifeSec - 1)).toBeCloseTo(1, 6);
    expect(comboAge('burst', C.burst.lifeSec)).toBeCloseTo(0, 6);
    expect(comboAge('zone', 0)).toBeCloseTo(C.zone.lifeSec, 6);
  });

  it('lines and zones fade in, hold, and fade out at the end', () => {
    const k = TUNING.client.combo;
    for (const s of ['line', 'zone'] as const) {
      const life = s === 'line' ? C.line.lifeSec : C.zone.lifeSec;
      expect(comboOpacity(s, life)).toBe(0);
      expect(comboOpacity(s, life - k.meshFadeIn / 2)).toBeCloseTo(0.5, 6);
      expect(comboOpacity(s, life / 2)).toBe(1);
      expect(comboOpacity(s, k.meshFadeOut / 2)).toBeCloseTo(0.5, 6);
      expect(comboOpacity(s, 0)).toBe(0);
      expect(comboOpacity(s, -1)).toBe(0);
    }
  });

  it('a burst fades over its whole life', () => {
    expect(comboOpacity('burst', C.burst.lifeSec)).toBeCloseTo(1, 6);
    expect(comboOpacity('burst', C.burst.lifeSec / 2)).toBeCloseTo(0.5, 6);
    expect(comboOpacity('burst', 0)).toBe(0);
  });

  it('a line mesh sits half its length ahead of its back edge, turned to its direction', () => {
    const out = { x: 0, z: 0, rotY: 0 };
    const ahead = C.line.length / 2 - C.line.backOffset;
    linePlacement(1, 2, 0, 1, out);
    expect(out.x).toBeCloseTo(1, 6);
    expect(out.z).toBeCloseTo(2 + ahead, 6);
    expect(out.rotY).toBeCloseTo(0, 6);
    linePlacement(0, 0, 1, 0, out);
    expect(out.x).toBeCloseTo(ahead, 6);
    expect(out.rotY).toBeCloseTo(Math.PI / 2, 6);
    linePlacement(0, 0, -Math.SQRT1_2, -Math.SQRT1_2, out);
    expect(out.x).toBeCloseTo(-ahead * Math.SQRT1_2, 6);
    expect(out.z).toBeCloseTo(-ahead * Math.SQRT1_2, 6);
    expect(out.rotY).toBeCloseTo((-3 * Math.PI) / 4, 6);
  });
});

describe('fused source zones (1c.2)', () => {
  it('fade out evenly over their last 0.3 s instead of jumping', () => {
    const f = TUNING.combos.fusedFadeSec;
    expect(zoneOpacity(f, DUR, true)).toBeCloseTo(1, 6);
    expect(zoneOpacity(f / 2, DUR, true)).toBeCloseTo(0.5, 6);
    expect(zoneOpacity(0, DUR, true)).toBe(0);
    // Unfused, the same time left is already well into the normal fade.
    expect(zoneOpacity(f, DUR)).toBeLessThan(1);
  });
});

describe('enemy status glow with combos (1c.2)', () => {
  it('blind is white, root is mud; stunned > blinded > rooted > burning > slowed', () => {
    expect(statusGlow(ENEMY_FX.blinded)).toBe(0xffffff);
    expect(statusGlow(ENEMY_FX.rooted)).toBe(0x8a6438);
    expect(statusGlow(ENEMY_FX.stunned | ENEMY_FX.blinded)).toBe(0xffe14a);
    expect(statusGlow(ENEMY_FX.blinded | ENEMY_FX.rooted | ENEMY_FX.burning)).toBe(0xffffff);
    expect(statusGlow(ENEMY_FX.rooted | ENEMY_FX.burning | ENEMY_FX.slowed)).toBe(0x8a6438);
  });
});

describe('camera shake (1c.2)', () => {
  const rng = () => 1;
  it('decays to nothing, and a frozen frame (dt 0) changes nothing', () => {
    const s = new Shake(rng);
    const off = { x: 0, z: 0 };
    s.add(0.35);
    expect(s.amount).toBeCloseTo(0.35, 9);
    s.step(0, off);
    expect(s.amount).toBeCloseTo(0.35, 9);
    for (let i = 0; i < 300; i++) s.step(1 / 60, off);
    expect(s.amount).toBe(0);
    s.step(1 / 60, off);
    expect(off).toEqual({ x: 0, z: 0 });
  });

  it('a second shake keeps the larger of the two', () => {
    const s = new Shake(rng);
    s.add(0.35);
    s.add(0.1);
    expect(s.amount).toBeCloseTo(0.35, 9);
    s.add(0.5);
    expect(s.amount).toBeCloseTo(0.5, 9);
    s.clear();
    expect(s.amount).toBe(0);
  });

  it('the offset stays within the amount', () => {
    const s = new Shake(Math.random);
    const off = { x: 0, z: 0 };
    s.add(0.35);
    for (let i = 0; i < 50; i++) {
      s.step(1 / 60, off);
      expect(Math.abs(off.x)).toBeLessThanOrEqual(0.35);
      expect(Math.abs(off.z)).toBeLessThanOrEqual(0.35);
    }
  });
});
