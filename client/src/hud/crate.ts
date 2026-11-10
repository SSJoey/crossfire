import { isPickupId, PICKUPS } from '@crossfire/shared/heroes';
import { canUseSlot } from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';

/**
 * Power-up text for the HUD (stage 1d.2, look test). Pure, so it is unit-tested; the synced
 * strings are checked against the shared tables before any of them reach the screen.
 */

export interface CrateSlotView {
  /** The Crate slot's text. */
  label: string;
  /** A gun or mortar is armed (the slot is highlighted). */
  armed: boolean;
  /** What the Click slot reads instead of the hero's attack, or null for the attack. */
  attack: string | null;
}

export function crateSlotView(crate: string, armed: string, ammo: number): CrateSlotView {
  if (armed === 'gun') return { label: `Gun, ${ammo} left`, armed: true, attack: 'Gun' };
  if (armed === 'mortar') return { label: 'Mortar: click', armed: true, attack: 'Mark target' };
  return { label: isPickupId(crate) ? PICKUPS[crate].name : 'None', armed: false, attack: null };
}

/** "Flak vest N s" (seconds rounded up) while the vest runs, else ''. */
export function flakText(flakT: number): string {
  return flakT > 0 ? `Flak vest ${Math.ceil(flakT - 1e-9)} s` : '';
}

/** The tag over a crate on the ground. */
export function crateTagText(kind: string): string {
  if (!isPickupId(kind)) return '';
  return kind === 'gun' ? `Gun, ${TUNING.pickups.gun.shots} shots` : PICKUPS[kind].name;
}

const BOX_LABEL = { gun: 'GUN', mortar: 'MORTAR', steroids: 'STEROIDS', flak: 'FLAK' } as const;

/** The label painted on the crate box. */
export function boxLabel(kind: keyof typeof BOX_LABEL): string {
  return BOX_LABEL[kind];
}

/** The banner when I pick a crate up. */
export function pickupBanner(kind: string): string {
  if (!isPickupId(kind)) return '';
  const p = PICKUPS[kind];
  return `${p.name}: ${p.text}. Press R.`;
}

/** R is sent only when the server would take it (R is not predicted). */
export function canSendR(status: HeroStatus, crate: string, armed: string): boolean {
  if (crate !== '' && !isPickupId(crate)) return false;
  if (armed !== '' && armed !== 'gun' && armed !== 'mortar') return false;
  return canUseSlot(status, crate, armed);
}

const TICK = 1 / TUNING.tickHz;

/**
 * A shell that left the synced state with under 2 ticks to go has landed (explode it); one
 * that vanished earlier was cleared with the run.
 */
export function shellLanded(lastRemaining: number): boolean {
  return lastRemaining < 2 * TICK;
}
