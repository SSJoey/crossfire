import QRCode from 'qrcode';
import { HERO_IDS, HEROES, isHeroId, type HeroId } from '@crossfire/shared/heroes';
import { isHoldout } from '@crossfire/shared/rules/holdout';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG, type MapId, type Phase } from '@crossfire/shared/types';
import { el, setText, show } from '../dom';
import { lanAddresses, openAsHost, type GameRoom } from '../net/connection';
import { classifyJoinError } from '../net/joinflow';
import type { RoomState } from '../net/state';
import { hostHeroText } from './team';
import { cssColor, playerColor } from './colors';
import { roleSpan } from './roleSpan';
import { hostEndLine } from './end';
import { asMap, asMode, hostMapPick } from './mode';
import { teamPowersLine } from './citadel';
import type { GameMode } from '@crossfire/shared/types';

/**
 * The host control page (only works on the host laptop). It is not a player: the host plays
 * from a second tab. Shows the room code, link and QR code, the live player list, and the
 * start, restart, kick and bot controls (all checked again on the server).
 */
export class HostApp {
  private room: GameRoom | null = null;
  private address = '';
  private readonly code = el('div', { id: 'host-code', className: 'big-code', text: '····' });
  private readonly link = el('div', { id: 'host-link', className: 'host-link' });
  private readonly addrSelect = el('select', { id: 'host-addr' });
  private readonly addrLabel = el(
    'label',
    {},
    el('span', { className: 'k', text: 'Network address' }),
    this.addrSelect,
  );
  private readonly qr = el('canvas', { id: 'host-qr', attrs: { width: '200', height: '200' } });
  private readonly count = el('div', {
    id: 'host-count',
    className: 'count',
    text: `0 / ${TUNING.lobby.maxPlayers}`,
  });
  private readonly list = el('ul', { id: 'host-players', className: 'players' });
  private readonly phaseText = el('div', { id: 'host-phase', className: 'muted' });
  private readonly startBtn = el('button', { id: 'host-start', className: 'primary', text: 'Start run' });
  private readonly restartBtn = el('button', { id: 'host-restart', text: 'Back to lobby' });
  /** Pause during a run, Resume while paused (stage 1b.3). */
  private readonly pauseBtn = el('button', { id: 'host-pause', text: 'Pause' });
  private paused = false;
  /** Stage 2g.2: the mode picker, two toggle buttons (lobby only; the server checks it again). */
  private readonly modeWaves = el('button', {
    id: 'host-mode-waves',
    text: '10 waves',
    attrs: { type: 'button', 'aria-pressed': 'true' },
  });
  private readonly modeEndless = el('button', {
    id: 'host-mode-endless',
    text: 'Endless',
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  /** Stage 7: Holdout (timed) and Holdout Endless: enemies stream with no waves. */
  private readonly modeHoldout = el('button', {
    id: 'host-mode-holdout',
    text: `Holdout ${Math.round(TUNING.holdout.limitSec / 60)} min`,
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  private readonly modeHoldoutEndless = el('button', {
    id: 'host-mode-holdout-endless',
    text: 'Holdout Endless',
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  /** Stage 3a: the citadel toggle, sent with the mode (`{ mode, citadel }`). */
  private readonly citadelOff = el('button', {
    id: 'host-citadel-off',
    text: 'Citadel off',
    attrs: { type: 'button', 'aria-pressed': 'true' },
  });
  private readonly citadelOn = el('button', {
    id: 'host-citadel-on',
    text: 'Citadel on',
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  /** Stage 3c: the map pick, sent with the mode (`{ mode, citadel, map }`). */
  private readonly mapField = el('button', {
    id: 'host-map-field',
    text: 'Open field',
    attrs: { type: 'button', 'aria-pressed': 'true' },
  });
  private readonly mapGates = el('button', {
    id: 'host-map-gates',
    text: 'Three gates',
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  /** Stage 3k: The Coil, offered only with the citadel on. */
  private readonly mapCoil = el('button', {
    id: 'host-map-coil',
    text: 'The Coil',
    attrs: { type: 'button', 'aria-pressed': 'false', title: 'Citadel mode only' },
  });
  /** Stage 6a: the Plateau. */
  private readonly mapPlateau = el('button', {
    id: 'host-map-plateau',
    text: 'Plateau',
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  /** Stage 8: The Spiral. */
  private readonly mapSpiral = el('button', {
    id: 'host-map-spiral',
    text: 'The Spiral',
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  /** The synced choice, so each toggle sends every half. */
  private shownMode: GameMode = 'waves';
  private shownCitadel = false;
  private shownMap: MapId = 'field';
  /** Stage 3b: the powers the team's picks give (Citadel mode only), and the picks (reused). */
  private readonly powers = el('div', { id: 'host-powers', className: 'muted' });
  private readonly picks: HeroId[] = [];
  private readonly addBotBtn = el('button', { id: 'host-add-bot', text: 'Add bot' });
  /** The new bot's hero (stage 1e.3): Random or one of the four. */
  private readonly botHero = el(
    'select',
    { id: 'host-bot-hero', attrs: { 'aria-label': 'Hero for the next bot' } },
    el('option', { text: 'Random', attrs: { value: 'random' } }),
    ...heroOptions(),
  );
  private readonly removeBotsBtn = el('button', { id: 'host-remove-bots', text: 'Remove bots' });
  private readonly error = el('div', { id: 'host-error', className: 'err', attrs: { role: 'alert' } });

  constructor(root: HTMLElement) {
    this.startBtn.disabled = true;
    this.restartBtn.disabled = true;
    this.pauseBtn.disabled = true;
    this.addBotBtn.disabled = true;
    this.removeBotsBtn.disabled = true;
    this.addrLabel.hidden = true;
    this.modeWaves.disabled = true;
    this.modeEndless.disabled = true;
    this.modeHoldout.disabled = true;
    this.modeHoldoutEndless.disabled = true;
    this.citadelOff.disabled = true;
    this.citadelOn.disabled = true;
    this.mapField.disabled = true;
    this.mapGates.disabled = true;
    this.mapCoil.disabled = true;
    this.mapPlateau.disabled = true;
    this.mapSpiral.disabled = true;
    // Stage 3k: the citadel off on The Coil sends Three gates.
    const pick = (mode: GameMode, citadel: boolean, map: MapId) =>
      this.room?.send(MSG.setMode, { mode, citadel, map: hostMapPick(citadel, map).map });
    this.modeWaves.addEventListener('click', () => pick('waves', this.shownCitadel, this.shownMap));
    this.modeEndless.addEventListener('click', () => pick('endless', this.shownCitadel, this.shownMap));
    this.modeHoldout.addEventListener('click', () => pick('holdout', this.shownCitadel, this.shownMap));
    this.modeHoldoutEndless.addEventListener('click', () =>
      pick('holdoutEndless', this.shownCitadel, this.shownMap),
    );
    this.citadelOff.addEventListener('click', () => pick(this.shownMode, false, this.shownMap));
    this.citadelOn.addEventListener('click', () => pick(this.shownMode, true, this.shownMap));
    this.mapField.addEventListener('click', () => pick(this.shownMode, this.shownCitadel, 'field'));
    this.mapGates.addEventListener('click', () => pick(this.shownMode, this.shownCitadel, 'gates'));
    this.mapCoil.addEventListener('click', () => pick(this.shownMode, this.shownCitadel, 'coil'));
    this.mapPlateau.addEventListener('click', () => pick(this.shownMode, this.shownCitadel, 'plateau'));
    this.mapSpiral.addEventListener('click', () => pick(this.shownMode, this.shownCitadel, 'spiral'));
    this.addBotBtn.addEventListener('click', () =>
      this.room?.send(MSG.addBot, { hero: this.botHero.value as HeroId | 'random' }),
    );
    this.removeBotsBtn.addEventListener('click', () => this.room?.send(MSG.removeBots, {}));
    this.startBtn.addEventListener('click', () => this.room?.send(MSG.start, {}));
    this.restartBtn.addEventListener('click', () => this.room?.send(MSG.restart, {}));
    this.pauseBtn.addEventListener('click', () => this.room?.send(this.paused ? MSG.resume : MSG.pause, {}));
    this.addrSelect.addEventListener('change', () => {
      this.address = this.addrSelect.value;
      void this.renderLink();
    });

    root.append(
      el(
        'div',
        { className: 'screen' },
        el(
          'div',
          { className: 'card wide' },
          el('div', { className: 'eyebrow', text: 'Crossfire host' }),
          el(
            'div',
            { className: 'host-grid' },
            el(
              'div',
              { className: 'card' },
              el('div', { className: 'k', text: 'Room code' }),
              this.code,
              el('div', { className: 'k', text: 'Players join at' }),
              this.link,
              this.addrLabel,
              el('div', {
                className: 'muted',
                text: 'Scan the QR code or open the link on a laptop on the same Wi-Fi.',
              }),
            ),
            this.qr,
          ),
          el('div', { className: 'row' }, el('div', { className: 'k', text: 'Players' }), this.count),
          this.list,
          this.phaseText,
          el(
            'div',
            { className: 'row mode-row' },
            el('div', { className: 'k', text: 'Mode' }),
            this.modeWaves,
            this.modeEndless,
            this.modeHoldout,
            this.modeHoldoutEndless,
          ),
          el(
            'div',
            { className: 'row mode-row' },
            el('div', { className: 'k', text: 'Citadel' }),
            this.citadelOff,
            this.citadelOn,
          ),
          el(
            'div',
            { className: 'row mode-row' },
            el('div', { className: 'k', text: 'Map' }),
            this.mapField,
            this.mapGates,
            this.mapCoil,
            this.mapPlateau,
            this.mapSpiral,
          ),
          this.powers,
          el('div', { className: 'row' }, this.startBtn, this.pauseBtn, this.restartBtn),
          el('div', { className: 'row' }, this.botHero, this.addBotBtn, this.removeBotsBtn),
          el('div', { className: 'muted', text: 'To play yourself, open the link in another tab.' }),
          this.error,
        ),
      ),
    );
    void this.open();
  }

  private async open(): Promise<void> {
    try {
      const [room, addrs] = await Promise.all([openAsHost(), lanAddresses()]);
      this.room = room;
      this.address = addrs[0] ?? location.hostname;
      this.addrSelect.replaceChildren(...addrs.map((a) => el('option', { text: a, attrs: { value: a } })));
      this.addrLabel.hidden = addrs.length < 2;
      setText(this.code, room.roomId);
      await this.renderLink();
      room.onStateChange((s) => this.onState(s));
      room.onLeave(() => setText(this.error, 'Lost the connection to the game server. Reload this page.'));
    } catch (err) {
      setText(this.error, classifyJoinError(err).message);
    }
  }

  private joinUrl(): string {
    const port = location.port ? `:${location.port}` : '';
    return `${location.protocol}//${this.address}${port}/?code=${this.room?.roomId ?? ''}`;
  }

  private async renderLink(): Promise<void> {
    const url = this.joinUrl();
    setText(this.link, url);
    await QRCode.toCanvas(this.qr, url, { width: 200, margin: 1 });
  }

  private onState(s: RoomState): void {
    setText(this.count, `${s.playerCount} / ${TUNING.lobby.maxPlayers}`);
    const rows: string[] = [];
    s.players.forEach((p, id) =>
      rows.push(
        `${id}|${p.ready ? 1 : 0}|${p.bot ? 1 : 0}|${p.hero}|${p.color}|${p.connected ? 1 : 0}|${s.heroes.get(id) !== undefined ? 1 : 0}|${p.name}`,
      ),
    );
    const key = `${s.phase}\n${rows.join('\n')}`;
    if (this.list.dataset.key !== key) {
      this.list.dataset.key = key;
      this.list.replaceChildren();
      s.players.forEach((p, id) => {
        const kick = el('button', { className: 'small', text: 'Kick' });
        kick.addEventListener('click', () => this.room?.send(MSG.kick, { sessionId: id }));
        // A bot's hero can be changed in the lobby (stage 1e.3; the server checks it again).
        let heroPick: HTMLSelectElement | null = null;
        if (p.bot && s.phase === 'lobby') {
          heroPick = el(
            'select',
            { className: 'bot-hero small', attrs: { 'aria-label': `Hero for ${p.name}` } },
            ...heroOptions(),
          );
          heroPick.value = p.hero;
          heroPick.addEventListener('change', () =>
            this.room?.send(MSG.botHero, { sessionId: id, hero: heroPick!.value as HeroId }),
          );
        }
        const dot = el('i', { className: 'dot' });
        dot.style.background = cssColor(playerColor(p.color));
        this.list.append(
          el(
            'li',
            {},
            dot,
            el('span', { className: 'nm', text: p.name }),
            ...(p.connected ? [] : [el('span', { className: 'rc', text: 'reconnecting…' })]),
            ...(p.bot ? [el('span', { className: 'bot', text: '(bot)' })] : []),
            heroPick ??
              el('span', {
                className: 'hero',
                text: hostHeroText(p.hero, p.bot, s.phase, s.heroes.get(id) !== undefined),
              }),
            roleSpan(p.hero),
            el('span', { className: `rd${p.ready ? ' on' : ''}`, text: p.ready ? 'Ready' : 'Not ready' }),
            kick,
          ),
        );
      });
    }
    let allReady = s.players.size > 0;
    let botCount = 0;
    this.picks.length = 0;
    s.players.forEach((p) => {
      if (!p.ready) allReady = false;
      if (p.bot) botCount++;
      if (isHeroId(p.hero)) this.picks.push(p.hero);
    });
    show(this.powers, s.citadel === true);
    if (s.citadel === true) setText(this.powers, teamPowersLine(this.picks));
    const phase: Phase = s.phase;
    this.startBtn.disabled = phase !== 'lobby' || !allReady;
    this.restartBtn.disabled = phase === 'lobby';
    this.paused = phase === 'running' && s.paused;
    this.pauseBtn.disabled = phase !== 'running';
    setText(this.pauseBtn, this.paused ? 'Resume' : 'Pause');
    this.pauseBtn.classList.toggle('primary', this.paused);
    this.addBotBtn.disabled = phase !== 'lobby' || s.players.size >= TUNING.lobby.maxPlayers;
    this.botHero.disabled = phase !== 'lobby';
    this.removeBotsBtn.disabled = phase !== 'lobby' || botCount === 0;
    this.shownMode = asMode(s.mode);
    this.shownCitadel = s.citadel === true;
    this.shownMap = asMap(s.map);
    for (const [btn, on] of [
      [this.modeWaves, this.shownMode === 'waves'],
      [this.modeEndless, this.shownMode === 'endless'],
      [this.modeHoldout, this.shownMode === 'holdout'],
      [this.modeHoldoutEndless, this.shownMode === 'holdoutEndless'],
      [this.citadelOff, !this.shownCitadel],
      [this.citadelOn, this.shownCitadel],
      [this.mapField, this.shownMap === 'field'],
      [this.mapGates, this.shownMap === 'gates'],
      [this.mapCoil, this.shownMap === 'coil'],
      [this.mapPlateau, this.shownMap === 'plateau'],
      [this.mapSpiral, this.shownMap === 'spiral'],
    ] as const) {
      btn.disabled = phase !== 'lobby';
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('primary', on);
    }
    setText(
      this.phaseText,
      phase === 'lobby'
        ? allReady
          ? 'Everyone is ready.'
          : 'Waiting for every player to press ready.'
        : this.paused
          ? `Paused by ${s.pausedBy === '' ? 'the host' : s.pausedBy}. Press "Resume" to play on.`
          : phase === 'running'
            ? isHoldout(this.shownMode)
              ? `Run in progress: minute ${s.wave}.`
              : `Run in progress: wave ${s.wave}.`
            : hostEndLine(s.result, s.wave, s.mode),
    );
  }
}

/** One option per hero, named as on the pick cards. */
function heroOptions(): HTMLOptionElement[] {
  return HERO_IDS.map((h) => el('option', { text: HEROES[h].name, attrs: { value: h } }));
}
