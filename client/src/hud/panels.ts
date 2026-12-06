import type { Settings } from '../settings';

/**
 * Stage P1a (JCCJ 2026-12-06 point 4): every floating HUD panel has a switch, and H hides or shows
 * them all. The panels are hidden by a class on the page (`hide-kit` and so on; style.css), so
 * the layout, and Overview's measure of the kit bar, stay as they were.
 */
export const HUD_CLASSES = [
  'hide-kit',
  'hide-xp',
  'hide-team',
  'hide-citadel',
  'hide-combo',
  'hide-numbers',
  'hide-minimap',
  'hide-help',
] as const;

/** The classes to set now: a switch off hides its panel; `allHidden` (H) hides every one. */
export function hudClasses(s: Settings, allHidden: boolean): string[] {
  if (allHidden) return [...HUD_CLASSES];
  const out: string[] = [];
  if (!s.hudKit) out.push('hide-kit');
  if (!s.hudXp) out.push('hide-xp');
  if (!s.hudTeam) out.push('hide-team');
  if (!s.hudCitadel) out.push('hide-citadel');
  if (!s.hudCombo) out.push('hide-combo');
  if (!s.damageNumbers) out.push('hide-numbers');
  if (!s.minimap) out.push('hide-minimap');
  // The controls list has its own Hide button and "? Controls" tab (helpOpen), so only H hides it here.
  return out;
}

/** Sets exactly `classes` among the hide classes on `target`. */
export function applyHudClasses(
  target: { classList: { toggle(c: string, on: boolean): unknown } },
  classes: readonly string[],
): void {
  for (const c of HUD_CLASSES) target.classList.toggle(c, classes.includes(c));
}
