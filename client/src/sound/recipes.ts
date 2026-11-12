/**
 * Every sound the game plays (stage 1g.2). The recipes themselves, with all their numbers, are in
 * `TUNING.client.sound.recipes`.
 */
export const SOUND_NAMES = [
  'attack.fire',
  'attack.water',
  'attack.earth',
  'attack.air',
  'gun',
  'q.fire',
  'q.water',
  'q.earth',
  'q.air',
  'e',
  'enemyHit',
  'enemyDeath',
  'spawn',
  'bossSlam',
  'heroHurt',
  'mortar',
  'crate',
  'fuse',
  'downed',
  'revived',
  'waveStart',
  'waveClear',
  'boss',
  'flare',
  'won',
  'lost',
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

/** The pitch `semitones` above (or below) `f0`. */
export function noteFreq(f0: number, semitones: number): number {
  return f0 * Math.pow(2, semitones / 12);
}
