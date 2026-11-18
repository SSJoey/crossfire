import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 2g.2 (NOTES.md 2026-11-18): the host page's mode picker (two toggle buttons, lobby
 * only), the mode line in the player lobby and the HUD's "Endless wave" key. The mode is kept
 * across Back to lobby. Waves 10+ and the end screen are covered by unit tests.
 */

interface CrossfireDebug {
  phase: string;
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('the host picks Endless; the lobby and the HUD show it; it stays after Back to lobby', async ({
  browser,
}) => {
  const host = await browser.newPage();
  const player = await browser.newPage();
  opened.push(host, player);
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);

  const waves = host.locator('#host-mode-waves');
  const endless = host.locator('#host-mode-endless');
  await expect(waves).toHaveText('10 waves');
  await expect(endless).toHaveText('Endless');
  await expect(waves).toHaveAttribute('aria-pressed', 'true');
  await expect(endless).toHaveAttribute('aria-pressed', 'false');

  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: 10 waves');

  // The pressed state comes from the server's state.
  await endless.click();
  await expect(endless).toHaveAttribute('aria-pressed', 'true');
  await expect(waves).toHaveAttribute('aria-pressed', 'false');
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Endless');

  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect(player.locator('#hud-wave-key')).toHaveText('Endless wave');
  await expect(waves).toBeDisabled();
  await expect(endless).toBeDisabled();

  await host.locator('#host-restart').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('lobby');
  await expect(endless).toBeEnabled();
  await expect(endless).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Endless');

  // Back to the 10-wave mode: the HUD key reads "Wave" again.
  await waves.click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: 10 waves');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect(player.locator('#hud-wave-key')).toHaveText('Wave');
});
