import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 8: the host picks The Spiral, the lobby names it, a run starts on it with its road and its
 * sealed walls drawn, and a hero walks straight through a wall.
 */

interface CrossfireDebug {
  phase: string;
  arena: { map: string; roads: boolean; spiralWalls: number };
  me?: { x: number; z: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('The Spiral: picked on the host page, named in the lobby, played with no page errors', async ({
  browser,
}) => {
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

  const spiral = host.locator('#host-map-spiral');
  await spiral.click();
  await expect(spiral).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-map')).toHaveText('Map: The Spiral');

  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('spiral');
  const arena = (await debugState(player)).arena;
  expect(arena.roads).toBe(true);
  expect(arena.spiralWalls).toBeGreaterThan(200);
  // Walk out through the walls: a hero is never stopped by them.
  await player.keyboard.down('d');
  await player.waitForTimeout(3000);
  await player.keyboard.up('d');
  await player.screenshot({ path: 'test-results/spiral-8.png' });
  expect(errors).toEqual([]);
  await host.locator('#host-restart').click();
});
