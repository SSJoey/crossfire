import { expect, test, type Browser, type Page } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage V1a (NOTES.md 2026-12-08) in the browser: a ranged hero's shot is drawn bold, Quarry's E
 * raises a Spike line, Surge's Healing rain scatters green pluses and a hurt Tide shows them
 * (from Mending wave or Tide's own Wellspring; the unit tests tell the two apart).
 */

interface CrossfireDebug {
  me: { status: string } | null;
  boldBolts: number;
  healPluses: number;
  spikeLines: number;
}

const debugState = (page: Page): Promise<CrossfireDebug> =>
  page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);

test.afterEach(closeTracked);

/** Joins, picks a hero, gets ready and lets the host start the run; aims off to one side. */
async function startAs(browser: Browser, name: string, hero: string): Promise<Page> {
  const host = track(await browser.newPage());
  const player = track(await browser.newPage());
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill(name);
  await player.locator('#join-btn').click();
  const card = player.locator(`#pick-${hero}`);
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect(player.locator('#game-canvas')).toBeVisible();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');
  const box = (await player.locator('#game-canvas').boundingBox())!;
  await player.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
  await player.locator('#game-canvas').focus();
  return player;
}

test("a ranged hero's basic shot is drawn bold", async ({ browser }) => {
  const player = await startAs(browser, 'Bold', 'ember');
  await player.mouse.down();
  await expect.poll(async () => (await debugState(player)).boldBolts, { timeout: 3000 }).toBeGreaterThan(0);
  await player.mouse.up();
});

test("Quarry's E raises a spike line", async ({ browser }) => {
  const player = await startAs(browser, 'Spikes', 'quarry');
  await player.keyboard.press('KeyE');
  await expect.poll(async () => (await debugState(player)).spikeLines, { timeout: 2000 }).toBe(1);
});

test('Healing rain scatters green pluses', async ({ browser }) => {
  const player = await startAs(browser, 'Rain', 'surge');
  await player.keyboard.down('KeyQ');
  await player.waitForTimeout(100);
  await player.keyboard.up('KeyQ');
  await expect.poll(async () => (await debugState(player)).healPluses, { timeout: 4000 }).toBeGreaterThan(2);
});

test('a hurt Tide shows green pluses', async ({ browser }) => {
  const player = await startAs(browser, 'Mend', 'tide');
  // The first skeletons reach the hold point and hit.
  await player.waitForTimeout(11_000);
  await player.keyboard.press('KeyE');
  await expect.poll(async () => (await debugState(player)).healPluses, { timeout: 8000 }).toBeGreaterThan(0);
});
