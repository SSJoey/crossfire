import {
  CITADEL_POWERS,
  ELEMENT_IDS,
  HEROES,
  elementIndex,
  type Element,
  type HeroId,
} from '@crossfire/shared/heroes';
import { canOvercharge, elementTiers, tierOf, type PowerTier } from '@crossfire/shared/rules/citadel';
import { TUNING } from '@crossfire/shared/tuning';
import type { HeroStatus } from '@crossfire/shared/types';

/**
 * Stage 3a (NOTES.md 2026-11-21): the citadel bar's numbers and the under-attack arrow's
 * placement, pure (the DOM side is citadelBar.ts).
 */
export interface CitadelBarView {
  /** Health as a share of max, 0..1. */
  frac: number;
  /** "1234 / 2000": health rounded up, so 0 shows only once it fell. */
  text: string;
}

export function citadelBarView(on: boolean, hp: number, maxHp: number): CitadelBarView | null {
  if (!on) return null;
  const max = Number.isFinite(maxHp) && maxHp > 0 ? Math.round(maxHp) : 0;
  const cur = Number.isFinite(hp) ? Math.min(max, Math.max(0, Math.ceil(hp - 1e-6))) : 0;
  return { frac: max > 0 ? cur / max : 0, text: `${cur} / ${max}` };
}

/** True while the last hit (client clock, s; −1 = none yet) is at most `hitMarkerSec` old. */
export function markerActive(lastHitSec: number, nowSec: number, t = TUNING): boolean {
  return lastHitSec >= 0 && nowSec - lastHitSec <= t.citadel.hitMarkerSec + 1e-9;
}

export interface EdgeArrow {
  x: number;
  y: number;
  /** Screen angle the arrow points along (radians, 0 = right, y down). */
  angle: number;
}

/**
 * Where the arrow goes for a citadel at screen point (sx, sy) on a `w` × `h` view: null when the
 * point is on screen; otherwise on the box `margin` px inside the edge, on the line from the
 * screen centre toward the point.
 */
export function edgeArrow(sx: number, sy: number, w: number, h: number, margin: number): EdgeArrow | null {
  if (sx >= 0 && sx <= w && sy >= 0 && sy <= h) return null;
  const cx = w / 2;
  const cy = h / 2;
  const dx = sx - cx;
  const dz = sy - cy;
  const hx = Math.max(0, cx - margin);
  const hy = Math.max(0, cy - margin);
  const kx = Math.abs(dx) > 1e-9 ? hx / Math.abs(dx) : Infinity;
  const ky = Math.abs(dz) > 1e-9 ? hy / Math.abs(dz) : Infinity;
  const k = Math.min(kx, ky);
  return { x: cx + dx * k, y: cy + dz * k, angle: Math.atan2(dz, dx) };
}

// ---- stage 3b: the citadel powers (NOTES.md 2026-11-21, "Stage 3b planning") ----

/** One chip under the citadel bar. */
export interface PowerChip {
  element: Element;
  /** The short name ("Fire", "Stone", "Spring", "Gale"). */
  label: string;
  tier: PowerTier;
  /** Armed (tier 1 or 2); dim when not. */
  lit: boolean;
  /** Armed and its overcharge off cooldown (the ring around the chip). */
  ready: boolean;
}

/** Reused chips (the state handler calls this on every patch). */
const chips: PowerChip[] = ELEMENT_IDS.map((element) => ({
  element,
  label: CITADEL_POWERS[element].short,
  tier: 0,
  lit: false,
  ready: false,
}));

/**
 * The four chips in element order from the synced tiers and overcharge cooldowns (by
 * `elementIndex`), or null with the citadel off. The array and its chips are reused.
 */
export function powerChips(on: boolean, tiers: number, ocCd: readonly number[]): PowerChip[] | null {
  if (!on) return null;
  for (const c of chips) {
    c.tier = tierOf(tiers, c.element);
    c.lit = c.tier > 0;
    const cd = ocCd[elementIndex(c.element)];
    c.ready = c.lit && typeof cd === 'number' && cd <= 1e-9;
  }
  return chips;
}

/**
 * "G: <power>" when my hero could overcharge now (the server's `canOvercharge`: standing, within
 * range of the wall, my element's cooldown run out, the citadel on and standing), else null.
 */
export function overchargeCue(
  on: boolean,
  citadelHp: number,
  hero: HeroId,
  status: HeroStatus | null,
  x: number,
  z: number,
  ocCd: readonly number[],
): string | null {
  if (!on || !status) return null;
  const el = HEROES[hero].element;
  const cd = ocCd[elementIndex(el)] ?? 1;
  if (!canOvercharge(status, x, z, Number.isNaN(cd) ? 1 : cd, citadelHp > 0)) return null;
  return `G: ${CITADEL_POWERS[el].name}`;
}

/** The hero card line: "Citadel: <power>". */
export function citadelCardLine(hero: HeroId): string {
  return `Citadel: ${CITADEL_POWERS[HEROES[hero].element].name}`;
}

/** The lobby summary: the powers the picked heroes give, every pick counted as standing. */
export function teamPowersLine(heroes: readonly HeroId[]): string {
  const tiers = elementTiers(heroes.map((heroId) => ({ heroId, status: 'standing' as const })));
  const parts: string[] = [];
  for (const el of ELEMENT_IDS) {
    const tier = tierOf(tiers, el);
    if (tier > 0) parts.push(`${CITADEL_POWERS[el].name} (tier ${tier})`);
  }
  return `Citadel powers: ${parts.length > 0 ? parts.join(', ') : 'none yet'}`;
}

/**
 * Stage 3j: the toast when a wave's end repairs the citadel ("Citadel repaired +10%"), or null
 * when nothing was repaired. `repaired` is the health it rose by at the wave's end.
 */
export function citadelRepairToast(repaired: number | undefined, maxHp: number): string | null {
  if (repaired === undefined || !(repaired > 0) || !(maxHp > 0)) return null;
  return `Citadel repaired +${Math.round((repaired / maxHp) * 100)}%`;
}
