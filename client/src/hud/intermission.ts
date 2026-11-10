import { isPassiveId, PASSIVES } from '@crossfire/shared/heroes';
import type { PassiveId } from '@crossfire/shared/types';

/** Intermission text and state (stage 1d.2). Pure, so it is unit-tested. */

/** Whole seconds left, rounded up, never below 0. */
export function countdown(t: number): number {
  return t > 0 ? Math.ceil(t - 1e-9) : 0;
}

export interface CardView {
  id: PassiveId;
  name: string;
  text: string;
  /** "×N taken" when I already have it, else ''. */
  owned: string;
}

/** One card per offer; unknown synced ids are skipped. */
export function cardViews(
  offers: Iterable<string>,
  owned: { get(key: string): number | undefined },
): CardView[] {
  const out: CardView[] = [];
  for (const id of offers) {
    if (!isPassiveId(id)) continue;
    const n = owned.get(id) ?? 0;
    out.push({ id, name: PASSIVES[id].name, text: PASSIVES[id].text, owned: n > 0 ? `×${n} taken` : '' });
  }
  return out;
}

/** What the overlay needs from each hero: whether they picked, and how many offers they have. */
export interface PickerView {
  picked: boolean;
  offers: number;
}

function counts(heroes: Iterable<PickerView>): { picked: number; total: number } {
  let picked = 0;
  let total = 0;
  for (const h of heroes) {
    if (h.offers === 0) continue;
    total++;
    if (h.picked) picked++;
  }
  return { picked, total };
}

export interface IntermissionView {
  /** The cards can be clicked (not picked yet, not paused). */
  enabled: boolean;
  /** "Waiting for the others (n / m)" after my pick, else ''. */
  waiting: string;
}

export function intermissionView(
  myPicked: boolean,
  paused: boolean,
  heroes: Iterable<PickerView>,
): IntermissionView {
  const c = counts(heroes);
  return {
    enabled: !myPicked && !paused,
    waiting: myPicked ? `Waiting for the others (${c.picked} / ${c.total})` : '',
  };
}

/** The host page's phase line during an intermission. */
export function hostIntermissionLine(heroes: Iterable<PickerView>, t: number): string {
  const c = counts(heroes);
  return `Intermission: ${c.picked} / ${c.total} picked, ${countdown(t)} s`;
}
