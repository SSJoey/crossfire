import { el, setText } from '../dom';
import { LEAVE_CONFIRM, menuView, type MenuScreen } from './menu';

/** The Esc menu's dialog (stage 2a.2); the texts and the view logic are in menu.ts. */
function button(id: string, text: string, primary = false): HTMLButtonElement {
  return el('button', { id, className: primary ? 'primary' : '', text, attrs: { type: 'button' } });
}

/** The dialog. Esc (the dialog's own cancel) or Back closes it. */
export class EscMenu {
  readonly dialog: HTMLDialogElement;
  /** "Pause for everyone" was pressed (the menu closes first). */
  onPause: (() => void) | null = null;
  /** "Leave" was confirmed. */
  onLeave: (() => void) | null = null;
  /** The menu opened or closed (the game ignores its keys while it is open). */
  onOpen: ((open: boolean) => void) | null = null;
  private view: MenuScreen = 'main';
  private readonly pauseBtn = button('menu-pause', 'Pause for everyone', true);
  private readonly leaveBtn = button('menu-leave', 'Leave game');
  private readonly backBtn = button('menu-back', 'Back');
  private readonly yesBtn = button('menu-leave-yes', 'Leave', true);
  private readonly stayBtn = button('menu-stay', 'Stay');
  private readonly mainEl: HTMLElement;
  private readonly confirmEl: HTMLElement;

  constructor() {
    this.mainEl = el('div', { className: 'menu-main' }, this.pauseBtn, this.leaveBtn, this.backBtn);
    this.confirmEl = el(
      'div',
      { className: 'menu-confirm' },
      el('p', { id: 'menu-confirm-text', text: LEAVE_CONFIRM }),
      el('div', { className: 'row' }, this.yesBtn, this.stayBtn),
    );
    this.dialog = el(
      'dialog',
      { id: 'esc-menu', className: 'card menu', attrs: { 'aria-label': 'Menu' } },
      el('div', { className: 'eyebrow', text: 'Menu' }),
      this.mainEl,
      this.confirmEl,
    );
    this.pauseBtn.addEventListener('click', () => {
      this.dialog.close();
      this.onPause?.();
    });
    this.leaveBtn.addEventListener('click', () => this.show('confirm'));
    this.stayBtn.addEventListener('click', () => this.show('main'));
    this.backBtn.addEventListener('click', () => this.dialog.close());
    this.yesBtn.addEventListener('click', () => {
      this.dialog.close();
      this.onLeave?.();
    });
    this.dialog.addEventListener('close', () => this.onOpen?.(false));
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  open(paused: boolean, pauseCooldownSec: number): void {
    if (this.dialog.open) return;
    this.view = 'main';
    this.refresh(paused, pauseCooldownSec);
    this.onOpen?.(true);
    this.dialog.showModal();
    if (this.pauseBtn.disabled) this.leaveBtn.focus();
    else this.pauseBtn.focus();
  }

  close(): void {
    if (this.dialog.open) this.dialog.close();
  }

  /** Called each frame while open, so the cooldown counts down and a pause shows at once. */
  refresh(paused: boolean, pauseCooldownSec: number): void {
    const v = menuView({ view: this.view, paused, pauseCooldownSec });
    this.mainEl.hidden = !v.main;
    this.confirmEl.hidden = !v.confirm;
    setText(this.pauseBtn, v.pauseLabel);
    this.pauseBtn.disabled = v.pauseDisabled;
  }

  private show(view: MenuScreen): void {
    this.view = view;
    this.mainEl.hidden = view !== 'main';
    this.confirmEl.hidden = view !== 'confirm';
    (view === 'main' ? this.leaveBtn : this.stayBtn).focus();
  }
}
