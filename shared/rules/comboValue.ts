import type { ComboId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';

/**
 * A combo's value (Phase 4, stage C2; NOTES.md 2026-12-03, section 2): what it is worth to one
 * enemy standing in it for the whole duration, at the zone-power rates (`TUNING.zones.power`).
 * Cross-element combos come to at least 100 and the four signatures to 140. Conflagration's death
 * bursts and Hurricane's throw-out are extras and not in the value. Pure; read from tuning, so it
 * can't drift from the game.
 */
export function comboValue(id: ComboId, t: Tuning = TUNING): number {
  const c = t.combos;
  const r = t.zones.power;
  const move = c.valueMetres * r.movePerMetre;
  switch (id) {
    case 'steam':
      return c.burst.damage + c.burst.blindSec * r.disablePerSec;
    case 'magma':
    case 'firestorm':
    case 'conflagration':
      return c.dps[id] * c.zone.lifeSec;
    case 'mud':
      return c.dps.mud * c.zone.lifeSec + c.zone.lifeSec * r.disablePerSec;
    case 'squall':
      return c.dps.squall * c.line.lifeSec + move;
    case 'dustDevil':
    case 'hurricaneCombo':
      return c.dps[id] * c.zone.lifeSec + move;
    case 'landslide':
      return (
        c.dps.landslide * c.zone.lifeSec +
        c.landslide.stunSec * r.disablePerSec +
        (c.landslide.damageTakenMul - 1) * r.vulnerableDps * c.zone.lifeSec
      );
    case 'deluge':
      return (
        c.dps.deluge * c.zone.lifeSec +
        c.deluge.healPerSec * c.zone.lifeSec * r.healPerHp +
        c.deluge.slowFrac * c.zone.lifeSec * r.slowPerSec
      );
  }
}
