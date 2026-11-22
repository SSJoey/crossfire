/**
 * Stage 3e: the committed sound files (Kenney, CC0) match the manifest in
 * `TUNING.client.sound.files`: every file is there and is Ogg, nothing stray, each pack carries its
 * licence, and the total stays within the budget.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TUNING } from '@crossfire/shared/tuning';
import { SOUND_NAMES } from '../../../client/src/sound/recipes';

const DIR = join(import.meta.dirname, '../../../client/public/sounds');
const S = TUNING.client.sound;
const listed = Object.values(S.files).flatMap((f) => f!.files);

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [relative(DIR, join(dir, e.name))],
  );
}

describe('stage 3e: the sound files', () => {
  it('every manifest key is a sound the game plays; gains are in (0, 1]; each lists 1–3 files', () => {
    for (const [name, f] of Object.entries(S.files)) {
      expect(SOUND_NAMES as readonly string[], name).toContain(name);
      expect(f!.gain, name).toBeGreaterThan(0);
      expect(f!.gain, name).toBeLessThanOrEqual(1);
      expect(f!.files.length, name).toBeGreaterThanOrEqual(1);
      expect(f!.files.length, name).toBeLessThanOrEqual(3);
    }
  });

  it('covers hits, casts, ultimates, crates, the citadel and the HUD', () => {
    const has = (re: RegExp) => Object.keys(S.files).some((n) => re.test(n));
    expect(has(/^enemyHit$|^enemyDeath$|^heroHurt$/)).toBe(true);
    expect(has(/^q\.|^attack\.|^e$/)).toBe(true);
    expect(has(/^ult\./)).toBe(true);
    expect(has(/^crate$|^rocket|^turret$|^magnet$|^mortar$|^gun$/)).toBe(true);
    expect(has(/^oc\.|^galePulse$/)).toBe(true);
    expect(has(/^waveStart$|^waveClear$|^levelUp$|^flare$|^won$|^lost$/)).toBe(true);
  });

  it('every listed file is committed and is an Ogg file', () => {
    for (const f of listed) {
      const p = join(DIR, f);
      expect(existsSync(p), f).toBe(true);
      expect(readFileSync(p).toString('ascii', 0, 4), f).toBe('OggS');
    }
  });

  it('nothing stray: every file there is listed, or is a pack licence', () => {
    for (const f of walk(DIR)) {
      if (f.endsWith('License.txt')) continue;
      expect(listed, f).toContain(f);
    }
  });

  it('each pack used carries its CC0 licence', () => {
    const packs = new Set(listed.map((f) => f.split('/')[0]!));
    expect(packs.size).toBeGreaterThan(0);
    for (const p of packs) {
      const lic = join(DIR, p, 'License.txt');
      expect(existsSync(lic), p).toBe(true);
      expect(readFileSync(lic, 'utf8'), p).toMatch(/CC0|Creative Commons Zero|public domain/i);
    }
  });

  it('the total stays within the budget', () => {
    const total = walk(DIR).reduce((n, f) => n + statSync(join(DIR, f)).size, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(S.filesBudgetBytes);
  });
});
