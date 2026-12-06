import { el } from '../dom';
import { roleLabel } from './roles';

/** The label as a span for the lobby lists (text only). */
export function roleSpan(hero: string): HTMLElement {
  const r = roleLabel(hero);
  const e = el('span', { className: 'role', text: r.text });
  if (r.color) e.style.color = r.color;
  return e;
}
