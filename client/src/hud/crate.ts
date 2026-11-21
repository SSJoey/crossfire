import { isPickupId, PICKUPS } from '@crossfire/shared/heroes';
import { canUseSlot } from '@crossfire/shared/rules/pickups';
import { TUNING } from '@crossfire/shared/tuning';
import { ARMED_IDS, PULL_KINDS, type ArmedId, type HeroStatus } from '@crossfire/shared/types';

/**
 * Power-up text for the HUD (stage 1d.2, look test). Pure, so it is unit-tested; the synced
 * strings are checked against the shared tables before any of them reach the screen.
 */

export interface CrateSlotView {
  /** The Crate slot's text. */
  label: string;
  /** A gun, mortar, magnet or rocket launcher is armed (the slot is highlighted). */
  armed: boolean;
  /** What the Click slot reads instead of the hero's attack, or null for the attack. */
  attack: string | null;
}

export function crateSlotView(crate: string, armed: string, ammo: number): CrateSlotView {
  if (armed === 'gun') return { label: `Gun, ${ammo} left`, armed: true, attack: 'Gun' };
  if (armed === 'mortar') return { label: 'Mortar: click', armed: true, attack: 'Mark target' };
  // Stage 3d.
  if (armed === 'magnet') return { label: 'Magnet: click a target', armed: true, attack: 'Magnet' };
  if (armed === 'rockets') return { label: `Rockets, ${ammo} left`, armed: true, attack: 'Rocket' };
  return { label: isPickupId(crate) ? PICKUPS[crate].name : 'None', armed: false, attack: null };
}

/** "Flak vest N s" (seconds rounded up) while the vest runs, else ''. */
export function flakText(flakT: number): string {
  return flakT > 0 ? `Flak vest ${Math.ceil(flakT - 1e-9)} s` : '';
}

/** Stage 3d: "Amphetamines N s" (seconds rounded up) while they run, else ''. */
export function ampText(ampT: number): string {
  return ampT > 0 ? `Amphetamines ${Math.ceil(ampT - 1e-9)} s` : '';
}

/** Stage 3d: the line from my hero to what my magnet pulls shows only while a pull runs. */
export function pullLineOn(pullKind: number): boolean {
  return pullKind === PULL_KINDS.hero || pullKind === PULL_KINDS.crate || pullKind === PULL_KINDS.enemy;
}

/** Stage 3d: how full a turret's countdown ring is (1 when placed, 0 when it goes). */
export function turretRingFrac(remaining: number): number {
  const d = TUNING.pickups.turret.durationSec;
  return Math.min(1, Math.max(0, remaining / d));
}

/** The tag over a crate on the ground. */
export function crateTagText(kind: string): string {
  if (!isPickupId(kind)) return '';
  if (kind === 'gun') return `Gun, ${TUNING.pickups.gun.shots} shots`;
  if (kind === 'rockets') return `${PICKUPS.rockets.name}, ${TUNING.pickups.rockets.shots} shots`;
  return PICKUPS[kind].name;
}

const BOX_LABEL = {
  gun: 'GUN',
  mortar: 'MORTAR',
  steroids: 'STEROIDS',
  flak: 'FLAK',
  magnet: 'MAGNET',
  turret: 'TURRET',
  rockets: 'ROCKETS',
  amphetamines: 'AMPS',
} as const;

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
  if (!(ARMED_IDS as readonly string[]).includes(armed)) return false;
  return canUseSlot(status, crate, armed as ArmedId);
}
