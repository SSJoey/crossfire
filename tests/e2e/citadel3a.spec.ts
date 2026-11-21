import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 3a (NOTES.md 2026-11-21): the host page's citadel toggle; with it on the run shows the
 * citadel bar and the castle on the platform (the brazier out); with it off neither shows and the
 * brazier burns. The fall, the arrow math and the end text are covered by unit and integration
 * tests.
 */

interface CrossfireDebug {
  phase: string;
  citadel: { on: boolean; frac: number; model: string; arrow: boolean };
  brazierLit: boolean;
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('Citadel on: the bar and the castle show, the brazier is out; off: the brazier is back', async ({
  browser,
}) => {
  const host = await browser.newPage();
  const player = await browser.newPage();
  opened.push(host, player);
  await host.goto('/host');
  const code = host.locator('#host-code');
  await expect(code).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const off = host.locator('#host-citadel-off');
  const on = host.locator('#host-citadel-on');
  await expect(off).toHaveAttribute('aria-pressed', 'true');
  await expect(on).toHaveAttribute('aria-pressed', 'false');

  await player.goto(`/?code=${(await code.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: 10 waves');

  await on.click();
  await expect(on).toHaveAttribute('aria-pressed', 'true');
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Citadel');
  // The mode toggle keeps the citadel half.
  await host.locator('#host-mode-endless').click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Endless citadel');
  await host.locator('#host-mode-waves').click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Citadel');

  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect(player.locator('#citadel-bar')).toBeVisible();
  await expect(player.locator('#citadel-bar .citadel-num')).toHaveText('2000 / 2000');
  await expect.poll(async () => (await debugState(player)).citadel.model).toBe('castle');
  expect((await debugState(player)).brazierLit).toBe(false);
  await expect(on).toBeDisabled();

  // Back to the lobby, citadel off: the next run has the brazier and no bar.
  await host.locator('#host-restart').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('lobby');
  await off.click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: 10 waves');
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect(player.locator('#citadel-bar')).toBeHidden();
  await expect.poll(async () => (await debugState(player)).brazierLit).toBe(true);
  expect((await debugState(player)).citadel.model).toBe('');
});
