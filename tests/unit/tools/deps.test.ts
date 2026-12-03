import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../../..');
const read = (f: string) => readFileSync(resolve(ROOT, f), 'utf8');

/** True when dotted version `a` is at least `b` (plain numbers only, as `ws` uses). */
const atLeast = (a: string, b: string): boolean => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  }
  return true;
};

describe('audit 5, C1: ws advisory GHSA-37g9-w4hg-h9qr (unbounded automatic pongs)', () => {
  it('the lock file pins ws 8.23.0 or later', () => {
    const lock = JSON.parse(read('package-lock.json')) as {
      packages: Record<string, { version: string }>;
    };
    const ws = Object.entries(lock.packages).filter(([k]) => /(^|\/)node_modules\/ws$/.test(k));
    expect(ws.length).toBeGreaterThan(0);
    for (const [, v] of ws) expect(atLeast(v.version, '8.23.0')).toBe(true);
  });

  it('package.json asks for ws 8.23.0 or later', () => {
    const pkg = JSON.parse(read('package.json')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const want = pkg.dependencies?.ws ?? pkg.devDependencies?.ws;
    expect(want).toBeDefined();
    expect(atLeast(want!.replace(/^[^\d]*/, ''), '8.23.0')).toBe(true);
  });

  it('the Docker check fails on a high production advisory', () => {
    expect(read('tools/docker-check.sh')).toContain('npm audit --omit=dev --audit-level=high');
  });
});
