import { canFlare } from '@crossfire/shared/rules/players';
import type { HeroStatus } from '@crossfire/shared/types';

/**
 * Spectate and the support flare (stage 1f.2). A dead player's camera follows a standing
 * teammate; a click or Tab steps to the next one. Downed players keep their own view.
 */
export interface SpectateCandidate {
  id: string;
  name: string;
  /** Colour index: the cycling order. */
  color: number;
  x: number;
  z: number;
  standing: boolean;
}

export function spectating(status: HeroStatus | null): boolean {
  return status === 'dead';
}

function nearest(c: readonly SpectateCandidate[], n: number, x: number, z: number): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (let i = 0; i < n; i++) {
    const s = c[i]!;
    if (!s.standing) continue;
    const d = (s.x - x) ** 2 + (s.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = s.id;
    }
  }
  return best;
}

/**
 * Who to follow. `step` 0 keeps the current target while it stands, else takes the nearest
 * standing one to (x, z). `step` 1 moves to the next standing one in colour order, wrapping.
 * Null: nobody is standing (the camera holds). Only the first `n` candidates count.
 */
export function nextSpectate(
  c: readonly SpectateCandidate[],
  n: number,
  current: string | null,
  step: 0 | 1,
  x: number,
  z: number,
): string | null {
  let cur: SpectateCandidate | undefined;
  for (let i = 0; i < n; i++) if (c[i]!.id === current) cur = c[i];
  if (step === 0) return cur?.standing ? cur.id : nearest(c, n, x, z);
  if (!cur) return nearest(c, n, x, z);
  // The next colour after the current one, else the lowest colour (wrap).
  let next: SpectateCandidate | undefined;
  let first: SpectateCandidate | undefined;
  for (let i = 0; i < n; i++) {
    const s = c[i]!;
    if (!s.standing) continue;
    if (!first || s.color < first.color) first = s;
    if (s.color > cur.color && (!next || s.color < next.color)) next = s;
  }
  return (next ?? first)?.id ?? null;
}

export type PointerAction = 'attack' | 'cycle' | 'flare' | 'none';

/** What a mouse button does: left attacks (or cycles when dead), right is the flare when dead. */
export function pointerAction(button: number, status: HeroStatus | null): PointerAction {
  const dead = status === 'dead';
  if (button === 0) return dead ? 'cycle' : 'attack';
  // Stage 2a.2: the flare in any state (the server keeps the 10 s cooldown).
  if (button === 2 && status !== null) return 'flare';
  return 'none';
}

export function isCycleKey(code: string, repeat: boolean): boolean {
  return code === 'Tab' && !repeat;
}

export interface FlareGate {
  status: HeroStatus | null;
  phase: string;
  paused: boolean;
  /** Seconds left on my flare cooldown, by the client's clock (stage 2a). */
  cooldownLeft: number;
}

/** The client's copy of the server rule (cosmetic: hides the hint; the server decides). */
export function canSendFlare(g: FlareGate): boolean {
  return (
    g.status !== null &&
    canFlare({ running: g.phase === 'running', paused: g.paused, cooldownLeft: g.cooldownLeft })
  );
}

/** My flare cooldown left (s), from the time of my last send (ms; -Infinity: none). */
export function flareCooldownLeft(nowMs: number, lastSentMs: number, cooldownSec: number): number {
  return Math.max(0, cooldownSec - (nowMs - lastSentMs) / 1000);
}

/** Stage 2a.2: the toast after a right-click during my flare cooldown. */
export function flareHint(secondsLeft: number): string {
  return `Flare in ${Math.max(1, Math.ceil(secondsLeft - 1e-9))} s`;
}

/** The flare was refused only because of my cooldown (so the toast explains it). */
export function flareRefusedByCooldown(g: FlareGate): boolean {
  return g.cooldownLeft > 0 && !canSendFlare(g) && canSendFlare({ ...g, cooldownLeft: 0 });
}

export function spectateLine(target: string | null, flareLeft: boolean): string {
  const flare = flareLeft ? 'right-click: flare (every 10 s)' : 'flare recharging';
  return target === null
    ? `Nobody is standing · ${flare}`
    : `Spectating ${target} · click or Tab to switch · ${flare}`;
}
