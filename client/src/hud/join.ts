import { ELEMENT_COLOR, HEROES, HERO_IDS, isHeroId, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import { MSG, SERVER_MSG, type RunEndedMessage } from '@crossfire/shared/types';
import { teamPowersLine } from './citadel';
import { cssColor, playerColor } from './colors';
import { roleSpan } from './roleSpan';
import { endRows, endScreenText, teamLine } from './end';
import { asMode, lobbyMapLine, lobbyModeLine } from './mode';
import { isHoldout } from '@crossfire/shared/rules/holdout';
import { LEFT_STATUS } from './menu';
import { SettingsPanel } from './settings';
import { debugView } from '../debug';
import { el, formatTime, setText, show } from '../dom';
import { Game } from '../game';
import { joinAsPlayer, reconnectAsPlayer, type GameRoom } from '../net/connection';
import { sendAfterReconnect } from '../net/handshake';
import { clearResume, loadResume, saveResume, type ResumeStore } from '../net/resume';
import { classifyJoinError, closeMessage, normaliseRoomCode, parseRoomCode } from '../net/joinflow';
import type { RoomState } from '../net/state';
import { loadModels, type Models } from '../render/assets';
import { heroText } from './abilities';
import { HeroDetail } from './heroDetail';
import { HeroPreview } from '../render/preview';
import { loadSettings, type Settings } from '../settings';
import { browserAudio, Sfx } from '../sound/audio';
import { SoundBank } from '../sound/bank';

function storage(): ResumeStore | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const NAME_KEY = 'crossfire.name';

/**
 * The player's page: join form → lobby → game → end screen → lobby again.
 * Late joiners and an unreachable host retry every few seconds on their own.
 */
export class JoinApp {
  private readonly app: HTMLElement;
  private readonly settings: Settings;
  private readonly panel: SettingsPanel;
  /** Stage 1g.2: placeholder sound; it starts on the first click or key (browsers need a gesture). */
  /** Stage 3e: the sound files, fetched once the lobby shows. */
  private readonly sounds = new SoundBank();
  private readonly sfx = new Sfx(browserAudio, this.sounds);
  private code = '';
  /** The page is being unloaded (a reload or a closed tab): keep the reconnect token. */
  private unloading = false;
  private resumeTimer = 0;
  private models: Promise<Models> | null = null;
  private room: GameRoom | null = null;
  private game: Game | null = null;
  private retryTimer = 0;
  private countdownTimer = 0;
  private phase = '';

  // Join form
  private readonly codeInput = el('input', {
    id: 'join-code',
    attrs: {
      type: 'text',
      maxlength: '4',
      autocomplete: 'off',
      autocapitalize: 'characters',
      placeholder: 'ABCD',
    },
  });
  private readonly codeLabel = el(
    'label',
    {},
    el('span', { className: 'k', text: 'Room code' }),
    this.codeInput,
  );
  private readonly nameInput = el('input', {
    id: 'join-name',
    attrs: { type: 'text', maxlength: '64', autocomplete: 'nickname', placeholder: 'Your name' },
  });
  private readonly joinBtn = el('button', {
    id: 'join-btn',
    className: 'primary',
    text: 'Join',
    attrs: { type: 'submit' },
  });
  private readonly joinError = el('div', { id: 'join-error', className: 'err', attrs: { role: 'alert' } });
  private readonly joinStatus = el('div', {
    id: 'join-status',
    className: 'muted',
    attrs: { 'aria-live': 'polite' },
  });
  /** Stage 2a.2: I chose "Leave game", so the join form says so. */
  private quitting = false;
  private readonly joinScreen: HTMLElement;

  // Lobby
  private readonly lobbyList = el('ul', { id: 'lobby-players', className: 'players' });
  private readonly lobbyCount = el('div', { className: 'muted' });
  private readonly readyBtn = el('button', { id: 'lobby-ready', className: 'primary', text: "I'm ready" });
  private readonly lobbyLoad = el('div', { className: 'muted' });
  /** Stage 2g.2: the room's mode, picked on the host page. */
  private readonly lobbyMode = el('div', { id: 'lobby-mode', className: 'mode-v', text: 'Mode: 10 waves' });
  /** Stage 3c: the room's map, picked on the host page. */
  private readonly lobbyMap = el('div', { id: 'lobby-map', className: 'mode-v', text: 'Map: Open field' });
  /** Stage 3b: the powers the team's picks give (Citadel mode only). */
  private readonly lobbyPowers = el('div', { id: 'lobby-powers', className: 'powers-v' });
  private readonly heroCards = new Map<HeroId, HTMLButtonElement>();
  /** Stage 2f.2: the detail panel and its animated preview, for my synced hero. */
  private readonly preview = new HeroPreview();
  private readonly detail = new HeroDetail(this.preview.canvas);
  private myHero: HeroId = HERO_IDS[0];
  /** Dimmed with a hint until my first click on a card after joining. */
  private picked = false;
  /** In a running game without a hero yet: the lobby card is the hero pick (2026-12-05). */
  private choosing = false;
  private view = '';
  private readonly lobbyEyebrow = el('div', { className: 'eyebrow', text: 'Lobby' });
  private readonly lobbyTitle = el('h1', { text: 'Get ready' });
  private readonly lobbyHint = el('div', { className: 'muted' });
  private readonly lobbyScreen: HTMLElement;

  // End screen
  private readonly endWave = el('div', { id: 'end-wave', className: 'v', text: '0' });
  /** Stage 7: its key reads "Minute reached" after a Holdout run. */
  private readonly endWaveKey = el('div', { className: 'k', text: 'Wave reached' });
  private readonly endTime = el('div', { id: 'end-time', className: 'v', text: '0:00' });
  private readonly endScreen: HTMLElement;
  private readonly endEyebrow = el('div', { className: 'eyebrow', text: 'Run over' });
  private readonly endTitle = el('h1', { text: 'The hold has fallen' });
  /** Stage 1f.2: the team line and a row per player. */
  private readonly endTeam = el('div', { id: 'end-team', className: 'muted' });
  private readonly endBody = el('tbody');

  constructor(root: HTMLElement) {
    this.app = root;
    const store = storage();
    this.settings = loadSettings(location.search, store);
    this.panel = new SettingsPanel(this.settings, store);
    this.panel.onChange = (st) => this.onSettings(st);
    this.panel.onOpen = (open) => this.game?.setInputEnabled(!open);
    this.preview.setTier(this.settings.tier);
    this.showDetail();
    this.sfx.setVolume(this.settings.volume, this.settings.muted);
    debugView().sound.bank = this.sounds.stats;
    debugView().sound.fromFile = this.sfx.fromFile;
    const unlock = () => {
      this.sfx.unlock();
      debugView().sound.state = this.sfx.state;
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => this.sfx.setHidden(document.hidden));
    this.publishSettings();
    try {
      this.nameInput.value = store?.getItem(NAME_KEY) ?? '';
    } catch {
      // ignore
    }

    const code = parseRoomCode(location.search);
    if (code) {
      this.codeInput.value = code;
      this.codeLabel.hidden = true;
    }

    const form = el(
      'form',
      { className: 'card' },
      el('div', { className: 'eyebrow', text: 'Crossfire' }),
      el('h1', { text: 'Hold the point' }),
      el('p', { text: 'Defend the hold point with your friends. Stay inside the orange ring.' }),
      this.codeLabel,
      el('label', {}, el('span', { className: 'k', text: 'Name' }), this.nameInput),
      el('div', { className: 'row' }, this.joinBtn),
      this.joinError,
      this.joinStatus,
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.join();
    });
    this.joinScreen = el('div', { className: 'screen' }, form);

    this.readyBtn.addEventListener('click', () => {
      const p = this.room?.state.players.get(this.room.sessionId);
      this.room?.send(MSG.ready, { ready: !p?.ready });
    });
    const heroes = el('div', { id: 'lobby-heroes', className: 'heroes' });
    for (const id of HERO_IDS) {
      const t = heroText(id);
      // Stage 2f.2: compact cards (name, element and style); the detail panel shows the kit.
      const card = el(
        'button',
        { id: `pick-${id}`, className: 'hero-card', attrs: { type: 'button', 'aria-pressed': 'false' } },
        el('span', { className: 'hn', text: t.name }),
        el('span', { className: 'hs', text: t.sub }),
      );
      card.style.setProperty('--el', cssColor(ELEMENT_COLOR[HEROES[id].element]));
      card.addEventListener('click', () => {
        this.picked = true;
        this.showDetail();
        this.room?.send(MSG.pick, { hero: id });
      });
      this.heroCards.set(id, card);
      heroes.append(card);
    }
    this.lobbyScreen = el(
      'div',
      { className: 'screen' },
      el(
        'div',
        { className: 'card wide lobby' },
        this.lobbyEyebrow,
        this.lobbyTitle,
        el(
          'div',
          { className: 'lobby-mode' },
          this.lobbyMode,
          this.lobbyMap,
          el('span', { className: 'muted', text: 'The host picks the mode and the map' }),
        ),
        this.lobbyPowers,
        el('div', { className: 'k', text: 'Pick your hero' }),
        heroes,
        this.detail.root,
        this.lobbyCount,
        this.lobbyList,
        el('div', { className: 'row' }, this.readyBtn),
        this.lobbyHint,
        this.lobbyLoad,
      ),
    );

    this.endScreen = el(
      'div',
      { id: 'end-screen', className: 'screen' },
      el(
        'div',
        { className: 'card' },
        this.endEyebrow,
        this.endTitle,
        el(
          'div',
          { className: 'end-stats' },
          el('div', {}, this.endWaveKey, this.endWave),
          el('div', {}, el('div', { className: 'k', text: 'Time held' }), this.endTime),
        ),
        this.endTeam,
        el(
          'table',
          { id: 'end-table', className: 'end-table' },
          el(
            'thead',
            {},
            el(
              'tr',
              {},
              ...['Player', 'Hero', 'Kills', 'Combos', 'Revives', 'Downs'].map((h) => el('th', { text: h })),
            ),
          ),
          this.endBody,
        ),
        el('div', { className: 'muted', text: 'Waiting for the host to start a new run.' }),
      ),
    );

    this.lobbyScreen.hidden = true;
    this.endScreen.hidden = true;
    this.app.append(this.joinScreen, this.lobbyScreen, this.endScreen, this.panel.button, this.panel.dialog);
    // From the QR link: the code is in, so the name (or Join, with a remembered name) has the focus.
    (code ? (this.nameInput.value ? this.joinBtn : this.nameInput) : this.codeInput).focus();
    window.addEventListener('pagehide', () => {
      this.unloading = true;
      this.keepResume();
    });
    if (code) void this.tryResume(code);
  }

  // ---- stage 1f.2: settings and reconnect ----

  private onSettings(st: Settings): void {
    this.sfx.setVolume(st.volume, st.muted);
    this.game?.applySettings(st);
    this.preview.setTier(st.tier);
    this.room?.send(MSG.settings, { assist: st.assist });
    this.publishSettings();
  }

  private publishSettings(): void {
    const st = this.settings;
    debugView().settings = {
      tier: st.tier,
      assist: st.assist,
      autoFire: st.autoFire,
      shake: st.shake,
      damageNumbers: st.damageNumbers,
    };
    debugView().camera.mode = st.camera;
    const snd = debugView().sound;
    snd.volume = st.volume;
    snd.muted = st.muted;
  }

  /** A reloaded page with a fresh token for this room takes its seat back before the join form. */
  private async tryResume(code: string): Promise<void> {
    const token = loadResume(storage(), code, Date.now());
    if (!token) return;
    this.joinBtn.disabled = true;
    setText(this.joinStatus, 'Rejoining your game…');
    try {
      const room = await reconnectAsPlayer(token);
      this.code = code;
      this.onJoined(room);
    } catch {
      // The seat is gone (too late, or another room): join as usual.
      clearResume(storage());
      setText(this.joinStatus, '');
    } finally {
      this.joinBtn.disabled = false;
    }
  }

  /**
   * Keeps the reconnect token fresh during a run: the server's window starts at the drop, so
   * the saved time is renewed every few seconds and when the page goes away.
   */
  private keepResume(): void {
    const room = this.room;
    if (!room || !this.code || this.phase === 'lobby' || this.phase === '') return;
    saveResume(storage(), this.code, room.reconnectionToken, Date.now());
  }

  private clearTimers(): void {
    clearTimeout(this.retryTimer);
    clearInterval(this.countdownTimer);
  }

  private async join(): Promise<void> {
    this.clearTimers();
    const code = normaliseRoomCode(this.codeInput.value);
    if (!code) {
      setText(this.joinError, 'Enter the 4-letter room code from the host screen.');
      return;
    }
    const name = this.nameInput.value;
    try {
      storage()?.setItem(NAME_KEY, name);
    } catch {
      // ignore
    }
    setText(this.joinError, '');
    setText(this.joinStatus, 'Joining…');
    this.joinBtn.disabled = true;
    try {
      const room = await joinAsPlayer(code, name);
      this.code = code;
      this.onJoined(room);
    } catch (err) {
      const f = classifyJoinError(err);
      setText(this.joinError, f.message);
      setText(this.joinStatus, '');
      if (f.retryMs !== null) this.scheduleRetry(f.retryMs);
    } finally {
      this.joinBtn.disabled = false;
    }
  }

  private scheduleRetry(ms: number): void {
    let left = Math.round(ms / 1000);
    setText(this.joinStatus, `Trying again in ${left} s…`);
    this.countdownTimer = window.setInterval(() => {
      left = Math.max(0, left - 1);
      setText(this.joinStatus, `Trying again in ${left} s…`);
    }, 1000);
    this.retryTimer = window.setTimeout(() => void this.join(), ms);
  }

  private onJoined(room: GameRoom): void {
    this.room = room;
    this.joinScreen.hidden = true;
    // Start loading models (and, stage 3e, the sound files) while in the lobby.
    this.sounds.load();
    this.models ??= loadModels((f) =>
      setText(this.lobbyLoad, f < 1 ? `Loading characters… ${Math.round(f * 100)}%` : ''),
    );
    this.models.then(
      (m) => this.preview.setModels(m),
      () => undefined,
    );
    this.picked = false;
    this.showDetail();
    this.models.catch(() =>
      setText(this.lobbyLoad, 'The character models did not load. Reload the page to try again.'),
    );

    room.onStateChange((s) => this.onState(s));
    // Stage H3: the game view draws these; registered here so a page without one stays quiet.
    room.onMessage(SERVER_MSG.fx, () => {});
    room.onMessage(SERVER_MSG.ended, (m: RunEndedMessage) => {
      setText(this.endWave, String(m.wave));
      setText(this.endWaveKey, isHoldout(asMode(m.mode)) ? 'Minute reached' : 'Wave reached');
      setText(this.endTime, formatTime(m.durationSec));
      this.showResult(m.result, m.mode, m.wave);
      this.showTable(m);
    });
    room.onLeave((code) => this.onLeft(code));
    // Stage 1f.2: a Wi-Fi drop. The SDK retries on its own; the seat waits 30 s on the server.
    room.onDrop(() => this.game?.setDropped(true));
    sendAfterReconnect(room, () => {
      this.game?.setDropped(false);
      this.keepResume();
      room.send(MSG.settings, { assist: this.settings.assist });
    });
    room.send(MSG.settings, { assist: this.settings.assist });
    clearInterval(this.resumeTimer);
    this.resumeTimer = window.setInterval(() => this.keepResume(), 5000);
  }

  /** Stage 2f.2: the detail panel and the preview follow my synced hero. */
  private showDetail(): void {
    this.detail.set(this.myHero, this.picked);
    this.preview.show(this.myHero);
  }

  /** The end-screen table (stage 1f.2): names as text only. */
  private showTable(m: RunEndedMessage): void {
    const t = teamLine(m);
    setText(
      this.endTeam,
      `Team: ${t.kills} kills · ${t.combos} combos · ${t.revives} revives · ${t.downs} downs`,
    );
    this.endBody.replaceChildren(
      ...endRows(m.players).map((r) => {
        const dot = el('i', { className: 'dot' });
        dot.style.background = cssColor(r.color);
        return el(
          'tr',
          { className: r.left ? 'left' : '' },
          el(
            'td',
            { className: 'nm' },
            dot,
            r.name,
            r.left ? el('span', { className: 'muted', text: ' (left)' }) : null,
          ),
          el('td', { text: r.hero }),
          el('td', { text: String(r.kills) }),
          el('td', { text: String(r.combos) }),
          el('td', { text: String(r.revives) }),
          el('td', { text: String(r.downs) }),
        );
      }),
    );
  }

  /** The heroes picked in the lobby (reused array). */
  private readonly picks: HeroId[] = [];
  private pickedHeroes(s: RoomState): readonly HeroId[] {
    this.picks.length = 0;
    s.players.forEach((p) => {
      if (isHeroId(p.hero)) this.picks.push(p.hero);
    });
    return this.picks;
  }

  private onState(s: RoomState): void {
    // Lobby list: rebuilt only when it changes (names as text only).
    const names: string[] = [];
    s.players.forEach((p, id) =>
      names.push(
        `${id === this.room?.sessionId ? '1' : '0'}${p.ready ? '1' : '0'}${p.color}${p.hero}:${p.name}`,
      ),
    );
    const key = names.join('\n');
    if (this.lobbyList.dataset.key !== key) {
      this.lobbyList.dataset.key = key;
      this.lobbyList.replaceChildren();
      s.players.forEach((p, id) => {
        const dot = el('i', { className: 'dot' });
        dot.style.background = cssColor(playerColor(p.color));
        this.lobbyList.append(
          el(
            'li',
            {},
            dot,
            el('span', { className: 'nm', text: p.name }),
            id === this.room?.sessionId ? el('span', { className: 'k', text: 'you' }) : null,
            el('span', { className: 'hero', text: isHeroId(p.hero) ? HEROES[p.hero].name : '' }),
            roleSpan(p.hero),
            el('span', { className: `rd${p.ready ? ' on' : ''}`, text: p.ready ? 'Ready' : 'Not ready' }),
          ),
        );
      });
      setText(this.lobbyCount, `${s.players.size} of ${TUNING.lobby.maxPlayers} players`);
      const me = this.room ? s.players.get(this.room.sessionId) : undefined;
      for (const [id, card] of this.heroCards) card.setAttribute('aria-pressed', String(me?.hero === id));
      if (me && isHeroId(me.hero)) this.myHero = me.hero;
      this.showDetail();
    }

    setText(this.lobbyMode, lobbyModeLine(s.mode, s.citadel === true));
    setText(this.lobbyMap, lobbyMapLine(s.map));
    // Stage 3b: with the citadel on, the powers the picks give (every pick counted as standing).
    show(this.lobbyPowers, s.citadel === true);
    if (s.citadel === true) setText(this.lobbyPowers, teamPowersLine(this.pickedHeroes(s)));

    const myId = this.room?.sessionId ?? '';
    this.choosing = s.phase === 'running' && s.heroes.get(myId) === undefined;
    this.showLobbyText(s.players.get(myId)?.ready === true);

    const view = this.choosing ? 'choosing' : s.phase;
    if (view === this.view) return;
    this.view = view;
    const prev = this.phase;
    this.phase = s.phase;
    debugView().phase = s.phase;
    if (s.phase === 'lobby') clearResume(storage());
    else this.keepResume();
    if (s.phase === 'lobby' || this.choosing) this.preview.start();
    else this.preview.stop();
    if (s.phase === 'lobby') {
      show(this.lobbyScreen, true);
      setText(this.endTeam, '');
      this.endBody.replaceChildren();
      show(this.endScreen, false);
      if (this.game) {
        this.game.stop();
        this.game.resetRun();
        this.game.root.hidden = true;
      }
    } else if (this.choosing) {
      show(this.lobbyScreen, true);
      show(this.endScreen, false);
    } else if (s.phase === 'running') {
      show(this.lobbyScreen, false);
      show(this.endScreen, false);
      void this.startGame();
    } else if (s.phase === 'ended') {
      show(this.lobbyScreen, false);
      show(this.endScreen, true);
      this.showResult(s.result, s.mode, s.wave);
      if (prev === '') {
        setText(this.endWave, String(s.wave));
        setText(this.endWaveKey, isHoldout(asMode(s.mode)) ? 'Minute reached' : 'Wave reached');
      }
    }
  }

  /** The lobby card's words: the lobby itself, or the hero pick for a run in progress. */
  private showLobbyText(ready: boolean): void {
    const c = this.choosing;
    setText(this.lobbyEyebrow, c ? 'Run in progress' : 'Lobby');
    setText(this.lobbyTitle, c ? 'Pick your hero' : 'Get ready');
    setText(this.readyBtn, c ? 'Join the fight' : ready ? 'Not ready' : "I'm ready");
    setText(
      this.lobbyHint,
      c ? 'You appear as soon as you press the button.' : 'The host starts the run when everyone is ready.',
    );
    this.readyBtn.classList.toggle('primary', c || !ready);
  }

  /** Victory or wipe (stage 1e.2). A win lightens the screen so the cheering team shows behind. */
  private showResult(result: string, mode: string, wave: number): void {
    const t = endScreenText(result, mode, wave);
    setText(this.endEyebrow, t.eyebrow);
    setText(this.endTitle, t.title);
    this.endScreen.classList.toggle('won', result === 'won');
  }

  private async startGame(): Promise<void> {
    if (!this.room || !this.models) return;
    const models = await this.models;
    if (!this.game) {
      this.game = new Game(models, this.room, this.settings, this.sfx);
      this.game.setInputEnabled(!this.panel.isOpen);
      this.game.onMute = () => this.game?.showMute(this.panel.toggleMute());
      this.game.onCamera = () => this.game?.showCamera(this.panel.toggleCamera());
      this.game.onHelpToggle = (open) => this.panel.setHelpOpen(open);
      this.game.onLeaveGame = () => this.leaveGame();
      this.app.prepend(this.game.root);
    }
    this.game.root.hidden = false;
    this.game.start();
  }

  /** "Leave game" (stage 2a.2): a consented leave, so the server frees the seat at once. */
  private leaveGame(): void {
    if (!this.room) return;
    this.quitting = true;
    void this.room.leave(true);
  }

  private onLeft(code: number): void {
    clearInterval(this.resumeTimer);
    this.preview.stop();
    // A reload closes the socket too: keep the token so the new page can take the seat back.
    if (!this.unloading) clearResume(storage());
    this.game?.dispose();
    this.game = null;
    this.room = null;
    this.phase = '';
    this.view = '';
    debugView().phase = 'none';
    debugView().me = null;
    show(this.lobbyScreen, false);
    show(this.endScreen, false);
    show(this.joinScreen, true);
    setText(this.joinError, this.quitting ? '' : (closeMessage(code) ?? ''));
    setText(this.joinStatus, this.quitting ? LEFT_STATUS : '');
    this.quitting = false;
    this.joinBtn.focus();
  }
}
