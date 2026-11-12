import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import {
  clearResume,
  loadResume,
  RESUME_KEY,
  saveResume,
  type ResumeStore,
} from '../../../client/src/net/resume';

function memStore(init: Record<string, string> = {}): ResumeStore & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      Reflect.deleteProperty(data, k);
    },
  };
}

const throwing: ResumeStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

const WINDOW_MS = TUNING.lobby.reconnectSec * 1000;

describe('reload reconnect token (1f.2)', () => {
  it('a token saved for this room code comes back within the window', () => {
    const s = memStore();
    saveResume(s, 'ABCD', 'tok-1', 1000);
    expect(loadResume(s, 'ABCD', 1000 + WINDOW_MS - 1)).toBe('tok-1');
  });

  it('is gone once the reconnect window has passed', () => {
    const s = memStore();
    saveResume(s, 'ABCD', 'tok-1', 1000);
    expect(loadResume(s, 'ABCD', 1000 + WINDOW_MS)).toBeNull();
    expect(loadResume(s, 'ABCD', 1000 + WINDOW_MS + 1000)).toBeNull();
  });

  it('a token for another room code is not used', () => {
    const s = memStore();
    saveResume(s, 'ABCD', 'tok-1', 1000);
    expect(loadResume(s, 'WXYZ', 1001)).toBeNull();
  });

  it('a newer save replaces the old token (the SDK issues a new one on each reconnect)', () => {
    const s = memStore();
    saveResume(s, 'ABCD', 'tok-1', 1000);
    saveResume(s, 'ABCD', 'tok-2', 5000);
    expect(loadResume(s, 'ABCD', 5000 + WINDOW_MS - 1)).toBe('tok-2');
  });

  it('clear removes it', () => {
    const s = memStore();
    saveResume(s, 'ABCD', 'tok-1', 1000);
    clearResume(s);
    expect(s.data[RESUME_KEY]).toBeUndefined();
    expect(loadResume(s, 'ABCD', 1001)).toBeNull();
  });

  it('ignores corrupt or wrongly shaped data', () => {
    for (const raw of ['not json', '{}', '[]', 'null', '{"code":"ABCD","token":5,"savedAt":1}']) {
      expect(loadResume(memStore({ [RESUME_KEY]: raw }), 'ABCD', 2)).toBeNull();
    }
    // A clock that went backwards (savedAt in the future) is not trusted either.
    const s = memStore();
    saveResume(s, 'ABCD', 'tok-1', 10_000);
    expect(loadResume(s, 'ABCD', 5000)).toBeNull();
  });

  it('storage errors are ignored (private window, blocked site data)', () => {
    expect(() => saveResume(throwing, 'ABCD', 't', 1)).not.toThrow();
    expect(() => clearResume(throwing)).not.toThrow();
    expect(loadResume(throwing, 'ABCD', 1)).toBeNull();
    expect(loadResume(undefined, 'ABCD', 1)).toBeNull();
  });
});
