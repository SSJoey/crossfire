import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 9: an Open-field Waves run starts with the hold point at the map centre, the run says it
 * moves, no marker shows before an announcement, and a Three gates run says it does not move.
 */

interface CrossfireDebug {
  phase: string;
  arena: { map: string };
  hold: { x: number; z: number; moves: boolean; marker: boolean };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

async function start(browser: import('@playwright/test').Browser, map: 'field' | 'gates') {
  const host = await browser.newPage();
  const player = await browser.newPage();
  opened.push(host, player);
  const errors: string[] = [];
  player.on('pageerror', (e) => errors.push(e.message));
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();
  const pick = host.locator(`#host-map-${map}`);
  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  return { host, player, errors };
}

test('Open field: the hold point starts at the centre and the run moves it', async ({ browser }) => {
  const { host, player, errors } = await start(browser, 'field');
  await expect.poll(async () => (await debugState(player)).hold.moves).toBe(true);
  const h = (await debugState(player)).hold;
  expect(h).toEqual({ x: 0, z: 0, moves: true, marker: false });
  await player.waitForTimeout(1500);
  expect(errors).toEqual([]);
  await host.locator('#host-restart').click();
});

test('Three gates: the hold point does not move', async ({ browser }) => {
  const { host, player, errors } = await start(browser, 'gates');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('gates');
  expect((await debugState(player)).hold.moves).toBe(false);
  expect(errors).toEqual([]);
  await host.locator('#host-restart').click();
});
