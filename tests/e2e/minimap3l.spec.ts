import { expect, test, type Page } from '@playwright/test';
import { closeTracked, track } from './pages';

/**
 * Stage 3l (NOTES.md 2026-12-01, "JCCJ's decisions for 3l" 5 and "Stage 3l planning"): the
 * minimap sits in the bottom right, above the controls list (and above its tab when the list is
 * hidden), draws The Coil's rock rows, and a Settings switch hides it (remembered). The drawing
 * rules are unit-tested.
 */

interface CrossfireDebug {
  phase: string;
  me: { status: string } | null;
  arena: { map: string };
  minimap: { shown: boolean; builds: number; rocks: number };
}

async function debugState(page: Page): Promise<CrossfireDebug> {
  return page.evaluate(() => (globalThis as unknown as { __crossfire: CrossfireDebug }).__crossfire);
}

test.afterEach(closeTracked);

test('the minimap: bottom right above the controls, The Coil’s rows drawn, a Settings switch', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const host = track(await browser.newPage());
  const player = track(await browser.newPage({ viewport: { width: 1366, height: 768 } }));
  await host.goto('/host');
  const codeEl = host.locator('#host-code');
  await expect(codeEl).toHaveText(/^[A-HJ-NP-Z]{4}$/);
  await player.goto(`/?code=${(await codeEl.textContent())!}&gfx=low`);
  await player.locator('#join-name').fill('Mi');
  await player.locator('#join-btn').click();
  await host.locator('#host-citadel-on').click();
  await host.locator('#host-map-coil').click();
  await expect(player.locator('#lobby-map')).toHaveText('Map: The Coil');
  await player.locator('#pick-bastion').click();
  await player.locator('#lobby-ready').click();
  await expect(host.locator('#host-start')).toBeEnabled();
  await host.locator('#host-start').click();
  await expect.poll(async () => (await debugState(player)).me?.status).toBe('standing');
  await expect.poll(async () => (await debugState(player)).arena.map).toBe('coil');

  const mm = player.locator('#minimap');
  await expect(mm).toBeVisible();
  const box = (await mm.boundingBox())!;
  expect(Math.round(box.width)).toBe(180);
  // In the bottom right, above the controls list.
  expect(1366 - (box.x + box.width)).toBeLessThan(24);
  const help = (await player.locator('#hud-help').boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(help.y + 1);
  await expect.poll(async () => (await debugState(player)).minimap.rocks).toBeGreaterThan(100);
  expect((await debugState(player)).minimap.shown).toBe(true);

  // With the list hidden, it sits above the "? Controls" tab, still in the corner.
  await player.locator('#hud-help-hide').click();
  const tab = (await player.locator('#hud-help-show').boundingBox())!;
  const box2 = (await mm.boundingBox())!;
  expect(box2.y + box2.height).toBeLessThanOrEqual(tab.y + 1);
  expect(box2.y).toBeGreaterThan(box.y);

  // The Settings switch hides it, and the choice is remembered.
  await player.locator('#settings-btn').click();
  await expect(player.locator('#set-minimap')).toBeChecked();
  await player.locator('#set-minimap').uncheck();
  await player.locator('#settings-close').click();
  await expect(mm).toBeHidden();
  expect((await debugState(player)).minimap.shown).toBe(false);
  const saved = await player.evaluate(() => localStorage.getItem('crossfire.settings'));
  expect(JSON.parse(saved!)).toMatchObject({ minimap: false });
});
