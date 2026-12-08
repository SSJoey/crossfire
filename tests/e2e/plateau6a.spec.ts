import { expect, test, type Page } from '@playwright/test';

/** Stage 6a: the host picks Plateau, the lobby names it, a run starts on it with its roads. */

interface CrossfireDebug {
  phase: string;
  arena: { map: string; roads: boolean };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('Plateau: picked on the host page, named in the lobby, played with no page errors', async ({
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

  const plateau = host.locator('#host-map-plateau');
  await plateau.click();
  await expect(plateau).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-map')).toHaveText('Map: Plateau');

  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('plateau');
  expect((await debugState(player)).arena.roads).toBe(true);
  // Walk south for a few seconds: off the edge and on.
  await player.keyboard.down('s');
  await player.waitForTimeout(3000);
  await player.keyboard.up('s');
  await player.screenshot({ path: 'test-results/plateau-6a.png' });
  expect(errors).toEqual([]);
  await host.locator('#host-restart').click();
});
