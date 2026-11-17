import { describe, expect, it } from 'vitest';
import { PLAYER_COLORS } from '@crossfire/shared/heroes';
import type { PlayerStats, RunEndedMessage } from '@crossfire/shared/types';
import { endRows, teamLine } from '../../../client/src/hud/end';

function row(name: string, extra: Partial<PlayerStats> = {}): PlayerStats {
  return { name, hero: 'ember', color: 0, kills: 0, combos: 0, revives: 0, downs: 0, left: false, ...extra };
}

function ended(players: PlayerStats[]): RunEndedMessage {
  return { wave: 7, durationSec: 425, result: 'wiped', mode: 'waves', players };
}

describe('end-screen table (1f.2)', () => {
  it('one row per player, most kills first, ties by name', () => {
    const rows = endRows([
      row('Cy', { kills: 3 }),
      row('Ann', { kills: 9, hero: 'bastion', color: 2 }),
      row('Bo', { kills: 3, hero: 'tide' }),
    ]);
    expect(rows.map((r) => r.name)).toEqual(['Ann', 'Bo', 'Cy']);
    expect(rows[0]).toMatchObject({ hero: 'Bastion', kills: 9, color: PLAYER_COLORS[2] });
    expect(rows[1]!.hero).toBe('Tide');
  });

  it('keeps players who left mid-run (they are in the message)', () => {
    expect(endRows([row('Gone', { kills: 1 }), row('Here')])).toHaveLength(2);
  });

  it('an unknown hero or colour is shown safely', () => {
    const [r] = endRows([row('X', { hero: 'nope', color: 99 })]);
    expect(r!.hero).toBe('');
    expect(r!.color).toBe(PLAYER_COLORS[0]);
  });

  it('does not reorder the message it was given', () => {
    const players = [row('B', { kills: 1 }), row('A', { kills: 5 })];
    endRows(players);
    expect(players.map((p) => p.name)).toEqual(['B', 'A']);
  });
});

describe('end-screen team line (1f.2)', () => {
  it('sums kills, revives and downs; a combo counts once although both casters have it', () => {
    const t = teamLine(
      ended([
        row('A', { kills: 10, combos: 3, revives: 2, downs: 1 }),
        row('B', { kills: 5, combos: 2, revives: 0, downs: 2 }),
        row('C', { kills: 1, combos: 1, revives: 1, downs: 0 }),
      ]),
    );
    expect(t).toEqual({ wave: 7, durationSec: 425, kills: 16, combos: 3, revives: 3, downs: 3 });
  });

  it('an empty table is all zeros', () => {
    expect(teamLine(ended([]))).toMatchObject({ kills: 0, combos: 0, revives: 0, downs: 0 });
  });

  it('an odd combo total (should not happen) rounds down', () => {
    expect(teamLine(ended([row('A', { combos: 3 })])).combos).toBe(1);
  });
});

describe('players who left (2a.2)', () => {
  it('endRows carries the left flag', () => {
    const rows = endRows([row('A', { kills: 3 }), row('B', { kills: 1, left: true })]);
    expect(rows.map((r) => [r.name, r.left])).toEqual([
      ['A', false],
      ['B', true],
    ]);
  });
});
