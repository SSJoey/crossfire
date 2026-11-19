import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 2h.2 (NOTES.md 2026-11-19): floating damage numbers. A run with one player: numbers
 * show as hits land (dealt or taken), the settings switch hides them, and "off" is kept after a
 * reload. Sizes, colours, the cap and the message parsing are unit-tested.
 */

interface CrossfireDebug {
  phase: string;
  me: { status: string } | null;
  holdScreen: { x: number; y: number };
  settings: { damageNumbers: boolean };
  numbers: { spawned: number; dealt: number; taken: number; live: number; cap: number; last: string };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

const opened: Page[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((p) => p.close()));
});

test('damage numbers show on hits; the settings switch hides them and is remembered', async ({ browser }) => {
  test.setTimeout(150_000);
  const host = await browser.newPage();
  const player = await browser.newPage({ viewport: { width: 800, height: 450 } });
  opened.push(host, player);
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  const code = (await codeEl.textContent())!;

  await player.goto(`/?code=${code}&gfx=low`);
  await player.locator('#join-name').fill('Mo');
  await player.locator('#join-btn').click();
  await player.locator('#pick-ember').click();
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');
  expect((await debugState(player)).settings.damageNumbers).toBe(true);
  expect((await debugState(player)).numbers.cap).toBe(20);

  // Auto-fire with aim assist: hits land as the first wave comes in (or they hit me).
  await player.locator('#settings-btn').click();
  await player.locator('#set-autofire').check();
  await player.locator('#settings-close').click();
  const box = (await player.locator('#game-canvas').boundingBox())!;
  const h = (await debugState(player)).holdScreen;
  await player.mouse.move(box.x + h.x + 120, box.y + h.y);
  await player.locator('#game-canvas').focus();

  await expect
    .poll(async () => (await debugState(player)).numbers.spawned, { timeout: 90_000 })
    .toBeGreaterThan(0);
  const n = (await debugState(player)).numbers;
  expect(n.last).toMatch(/^[-+]?\d+$/);
  await expect(player.locator('.dmg-num.dealt, .dmg-num.taken, .dmg-num.healed').first()).toBeAttached();

  // Off: nothing new spawns and none stay on screen.
  await player.locator('#settings-btn').click();
  const sw = player.locator('#set-numbers');
  await expect(sw).toBeChecked();
  await sw.uncheck();
  await player.locator('#settings-close').click();
  expect((await debugState(player)).settings.damageNumbers).toBe(false);
  const before = (await debugState(player)).numbers.spawned;
  await player.waitForTimeout(3000);
  const off = (await debugState(player)).numbers;
  expect(off.spawned).toBe(before);
  expect(off.live).toBe(0);
  await expect(player.locator('.dmg-num:not([hidden])')).toHaveCount(0);

  // Remembered per browser: still off after a reload.
  await player.reload();
  await player.locator('#settings-btn').click();
  await expect(player.locator('#set-numbers')).not.toBeChecked();
  expect((await debugState(player)).settings.damageNumbers).toBe(false);
});
