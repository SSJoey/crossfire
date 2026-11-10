import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import {
  boxLabel,
  canSendR,
  crateSlotView,
  crateTagText,
  flakText,
  passivesLine,
  pickupBanner,
  shellLanded,
} from '../../../client/src/hud/crate';

const TICK = 1 / TUNING.tickHz;

describe('the Crate slot (1d.2, look test)', () => {
  it('is "None" when empty and not armed; the Click slot keeps the hero attack', () => {
    expect(crateSlotView('', '', 0)).toEqual({ label: 'None', armed: false, attack: null });
  });

  it('shows the crate held in the slot by name', () => {
    expect(crateSlotView('gun', '', 0).label).toBe('Gun');
    expect(crateSlotView('mortar', '', 0).label).toBe('Mortar strike');
    expect(crateSlotView('steroids', '', 0).label).toBe('Steroids');
    expect(crateSlotView('flak', '', 0).label).toBe('Flak vest');
    expect(crateSlotView('flak', '', 0).armed).toBe(false);
  });

  it('an armed gun shows the shots left, and the Click slot reads "Gun"', () => {
    expect(crateSlotView('', 'gun', 23)).toEqual({ label: 'Gun, 23 left', armed: true, attack: 'Gun' });
    expect(crateSlotView('', 'gun', 1).label).toBe('Gun, 1 left');
  });

  it('an armed mortar waits for a click, and the Click slot reads "Mark target"', () => {
    expect(crateSlotView('', 'mortar', 0)).toEqual({
      label: 'Mortar: click',
      armed: true,
      attack: 'Mark target',
    });
  });

  it('an unknown synced kind shows as empty (never trusted as text)', () => {
    expect(crateSlotView('<b>x</b>', '', 0).label).toBe('None');
    expect(crateSlotView('', 'rocket', 5)).toEqual({ label: 'None', armed: false, attack: null });
  });
});

describe('flak vest timer under the HP line', () => {
  it('rounds the seconds up, and is empty when it is not running', () => {
    expect(flakText(8)).toBe('Flak vest 8 s');
    expect(flakText(7.01)).toBe('Flak vest 8 s');
    expect(flakText(0.2)).toBe('Flak vest 1 s');
    expect(flakText(0)).toBe('');
    expect(flakText(-1)).toBe('');
  });
});

describe('crate tags and box labels', () => {
  it('tags use the PICKUPS names; the gun tag says how many shots', () => {
    expect(crateTagText('gun')).toBe(`Gun, ${TUNING.pickups.gun.shots} shots`);
    expect(crateTagText('mortar')).toBe('Mortar strike');
    expect(crateTagText('steroids')).toBe('Steroids');
    expect(crateTagText('flak')).toBe('Flak vest');
    expect(crateTagText('nope')).toBe('');
  });

  it('box labels are short capitals', () => {
    expect(boxLabel('gun')).toBe('GUN');
    expect(boxLabel('mortar')).toBe('MORTAR');
    expect(boxLabel('steroids')).toBe('STEROIDS');
    expect(boxLabel('flak')).toBe('FLAK');
  });
});

describe('the pickup banner', () => {
  it('names the crate, says what it does and that R uses it', () => {
    expect(pickupBanner('gun')).toBe('Gun: 30 shots replace your attack. Press R.');
    expect(pickupBanner('steroids')).toBe('Steroids: restores 40% health. Press R.');
    expect(pickupBanner('x')).toBe('');
  });
});

describe('when R is sent (R is not predicted)', () => {
  it('only while standing, with a crate in the slot, nothing armed, outside an intermission', () => {
    expect(canSendR('standing', 'gun', '', false)).toBe(true);
    expect(canSendR('downed', 'gun', '', false)).toBe(false);
    expect(canSendR('standing', '', '', false)).toBe(false);
    expect(canSendR('standing', 'gun', 'mortar', false)).toBe(false);
    expect(canSendR('standing', 'gun', '', true)).toBe(false);
    expect(canSendR('standing', 'rocket', '', false)).toBe(false);
  });
});

describe('mortar shells', () => {
  it('a shell that leaves the state with under 2 ticks left has landed; earlier means the run ended', () => {
    expect(shellLanded(TICK)).toBe(true);
    expect(shellLanded(1.9 * TICK)).toBe(true);
    expect(shellLanded(0)).toBe(true);
    expect(shellLanded(2.5 * TICK)).toBe(false);
    expect(shellLanded(1.1)).toBe(false);
  });
});

describe('my passives on the HUD', () => {
  it('lists the passives taken, in the PASSIVES order, with a count above 1', () => {
    const m = new Map<string, number>([
      ['swift', 1],
      ['vigor', 2],
    ]);
    expect(passivesLine(m)).toBe('Vigor ×2 · Swift');
  });

  it('is empty with none, and skips unknown ids and zero counts', () => {
    expect(passivesLine(new Map())).toBe('');
    expect(
      passivesLine(
        new Map<string, number>([
          ['bogus', 3],
          ['grit', 0],
          ['mend', 1],
        ]),
      ),
    ).toBe('Mend');
  });
});
