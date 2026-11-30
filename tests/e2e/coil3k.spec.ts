import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 3k (NOTES.md 2026-11-30, "Stage 3k planning", JCCJ answer 4): The Coil on the host page is
 * greyed out until the citadel is on; picked, the lobby names it; turning the citadel off moves
 * the map to Three gates; a Coil run draws its wall. The roads and rules are unit-tested.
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

test('The Coil: only with the citadel on; citadel off moves to Three gates; a run draws its wall', async ({
  browser,
}) => {
  const host = await browser.newPage();
  const player = await browser.newPage();
  opened.push(host, player);
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const coil = host.locator('#host-map-coil');
  const gates = host.locator('#host-map-gates');
  await expect(coil).toBeDisabled();

  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-map')).toHaveText('Map: Open field');

  await host.locator('#host-citadel-on').click();
  await expect(coil).toBeEnabled();
  await coil.click();
  await expect(coil).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-map')).toHaveText('Map: The Coil');

  // Citadel off on The Coil: Three gates, and The Coil greyed out again.
  await host.locator('#host-citadel-off').click();
  await expect(gates).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-map')).toHaveText('Map: Three gates');
  await expect(coil).toBeDisabled();

  await host.locator('#host-citadel-on').click();
  await coil.click();
  await expect(player.locator('#lobby-map')).toHaveText('Map: The Coil');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('coil');
  expect((await debugState(player)).arena.wallPieces).toBeGreaterThan(40);
});
