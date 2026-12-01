import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 3k: The Coil on the host page; picked, the lobby names it; a Coil run draws its wall.
 * Since 2026-12-02 (NOTES.md, "The Coil with Citadel off") it is offered with the citadel off
 * too, turning the citadel off keeps it, and a run starts that way. The rules are unit-tested.
 */

interface CrossfireDebug {
  phase: string;
  arena: { map: string; wallPieces: number };
  citadel: { on: boolean };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('The Coil: with the citadel off too; citadel off keeps it; a run draws its wall', async ({
  browser,
}) => {
  const host = await browser.newPage();
  const player = await browser.newPage();
  opened.push(host, player);
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const coil = host.locator('#host-map-coil');
  await expect(coil).toBeEnabled();

  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-map')).toHaveText('Map: Open field');

  await host.locator('#host-citadel-on').click();
  await coil.click();
  await expect(coil).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-map')).toHaveText('Map: The Coil');

  // Citadel off on The Coil keeps The Coil (2026-12-02).
  await host.locator('#host-citadel-off').click();
  await expect(coil).toHaveAttribute('aria-pressed', 'true');
  await expect(coil).toBeEnabled();
  await expect(player.locator('#lobby-map')).toHaveText('Map: The Coil');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('coil');
  expect((await debugState(player)).arena.wallPieces).toBeGreaterThan(40);
  // A run with the citadel off: no citadel drawn.
  expect((await debugState(player)).citadel.on).toBe(false);
});
