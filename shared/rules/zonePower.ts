import { zoneKit, type ZoneId } from '../heroes';
import { TUNING, type Tuning } from '../tuning';

/**
 * Zone power (Phase 4, stage H1; NOTES.md 2026-12-02, "Hero rework", rule 2): what a Q is worth to
 * one enemy standing in it for the whole cast. Its damage (`dps × durationSec + impactDamage +
 * burnDps × burnSec`) plus the value of its effect at `TUNING.zones.power`. This is the pick
 * screen's Area. Pure; read from the zone kit, so it can't drift from the game.
 */
export function zonePower(zone: ZoneId, level = 1, t: Tuning = TUNING): number {
  const z = zoneKit(zone, level, t) as unknown as {
    dps?: number;
    intervalSec?: number;
    strikeDamage?: number;
    impactDamage?: number;
    burnDps?: number;
    burnSec?: number;
    stunSec?: number;
    healPerSec?: number;
    damageTakenMul?: number;
    pullSpeed?: number;
    pushDistance?: number;
  };
  const dur = t.zones.durationSec;
  const r = t.zones.power;
  let v = (z.dps ?? 0) * dur + (z.impactDamage ?? 0) + (z.burnDps ?? 0) * (z.burnSec ?? 0);
  if (z.stunSec) v += z.stunSec * r.disablePerSec;
  // Storm cell: its strikes on one enemy alone.
  if (z.strikeDamage && z.intervalSec) v += Math.floor(dur / z.intervalSec + 1e-9) * z.strikeDamage;
  if (z.healPerSec) v += z.healPerSec * dur * r.healPerHp;
  if (z.damageTakenMul) v += (z.damageTakenMul - 1) * r.vulnerableDps * dur;
  // A pull or a push moves an enemy over the zone's radius at most (every enemy ends at or leaves it).
  if (z.pullSpeed || z.pushDistance) v += t.zones.radius * r.movePerMetre;
  return v;
}
