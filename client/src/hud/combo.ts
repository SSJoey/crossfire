import { COMBOS, type ComboId, type Element } from '@crossfire/shared/heroes';
import { comboFor, COMBO_SHAPES, type ComboShape } from '@crossfire/shared/rules/combos';
import { TUNING } from '@crossfire/shared/tuning';

/** A synced combo kind we know (own keys only: never `__proto__` and the like). */
export function isComboId(s: string): s is ComboId {
  return Object.hasOwn(COMBOS, s);
}

export function isComboShape(s: string): s is ComboShape {
  return (COMBO_SHAPES as readonly string[]).includes(s);
}

/** A zone on the ground as the cue sees it (NOTES.md 2026-11-10, 1c default 6 and 1c.2 answers). */
export interface CueZone {
  id: string;
  x: number;
  z: number;
  element: Element;
  /** The caster's session id. */
  owner: string;
  fused: boolean;
  /** Seconds left (every zone lasts `TUNING.zones.durationSec`). */
  remaining: number;
}

export interface CueMe {
  /** My session id. */
  id: string;
  x: number;
  z: number;
  element: Element;
  standing: boolean;
  /** My Q is off cooldown. */
  qReady: boolean;
  paused: boolean;
}

export interface CueResult {
  /** Index of the zone the cue names, or -1. */
  index: number;
  combo: ComboId | null;
}

/**
 * A zone I could combo with right now: another player's, another element, not fused, under the
 * fuse window old, its centre within my cast range; and only while I am standing, my Q is ready
 * and the run is not paused.
 */
export function isCueZone(z: CueZone, me: CueMe): boolean {
  if (!me.standing || !me.qReady || me.paused) return false;
  if (z.fused || z.owner === me.id || z.element === me.element) return false;
  const age = TUNING.zones.durationSec - z.remaining;
  if (!(age < TUNING.combos.windowSec)) return false;
  const r = TUNING.zones.castRange;
  return (z.x - me.x) ** 2 + (z.z - me.z) ** 2 <= r * r;
}

/** Ids are uids as strings: compare as numbers when both are numbers. */
function idBefore(a: string, b: string): boolean {
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na < nb;
  return a < b;
}

const result: CueResult = { index: -1, combo: null };

/**
 * The zone the cue names among the first `n`: the oldest eligible one (ties: the lowest id), as
 * the server picks a partner. Returns a shared object: read it before the next call.
 */
export function comboCue(zones: readonly CueZone[], n: number, me: CueMe): CueResult {
  let best = -1;
  for (let i = 0; i < n; i++) {
    const z = zones[i]!;
    if (!isCueZone(z, me)) continue;
    if (best < 0) {
      best = i;
      continue;
    }
    const b = zones[best]!;
    // Older = less time left.
    if (z.remaining < b.remaining || (z.remaining === b.remaining && idBefore(z.id, b.id))) best = i;
  }
  result.index = best;
  result.combo = best >= 0 ? comboFor(zones[best]!.element, me.element) : null;
  return result;
}

export interface PopupText {
  title: string;
  line: string;
}

/** "Steam burst" / "Ann + You · enemies miss": "You" stands for me. */
export function popupText(kind: ComboId, nameA: string, nameB: string, myName: string): PopupText {
  const who = (n: string) => (myName !== '' && n === myName ? 'You' : n);
  const def = COMBOS[kind];
  return { title: def.name, line: `${who(nameA)} + ${who(nameB)} · ${def.what}` };
}

export interface PopupFrame {
  opacity: number;
  scale: number;
  /** Vertical offset (px; negative is up). */
  dy: number;
}

/** The popup at `t` seconds after the fuse (the look test's keyframes), written into `out`. */
export function popupFrame(t: number, out: PopupFrame): PopupFrame {
  const k = TUNING.client.combo;
  out.scale = 1;
  out.dy = 0;
  if (!(t >= 0) || t > k.popupSec) {
    out.opacity = 0;
    return out;
  }
  const p = t / k.popupSec;
  if (p < k.popIn) {
    const a = p / k.popIn;
    out.opacity = a;
    out.scale = k.popScale + (1 - k.popScale) * a;
  } else if (p < k.popHold) {
    out.opacity = 1;
  } else {
    const a = (p - k.popHold) / (1 - k.popHold);
    out.opacity = 1 - a;
    out.dy = -k.popRise * a;
  }
  return out;
}
