import { el } from '../dom';
import { isTier, TIERS, type Store } from '../render/tiers';
import { saveSettings, type Settings } from '../settings';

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
 * screen, and a dialog with the four settings. Changes apply at once and are saved.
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

  constructor(
    readonly settings: Settings,
    private readonly store: Store | undefined,
  ) {
    for (const [k, t] of Object.entries(TIERS))
      this.tier.append(el('option', { text: t.label, attrs: { value: k } }));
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
      this.assist.row,
      this.autoFire.row,
      this.shake.row,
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
    for (const [c, key] of [
      [this.assist, 'assist'],
      [this.autoFire, 'autoFire'],
      [this.shake, 'shake'],
    ] as const) {
      c.box.addEventListener('change', () => {
        this.settings[key] = c.box.checked;
        this.changed();
      });
    }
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
    this.assist.box.checked = this.settings.assist;
    this.autoFire.box.checked = this.settings.autoFire;
    this.shake.box.checked = this.settings.shake;
  }

  private changed(): void {
    saveSettings(this.store, this.settings);
    this.onChange?.(this.settings);
  }
}
