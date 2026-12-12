import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 7: the host picks Holdout 15 min on a map, the lobby names it, a run shows "Time left"
 * counting down with the horde, and the page has no errors.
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

test('Holdout: picked on the host page, named in the lobby, a clock counts down in the run', async ({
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

  const holdout = host.locator('#host-mode-holdout');
  await expect(holdout).toHaveText('Holdout 15 min');
  await holdout.click();
  await expect(holdout).toHaveAttribute('aria-pressed', 'true');
  await expect(host.locator('#host-mode-waves')).toHaveAttribute('aria-pressed', 'false');
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Holdout 15 min');
  await host.locator('#host-mode-holdout-endless').click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Holdout Endless');
  await holdout.click();
  await expect(player.locator('#lobby-mode')).toHaveText('Mode: Holdout 15 min');

  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).phase).toBe('running');
  await expect(player.locator('#hud-wave-key')).toHaveText('Time left');
  await expect(player.locator('#hud-wave')).toHaveText(/^1[45]:\d\d$/);
  const first = (await player.locator('#hud-wave').textContent())!;
  await expect
    .poll(async () => player.locator('#hud-wave').textContent(), { timeout: 10000 })
    .not.toBe(first);
  await expect(host.locator('#host-phase')).toContainText('minute 1');
  expect(errors).toEqual([]);
  await host.locator('#host-restart').click();
});
