/**
 * Stage H3: the one-tick effects the server tells every client about, so a burst, a strike or a
 * trail is drawn from what the server did, never guessed. A flat list: `[kind, …numbers, …]`.
 * Looks only; nothing in it feeds back into the game.
 */
export const FX = {
  burst: 0,
  strike: 1,
  arc: 2,
  push: 3,
  trail: 4,
  flurry: 5,
  domeHit: 6,
  revived: 7,
  healed: 8,
  reset: 9,
} as const;
export type FxKind = (typeof FX)[keyof typeof FX];

/**
 * Numbers after each kind: a point (x, z), or a segment (x1, z1, x2, z2). The push (stage H3v) is
 * the zone's centre and where Tide stood, so the wave goes the way the server pushed. Stage H4v:
 * a dome hit is the dome's centre and where the hit came from; the last three are the hero's spot and the caster's (the message arrives before the patch
 * that tells of the cast).
 */
const ARITY: Readonly<Record<number, number>> = {
  [FX.burst]: 2,
  [FX.strike]: 2,
  [FX.arc]: 4,
  [FX.push]: 4,
  [FX.trail]: 4,
  [FX.flurry]: 4,
  [FX.domeHit]: 4,
  [FX.revived]: 4,
  [FX.healed]: 4,
  [FX.reset]: 4,
};

/** The list's most numbers in one tick; what doesn't fit is not drawn. */
export const FX_CAP = 400;

export interface FxEntry {
  kind: number;
  p: number[];
}

/** Appends one effect (coordinates to 0.1 m) unless the list is full. */
export function pushFx(list: number[], kind: FxKind, ...p: number[]): void {
  if (list.length + 1 + p.length > FX_CAP) return;
  list.push(kind);
  for (const v of p) list.push(Math.round(v * 10) / 10);
}

/** The list as entries; stops at anything it doesn't understand. */
export function decodeFx(list: unknown): FxEntry[] {
  const out: FxEntry[] = [];
  if (!Array.isArray(list)) return out;
  const n = Math.min(list.length, FX_CAP);
  let i = 0;
  while (i < n) {
    const kind: unknown = list[i];
    const len = typeof kind === 'number' ? ARITY[kind] : undefined;
    if (len === undefined || i + 1 + len > n) break;
    const p = list.slice(i + 1, i + 1 + len) as unknown[];
    if (!p.every((v): v is number => Number.isFinite(v))) break;
    out.push({ kind: kind as number, p });
    i += 1 + len;
  }
  return out;
}
