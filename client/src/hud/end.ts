/** End-of-run text (stage 1e.2): a team win or a wipe. Anything but 'won' reads as a wipe. */

export interface EndScreenText {
  eyebrow: string;
  title: string;
}

export function endScreenText(result: string): EndScreenText {
  return result === 'won'
    ? { eyebrow: 'Run won', title: 'Victory!' }
    : { eyebrow: 'Run over', title: 'The hold has fallen' };
}

/** The host page's line once the run has ended. */
export function hostEndLine(result: string, wave: number): string {
  return result === 'won'
    ? `Run won: the Bone King fell on wave ${wave}. Press "Back to lobby" for a new run.`
    : `Run over at wave ${wave}. Press "Back to lobby" for a new run.`;
}
