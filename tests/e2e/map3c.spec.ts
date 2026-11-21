import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 3c (NOTES.md 2026-11-21, "Stage 3c planning"): the host page's map pick; the lobby names
 * it; a Three gates run draws the wall (towers and straight pieces); back in the lobby, Open field
 * draws none. The routing and the wall's physics are covered by unit tests.
 */

interface CrossfireDebug {
  phase: string;
  arena: { map: string; wallPieces: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('Three gates: picked on the host page, named in the lobby, its wall drawn; Open field: none', async ({
  browser,
}) => {
  const host = await browser.newPage();
  const player = await browser.newPage();
  opened.push(host, player);
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const field = host.locator('#host-map-field');
  const gates = host.locator('#host-map-gates');
  await expect(field).toHaveAttribute('aria-pressed', 'true');
  await expect(gates).toHaveAttribute('aria-pressed', 'false');

  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-map')).toHaveText('Map: Open field');

  await gates.click();
  await expect(gates).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-map')).toHaveText('Map: Three gates');
  // The other toggles keep the map half.
  await host.locator('#host-citadel-on').click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Citadel');
  await expect(player.locator('#lobby-map')).toHaveText('Map: Three gates');

  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('gates');
  expect((await debugState(player)).arena.wallPieces).toBeGreaterThan(20);
  await expect(gates).toBeDisabled();

  await host.locator('#host-restart').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('lobby');
  await field.click();
  await expect(player.locator('#lobby-map')).toHaveText('Map: Open field');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('field');
  expect((await debugState(player)).arena.wallPieces).toBe(0);
});
