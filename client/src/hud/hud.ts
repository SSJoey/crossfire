import { COMBOS, heroKit, type ComboId, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';
import { el, setText, show } from '../dom';
import { cdFrac, heroText } from './abilities';
import { popupFrame, type PopupFrame } from './combo';
import { crateSlotView, flakText } from './crate';
import type { CardView } from './intermission';
import { pauseHint, pauseText } from './pause';

export interface HudView {
  wave: number;
  waveBreak: boolean;
  horde: number;
  hp: number;
  maxHp: number;
  status: HeroStatus;
  bleedOut: number;
  /** 0..1 progress of a revive on me. */
  revivedFrac: number;
  outsideRing: boolean;
  /** Name of the body I can revive (standing, within reach), or ''. */
  canRevive: string;
  /** 0..1 progress of the revive I am doing. */
  revivingFrac: number;
  /** Number of standing players (for the full-death revive hint). */
  standing: number;
  /** My hero and its Q/E cooldowns left (s). */
  hero: HeroId;
  qCd: number;
  eCd: number;
  /** Q held: the zone preview is up. */
  qHeld: boolean;
  /** The run is paused, by whom ('' = the host page), and my name (stage 1b.3). */
  paused: boolean;
  pausedBy: string;
  myName: string;
  /** Seconds left on my pause cooldown, shown after an Esc during it; 0 hides the hint. */
  pauseHintSec: number;
  /** The combo my Q would fuse right now, or null (stage 1c.2). */
  cue: ComboId | null;
  /** The last combo popup: its text, glow colour and seconds since the fuse (< 0: none). */
  popTitle: string;
  popLine: string;
  popGlow: number;
  popT: number;
  /** Stage 1d.2: my Q/E cooldown multiplier (Haste), for the cooldown shades. */
  cdMul: number;
  /** The Crate slot: the crate held, what is armed, gun shots left, flak time left (s). */
  crate: string;
  armed: string;
  ammo: number;
  flakT: number;
  /** My passives on one line ("Vigor ×2 · Swift"), or ''. */
  passivesText: string;
  /** The pickup banner, or '' (shown for a few seconds after I take a crate). */
  pickupMsg: string;
  inter: InterView;
}

/** The intermission overlay (stage 1d.2). */
export interface InterView {
  on: boolean;
  seconds: number;
  cards: CardView[];
  /** The card I picked this intermission, or −1. */
  pickedIndex: number;
  enabled: boolean;
  /** "Waiting for the others (n / m)" after my pick. */
  waiting: string;
}

/** Three passive cards, a countdown and a waiting line. Cards are buttons; all text via textContent. */
class InterPanel {
  readonly root: HTMLElement;
  private readonly time = el('span', { id: 'inter-time', className: 'v', text: '0' });
  private readonly wait = el('div', { id: 'inter-wait', className: 's' });
  private readonly cards: { btn: HTMLButtonElement; nm: HTMLElement; tx: HTMLElement; own: HTMLElement }[] =
    [];
  private shownKey = '';
  onPick: ((index: number) => void) | null = null;

  constructor() {
    const row = el('div', { className: 'inter-cards' });
    for (let i = 0; i < TUNING.intermission.offers; i++) {
      const nm = el('div', { className: 'nm' });
      const tx = el('div', { className: 'tx' });
      const own = el('div', { className: 'own' });
      const btn = el(
        'button',
        { id: `inter-card-${i}`, className: 'pcard' },
        el('kbd', { text: String(i + 1) }),
        nm,
        tx,
        own,
      );
      btn.type = 'button';
      btn.addEventListener('click', () => this.onPick?.(i));
      row.append(btn);
      this.cards.push({ btn, nm, tx, own });
    }
    this.root = el(
      'div',
      {
        id: 'hud-inter',
        className: 'hud panel inter',
        attrs: { role: 'dialog', 'aria-label': 'Choose a passive' },
      },
      el(
        'div',
        { className: 'inter-head' },
        el('div', { className: 't', text: 'Choose a passive' }),
        this.time,
      ),
      row,
      this.wait,
    );
    this.root.hidden = true;
  }

  update(v: InterView): void {
    show(this.root, v.on);
    if (!v.on) {
      this.shownKey = '';
      return;
    }
    setText(this.time, String(v.seconds));
    setText(this.wait, v.waiting);
    const key = v.cards.map((c) => `${c.id}:${c.owned}`).join('|');
    if (key !== this.shownKey) {
      this.shownKey = key;
      this.cards.forEach((c, i) => {
        const card = v.cards[i];
        c.btn.hidden = !card;
        if (!card) return;
        setText(c.nm, card.name);
        setText(c.tx, card.text);
        setText(c.own, card.owned);
      });
    }
    this.cards.forEach((c, i) => {
      c.btn.disabled = !v.enabled;
      c.btn.setAttribute('aria-pressed', i === v.pickedIndex ? 'true' : 'false');
      c.btn.classList.toggle('dim', v.pickedIndex >= 0 && i !== v.pickedIndex);
    });
  }
}

/** One ability slot: key, name and a cooldown shade that shrinks as it comes back. */
class Slot {
  readonly root: HTMLElement;
  private readonly label = el('span');
  private readonly shade = el('i', { className: 'cd' });
  private lastP = -1;

  constructor(id: string, key: string) {
    this.root = el('div', { id, className: 'slot' }, el('b', { text: key }), this.label, this.shade);
  }

  setLabel(text: string): void {
    setText(this.label, text);
  }

  /** The combo-ready glow (stage 1c.2). */
  setCombo(on: boolean): void {
    this.root.classList.toggle('combo', on);
  }

  setCooldown(p: number): void {
    const q = Math.round(p * 100) / 100;
    if (q === this.lastP) return;
    this.lastP = q;
    this.shade.style.setProperty('--p', String(q));
    this.root.dataset.cooling = q > 0 ? '1' : '0';
  }
}

/** The in-game HUD. All text goes through textContent. */
export class Hud {
  readonly root: HTMLElement;
  private readonly wave = el('span', { id: 'hud-wave', className: 'v', text: '0' });
  private readonly horde = el('span', { id: 'hud-horde', className: 'v', text: '0' });
  private readonly hpFill = el('i');
  private readonly hpText = el('div', { className: 'hptext' });
  private readonly banner = el('div', { id: 'hud-banner', className: 'hud panel banner' });
  private readonly statusTitle = el('div', { className: 't' });
  private readonly statusText = el('div', { className: 's' });
  private readonly statusFill = el('i');
  private readonly statusBar = el('div', { className: 'progress' }, this.statusFill);
  private readonly status = el(
    'div',
    { id: 'hud-status', className: 'hud panel status' },
    this.statusTitle,
    this.statusText,
    this.statusBar,
  );
  private readonly vig = el('div', { id: 'vig' });
  private readonly pauseLine = el('div', { className: 's' });
  private readonly pause = el(
    'div',
    { id: 'hud-pause', className: 'hud panel pause', attrs: { role: 'status' } },
    el('div', { className: 't', text: 'Paused' }),
    this.pauseLine,
  );
  private readonly pauseHintEl = el('div', { id: 'hud-pause-hint', className: 'hud panel pause-hint' });
  private readonly heroName = el('span');
  private readonly heroSub = el('small');
  private readonly passive = el('div', { id: 'hud-passive', className: 'passive' });
  private readonly basic = new Slot('hud-slot-basic', 'Click');
  private readonly q = new Slot('hud-slot-q', 'Q');
  private readonly e = new Slot('hud-slot-e', 'E');
  private readonly crate = new Slot('hud-slot-crate', 'R');
  private readonly flak = el('div', { id: 'hud-flak', className: 'passive flak' });
  private readonly passives = el('div', { id: 'hud-passives', className: 'passive' });
  private readonly inter = new InterPanel();
  private basicLabel = '';
  private readonly qCombo = el('div', { id: 'hud-qcombo', className: 'qcombo' });
  private readonly popName = el('div', { className: 'cn' });
  private readonly popBy = el('div', { className: 'cb' });
  private readonly pop = el(
    'div',
    { id: 'hud-combo-pop', className: 'hud pop', attrs: { role: 'status', 'aria-live': 'polite' } },
    this.popName,
    this.popBy,
  );
  private readonly popFrame: PopupFrame = { opacity: 0, scale: 1, dy: 0 };
  private popGlow = -1;
  private shownHero: HeroId | null = null;

  /** `debug`: show the 1–4 hero switch in the help panel (?debug=1). */
  constructor(debug = false) {
    const help = el(
      'div',
      { className: 'hud panel help' },
      el(
        'div',
        {},
        el('kbd', { text: 'W' }),
        el('kbd', { text: 'A' }),
        el('kbd', { text: 'S' }),
        el('kbd', { text: 'D' }),
        ' move, mouse aims',
      ),
      el('div', {}, el('kbd', { text: 'Click' }), ' attack (hold to repeat)'),
      el('div', {}, el('kbd', { text: 'Q' }), ' hold to aim your zone, release to cast'),
      el('div', {}, el('kbd', { text: 'E' }), ' utility'),
      el('div', {}, el('kbd', { text: 'R' }), ' use your crate'),
      el('div', {}, el('kbd', { text: 'F' }), ' hold near a fallen teammate to revive'),
      el('div', {}, el('kbd', { text: 'Esc' }), ' pause (the host resumes)'),
      el('div', { text: 'Stay inside the orange ring' }),
    );
    if (debug)
      help.append(
        el('div', {}, el('kbd', { text: '1' }), '–', el('kbd', { text: '4' }), ' switch hero (debug)'),
        el('div', {}, el('kbd', { text: '5' }), '–', el('kbd', { text: '8' }), ' drop a crate (debug)'),
        el('div', {}, el('kbd', { text: '9' }), ' intermission (debug)'),
      );
    this.root = el(
      'div',
      { className: 'hud-layer' },
      this.vig,
      el(
        'div',
        { className: 'hud panel topbar' },
        el('div', { className: 'stat' }, el('span', { className: 'k', text: 'Wave' }), this.wave),
        el('div', { className: 'stat' }, el('span', { className: 'k', text: 'Horde' }), this.horde),
      ),
      el(
        'div',
        { className: 'hud panel bar' },
        el(
          'div',
          { className: 'heroid' },
          el('div', { id: 'hud-hero-name', className: 'nm' }, this.heroName, this.heroSub),
          el('div', { className: 'hp' }, this.hpFill),
          this.hpText,
          this.passive,
          this.flak,
          this.passives,
        ),
        el(
          'div',
          { className: 'slots' },
          this.basic.root,
          this.q.root,
          this.e.root,
          this.crate.root,
          this.qCombo,
        ),
      ),
      this.pop,
      this.banner,
      this.status,
      this.pause,
      this.inter.root,
      this.pauseHintEl,
      help,
    );
    this.crate.setLabel('None');
    this.banner.hidden = true;
    this.status.hidden = true;
    this.pause.hidden = true;
    this.pauseHintEl.hidden = true;
    this.pop.hidden = true;
    this.flak.hidden = true;
  }

  /** A passive card was clicked (index into my offers). */
  set onPick(fn: ((index: number) => void) | null) {
    this.inter.onPick = fn;
  }

  private showHero(id: HeroId): void {
    this.shownHero = id;
    const t = heroText(id);
    setText(this.heroName, t.name);
    setText(this.heroSub, t.sub);
    setText(this.passive, `Passive: ${t.passive}`);
    this.basicLabel = t.basic;
    this.basic.setLabel(t.basic);
    this.q.setLabel(t.q);
    this.e.setLabel(t.e);
  }

  update(v: HudView): void {
    if (v.hero !== this.shownHero) this.showHero(v.hero);
    this.q.setCooldown(cdFrac(v.qCd, TUNING.zones.cooldownSec * v.cdMul));
    this.e.setCooldown(cdFrac(v.eCd, heroKit(v.hero).utility.cooldownSec * v.cdMul));
    const cs = crateSlotView(v.crate, v.armed, v.ammo);
    this.crate.setLabel(cs.label);
    this.crate.root.classList.toggle('armed', cs.armed);
    this.basic.setLabel(cs.attack ?? this.basicLabel);
    const flak = flakText(v.flakT);
    setText(this.flak, flak);
    show(this.flak, flak !== '');
    setText(this.passives, v.passivesText);
    this.inter.update(v.inter);
    this.q.root.classList.toggle('armed', v.qHeld && v.status === 'standing');
    this.q.setCombo(v.cue !== null);
    setText(this.qCombo, v.cue ? `Q now: ${COMBOS[v.cue].name}` : '');
    this.updatePop(v);
    setText(this.wave, String(v.wave));
    setText(this.horde, String(v.horde));
    const frac = v.maxHp > 0 ? Math.max(0, Math.min(1, v.hp / v.maxHp)) : 0;
    this.hpFill.style.transform = `scaleX(${frac})`;
    this.hpFill.classList.toggle('low', frac < 0.3);
    setText(this.hpText, `${Math.ceil(v.hp)} / ${Math.round(v.maxHp)}`);

    // Banner: one line, most urgent first.
    let banner = '';
    let warn = false;
    if (v.status === 'standing') {
      if (v.revivingFrac > 0) banner = `Reviving ${v.canRevive}… keep holding F`;
      else if (v.pickupMsg) banner = v.pickupMsg;
      else if (v.canRevive) banner = `Hold F to revive ${v.canRevive}`;
      else if (v.outsideRing) {
        banner = 'Outside the ring: you are losing health. Get back in!';
        warn = true;
      } else if (v.waveBreak) banner = `Wave ${v.wave} cleared. Next wave coming…`;
    }
    setText(this.banner, banner);
    this.banner.classList.toggle('warn', warn);
    show(this.banner, banner !== '');

    // Downed or dead panel.
    show(this.status, v.status !== 'standing');
    if (v.status === 'downed') {
      setText(this.statusTitle, "You're down");
      setText(
        this.statusText,
        v.revivedFrac > 0
          ? 'A teammate is reviving you…'
          : `Bleeding out in ${Math.ceil(v.bleedOut)} s. A teammate can hold F next to you.`,
      );
      this.statusFill.style.transform = `scaleX(${v.revivedFrac > 0 ? v.revivedFrac : v.bleedOut / TUNING.revive.bleedOutSec})`;
    } else if (v.status === 'dead') {
      setText(this.statusTitle, 'You died');
      setText(
        this.statusText,
        v.revivedFrac > 0
          ? 'Your team is bringing you back…'
          : `Every standing player (${v.standing}) must gather around you and hold F together for ${TUNING.revive.deadReviveSec} s.`,
      );
      this.statusFill.style.transform = `scaleX(${v.revivedFrac})`;
    }

    show(this.pause, v.paused);
    if (v.paused) setText(this.pauseLine, pauseText(v.pausedBy, v.myName));
    const hint = !v.paused && v.pauseHintSec > 0;
    show(this.pauseHintEl, hint);
    if (hint) setText(this.pauseHintEl, pauseHint(v.pauseHintSec));

    const vig =
      v.status === 'standing' && v.outsideRing ? 1 : v.status !== 'standing' ? 0.6 : frac < 0.3 ? 0.5 : 0;
    this.vig.style.opacity = String(vig);
  }

  private updatePop(v: HudView): void {
    const f = popupFrame(v.popT, this.popFrame);
    const on = v.popT >= 0 && f.opacity > 0;
    show(this.pop, on);
    if (!on) return;
    setText(this.popName, v.popTitle);
    setText(this.popBy, v.popLine);
    if (v.popGlow !== this.popGlow) {
      this.popGlow = v.popGlow;
      this.pop.style.setProperty('--glow', `#${v.popGlow.toString(16).padStart(6, '0')}`);
    }
    this.pop.style.opacity = f.opacity.toFixed(3);
    this.pop.style.transform = `translateX(-50%) translateY(${f.dy.toFixed(1)}px) scale(${f.scale.toFixed(3)})`;
  }
}
