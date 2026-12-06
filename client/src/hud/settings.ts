import { el } from '../dom';
import { isTier, TIERS, type Store } from '../render/tiers';
import { isCameraMode, otherCameraMode, type CameraMode } from '../render/camera';
import { saveSettings, type Settings } from '../settings';
import { isNumberSize } from './numbers';

function check(id: string, label: string, hint: string): { row: HTMLElement; box: HTMLInputElement } {
  const box = el('input', { id, attrs: { type: 'checkbox' } });
  const row = el(
    'label',
    { className: 'check' },
    box,
    el('span', {}, el('span', { text: label }), el('small', { className: 'muted', text: hint })),
  );
  return { row, box };
}

/**
 * The settings panel (stage 1f.2): a gear button that stays in the top right corner on every
 * screen, and a dialog with the settings. Changes apply at once and are saved.
 */
export class SettingsPanel {
  readonly button = el('button', {
    id: 'settings-btn',
    className: 'gear',
    text: '⚙',
    attrs: { type: 'button', 'aria-label': 'Settings', title: 'Settings' },
  });
  readonly dialog: HTMLDialogElement;
  /** Called after every change, with the saved settings. */
  onChange: ((s: Settings) => void) | null = null;
  /** Called when the panel opens or closes (the game ignores its keys while it is open). */
  onOpen: ((open: boolean) => void) | null = null;
  private readonly tier = el('select', { id: 'set-tier' });
  /** Stage 3f: Close or Overview (V in game). */
  private readonly camera = el('select', { id: 'set-camera' });
  private readonly assist = check(
    'set-assist',
    'Aim assist',
    'Basic attacks snap to the nearest enemy near your aim.',
  );
  private readonly autoFire = check(
    'set-autofire',
    'Auto-fire',
    'Your basic attack keeps firing. Handy on a trackpad that stops while you type.',
  );
  private readonly shake = check('set-shake', 'Camera shake', 'On combos and the boss slam.');
  /** Stage 2h.2: floating damage numbers. */
  private readonly numbers = check(
    'set-numbers',
    'Damage numbers',
    'Your hits, damage taken and heals float over the target.',
  );
  /** Stage P1a: the damage numbers' size, and a switch per floating panel (H hides them all). */
  private readonly numberSize = el('select', { id: 'set-number-size' });
  private readonly hudKit = check('set-hud-kit', 'Kit bar', 'Health, abilities and crate at the bottom.');
  private readonly hudXp = check('set-hud-xp', 'XP bar', 'Progress to the next level, under the kit.');
  private readonly hudTeam = check('set-hud-team', 'Team list', 'Your teammates on the left.');
  private readonly hudCitadel = check(
    'set-hud-citadel',
    'Citadel bar',
    'Its health and powers (Citadel mode).',
  );
  private readonly hudCombo = check('set-hud-combo', 'Combo pop-ups', 'The name of a combo when it fires.');
  /** Stage 3l: the minimap in the bottom right. */
  private readonly minimap = check(
    'set-minimap',
    'Minimap',
    'A map of the field in the bottom right: the walls, roads, heroes, enemies and flares.',
  );
  /** Stage 1g.2: sound volume (0–100 %) and mute (M in game). */
  private readonly volume = el('input', {
    id: 'set-volume',
    attrs: { type: 'range', min: '0', max: '100', step: '5', 'aria-label': 'Sound volume' },
  });
  private readonly volumeOut = el('output', { className: 'vol' });
  private readonly mute = check('set-mute', 'Mute', 'M switches the sound off and on in game.');

  constructor(
    readonly settings: Settings,
    private readonly store: Store | undefined,
  ) {
    for (const [k, t] of Object.entries(TIERS))
      this.tier.append(el('option', { text: t.label, attrs: { value: k } }));
    for (const [k, label] of [
      ['close', 'Close'],
      ['overview', 'Overview (whole ring)'],
    ] as const)
      this.camera.append(el('option', { text: label, attrs: { value: k } }));
    for (const [k, label] of [
      ['small', 'Small'],
      ['medium', 'Medium'],
      ['large', 'Large'],
    ] as const)
      this.numberSize.append(el('option', { text: label, attrs: { value: k } }));
    const close = el('button', {
      id: 'settings-close',
      className: 'primary',
      text: 'Done',
      attrs: { type: 'button' },
    });
    this.dialog = el(
      'dialog',
      { id: 'settings', className: 'card settings', attrs: { 'aria-label': 'Settings' } },
      el('div', { className: 'eyebrow', text: 'Settings' }),
      el('label', {}, el('span', { className: 'k', text: 'Graphics' }), this.tier),
      el('label', {}, el('span', { className: 'k', text: 'Camera (V)' }), this.camera),
      this.assist.row,
      this.autoFire.row,
      this.shake.row,
      this.numbers.row,
      el('label', {}, el('span', { className: 'k', text: 'Number size' }), this.numberSize),
      el('div', { className: 'eyebrow', text: 'HUD panels (H hides all)' }),
      this.hudKit.row,
      this.hudXp.row,
      this.hudTeam.row,
      this.hudCitadel.row,
      this.hudCombo.row,
      this.minimap.row,
      el(
        'label',
        { className: 'volume' },
        el('span', { className: 'k', text: 'Sound volume' }),
        this.volume,
        this.volumeOut,
      ),
      this.mute.row,
      el('div', { className: 'row' }, close),
    );
    this.sync();
    this.button.addEventListener('click', () => this.open());
    close.addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('close', () => this.onOpen?.(false));
    // A click on the backdrop closes it too.
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });
    this.tier.addEventListener('change', () => {
      if (isTier(this.tier.value)) this.settings.tier = this.tier.value;
      this.changed();
    });
    this.camera.addEventListener('change', () => {
      if (isCameraMode(this.camera.value)) this.settings.camera = this.camera.value;
      this.changed();
    });
    for (const [c, key] of [
      [this.assist, 'assist'],
      [this.autoFire, 'autoFire'],
      [this.shake, 'shake'],
      [this.numbers, 'damageNumbers'],
      [this.minimap, 'minimap'],
      [this.hudKit, 'hudKit'],
      [this.hudXp, 'hudXp'],
      [this.hudTeam, 'hudTeam'],
      [this.hudCitadel, 'hudCitadel'],
      [this.hudCombo, 'hudCombo'],
      [this.mute, 'muted'],
    ] as const) {
      c.box.addEventListener('change', () => {
        this.settings[key] = c.box.checked;
        this.changed();
      });
    }
    this.numberSize.addEventListener('change', () => {
      if (isNumberSize(this.numberSize.value)) this.settings.numberSize = this.numberSize.value;
      this.changed();
    });
    this.volume.addEventListener('input', () => {
      this.settings.volume = Number(this.volume.value) / 100;
      this.volumeOut.textContent = `${this.volume.value}%`;
      this.changed();
    });
  }

  /** M in game (stage 1g.2): flips mute, saves, and shows it in the panel. Returns the new state. */
  toggleMute(): boolean {
    this.settings.muted = !this.settings.muted;
    this.sync();
    this.changed();
    return this.settings.muted;
  }

  /** V in game (stage 3f): flips the camera, saves, and shows it in the panel. Returns the new one. */
  toggleCamera(): CameraMode {
    this.settings.camera = otherCameraMode(this.settings.camera);
    this.sync();
    this.changed();
    return this.settings.camera;
  }

  /** Stage 2a.2: the HUD's controls toggle, saved with the other settings. */
  setHelpOpen(open: boolean): void {
    if (this.settings.helpOpen === open) return;
    this.settings.helpOpen = open;
    this.changed();
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  open(): void {
    if (this.dialog.open) return;
    this.sync();
    this.onOpen?.(true);
    this.dialog.showModal();
  }

  private sync(): void {
    this.tier.value = this.settings.tier;
    this.camera.value = this.settings.camera;
    this.assist.box.checked = this.settings.assist;
    this.autoFire.box.checked = this.settings.autoFire;
    this.shake.box.checked = this.settings.shake;
    this.numbers.box.checked = this.settings.damageNumbers;
    this.minimap.box.checked = this.settings.minimap;
    this.numberSize.value = this.settings.numberSize;
    this.hudKit.box.checked = this.settings.hudKit;
    this.hudXp.box.checked = this.settings.hudXp;
    this.hudTeam.box.checked = this.settings.hudTeam;
    this.hudCitadel.box.checked = this.settings.hudCitadel;
    this.hudCombo.box.checked = this.settings.hudCombo;
    this.mute.box.checked = this.settings.muted;
    const pct = Math.round(this.settings.volume * 100);
    this.volume.value = String(pct);
    this.volumeOut.textContent = `${pct}%`;
  }

  private changed(): void {
    saveSettings(this.store, this.settings);
    this.onChange?.(this.settings);
  }
}
