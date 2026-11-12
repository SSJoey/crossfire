import { TUNING } from '@crossfire/shared/tuning';
import type { Store } from '../render/tiers';

/**
 * The reconnection token kept across a page reload (stage 1f.2). Without it a reloaded or
 * reopened tab would have to join again, and the run refuses late joiners. Kept per room
 * code and only for the server's reconnect window.
 */
export const RESUME_KEY = 'crossfire.resume';

export interface ResumeStore extends Store {
  removeItem(key: string): void;
}

interface Saved {
  code: string;
  token: string;
  savedAt: number;
}

function isSaved(v: unknown): v is Saved {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return typeof s.code === 'string' && typeof s.token === 'string' && typeof s.savedAt === 'number';
}

export function saveResume(store: ResumeStore | undefined, code: string, token: string, now: number): void {
  try {
    store?.setItem(RESUME_KEY, JSON.stringify({ code, token, savedAt: now }));
  } catch {
    // Not saved: a reload then joins as new.
  }
}

/** The token for this room code if it was saved less than `windowSec` ago, else null. */
export function loadResume(
  store: ResumeStore | undefined,
  code: string,
  now: number,
  windowSec = TUNING.lobby.reconnectSec,
): string | null {
  try {
    const raw = store?.getItem(RESUME_KEY);
    if (!raw) return null;
    const s: unknown = JSON.parse(raw);
    if (!isSaved(s) || s.code !== code) return null;
    const age = now - s.savedAt;
    return age >= 0 && age < windowSec * 1000 ? s.token : null;
  } catch {
    return null;
  }
}

export function clearResume(store: ResumeStore | undefined): void {
  try {
    store?.removeItem(RESUME_KEY);
  } catch {
    // ignore
  }
}
