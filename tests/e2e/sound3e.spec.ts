import { expect, test, type Browser, type Page } from '@playwright/test';
import { TUNING } from '@crossfire/shared/tuning';
import { closeTracked, track } from './pages';

/**
 * Stage 3e in the browser: no sound file is fetched before the lobby; in the lobby the bank loads;
 * my attack then plays from a file. With every file missing, the attack still plays (synthesis).
 * Since 2026-11-26 (JCCJ) the manifest may be empty (synthesis only): then nothing under /sounds/
 * is fetched at all, and the attack plays its recipe.
 */
const ANY_FILES = Object.keys(TUNING.client.sound.files).length > 0;
const ATTACK_FILE = 'attack.earth.ranged' in TUNING.client.sound.files;
interface SoundDebug {
  phase: string;
  me: { status: string } | null;
  sound: {
    state: string;
    played: Record<string, number>;
    fromFile: Record<string, number>;
    bank: { loaded: number; failed: number };
  };
}

async function dbg(page: Page): Promise<SoundDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: SoundDebug }).__crossfire);
}

test.afterEach(closeTracked);

async function startRun(browser: Browser, page: Page, missingFiles: boolean) {
  const host = track(await browser.newPage());
  const sounds: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/sounds/')) sounds.push(r.url());
  });
  if (missingFiles) await page.route('**/sounds/**', (r) => r.fulfill({ status: 404, body: '' }));
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await page.goto(`/?code=${await code.textContent()}&gfx=low`);
  await page.locator('#join-name').fill('Bard');
  // The join screen: nothing fetched yet.
  await page.waitForTimeout(500);
  expect(sounds).toEqual([]);
  await page.locator('#join-btn').click();
  await expect(page.locator('#lobby-ready')).toBeVisible();
  if (ANY_FILES) {
    await expect.poll(() => sounds.length).toBeGreaterThan(0);
    if (missingFiles) await expect.poll(async () => (await dbg(page)).sound.bank.failed).toBeGreaterThan(0);
    else await expect.poll(async () => (await dbg(page)).sound.bank.loaded).toBeGreaterThan(0);
  }
  await page.locator('#pick-quarry').click();
  await page.locator('#lobby-ready').click();
  await host.locator('#host-bot-hero').selectOption('tide');
  await host.locator('#host-add-bot').click();
  await expect(host.locator('#host-players li')).toHaveCount(2);
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await dbg(page)).me?.status, { timeout: 20_000 }).toBe('standing');
  return sounds;
}

async function attackUntilPlayed(page: Page) {
  const canvas = page.locator('#game-canvas');
  await expect(async () => {
    await canvas.click({ position: { x: 500, y: 200 } });
    await expect
      .poll(async () => (await dbg(page)).sound.played['attack.earth.ranged'] ?? 0, { timeout: 2000 })
      .toBeGreaterThan(0);
  }).toPass({ timeout: 20_000 });
}

test('sound files: none before the lobby, loaded in it; my attack plays from its file if it has one', async ({
  browser,
}) => {
  const p = track(await browser.newPage({ viewport: { width: 800, height: 450 } }));
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const sounds = await startRun(browser, p, false);
  await attackUntilPlayed(p);
  const fromFile = (await dbg(p)).sound.fromFile['attack.earth.ranged'] ?? 0;
  if (ATTACK_FILE) expect(fromFile).toBeGreaterThan(0);
  else expect(fromFile).toBe(0);
  // Synthesis only: nothing under /sounds/ is ever fetched.
  if (!ANY_FILES) expect(sounds).toEqual([]);
  expect(errors).toEqual([]);
});

test('sound files missing: the attack falls back to synthesis, no page error', async ({ browser }) => {
  const p = track(await browser.newPage({ viewport: { width: 800, height: 450 } }));
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await startRun(browser, p, true);
  await attackUntilPlayed(p);
  expect((await dbg(p)).sound.fromFile['attack.earth.ranged'] ?? 0).toBe(0);
  expect((await dbg(p)).sound.bank.loaded).toBe(0);
  expect(errors).toEqual([]);
});
