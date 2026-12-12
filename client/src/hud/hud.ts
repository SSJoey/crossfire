import { COMBOS, heroKit, type ComboId, type HeroId } from '@crossfire/shared/heroes';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';
import { el, setText, show } from '../dom';
import { cdFrac, heroText } from './abilities';
import { auraChips, auraLine } from './auras';
import { passiveLine } from './cards';
import { popupFrame, type PopupFrame } from './combo';
import { ampText, crateSlotView, flakText } from './crate';
import { pauseHint, pauseText } from './pause';
import { flareHint } from './spectate';
import { xpFrac, xpText } from './levels';
import { reviveIndicator } from './reviveIndicator';
import { ultSlotView } from './ultimates';

export interface HudView {
  wave: number;
  /** Stage 7: Holdout's clock for the wave stat ('' shows the wave number). */
  waveText: string;
  /** Stage 2g.2: the wave stat's key ("Wave", or "Endless wave"). */
  waveKey: string;
  /** Stage 2g.2: the endless boss-wave banner, or '' (shown for a few seconds as it starts). */
  bossMsg: string;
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
  /** Stage 2a.2: seconds left on my flare cooldown, after a refused right-click; 0 hides it. */
  flareHintSec: number;
  /** The combo my Q would fuse right now, or null (stage 1c.2). */
  cue: ComboId | null;
  /** The last combo popup: its text, glow colour and seconds since the fuse (< 0: none). */
  popTitle: string;
  popLine: string;
  popGlow: number;
  popT: number;
  /** The Crate slot: the crate held, what is armed, gun shots left, flak time left (s). */
  crate: string;
  armed: string;
  ammo: number;
  flakT: number;
  /** Stage 3d: amphetamines time left (s), shown on the flak line. */
  ampT: number;
  /** The pickup banner, or '' (shown for a few seconds after I take a crate). */
  pickupMsg: string;
  /** Stage 1d.3: the ally auras I stand in (`AURA_BITS`). */
  auras: number;
  /** Stage 2d.2: my level and total XP (the XP bar). */
  level: number;
  xp: number;
  /** Stage 2e.2: my ultimate's cooldown left (s); the slot is locked below level 3. */
  uCd: number;
}

/** One ability slot: key, name and a cooldown shade that shrinks as it comes back. */
class Slot {
  readonly root: HTMLElement;
  private readonly label = el('span');
  private readonly shade = el('i', { className: 'cd' });
  private lastP = -1;
  private tag: HTMLElement | null = null;

  constructor(id: string, key: string) {
    this.root = el('div', { id, className: 'slot' }, el('b', { text: key }), this.label, this.shade);
  }

  setLabel(text: string): void {
    setText(this.label, text);
  }

  /** Extra small text in the slot's corner (the ultimate's "Lv 3"). */
  setTag(text: string): void {
    if (!this.tag) {
      this.tag = el('em', { className: 'tag' });
      this.root.append(this.tag);
    }
    setText(this.tag, text);
  }

  /** The combo-ready glow (stage 1c.2). */
  setCombo(on: boolean): void {
    this.root.classList.toggle('combo', on);
  }

  /** Stage H4v: a flash of the slot, restarted if one is running (Jet stream's reset). */
  pulse(): void {
    this.root.classList.remove('reset');
    void this.root.offsetWidth;
    this.root.style.animationDuration = `${TUNING.client.ultLooks.resetPulseSec}s`;
    this.root.classList.add('reset');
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
  /** Stage 3f: the kit bar, measured so Overview fits the ring above it. */
  private readonly kitBar: HTMLElement | null;
  private readonly wave = el('span', { id: 'hud-wave', className: 'v', text: '0' });
  private readonly waveKey = el('span', { id: 'hud-wave-key', className: 'k', text: 'Wave' });
  private readonly horde = el('span', { id: 'hud-horde', className: 'v', text: '0' });
  private readonly hpFill = el('i');
  private readonly hpText = el('div', { className: 'hptext' });
  /** Stage 2d.2: the thin XP bar under the slots; full and gold at the top level. */
  private readonly xpFill = el('i');
  /** Stage P1a: "120 / 300 XP" over the bar ("Max" at level 3). */
  private readonly xpLabel = el('span', { className: 'xp-text' });
  private readonly xpBar = el(
    'div',
    { id: 'hud-xp', className: 'xp', attrs: { 'aria-hidden': 'true' } },
    this.xpFill,
    this.xpLabel,
  );
  private shownXp = -1;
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
  /** Stage 2e.2: the ultimate, shown locked below level 3 (JCCJ 2026-11-17). */
  private readonly ult = new Slot('hud-slot-ult', 'Space');
  private readonly flak = el('div', { id: 'hud-flak', className: 'passive flak' });
  private readonly aura = el('div', { id: 'hud-aura', className: 'passive' });
  private readonly auraChipsEl = el('div', { id: 'hud-aura-chips', className: 'aura-chips' });
  private shownAuras = -1;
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
  /** Stage 2f.1: the level the passive and aura lines show. */
  private shownLevel = 0;

  /** Stage 2a.2: the controls list was hidden or shown (the caller saves it). */
  onHelpToggle: ((open: boolean) => void) | null = null;
  /**
   * Stage 3l: the minimap, above the controls list (or its tab) in the bottom right: a static
   * layer and a units layer, stacked (the game draws them).
   */
  readonly minimap = el('div', { id: 'minimap', className: 'minimap' });
  readonly minimapStatic = el('canvas', { className: 'mm-static' });
  readonly minimapUnits = el('canvas', { className: 'mm-units' });
  private readonly help: HTMLElement;
  private readonly helpShow = el('button', {
    id: 'hud-help-show',
    className: 'hud panel help-tab',
    text: '? Controls',
    attrs: { type: 'button', title: 'Show the controls' },
  });

  /** Stage H4v: Jet stream reset my Q and E. */
  pulseReset(): void {
    this.q.pulse();
    this.e.pulse();
  }

  /** `debug`: show the 1–4 and Shift+1–4 hero switch in the help panel (?debug=1). */
  constructor(debug = false) {
    const helpHide = el('button', {
      id: 'hud-help-hide',
      className: 'help-hide',
      text: 'Hide',
      attrs: { type: 'button', title: 'Hide the controls' },
    });
    const help = el(
      'div',
      { id: 'hud-help', className: 'hud panel help' },
      helpHide,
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
      el('div', {}, el('kbd', { text: 'Space' }), ' ultimate (level 3, every 105 s)'),
      el('div', {}, el('kbd', { text: 'G' }), ' overcharge the citadel (Citadel mode, by its wall)'),
      el('div', { text: 'Stand next to a fallen teammate to revive them' }),
      el('div', {}, el('kbd', { text: 'Right-click' }), ' flare a ping for your team (every 10 s)'),
      el('div', {}, el('kbd', { text: 'Esc' }), ' menu: pause for everyone, leave game'),
      el('div', {}, el('kbd', { text: 'V' }), ' camera: close or the whole ring'),
      el('div', {}, el('kbd', { text: 'H' }), ' hide or show the HUD'),
      el('div', { text: 'Stay inside the orange ring' }),
    );
    if (debug)
      help.append(
        el('div', {}, el('kbd', { text: '1' }), '–', el('kbd', { text: '4' }), ' switch hero (debug)'),
        el(
          'div',
          {},
          el('kbd', { text: 'Shift' }),
          '+',
          el('kbd', { text: '1' }),
          '–',
          el('kbd', { text: '4' }),
          ' new heroes (debug)',
        ),
        el('div', {}, el('kbd', { text: '5' }), '–', el('kbd', { text: '8' }), ' drop a crate (debug)'),
        el('div', {}, el('kbd', { text: 'L' }), ' level up (debug)'),
      );
    this.root = el(
      'div',
      { className: 'hud-layer' },
      this.vig,
      el(
        'div',
        { className: 'hud panel topbar' },
        el('div', { className: 'stat' }, this.waveKey, this.wave),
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
          this.aura,
          this.flak,
          this.auraChipsEl,
        ),
        el(
          'div',
          { className: 'slots' },
          this.basic.root,
          this.q.root,
          this.e.root,
          this.crate.root,
          this.ult.root,
          this.qCombo,
        ),
        this.xpBar,
      ),
      this.pop,
      this.banner,
      this.status,
      this.pause,
      this.pauseHintEl,
      // Stage 3l: the bottom-right corner stacks the minimap above the controls list or its tab.
      el('div', { className: 'corner-br' }, this.minimap, help, this.helpShow),
    );
    this.minimap.append(this.minimapStatic, this.minimapUnits);
    this.help = help;
    this.kitBar = this.root.querySelector<HTMLElement>('.hud.panel.bar');
    this.helpShow.hidden = true;
    helpHide.addEventListener('click', () => this.toggleHelp(false));
    this.helpShow.addEventListener('click', () => this.toggleHelp(true));
    this.crate.setLabel('None');
    this.banner.hidden = true;
    this.status.hidden = true;
    this.pause.hidden = true;
    this.pauseHintEl.hidden = true;
    this.pop.hidden = true;
    this.flak.hidden = true;
  }

  /** Stage 3l: shows or hides the minimap (the Settings switch, and only in a run). */
  setMinimapShown(shown: boolean): void {
    this.minimap.hidden = !shown;
  }

  /** Stage 2a.2: shows the controls list or its "? Controls" tab. */
  setHelpOpen(open: boolean): void {
    this.help.hidden = !open;
    this.helpShow.hidden = open;
  }

  private toggleHelp(open: boolean): void {
    this.setHelpOpen(open);
    this.onHelpToggle?.(open);
  }

  /** One chip per ally aura I stand in (rebuilt only when the bits change). */
  private showAuras(mask: number): void {
    this.shownAuras = mask;
    this.auraChipsEl.replaceChildren(...auraChips(mask).map((name) => el('span', { text: name })));
  }

  /** Stage 2f.1 (JCCJ 2026-11-18): the passive and aura lines follow my level. */
  private showLevelLines(id: HeroId, level: number): void {
    this.shownLevel = level;
    setText(this.passive, passiveLine(id, level));
    setText(this.aura, auraLine(id, TUNING, level));
  }

  private showHero(id: HeroId): void {
    this.shownHero = id;
    const t = heroText(id);
    setText(this.heroName, t.name);
    setText(this.heroSub, t.sub);
    this.shownLevel = 0;
    this.basicLabel = t.basic;
    this.basic.setLabel(t.basic);
    this.q.setLabel(t.q);
    this.e.setLabel(t.e);
    this.ult.setLabel(t.u);
  }

  /** Stage 3f: the kit bar's top (CSS px from the viewport's top), or NaN while it is hidden. */
  kitTop(): number {
    const b = this.kitBar;
    return b && b.offsetParent !== null ? b.getBoundingClientRect().top : NaN;
  }

  update(v: HudView): void {
    if (v.hero !== this.shownHero) this.showHero(v.hero);
    if (v.level !== this.shownLevel) this.showLevelLines(v.hero, v.level);
    this.q.setCooldown(cdFrac(v.qCd, TUNING.zones.cooldownSec));
    this.e.setCooldown(cdFrac(v.eCd, heroKit(v.hero).utility.cooldownSec));
    const us = ultSlotView(v.level, v.uCd);
    this.ult.setCooldown(us.frac);
    this.ult.setTag(us.tag);
    this.ult.root.classList.toggle('locked', us.locked);
    this.ult.root.classList.toggle('ready', us.ready && v.status === 'standing');
    const cs = crateSlotView(v.crate, v.armed, v.ammo);
    this.crate.setLabel(cs.label);
    this.crate.root.classList.toggle('armed', cs.armed);
    this.basic.setLabel(cs.attack ?? this.basicLabel);
    // Stage 3d: amphetamines share the flak vest's line.
    const flak = [flakText(v.flakT), ampText(v.ampT)].filter((x) => x !== '').join(' · ');
    setText(this.flak, flak);
    show(this.flak, flak !== '');
    if (v.auras !== this.shownAuras) this.showAuras(v.auras);
    this.q.root.classList.toggle('armed', v.qHeld && v.status === 'standing');
    this.q.setCombo(v.cue !== null);
    setText(this.qCombo, v.cue ? `Q now: ${COMBOS[v.cue].name}` : '');
    this.updatePop(v);
    setText(this.waveKey, v.waveKey);
    setText(this.wave, v.waveText !== '' ? v.waveText : String(v.wave));
    setText(this.horde, String(v.horde));
    const frac = v.maxHp > 0 ? Math.max(0, Math.min(1, v.hp / v.maxHp)) : 0;
    this.hpFill.style.transform = `scaleX(${frac})`;
    this.hpFill.classList.toggle('low', frac < 0.3);
    const xf = Math.round(xpFrac(v.level, v.xp) * 1000) / 1000;
    if (xf !== this.shownXp) {
      this.shownXp = xf;
      this.xpFill.style.transform = `scaleX(${xf})`;
    }
    this.xpBar.classList.toggle('max', v.level >= TUNING.levels.max);
    setText(this.xpLabel, xpText(v.level, v.xp));
    setText(this.hpText, `${Math.ceil(v.hp)} / ${Math.round(v.maxHp)}`);

    // Banner: one line, most urgent first.
    let banner = '';
    let warn = false;
    if (v.status === 'standing') {
      if (v.revivingFrac > 0) banner = `Reviving ${v.canRevive}… stay next to them`;
      else if (v.pickupMsg) banner = v.pickupMsg;
      else if (v.canRevive) banner = `Stand next to ${v.canRevive} to revive them`;
      else if (v.outsideRing) {
        banner = 'Outside the ring: you are losing health. Get back in!';
        warn = true;
      } else if (v.bossMsg) {
        banner = v.bossMsg;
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
      const ind = reviveIndicator('downed', v.bleedOut, v.revivedFrac);
      setText(
        this.statusText,
        v.revivedFrac > 0
          ? 'A teammate is reviving you…'
          : `Bleeding out in ${ind.seconds} s. A teammate standing next to you revives you.`,
      );
      this.statusFill.style.transform = `scaleX(${v.revivedFrac > 0 ? ind.fill : ind.drain})`;
    } else if (v.status === 'dead') {
      setText(this.statusTitle, 'You died');
      setText(
        this.statusText,
        v.revivedFrac > 0
          ? 'Your team is bringing you back…'
          : `Every standing player (${v.standing}) must stand around you together for ${TUNING.revive.deadReviveSec} s.`,
      );
      this.statusFill.style.transform = `scaleX(${v.revivedFrac})`;
    }

    show(this.pause, v.paused);
    if (v.paused) setText(this.pauseLine, pauseText(v.pausedBy, v.myName));
    // The pause hint wins; the flare toast (2a.2) shares its spot.
    const pauseHintOn = !v.paused && v.pauseHintSec > 0;
    const flareHintOn = !v.paused && !pauseHintOn && v.flareHintSec > 0;
    show(this.pauseHintEl, pauseHintOn || flareHintOn);
    if (pauseHintOn) setText(this.pauseHintEl, pauseHint(v.pauseHintSec));
    else if (flareHintOn) setText(this.pauseHintEl, flareHint(v.flareHintSec));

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
