import type { HeroId } from '@crossfire/shared/heroes';
import type { RunResult } from '@crossfire/shared/types';

/**
 * Every sound the game plays (stage 1g.2). The recipes themselves, with all their numbers, are in
 * `TUNING.client.sound.recipes`.
 */
export const SOUND_NAMES = [
  'attack.fire',
  'attack.water',
  'attack.earth',
  'attack.air',
  // Stage 2c.3: the new heroes' attacks (element + style).
  'attack.fire.melee',
  'attack.earth.ranged',
  'attack.water.melee',
  'attack.air.ranged',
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
  // Stage 3d: rockets, the sentry turret's shot and the magnet.
  'rocket',
  'rocketBlast',
  'turret',
  'magnet',
  'crate',
  'fuse',
  'downed',
  // Stage P1b: the downed player's own sting, the citadel horns, the heartbeat and the toll.
  'downed.self',
  'citadel.horn',
  'citadel.hornUrgent',
  'citadel.hornCritical',
  'heartbeat',
  'heartbeat.mate',
  'bleedout.toll',
  'revived',
  'levelUp',
  // Stage 2e.2: one placeholder per ultimate, plus the Meteor's impact.
  'ult.meteor',
  'ult.meteorHit',
  // Stage M2: the Mortar Mage's lob leaves its staff and lands.
  'lob.cast',
  'lob.hit',
  // Stage 6b2: a skeleton lands after falling off the Plateau.
  'plateau.fall',
  'ult.inferno',
  'ult.fortress',
  'ult.rampart',
  'ult.highTide',
  'ult.freeze',
  'ult.flurry',
  'ult.jetStream',
  // Stage 3b: a team cue per overcharge (one per element), and the passive Gale pulse's whoosh.
  'oc.fire',
  'oc.earth',
  'oc.water',
  'oc.air',
  'galePulse',
  'waveStart',
  'waveClear',
  'boss',
  'flare',
  'won',
  'lost',
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

/**
 * A hero's basic-attack sound, keyed by element + style (stage 2c.3): the Phase 1 heroes keep
 * their `attack.<element>` names; the other style of each element has its own recipe.
 */
const ATTACK_SOUND: Readonly<Record<HeroId, SoundName>> = {
  ember: 'attack.fire',
  bastion: 'attack.earth',
  tide: 'attack.water',
  gale: 'attack.air',
  brand: 'attack.fire.melee',
  quarry: 'attack.earth.ranged',
  surge: 'attack.water.melee',
  zephyr: 'attack.air.ranged',
};

export function attackSound(id: HeroId): SoundName {
  return ATTACK_SOUND[id];
}

/** The pitch `semitones` above (or below) `f0`. */
export function noteFreq(f0: number, semitones: number): number {
  return f0 * Math.pow(2, semitones / 12);
}

/** The sound at the end of a run (stage 3e fix: the server sends 'wiped' or 'fell', never 'lost'). */
export function endSound(result: RunResult): SoundName {
  return result === 'won' ? 'won' : 'lost';
}
