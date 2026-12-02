/**
 * Rule 3 (NOTES.md 2026-12-02, Hero rework): team bonuses on one hit ADD. Two +20% bonuses make
 * +40%, not +44%. Damage reductions keep multiplying; level factors and personal passives (Shred)
 * multiply outside this sum.
 */
export function addBonuses(...bonuses: number[]): number {
  let sum = 1;
  for (let i = 0; i < bonuses.length; i++) sum += bonuses[i]!;
  return sum;
}
