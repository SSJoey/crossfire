import { describe, expect, it } from 'vitest';
import {
  cardViews,
  countdown,
  hostIntermissionLine,
  intermissionView,
  type PickerView,
} from '../../../client/src/hud/intermission';

const owned = (entries: [string, number][]) => new Map<string, number>(entries);

describe('the intermission countdown', () => {
  it('shows whole seconds, rounded up, never below 0', () => {
    expect(countdown(15)).toBe(15);
    expect(countdown(14.01)).toBe(15);
    expect(countdown(0.3)).toBe(1);
    expect(countdown(0)).toBe(0);
    expect(countdown(-2)).toBe(0);
  });
});

describe('passive cards', () => {
  it('one card per offer, with the PASSIVES name and text, and how many I already have', () => {
    const cards = cardViews(['vigor', 'swift', 'grit'], owned([['swift', 2]]));
    expect(cards).toEqual([
      { id: 'vigor', name: 'Vigor', text: '+10% max health', owned: '' },
      { id: 'swift', name: 'Swift', text: '+8% move speed', owned: '×2 taken' },
      { id: 'grit', name: 'Grit', text: '−15% health lost outside the ring', owned: '' },
    ]);
  });

  it('skips unknown synced ids (never shown as text)', () => {
    expect(cardViews(['vigor', '<img src=x>', 'haste'], owned([])).map((c) => c.id)).toEqual([
      'vigor',
      'haste',
    ]);
  });
});

describe('the intermission overlay state', () => {
  const heroes: PickerView[] = [
    { picked: true, offers: 3 },
    { picked: false, offers: 3 },
    { picked: false, offers: 3 },
  ];

  it('before my pick: the cards are enabled and nothing is waiting', () => {
    expect(intermissionView(false, false, heroes)).toEqual({ enabled: true, waiting: '' });
  });

  it('after my pick: the cards are disabled and it says who is still picking', () => {
    expect(intermissionView(true, false, heroes)).toEqual({
      enabled: false,
      waiting: 'Waiting for the others (1 / 3)',
    });
  });

  it('while paused the cards are disabled (the server refuses picks then)', () => {
    expect(intermissionView(false, true, heroes).enabled).toBe(false);
  });

  it('heroes without offers (joined late) do not count', () => {
    const v = intermissionView(true, false, [
      { picked: true, offers: 3 },
      { picked: false, offers: 0 },
    ]);
    expect(v.waiting).toBe('Waiting for the others (1 / 1)');
  });
});

describe('the host page during an intermission', () => {
  it('says how many have picked and the seconds left', () => {
    expect(
      hostIntermissionLine(
        [
          { picked: true, offers: 3 },
          { picked: false, offers: 3 },
        ],
        11.2,
      ),
    ).toBe('Intermission: 1 / 2 picked, 12 s');
  });
});
