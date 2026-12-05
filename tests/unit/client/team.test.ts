import { describe, expect, it } from 'vitest';
import { PLAYER_COLORS } from '@crossfire/shared/heroes';
import { hostHeroText, newTeamRows, teamRows } from '../../../client/src/hud/team';
import { cssColor, playerColor } from '../../../client/src/hud/colors';
import type { HeroView, PlayerView } from '../../../client/src/net/state';

function player(name: string, color: number, extra: Partial<PlayerView> = {}): PlayerView {
  return { name, ready: true, bot: false, hero: 'ember', color, connected: true, ...extra };
}

function hero(name: string, extra: Partial<HeroView> = {}): HeroView {
  return {
    name,
    x: 0,
    z: 0,
    facing: 0,
    hp: 100,
    maxHp: 100,
    status: 'standing',
    bleedOut: 0,
    reviveProgress: 0,
    lastSeq: 0,
    hero: 'ember',
    qCd: 0,
    eCd: 0,
    stoneSkin: false,
    dashing: false,
    act: '',
    actSeq: 0,
    crate: '',
    armed: '',
    ammo: 0,
    flakT: 0,
    auras: 0,
    shield: 0,
    level: 1,
    xp: 0,
    uCd: 0,
    ultT: 0,
    flurryX: 0,
    flurryZ: 0,
    ampT: 0,
    pullKind: 0,
    pullX: 0,
    pullZ: 0,
    ...extra,
  };
}

describe('player colours (1f.2)', () => {
  it('index → colour, out of range falls back to the first', () => {
    expect(playerColor(2)).toBe(PLAYER_COLORS[2]);
    expect(playerColor(99)).toBe(PLAYER_COLORS[0]);
    expect(playerColor(-1)).toBe(PLAYER_COLORS[0]);
    expect(playerColor(1.5)).toBe(PLAYER_COLORS[0]);
  });

  it('CSS hex with six digits', () => {
    expect(cssColor(0xff4d6d)).toBe('#ff4d6d');
    expect(cssColor(0x00000a)).toBe('#00000a');
  });
});

describe('team panel rows (1f.2)', () => {
  it('one row per player in colour order, me marked, with hero name and colour', () => {
    const players = new Map([
      ['b', player('Bo', 3, { hero: 'tide' })],
      ['a', player('Ann', 0, { hero: 'bastion' })],
      ['c', player('Bot 1', 1, { bot: true, hero: 'gale' })],
    ]);
    const heroes = new Map([
      ['a', hero('Ann', { hero: 'bastion' })],
      ['b', hero('Bo', { hero: 'tide' })],
      ['c', hero('Bot 1', { hero: 'gale' })],
    ]);
    const out = newTeamRows();
    const n = teamRows(players, heroes, 'b', out);
    expect(n).toBe(3);
    expect(out.slice(0, n).map((r) => [r.id, r.name, r.hero, r.me, r.bot])).toEqual([
      ['a', 'Ann', 'Bastion', false, false],
      ['c', 'Bot 1', 'Gale', false, true],
      ['b', 'Bo', 'Tide', true, false],
    ]);
    expect(out[0]!.color).toBe(PLAYER_COLORS[0]);
    expect(out[2]!.color).toBe(PLAYER_COLORS[3]);
  });

  it('HP fraction and status text per state', () => {
    const players = new Map([
      ['a', player('Ann', 0)],
      ['b', player('Bo', 1)],
      ['c', player('Cy', 2)],
    ]);
    const heroes = new Map([
      ['a', hero('Ann', { hp: 25, maxHp: 100 })],
      ['b', hero('Bo', { status: 'downed', hp: 0, bleedOut: 12.2 })],
      ['c', hero('Cy', { status: 'dead', hp: 0 })],
    ]);
    const out = newTeamRows();
    teamRows(players, heroes, 'a', out);
    expect(out[0]).toMatchObject({ status: 'standing', hpFrac: 0.25, statusText: '' });
    expect(out[1]).toMatchObject({ status: 'downed', hpFrac: 0, statusText: 'Downed 13 s' });
    expect(out[2]).toMatchObject({ status: 'dead', hpFrac: 0, statusText: 'Dead' });
  });

  it('a dropped player reads as reconnecting, whatever its hero is doing', () => {
    const players = new Map([['a', player('Ann', 0, { connected: false })]]);
    const heroes = new Map([['a', hero('Ann', { status: 'downed', bleedOut: 5 })]]);
    const out = newTeamRows();
    teamRows(players, heroes, 'x', out);
    expect(out[0]).toMatchObject({ status: 'reconnecting', statusText: 'Reconnecting…' });
  });

  it('a player without a hero yet (a run just starting) has an empty bar', () => {
    const out = newTeamRows();
    const n = teamRows(new Map([['a', player('Ann', 0)]]), new Map(), 'a', out);
    expect(n).toBe(1);
    expect(out[0]).toMatchObject({ hpFrac: 0, statusText: '' });
  });

  it('HP fraction stays in 0..1 and a zero max is safe', () => {
    const out = newTeamRows();
    teamRows(
      new Map([
        ['a', player('A', 0)],
        ['b', player('B', 1)],
      ]),
      new Map([
        ['a', hero('A', { hp: 150, maxHp: 100 })],
        ['b', hero('B', { hp: 5, maxHp: 0 })],
      ]),
      'a',
      out,
    );
    expect(out[0]!.hpFrac).toBe(1);
    expect(out[1]!.hpFrac).toBe(0);
  });

  it('reuses its rows (no allocation per patch) and never writes past the pool', () => {
    const out = newTeamRows();
    const first = out[0];
    const players = new Map<string, PlayerView>();
    for (let i = 0; i < 12; i++) players.set(`p${i}`, player(`P${i}`, i % 8));
    const n = teamRows(players, new Map(), 'p0', out);
    expect(n).toBe(out.length);
    expect(out[0]).toBe(first);
  });

  it('an unknown hero id shows no hero name instead of throwing', () => {
    const out = newTeamRows();
    teamRows(new Map([['a', player('A', 0, { hero: 'nope' as never })]]), new Map(), 'a', out);
    expect(out[0]!.hero).toBe('');
  });
});

describe('team panel: health % and the crate held (2a.2)', () => {
  function one(h: Partial<HeroView>, p: Partial<PlayerView> = {}) {
    const rows = newTeamRows();
    teamRows(new Map([['a', player('Ann', 0, p)]]), new Map([['a', hero('Ann', h)]]), 'a', rows);
    return rows[0]!;
  }

  it('health as a rounded percentage', () => {
    expect(one({ hp: 100, maxHp: 100 }).hpText).toBe('100%');
    expect(one({ hp: 73.4, maxHp: 100 }).hpText).toBe('73%');
    expect(one({ hp: 1, maxHp: 400 }).hpText).toBe('0%');
    expect(one({ hp: 0, maxHp: 400, status: 'downed', bleedOut: 9 }).hpText).toBe('0%');
  });

  it('no percentage for the dead, a dropped player, or a player without a hero yet', () => {
    expect(one({ hp: 0, status: 'dead' }).hpText).toBe('');
    expect(one({ hp: 50 }, { connected: false }).hpText).toBe('');
    const rows = newTeamRows();
    teamRows(new Map([['a', player('Ann', 0)]]), new Map(), 'a', rows);
    expect(rows[0]!.hpText).toBe('');
  });

  it('the crate held, an armed gun or mortar, or nothing', () => {
    expect(one({ crate: '' }).crate).toBe('');
    expect(one({ crate: 'steroids' }).crate).toBe('Steroids');
    expect(one({ crate: 'flak' }).crate).not.toBe('');
    expect(one({ armed: 'gun', ammo: 12 }).crate).toBe('Gun, 12 left');
    expect(one({ armed: 'mortar' }).crate).toBe('Mortar: click');
    expect(one({ crate: 'banana' }).crate).toBe('');
  });
});

describe('team panel: level pips (2d.2)', () => {
  it('the row carries the hero level; no hero yet reads as 0 (no pips)', () => {
    const rows = newTeamRows();
    teamRows(new Map([['a', player('Ann', 0)]]), new Map([['a', hero('Ann', { level: 2 })]]), 'a', rows);
    expect(rows[0]!.level).toBe(2);
    teamRows(new Map([['a', player('Ann', 0)]]), new Map(), 'a', rows);
    expect(rows[0]!.level).toBe(0);
  });
});

describe('host page hero column (2a.2)', () => {
  it("every player's hero by name; a bot in the lobby gets the select instead", () => {
    expect(hostHeroText('tide', false, 'lobby')).toBe('Tide');
    expect(hostHeroText('gale', false, 'running')).toBe('Gale');
    expect(hostHeroText('ember', true, 'running')).toBe('Ember');
    expect(hostHeroText('ember', true, 'lobby')).toBe('');
    expect(hostHeroText('', false, 'lobby')).toBe('');
    expect(hostHeroText('nobody', false, 'running')).toBe('');
    // 2026-12-05: someone who joined mid-run and has no hero yet.
    expect(hostHeroText('ember', false, 'running', false)).toBe('choosing a hero');
    expect(hostHeroText('ember', false, 'lobby', false)).toBe('Ember');
  });
});
